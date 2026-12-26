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
  if(name==='car'){
    // CoupÃ©. Longitudinal stations [x, deck height, half width, belt height].
    const sections=[[-318,24,63,34],[-303,5,89,18],[-265,-14,108,-2],[-202,-29,115,-17],[-143,-29,110,-14],[-106,-38,105,-9],[-28,-100,97,-12],[13,-110,96,-13],[82,-106,98,-18],[169,-52,107,-23],[216,-35,116,-25],[283,-27,109,-16],[307,-17,95,-6]]
    function skin([x,y,w,b],side){
      const roof=x>-144&&x<216
      return [[x,y,0],[x,y+3,side*w*.56],[x,y+8,side*w*(roof?.69:.84)],[x,b,side*w*.91],[x,b+12,side*w],[x,35,side*w]]
    }
    const wheelY=50,axles=[-203,200]
    for(const sign of [-1,1]){
      const slices=sections.map(r=>skin(r,sign))
      for(let k=1;k<6;k++)line(slices.map(p=>p[k]),.36)
      for(const [i,p] of slices.entries())if(i<5||i>8||i===6)line(p,.22)
      for(let i=1;i<slices.length;i++){
        const start=slices[i-1],end=slices[i]
        for(let j=0;j<4;j++)for(let k=0;k<3;k++){
          const t=k/3
          line([start,end].map(p=>p[j].map((v,d)=>v+(p[j+1][d]-v)*t)),.075)
        }
      }
      const edge=points=>line(points.map(([x,y,z])=>[x,y,z*sign]),.55)
      edge([[-318,24,63],[-309,72,90],[-262,76,105]])
      edge([[-147,75,107],[147,75,107]])
      edge([[254,74,110],[305,64,101],[307,-17,95]])
      edge([[-145,53,110],[93,43,108],[143,7,110],[83,24,110],[-139,42,109]])
      edge([[-116,-10,99],[-20,-87,69],[60,-87,70],[137,-22,98],[-116,-10,99],[-124,57,110],[78,57,110],[96,-18,101]])
      edge([[56,-88,70],[62,-17,99]])
      edge([[37,1,108],[65,-1,108]])
      edge([[-83,-25,98],[-93,-39,126],[-68,-45,129],[-62,-34,113],[-83,-25,98]])
      for(const x of axles){
        for(const [r,z] of [[51,91],[51,113],[43,115],[37,116],[11,117]]){
          curve(a=>[x+r*Math.cos(a*tau),wheelY+r*Math.sin(a*tau),sign*z],56,.34)
        }
        curve(a=>[x+56*Math.cos(a*pi),wheelY-56*Math.sin(a*pi),sign*114],42,.55)
        for(let j=0;j<10;j++){
          const a=j*tau/10
          edge([[x+11*Math.cos(a),wheelY+11*Math.sin(a),117],[x+37*Math.cos(a+.21),wheelY+37*Math.sin(a+.21),116]])
        }
      }
      for(let k=0;k<3;k++){
        edge([[-309,15+k*3,36],[-302,12+k*3,82],[-273,-2+k*3,105]])
        edge([[306,2+k*4,20],[307,2+k*4,89],[281,-3+k*4,106]])
        edge([[-317,44+k*7,0],[-314,44+k*7,69]])
      }
      edge([[301,46,0],[306,46,92]])
      edge([[177,-37,92],[248,-59,95],[277,-59,106],[277,-59,0]])
    }
    // A three-quarter view leaves both the grille and the side profile visible.
    const pose=p=>{const [x,y,z]=p,u=x*.86+z*.51,v=z*.86-x*.51
      p[0]=u;p[1]=y*.96+v*.27;p[2]=v*.96-y*.27}
    // Keep the contour lines intact while capping particle work on the car.
    const stride=cloud.length/7200
    if(stride>1){
      for(let i=0;i<7200;i++)cloud[i]=cloud[Math.floor(i*stride)]
      cloud.length=7200
    }
    cloud.forEach(pose)
    new Set(lines.flat()).forEach(pose)
  }else if(name==='custom'){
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
// A sparse mesh over existing particles. Build once per shape, never during a frame.
function filaments(cloud){
  const count=Math.min(240,cloud.length),links=[]
  const ids=Array.from({length:count},(_,i)=>Math.floor(i*cloud.length/count))
  for(const i of ids){
    const [x,y,z]=cloud[i]
    const near=[]
    for(const j of ids){
      if(i===j)continue
      const p=cloud[j],d=(p[0]-x)**2+(p[1]-y)**2+(p[2]-z)**2
      if(d<115**2)near.push([j,d])
    }
    for(const [j] of near.sort((a,b)=>a[1]-b[1]).slice(0,6))if(i<j)links.push([i,j])
  }
  return links
}
function surge([x,y,z],time){
  const phase=time*1.65+y*.018
  const r=1+.055*Math.sin(phase)+.034*Math.cos(x*.023-z*.016-time*2)
  const a=.18*Math.sin(phase*.7),c=Math.cos(a),s=Math.sin(a)
  return [r*(x*c-z*s),r*y,r*(z*c+x*s)]
}
function flareTexture(color){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  const c=canvas.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64)
  for(const [t,v] of [[0,'#fff'],[.09,'#ffffffee'],[.18,color+'99'],[.4,color+'38'],[1,color+'00']])g.addColorStop(t,v)
  c.fillStyle=g;c.fillRect(0,0,128,128)
  return canvas
}
function modelRenderer(){
  let custom,shape,model,clock=0,flare,lastTint
  function install(paths){custom=paths;model=buildModel('custom',paths);shape='custom'}
  function render(ctx,name,s,project,dt,playing,tint,detail,blend,progress){
    const energy=name==='energy'
    if(name!==shape){
      model=buildModel(name,custom);shape=name
      if(energy||name==='brain')model.mesh=filaments(model.cloud)
    }
    if(lastTint!==tint){flare=flareTexture(tint);lastTint=tint}
    if(playing)clock+=dt*.001
    const map=energy?p=>project(surge(p,clock)):project
    const pixels=model.cloud.map((p,i)=>blend(map(p),i,model.cloud.length))
    const pulse=.5+.5*Math.sin(clock*2.5)
    ctx.save()
    ctx.globalCompositeOperation='lighter'
    function light(x,y,r,strength){
      ctx.globalAlpha=strength*progress
      ctx.drawImage(flare,x-r,y-r,r*2,r*2)
    }
    if(energy){
      light(0,0,Math.min(1200,s*(300+65*pulse)),.42)
      light(0,0,Math.min(780,s*(110+40*pulse)),.85)
    }
    ctx.strokeStyle=tint;ctx.lineWidth=.7
    if(model.mesh&&detail){
      ctx.globalAlpha=(energy?.25:.19)*progress
      ctx.beginPath()
      for(const [i,j] of model.mesh){
        const a=pixels[i],b=pixels[j]
        ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1])
      }
      ctx.stroke()
      for(let i=0;i<model.mesh.length;i+=11){
        const [a,b]=model.mesh[i],p=pixels[a],q=pixels[b]
        const t=(clock*.55+i*.618)%1
        light(p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,Math.min(32,11*s*p[2]),.85*Math.sin(t*Math.PI))
      }
    }
    for(const [index,path] of model.lines.entries()){
      ctx.globalAlpha=(energy?.22:name==='car'?.56:.32)*progress
      if(!progress)continue
      ctx.beginPath()
      const line=path.map(map)
      for(const [x,y] of line)ctx.lineTo(x,y)
      ctx.stroke()
      if((energy||index%3===0)&&path.length>8&&progress>.9){
        const phase=(clock*(.18+.023*(index%5))+index*.37)%1
        for(let j=7;j>=0;j--){
          let f=phase-j*.004
          if(f<0&&!energy)continue
          f=(f<0?1+f:f)*(line.length-1)
          const i=Math.floor(f),a=line[i],b=line[i+1],t=f-i
          light(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,Math.min(50,(17-j)*s*a[2]),j?.32-j*.04:1)
        }
      }
    }
    if(detail||progress<1){
      ctx.fillStyle=tint
      for(let i=0;i<pixels.length;i++){
        const [x,y,k]=pixels[i],p=model.cloud[i]
        const wave=(1+Math.cos(p[1]*.032-clock*3))*.5
        const r=Math.min(4,Math.max(.6,k*s*(.55+p[3]*1.15)))
        if(p[3]>.976)light(x,y,r*6,.24+wave*.55)
        ctx.globalAlpha=Math.min(1,(.12+p[3]*.34+wave*.23)*k*k)
        ctx.fillRect(x-r/2,y-r/2,r,r)
      }
    }
    ctx.restore()
    return pixels
  }
  return {install,render}
}
