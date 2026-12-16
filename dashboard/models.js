'use strict'
// Coordinates are local display units. Imported geometry is data only.
function readShape(raw){
  if(raw.length>131072)throw Error('Limite de 128 KiB.')
  const shape=JSON.parse(raw)
  const valid=p=>Array.isArray(p)&&p.length===3&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=1)
  if(!shape||shape.version!==1||!Array.isArray(shape.paths)||!shape.paths.length||
     shape.paths.length>120||shape.paths.some(line=>!Array.isArray(line)||line.length<2||!line.every(valid))||
     shape.paths.flat().length>3000)throw Error('Modelo inválido. Confira as coordenadas e os limites.')
  return shape.paths.map(path=>path.map(p=>p.map(x=>x*280)))
}
function buildModel(name,custom){
  const cloud=[],lines=[],pi=Math.PI,tau=2*pi
  let seed=179
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  function dot(x,y,z){cloud.push([x,y,z,rand()])}
  function line(path,density=1){
    lines.push(path)
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],n=Math.ceil(Math.hypot(...a.map((x,k)=>x-b[k]))*density)
      for(let j=0;j<n;j++)dot(...a.map((x,k)=>x+(b[k]-x)*j/n+rand()*1.4-.7))
    }
  }
  function curve(f,count=50,density=.6){line(Array.from({length:count+1},(_,i)=>f(i/count)),density)}
  function surface(n,f){
    for(let i=0;i<n;i++)dot(...f(tau*rand(),rand()))
  }
  function oval(x,y,z,a,b,c,n){
    surface(n,(u,v)=>{
      const h=2*v-1,r=Math.sqrt(1-h*h)
      return [x+a*r*Math.cos(u),y+b*h,z+c*r*Math.sin(u)]
    })
  }
  function limb(a,b,ra,rb,n){
    const angle=Math.atan2(b[0]-a[0],b[1]-a[1])
    surface(n,(u,v)=>{
      const r=ra+(rb-ra)*v+Math.sin(v*pi)*ra*.19
      return [a[0]+(b[0]-a[0])*v+Math.cos(u)*r*Math.cos(angle),
        a[1]+(b[1]-a[1])*v-Math.cos(u)*r*Math.sin(angle),
        a[2]+(b[2]-a[2])*v+Math.sin(u)*r]
    })
  }
  if(name==='custom'){
    const length=custom.reduce((s,p)=>s+p.slice(1).reduce((t,b,i)=>t+Math.hypot(...b.map((x,k)=>x-p[i][k])),0),0)
    if(!length)throw Error('É preciso ter ao menos dois pontos distintos.')
    for(const path of custom)line(path,6600/length)
  }
  if(name==='energy'){
    for(let k=0;k<12;k++)curve(t=>{
      const a=tau*t,b=k*pi/12+.34*Math.sin(3*a+k),r=222+15*Math.cos(4*a+k)
      return [r*Math.cos(a),r*Math.sin(a)*Math.cos(b),r*Math.sin(a)*Math.sin(b)]
    },96,.19)
    oval(0,0,0,213,213,213,2000)
    oval(0,0,0,50,50,50,420)
  }
  if(name==='dna'){
    const helix=(a,t)=>[112*Math.cos(t*tau*2.5+a),570*t-285,112*Math.sin(t*tau*2.5+a)]
    for(const a of [0,pi])curve(t=>helix(a,t),160,1.25)
    for(let i=0;i<=40;i++)line([helix(0,i/40),helix(pi,i/40)],.24)
  }
  if(name==='brain'){
    for(const side of [-1,1]){
      surface(3900,(u,v)=>{
        const h=2*v-1,r=Math.sqrt(1-h*h)
        const folds=1+.049*Math.cos(12*u+5*h)*Math.sin(17*h+3*Math.cos(6*u))
        return [side*(69+68*r*Math.cos(u)*folds),-152+103*h*folds+13*Math.sin(u),144*r*Math.sin(u)*folds]
      })
      for(let j=0;j<10;j++)curve(t=>{
        const a=t*tau,v=(j-4.5)/5+.06*Math.sin(6*a+j),r=Math.sqrt(1-v*v)
        return [side*(69+69*r*Math.cos(a)),-152+103*v+13*Math.sin(a),145*r*Math.sin(a)]
      },90,.08)
      for(let j=0;j<17;j++){
        const y=-66+12*j
        curve(t=>[side*(6+(70+62*Math.sin(j*.22))*t),y+t*(20+63*t)+Math.sin(13*t+j)*3,32*Math.cos(j*.28)*t],24,.44)
      }
    }
    for(let j=0;j<8;j++)curve(t=>[6*Math.cos(t*18+j),-91+346*t,7*Math.sin(t*18+j)-17],60,.34)
  }
  if(name==='body'||name==='skeleton'){
    const bone=name==='skeleton'
    oval(0,-246,0,32,39,34,670)
    oval(0,-224,10,24,25,24,300)
    if(bone){
      for(let i=0;i<27;i++)oval(0,-205+i*8,-16+7*Math.sin(i*.4),8,3,7,20)
      for(let i=0;i<10;i++)for(const side of [-1,1])curve(t=>{
        const w=40+17*Math.sin(i*.34)
        return [side*w*Math.sin(t*pi*.97),-167+i*10+16*Math.sin(t*pi)+8*t,-18+25*(1-Math.cos(pi*t))]
      },24,.45)
      line([[0,-170,30],[0,-85,30]])
    }else{
      limb([0,-216,0],[0,-170,0],16,21,240)
      const profile=[[-188,20,17],[-168,71,28],[-124,58,37],[-65,41,28],[-14,52,35],[9,36,22]]
      for(let i=1;i<profile.length;i++){
        const [y,a,b]=profile[i-1],[yy,aa,bb]=profile[i]
        surface((yy-y)*12,(u,v)=>[(a+(aa-a)*v)*Math.cos(u),y+(yy-y)*v,(b+(bb-b)*v)*Math.sin(u)])
      }
    }
    for(const s of [-1,1]){
      const shoulder=[s*68,-157,0],elbow=[s*100,-64,-5],wrist=[s*125,14,10]
      const hip=[s*30,-3,0],knee=[s*35,128,4],ankle=[s*38,252,0]
      for(const [a,b,r,q] of [[shoulder,elbow,19,12],[elbow,wrist,13,8],[hip,knee,25,15],[knee,ankle,16,8]]){
        limb(a,b,bone?4:r,bone?4:q,bone?190:460)
        if(bone){
          oval(...a,7,8,7,60);oval(...b,6,7,6,55)
          if(b===ankle||b===wrist)line([a.map((v,i)=>i?v:v+s*8),b.map((v,i)=>i?v:v+s*7)])
        }
      }
      if(bone){
        line([[0,-168,28],[s*35,-179,14],shoulder])
        oval(s*27,-22,-3,25,26,15,210)
        curve(t=>[s*(12+9*Math.cos(t*tau)),-241+8*Math.sin(t*tau),31],20)
      }else oval(...shoulder,21,24,20,165)
      oval(s*38,267,12,13,12,30,180)
      oval(s*129,26,11,10,14,7,100)
      for(let i=-2;i<=2;i++)line([[s*(129+i*4),31,11],[s*(133+i*6),56-Math.abs(i)*5,13],[s*(134+i*6),61-Math.abs(i)*5,18]],1)
    }
  }
  return {cloud,lines}
}
function modelRenderer(){
  let custom,shape,model,clock=0
  function install(paths){custom=paths;model=buildModel('custom',paths);shape='custom'}
  function render(ctx,name,s,angle,tilt,dt,playing,tint,detail){
    if(name!==shape){model=buildModel(name,custom);shape=name}
    if(playing)clock+=dt*.001
    const co=Math.cos(angle),si=Math.sin(angle),ct=Math.cos(tilt),st=Math.sin(tilt)
    function project(p){
      const x=p[0]*co+p[2]*si,z=p[2]*co-p[0]*si,y=p[1]*ct-z*st,d=p[1]*st+z*ct
      const k=1000/(1000-d)
      return [x*k*s,y*k*s,k]
    }
    ctx.save()
    ctx.globalCompositeOperation='lighter'
    ctx.strokeStyle=tint;ctx.lineWidth=.7;ctx.globalAlpha=.32
    for(const [index,path] of model.lines.entries()){
      ctx.beginPath()
      for(const point of path){const [x,y]=project(point);ctx.lineTo(x,y)}
      ctx.stroke()
      if(index%3===0&&path.length>8){
        const p=project(path[Math.floor((clock*.25+index*.37)%1*path.length)])
        ctx.fillStyle=tint;ctx.beginPath();ctx.arc(p[0],p[1],2*s,0,Math.PI*2);ctx.fill()
      }
    }
    const pixels=model.cloud.map(project)
    if(detail){
      ctx.fillStyle=tint
      for(let i=0;i<pixels.length;i++){
        const [x,y,k]=pixels[i],p=model.cloud[i]
        const pulse=(1+Math.cos(p[1]*.032-clock*3))*.5
        const r=Math.min(4,Math.max(.6,k*s*(.55+p[3]*1.15)))
        ctx.globalAlpha=Math.min(1,(.12+p[3]*.34+pulse*.23)*k*k)
        ctx.fillRect(x,y,r,r)
      }
    }
    ctx.restore()
    return pixels
  }
  return {install,render}
}
