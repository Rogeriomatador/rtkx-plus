'use strict'
// Runs a recipe: a short JavaScript program that says what to build. It gives a scene: plain numbers that the
// drawing, the live view, the comparison and Roblox all read. The recipe has no files, network or processes.
const vm=require('node:vm')
const {Builder,random,bounds,rad,app,add}=require('./geom.cjs'),shapes=require('./shapes.cjs'),{kit}=require('./pieces.cjs')
const HEX=/^#[0-9a-f]{6}$/i
const ROBLOX=['Plastic','SmoothPlastic','Neon','Wood','WoodPlanks','Marble','Slate','Concrete','Granite','Brick','Pebble','Cobblestone','CorrodedMetal','DiamondPlate','Foil','Metal','Grass','Sand','Fabric','Ice','Glass','ForceField','Asphalt','LeafyGrass','Limestone','Rock','Sandstone','Snow','Mud','Basalt','Ground','CrackedLava','Glacier','Pavement','Salt','Cardboard','Carpet','CeramicTiles','ClayRoofTiles','RoofShingles','Leather','Plaster','Rubber']
// Colors that go well together, by role. A recipe changes only what it needs.
const BASE={ground:'#7d9a56 Grass',path:'#b9a98a Cobblestone',wall:'#e8dcc4 Plaster',trim:'#d9cdb4 Limestone',stone:'#9a978f Slate',wood:'#9b6b43 WoodPlanks',wooddark:'#5b3d28 Wood',roof:'#a4503a ClayRoofTiles',leaf:'#5d8f3e LeafyGrass',pine:'#3d6b45 LeafyGrass',blossom:'#f0a9c0 LeafyGrass',trunk:'#6b4a33 Wood',rock:'#85837d Rock',water:'#3f8fb0 Glass',waterbed:'#3b5f63 Sand',foam:'#e9f6fa SmoothPlastic',glass:'#9fcbe0 Glass',metal:'#5a5f68 Metal',gold:'#e0b14a Metal',accent:'#c2413a Fabric',cloth:'#f2ead8 Fabric',flower:'#e8687f SmoothPlastic',light:'#ffd98a Neon',fire:'#ff8a2a Neon',dark:'#2b2a2e SmoothPlastic',skin:'#e0b08c SmoothPlastic',rope:'#c4a676 Fabric',snow:'#f4f8fb Snow',cloud:'#ffffff SmoothPlastic',crystal:'#7fd6ff Glass',sand:'#dcc598 Sand',steel:'#c6ccd3 Metal',leather:'#5a3626 Leather'}
const VARY={leaf:.1,pine:.1,blossom:.08,rock:.1,stone:.07,wood:.09,wooddark:.07,roof:.09,ground:.05,path:.09,trunk:.06}
const TIME={
  day:{clock:14,sun:[140,52],sky:['#4d8fd6','#cfe6f5'],light:'#fff3df',shade:'#9fb8d8',power:1.05,fog:[.0012,'#cfe2f0']},
  morning:{clock:8,sun:[110,24],sky:['#6ea4d8','#f5dfc4'],light:'#ffe2b8',shade:'#9aaed0',power:1,fog:[.002,'#eadfd2']},
  golden:{clock:17.2,sun:[220,18],sky:['#5f86b8','#ffd3a0'],light:'#ffc988',shade:'#8b98bd',power:1.12,fog:[.002,'#f3cfa6']},
  sunset:{clock:17.9,sun:[250,8],sky:['#3f4d86','#ff9a62'],light:'#ff9f62',shade:'#7a78a8',power:1,fog:[.0026,'#e7a07c']},
  night:{clock:0,sun:[200,48],sky:['#070d20','#1c2c52'],light:'#9db8ff',shade:'#2f3f6b',power:.42,fog:[.002,'#131f3c']},
  overcast:{clock:12,sun:[150,60],sky:['#9aa7b4','#d3d9de'],light:'#eef1f4',shade:'#b6c0ca',power:.62,fog:[.003,'#cbd2d8']},
  studio:{clock:14,sun:[215,48],sky:['#8d949c','#c9cdd2'],light:'#ffffff',shade:'#aeb6c2',power:.95,fog:[0,'#c9cdd2'],plain:true}
}
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const num=x=>typeof x==='number'&&Number.isFinite(x)
const MAX=60000

// The camera of a photo. Its place is x 0, z 0, eye studs up, looking along -Z, so pieces that face +Z face the photo.
function lens({horizon=.45,fov=50,eye=6,aspect=16/9,roll=0}={}){
  const T=Math.tan(fov/2*rad),pitch=Math.atan((horizon-.5)*2*T),c=Math.cos(pitch),s=Math.sin(pitch) // fov is vertical; pitch above 0 looks up
  const ray=(u,v)=>{let x=(u-.5)*2*T*aspect,y=(.5-v)*2*T;if(roll){const a=Math.cos(roll*rad),b=Math.sin(roll*rad);[x,y]=[x*a-y*b,x*b+y*a]}return [x,y*c+s,-(c-y*s)]}
  // The ground point behind a point of the photo. y: height of that ground.
  const at=(u,v,y=0)=>{const d=ray(u,v);if(d[1]>-1e-4)throw Error('photo point ['+u+', '+v+'] is at or above the horizon ('+horizon+'), so it is not on the ground. Use far(u, distance)');const t=(y-eye)/d[1];return [d[0]*t,d[2]*t].map(x=>Math.round(x*100)/100)}
  const far=(u,dist)=>{const d=ray(u,.5),l=Math.hypot(d[0],d[2]);return [d[0]/l*dist,d[2]/l*dist].map(x=>Math.round(x*100)/100)}
  // How tall is what stands on that ground point and reaches v in the photo.
  const tall=(u,v,[x,z],y=0)=>{const d=ray(u,v),t=Math.hypot(x,z)/Math.hypot(d[0],d[2]);return Math.round((eye+d[1]*t-y)*100)/100}
  // A box around something that stands on the ground: [left, top, right, bottom], 0 to 1.
  const spot=([a,t,b,f],o={})=>{const y=o.y??0,m=(a+b)/2,p=o.dist?far(m,o.dist):at(m,f,y),d=Math.hypot(...p),L=ray(a,f),R=ray(b,f),k=-p[1],l=L[0]/-L[2]*k,r=R[0]/-R[2]*k;return {at:[p[0],y,p[1]],w:Math.round((r-l)*100)/100,h:tall(m,t,p,y),dist:Math.round(d*100)/100}}
  return {horizon,fov,eye,aspect,roll,pitch:pitch/rad,ray,at,far,tall,spot}
}

// coarse: fewer faces in the free shapes, for parts instead of meshes.
function run(code,{file='recipe.js',knobs={},trace,aspect,camera,seed,coarse}={}){
  const lines=[],scene={name:file.replace(/^.*[\\/]/,'').replace(/\.\w+$/,''),groups:['']},mats={},seen={},floors=[]
  const color=(name,text,o={})=>{
    const m=/^(#[0-9a-f]{6})(?:\s+(\w+))?$/i.exec(String(text).trim())
    if(!m)throw Error('mat("'+name+'"): expected "#rrggbb Material", got '+JSON.stringify(text))
    if(m[2]&&!ROBLOX.includes(m[2]))throw Error('mat("'+name+'"): Roblox has no material '+m[2]+'. Use '+ROBLOX.join(', '))
    return {hex:m[1].toLowerCase(),mat:m[2]??'SmoothPlastic',...(VARY[name]&&{vary:VARY[name]}),...o}
  }
  const rng=random(seed??7),b=new Builder(rng,m=>{
    const name=m&&typeof m==='object'?null:String(m??'wall')
    if(name===null)throw Error('a material is a name from mat(...), or "#rrggbb Material"')
    if(name[0]==='#')mats[name]??=color(name,name)
    else mats[name]??=BASE[name]?color(name,BASE[name]):(()=>{throw Error('no material "'+name+'". Add mat("'+name+'", "#rrggbb Material"). Ready ones: '+Object.keys(BASE).join(', '))})()
    seen[name]=1
    return name
  })
  b.vary=m=>mats[m]?.vary??0
  let photo=null,look={...TIME.day},land=null,named=''
  const check=()=>{if(b.parts.length>MAX)throw Error('more than '+MAX+' parts. Use fewer copies or larger pieces')}
  const ground=(x,z)=>{let y=land?land.at(x,z):0;for(const f of floors){const dx=x-f.x,dz=z-f.z;if(f.r?Math.hypot(dx,dz)<=f.r:(()=>{const c=Math.cos(f.turn*rad),s=Math.sin(f.turn*rad),u=dx*c-dz*s,w=dx*s+dz*c;return Math.abs(u)<=f.size[0]/2&&Math.abs(w)<=f.size[1]/2})())y=Math.max(y,f.y)}return y}
  const place=at=>at===undefined?[0,0,0]:!Array.isArray(at)||!at.every(num)?(()=>{throw Error('at is [x, z] on the ground or [x, y, z], got '+JSON.stringify(at))})():at.length===2?[at[0],ground(...at)-(b.f.p[1]),at[1]]:at
  const inFrame=(o,fn)=>{const [x,y,z]=place(o.at);b.frame(x,y,z,o.turn??0,fn,o.scale??1,o.tilt)}
  const group=(name,o,fn)=>{
    if(typeof o==='function'){fn=o;o={}}
    const old=b.g,was=named,full=was?was+'/'+name:String(name)
    let i=scene.groups.indexOf(full);if(i<0)i=scene.groups.push(full)-1
    b.g=i;named=full;try{inFrame(o,fn)}finally{b.g=old;named=was}
  }
  const pieceNames={}
  const api={
    title:n=>{scene.name=String(n).replace(/[^\p{L}\p{N}_ -]/gu,'').trim()||scene.name},
    seed:n=>{const r=random(n);rng.next=r.next},
    look:o=>{
      const base=typeof o==='string'?{time:o}:o??{}
      if(base.time!==undefined&&!TIME[base.time])throw Error('look time is '+Object.keys(TIME).join(', '))
      look={...look,...(base.time&&TIME[base.time]),...base};for(const c of [...look.sky,look.light,look.shade,look.fog[1]])if(!HEX.test(c))throw Error('look: expected colors "#rrggbb", got '+c)
    },
    mat:(name,text,o)=>{mats[name]=color(name,text,o);return name},
    photo:(name,o={})=>{if(plain(name)){o=name;name=undefined}photo=lens({aspect:aspect??16/9,...o,...camera});if(name)scene.ref=name;return photo},
    knob:(name,value,lo,hi)=>{if(![value,lo,hi].every(num)||lo>=hi)throw Error('knob("name", value, lowest, highest)');scene.knobs??={};const x=knobs[name]??value;scene.knobs[name]={value:x,lo,hi};return x},
    group,ground,
    mirror:(axis,fn)=>{ // the pieces again on the other side. Pieces are not flipped, only their place: turn and tilt follow
      const n=b.parts.length;fn();const own=b.parts.slice(n),F=b.f,flip=axis==='z'?[1,1,-1]:[-1,1,1]
      const M=[0,1,2].flatMap(i=>[0,1,2].map(j=>[0,1,2].reduce((s,k)=>s+F.r[i*3+k]*flip[k]*F.r[j*3+k],0)))
      for(const p of own){
        const d=p.p.map((x,i)=>x-F.p[i]),q={...p,p:add(F.p,app(M,d))}
        const r=Array(9);for(let i=0;i<3;i++)for(let j=0;j<3;j++)r[i*3+j]=M[i*3]*p.r[j]+M[i*3+1]*p.r[3+j]+M[i*3+2]*p.r[6+j]
        if(p.k==='mesh'){q.v=p.v.map((x,i)=>i%3===0?-x:x);q.f=p.f.map((_,i)=>p.f[i-i%3+[0,2,1][i%3]]);const X=a=>[-a[0],a[1],a[2]];if(p.flat)q.flat={a:p.flat.a.map(X),n:X(p.flat.n),t:p.flat.t};if(p.solids)q.solids=p.solids.map(s=>({...s,a:X(s.a),...(s.b&&{b:X(s.b)})}))}
        for(const i of [0,3,6])r[i]=-r[i] // each solid is symmetric in its own x, so the frame stays right handed
        q.r=r;b.parts.push(q)
      }
    },
    repeat:(n,fn)=>{for(let i=0;i<n;i++)fn(i,n>1?i/(n-1):0)},
    ring:(n,r,fn,{from=0,to=360}={})=>{for(let i=0;i<n;i++){const a=from+(to-from)*(to-from>=360?i/n:n>1?i/(n-1):.5);b.frame(Math.sin(a*rad)*r,0,Math.cos(a*rad)*r,a,()=>fn(i,a))}},
    // Places that do not touch: fn(x, z, i). area [w,d] or a function (x,z)=>true, around at.
    scatter:({n=10,area=[60,60],at=[0,0],gap=4,avoid=[],where}={},fn)=>{
      const put=[];for(let k=0;k<n*40&&put.length<n;k++){const x=at[0]+rng.range(-.5,.5)*area[0],z=at[1]+rng.range(-.5,.5)*area[1];if(put.some(q=>Math.hypot(q[0]-x,q[1]-z)<gap)||avoid.some(q=>q.length===3?Math.hypot(q[0]-x,q[1]-z)<q[2]:x>q[0]&&x<q[2]&&z>q[1]&&z<q[3])||where&&!where(x,z))continue;put.push([x,z]);fn(x,z,put.length-1)}
      return put.length
    },
    rand:(a=0,z=1)=>rng.range(a,z),pick:l=>rng.pick(l),
    box:(size,at,m,o)=>{b.box(size,place(at),m,o);check()},cyl:(r,h,at,m,o)=>{b.cyl(r,h,place(at),m,o);check()},
    ball:(r,at,m,o={})=>{const q=place(at);if(Array.isArray(r))b.part('ball',r.map(x=>x*2),[q[0],q[1]-r[1],q[2]],m,o);else b.ball(r,q,m,o);check()},
    wedge:(size,at,m,o)=>{b.wedge(size,place(at),m,o);check()},bar:(a,z,t,m,o)=>{b.bar(a,z,t,m,o);check()},rod:(a,z,r,m,o)=>{b.rod(a,z,r,m,o);check()},
    cone:(r,h,at,m,o={})=>{b.mesh(shapes.lathe([[r,0],[o.top??0,h]],{sides:o.sides??20}),m,{...o,at:place(at)});check()},
    // The ground of a map: size [w,d], h(x,z) in studs. In Roblox it becomes real terrain.
    land:({size=[200,200],h=()=>0,mat='ground',step=4,at=[0,0],paint}={})=>{
      const nx=Math.min(256,Math.ceil(size[0]/step)),nz=Math.min(256,Math.ceil(size[1]/step)),sx=size[0]/nx,sz=size[1]/nz,x0=at[0]-size[0]/2,z0=at[1]-size[1]/2,H=new Float64Array((nx+1)*(nz+1)),kinds=[],K=[]
      b.mat(mat)
      for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const x=x0+i*sx,z=z0+j*sz,y=h(x,z);if(!num(y))throw Error('land: h(x,z) must give a number');H[j*(nx+1)+i]=Math.round(y*100)/100;const m=paint?.(x,z,y)??mat;b.mat(m);let k=kinds.indexOf(m);if(k<0)k=kinds.push(m)-1;K.push(k)}
      land={nx,nz,sx,sz,x0,z0,H:[...H],kinds,K,at:(x,z)=>{const u=Math.max(0,Math.min(nx-1e-6,(x-x0)/sx)),w=Math.max(0,Math.min(nz-1e-6,(z-z0)/sz)),i=Math.floor(u),j=Math.floor(w),a=u-i,c=w-j,q=(i,j)=>H[j*(nx+1)+i];return (q(i,j)*(1-a)+q(i+1,j)*a)*(1-c)+(q(i,j+1)*(1-a)+q(i+1,j+1)*a)*c}}
    },
    trace:(name,tall=1)=>{if(!trace)throw Error('trace reads the file that `rtkx make photo` wrote');scene.ref=name;scene.tall=tall;return trace(name,tall)},
    print:(...a)=>{if(lines.length<40)lines.push(a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' ').slice(0,300))},
    curve:shapes.curve,rad,noise:(x,z,s=1)=>{ // smooth noise, 0 to 1
      const f=(i,j)=>{let h=Math.imul(i,374761393)+Math.imul(j,668265263)+Math.imul(s,69069)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296},i=Math.floor(x),j=Math.floor(z),a=x-i,c=z-j,u=a*a*(3-2*a),w=c*c*(3-2*c)
      return (f(i,j)*(1-u)+f(i+1,j)*u)*(1-w)+(f(i,j+1)*(1-u)+f(i+1,j+1)*u)*w
    }
  }
  for(const s of ['extrude','inflate','lathe','loft','tube'])api[s]=(a,o={})=>{
    a=a?.pts?(o={holes:a.holes,...o},a.pts):a
    const {mat='wall',at,size,rx,ry,rz,tone,a:alpha,soft,light,paint,...rest}=o,m=shapes[s](a,coarse?{...rest,...(s==='inflate'&&{detail:(rest.detail??1)*.42}),...(s==='tube'&&{steps:Math.min(rest.steps??6,3)}),...(s==='loft'&&!rest.shape&&{sides:Math.min(rest.sides??16,8)})}:rest)
    if(size){for(let i=0;i<m.v.length;i++)m.v[i]*=size[i%3];delete m.flat;delete m.solids}
    b.mesh(m,mat,{at:place(at),rx,ry,rz,tone,a:alpha,soft,light,paint});check()
  }
  for(const [name,piece] of Object.entries(kit)){
    if(api[name])continue
    api[name]=(e={})=>{
      const known=piece.fields.match(/[a-z]\w*/gi)??[]
      for(const k of Object.keys(e))if(!known.includes(k)&&!['at','turn','scale','tilt','mat','name','trim','glass','low','over','keep','glow','base'].includes(k))throw Error(name+': unknown option "'+k+'". It takes '+piece.fields)
      const label=e.name??name
      group(label,e,()=>{
        const r=piece.fn(b,e)
        if(piece.ground&&r){const y=b.f.p[1]+(r.top??0)*b.f.s;if(r.pts)r.pts.forEach(([x,z])=>floors.push({x:b.f.p[0]+x,z:b.f.p[2]+z,r:r.w/2,y}));else floors.push({x:b.f.p[0],z:b.f.p[2],r:r.r,size:r.size,turn:e.turn??0,y:r.wet?-Infinity:y})}
      });check()
    }
  }
  const names=Object.keys(api)
  const context=vm.createContext(Object.assign(Object.create(null),api,{console:{log:api.print},Math,JSON}),{codeGeneration:{strings:false,wasm:false}})
  try{new vm.Script(code,{filename:file}).runInContext(context,{timeout:20000})}
  catch(e){
    const at=new RegExp(file.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+':(\\d+)').exec(e.stack??'')?.[1],text=/^(\w+) is not defined$/.exec(e.message)
    const near=text&&names.map(n=>[n,distance(n,text[1])]).sort((a,b)=>a[1]-b[1])[0]
    throw Error('Recipe'+(at?' line '+at:'')+': '+e.message+(near&&near[1]<=2?'. Did you mean '+near[0]+'?':''))
  }
  if(!b.parts.length&&!land)throw Error('Recipe: nothing was built')
  if(named)throw Error('group left open')
  const round=x=>Math.round(x*1e4)/1e4
  scene.look=look;scene.mats=Object.fromEntries(Object.keys(seen).map(k=>[k,mats[k]]))
  if(photo)scene.photo={horizon:photo.horizon,fov:photo.fov,eye:photo.eye,aspect:photo.aspect,roll:photo.roll}
  scene.parts=b.parts.map(p=>({...p,...(p.size&&{size:p.size.map(round)}),p:p.p.map(round),r:p.r.map(round),...(p.v&&{v:p.v.map(round)}),...(p.tone&&{tone:Math.round(p.tone*1e3)/1e3})}))
  if(land){const {at,...l}=land;scene.land=l}
  scene.lines=lines
  for(const p of scene.parts){const bad=(p.size??p.v).concat(p.p,p.r).some(x=>!Number.isFinite(x));if(bad)throw Error('Recipe: a piece in "'+(scene.groups[p.g]||'no group')+'" has a size or place that is not a number')}
  return scene
}
function distance(a,b){const d=Array.from({length:a.length+1},(_,i)=>[i]);for(let j=0;j<=b.length;j++)d[0][j]=j;for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[a.length][b.length]}
module.exports={run,lens,BASE,TIME,ROBLOX,bounds}
