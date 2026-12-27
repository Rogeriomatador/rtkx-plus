'use strict'
// Runs a recipe: a short JavaScript program that says what to build. It gives a scene: plain numbers that the
// drawing, the live view, the comparison and Roblox all read. The recipe has no files, network or processes.
const vm=require('node:vm')
const {Builder,random,bounds,rad,app,add,over,taken,soil}=require('./geom.cjs'),shapes=require('./shapes.cjs'),{kit}=require('./pieces.cjs'),{form}=require('./nature.cjs'),joints=require('./joints.cjs')
const HEX=/^#[0-9a-f]{6}$/i
const ROBLOX=['Plastic','SmoothPlastic','Neon','Wood','WoodPlanks','Marble','Slate','Concrete','Granite','Brick','Pebble','Cobblestone','CorrodedMetal','DiamondPlate','Foil','Metal','Grass','Sand','Fabric','Ice','Glass','ForceField','Asphalt','LeafyGrass','Limestone','Rock','Sandstone','Snow','Mud','Basalt','Ground','CrackedLava','Glacier','Pavement','Salt','Cardboard','Carpet','CeramicTiles','ClayRoofTiles','RoofShingles','Leather','Plaster','Rubber','Water']
// Colors that go well together, by role. A recipe changes only what it needs.
const BASE={ground:'#7d9a56 Grass',path:'#b9a98a Cobblestone',wall:'#e8dcc4 Plaster',trim:'#d9cdb4 Limestone',stone:'#9a978f Slate',wood:'#9b6b43 WoodPlanks',wooddark:'#5b3d28 Wood',roof:'#a4503a ClayRoofTiles',leaf:'#5d8f3e LeafyGrass',pine:'#3d6b45 LeafyGrass',blossom:'#f0a9c0 LeafyGrass',trunk:'#6b4a33 Wood',rock:'#85837d Rock',water:'#2c8296 Water',waterbed:'#3b5f63 Sand',foam:'#e9f6fa SmoothPlastic',glass:'#9fcbe0 Glass',metal:'#5a5f68 Metal',gold:'#e0b14a Metal',accent:'#c2413a Fabric',cloth:'#f2ead8 Fabric',flower:'#e8687f SmoothPlastic',light:'#ffd98a Neon',fire:'#ff8a2a Neon',dark:'#2b2a2e SmoothPlastic',skin:'#e0b08c SmoothPlastic',rope:'#c4a676 Fabric',snow:'#f4f8fb Snow',cloud:'#ffffff SmoothPlastic',crystal:'#7fd6ff Glass',sand:'#dcc598 Sand',steel:'#c6ccd3 Metal',leather:'#5a3626 Leather'}
const VARY={leaf:.1,pine:.1,blossom:.08,rock:.1,stone:.07,wood:.09,wooddark:.07,roof:.09,ground:.05,path:.09,trunk:.06}
const TIME={
  day:{clock:13.5,sun:[50,52],sky:['#4d8fd6','#cfe6f5'],light:'#fff3df',shade:'#9fb8d8',power:1.12,fog:[.0006,'#cfe2f0'],clouds:.45},
  morning:{clock:8.5,sun:[78,32],sky:['#6ea4d8','#e3eef2'],light:'#ffeccb',shade:'#a9bbdc',power:1.5,fog:[.0007,'#e6ecee'],clouds:.5},
  golden:{clock:17.1,sun:[72,24],sky:['#7fa6d0','#fbe3c4'],light:'#ffd29a',shade:'#a9b6d8',power:1.9,fog:[.0007,'#f6dcbc'],clouds:.5},
  sunset:{clock:17.7,sun:[75,13],sky:['#46548f','#ffb385'],light:'#ffb37c',shade:'#8f8cc0',power:2.3,fog:[.0008,'#f0b795'],clouds:.62},
  night:{clock:0,sun:[55,48],sky:['#070d20','#1c2c52'],light:'#9db8ff',shade:'#3a4c80',power:.5,fog:[.0014,'#131f3c'],clouds:.25},
  overcast:{clock:12,sun:[50,60],sky:['#9aa7b4','#d3d9de'],light:'#eef1f4',shade:'#b6c0ca',power:.7,fog:[.002,'#cbd2d8'],clouds:.95},
  storm:{clock:15,sun:[60,46],sky:['#4a5560','#8d989f'],light:'#dfe6ee',shade:'#8c99a8',power:.62,fog:[.0035,'#87929a'],clouds:1},
  space:{clock:0,sun:[62,28],sky:['#020308','#05070d'],light:'#fffaf0',shade:'#1d2432',power:2.1,fog:[0,'#05070d'],clouds:0,stars:1},
  studio:{clock:14,sun:[-35,42],sky:['#8d949c','#c9cdd2'],light:'#ffffff',shade:'#aeb6c2',power:.95,fog:[0,'#c9cdd2'],plain:true}
}
// How things are made: with their own surface, with plain colors and few faces, or with blocks as toys are.
const STYLES=['real','lowpoly','blocks']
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

// Pieces that grow or float, or that go over a hollow. The ground stays as it is under them. The path does its own.
// The names of the options in a text such as "size [w,d] or r, style plain|timber, mat (leaf)": not their values.
const options=t=>t.replace(/\([^()]*\)|\[[^\]]*\]/g,'').split(/,| or /).flatMap(x=>(/^[a-z]\w*(?:\|[a-z]\w*)*/i.exec(x.trim())?.[0]??'').split('|')).filter(Boolean)
const WILD=new Set(['tree','crown','bush','rock','hill','crater','lake','river','grass','flowers','mushroom','crystal','meteor','cracks','gem','band','cliff','mountain','cloud','water','boat','bridge','deck','path','garland','roof','skirt','gallery'])
function foot(parts,y,level){for(const p of parts)if(p.size&&Math.abs(p.r[4])>.98&&Math.abs(p.p[1]-p.size[1]/2-y)<1.3&&p.size[0]*p.size[2]>5)level([p.p[0],y,p.p[2]],[p.size[0]/2,p.size[2]/2],Math.atan2(p.r[2],p.r[8]),7)}
// What nobody asks for and everybody misses: tufts of grass that gather at walls and trunks, small stones by the paths,
// on sand and on bare rock. Copies of a few shapes, so they weigh little. look({small:0}) leaves them out.
function small(b,land,mats,rng,share){
  const W=land.nx*land.sx,D=land.nz*land.sz,solid=b.parts.filter(p=>!p.soft&&mats[p.m]?.mat!=='Water'),on=taken(solid,.35),near=taken(solid,2.2),wet=(x,z,y)=>b.pools.some(w=>y<w.y+.25&&over(w,x,z)),shore=(x,z,y)=>b.pools.some(w=>y<w.y+2.2&&over({...w,r:(w.r??0)*1.15,w:(w.w??0)*1.3},x,z)),kind=(x,z)=>{const i=Math.round((x-land.x0)/land.sx),j=Math.round((z-land.z0)/land.sz);return land.kinds[land.K[Math.max(0,Math.min(land.nz,j))*(land.nx+1)+Math.max(0,Math.min(land.nx,i))]]}
  const old=b.g;b.g=b.small();const most=Math.round(Math.min(260,60+W*D/160)*share),keep=b.rng.next;b.rng.next=rng.next;let n=0
  for(let k=0;k<most*14&&n<most;k++){
    const x=land.x0+rng.next()*W,z=land.z0+rng.next()*D,m=kind(x,z),t=mats[m]?.mat;if(on(x,z))continue;const y=land.at(x,z);if(wet(x,z,y))continue
    const close=near(x,z),edge=shore(x,z,y),green=/Grass/.test(t);if(green&&!close&&!edge&&!rng.chance(.3))continue
    if(green&&!(edge&&rng.chance(.35))){const h=rng.range(.7,1.25)*(close?1.25:1),r=rng.range(.7,1.15);b.copy(form('grass',Math.floor(rng.next()*3),260),[r,h,r],[x,y-.06,z],mats[m].mat==='Grass'?m+'~LeafyGrass':m,{ry:rng.range(0,360),soft:1,shift:rng.range(-.02,.07)});n++;continue}
    if(/Snow|Ice|Wood|Brick|Tile|Metal|Asphalt|Concrete|Water/.test(t))continue
    const r=rng.range(.7,1.7);b.copy(form('pebbles',Math.floor(rng.next()*3),260),[r,r*.9,r],[x,y-.03,z],green||edge?'rock':/Sand|Ground|Mud/.test(t)?m+'~Rock':m,{ry:rng.range(0,360),soft:1,shift:rng.range(-.04,.08)});n++
  }
  b.rng.next=keep;b.g=old
}
// coarse: fewer faces in the free shapes, for parts instead of meshes.
function run(code,{file='recipe.js',knobs={},trace,aspect,camera,seed,coarse,phone,spots,fine}={}){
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
    // A star: the same color, as light.
    if(name.at(-1)==='*'){const own=name.slice(0,-1);b.mat(own);mats[name]??={...mats[own],mat:'Neon',vary:0}}
    // name~Material: the same color with another surface.
    else if(name.includes('~')){const [own,x]=name.split('~');b.mat(own);mats[name]??={...mats[own],mat:x}}
    else if(name[0]==='#')mats[name]??=color(name,name)
    else mats[name]??=BASE[name]?color(name,BASE[name]):(()=>{throw Error('no material "'+name+'". Add mat("'+name+'", "#rrggbb Material"). Ready ones: '+Object.keys(BASE).join(', '))})()
    seen[name]=1
    return name
  })
  b.vary=m=>mats[m]?.vary??0;b.look=m=>{const n=b.mat(m);return mats[n]};b.spots=[];b.solid=!!coarse;b.phone=!!phone;b.fine=fine??1
  const units=[];let inside=0,spot=0
  let photo=null,look={...TIME.day},land=null,named=''
  const check=()=>{if(b.parts.length>MAX)throw Error('more than '+MAX+' parts. Use fewer copies or larger pieces')}
  const ground=(x,z)=>{let y=land?land.at(x,z):0;for(const f of floors){const dx=x-f.x,dz=z-f.z;if(f.r?Math.hypot(dx,dz)<=f.r:(()=>{const c=Math.cos(f.turn*rad),s=Math.sin(f.turn*rad),u=dx*c-dz*s,w=dx*s+dz*c;return Math.abs(u)<=f.size[0]/2&&Math.abs(w)<=f.size[1]/2})())y=Math.max(y,f.y)}return y}
  const place=at=>at===undefined?[0,0,0]:!Array.isArray(at)||!at.every(num)?(()=>{throw Error('at is [x, z] on the ground or [x, y, z], got '+JSON.stringify(at))})():at.length===2?[at[0],ground(...at)-(b.f.p[1]),at[1]]:at
  const inFrame=(o,fn)=>{const [x,y,z]=place(o.at);b.frame(x,y,z,o.turn??0,fn,o.scale??1,o.tilt)}
  b.small=()=>{const i=scene.groups.indexOf('Small things');return i<0?scene.groups.push('Small things')-1:i}
  const group=(name,o,fn)=>{
    if(typeof o==='function'){fn=o;o={}}
    const old=b.g,was=named,full=was?was+'/'+name:String(name)
    let i=scene.groups.indexOf(full);if(i<0)i=scene.groups.push(full)-1
    b.g=i;named=full;inside++;try{inFrame(o,fn)}finally{inside--;b.g=old;named=was}
  }
  // Blocks set side by side in a ring: when they were meant to touch, they reach their neighbours up to the outer edge.
  const rim=(n,r,from,i)=>{const f=b.f;for(const p of b.parts.slice(from)){if(p.k!=='box'||p.kit||p.u||p.r!==f.r)continue;const d=p.p.map((x,j)=>x-f.p[j]),x=(d[0]*f.r[0]+d[1]*f.r[3]+d[2]*f.r[6])/f.s,z=(d[0]*f.r[2]+d[1]*f.r[5]+d[2]*f.r[8])/f.s,w=p.size[0]/f.s,need=2*(r+z+p.size[2]/f.s/2)*Math.tan(Math.PI/n);if(Math.abs(x)>.02*w||w<need*.74||w>=need)continue;p.size[0]=need*f.s;if(i%2)p.size[1]+=.008*f.s;p.tone=0;rims++}}
  let rims=0
  const api={
    grid:(w,h)=>{const g=require('./perspective.cjs').drawing(photo,w,h,api,scene);b.grid=h/(2*Math.tan(photo.fov*rad/2));return g},
    title:n=>{scene.name=String(n).replace(/[^\p{L}\p{N}_ -]/gu,'').trim()||scene.name},
    seed:n=>{const r=random(n);rng.next=r.next},
    look:o=>{
      const base=typeof o==='string'?{time:o}:o??{}
      if(base.time!==undefined&&!TIME[base.time])throw Error('look time is '+Object.keys(TIME).join(', '))
      if(base.style!==undefined&&!STYLES.includes(base.style))throw Error('look style is '+STYLES.join(', '))
      look={...look,...(base.time&&TIME[base.time]),...base};if(look.style==='lowpoly')b.fine=Math.min(b.fine,.12);for(const c of [...look.sky,look.light,look.shade,look.fog[1]])if(!HEX.test(c))throw Error('look: expected colors "#rrggbb", got '+c)
    },
    mat:(name,text,o)=>{mats[name]=color(name,text,o);return name},
    photo:(name,o={})=>{if(plain(name)){o=name;name=undefined}photo=lens({aspect:aspect??16/9,...o,...camera});if(name)scene.ref=name;b.lens=1;return photo},
    knob:(name,value,lo,hi)=>{if(![value,lo,hi].every(num)||lo>=hi)throw Error('knob("name", value, lowest, highest)');scene.knobs??={};const x=knobs[name]??value;scene.knobs[name]={value:x,lo,hi};return x},
    group,ground,
    mirror:(axis,fn)=>{ // the pieces again on the other side. Pieces are not flipped, only their place: turn and tilt follow
      const n=b.parts.length;fn();const own=b.parts.slice(n),F=b.f,flip=axis==='z'?[1,1,-1]:[-1,1,1]
      const M=[0,1,2].flatMap(i=>[0,1,2].map(j=>[0,1,2].reduce((s,k)=>s+F.r[i*3+k]*flip[k]*F.r[j*3+k],0)))
      for(const p of own){
        const d=p.p.map((x,i)=>x-F.p[i]),q={...p,p:add(F.p,app(M,d))}
        const r=Array(9);for(let i=0;i<3;i++)for(let j=0;j<3;j++)r[i*3+j]=M[i*3]*p.r[j]+M[i*3+1]*p.r[3+j]+M[i*3+2]*p.r[6+j]
        delete q.u;if(q.kit)q.kit+='m';if(!p.box&&p.k==='mesh'){q.v=p.v.map((x,i)=>i%3===0?-x:x);q.f=p.f.map((_,i)=>p.f[i-i%3+[0,2,1][i%3]]);const X=a=>[-a[0],a[1],a[2]];if(p.flat)q.flat={a:p.flat.a.map(X),n:X(p.flat.n),t:p.flat.t};if(p.solids)q.solids=p.solids.map(s=>({...s,a:X(s.a),...(s.normal&&{normal:X(s.normal)}),...(s.b&&{b:X(s.b)})}))}
        for(const i of [0,3,6])r[i]=-r[i] // each solid is symmetric in its own x, so the frame stays right handed
        q.r=r;b.parts.push(q)
      }
    },
    repeat:(n,fn)=>{for(let i=0;i<n;i++)fn(i,n>1?i/(n-1):0)},
    ring:(n,r,fn,{from=0,to=360}={})=>{for(let i=0;i<n;i++){const a=from+(to-from)*(to-from>=360?i/n:n>1?i/(n-1):.5);const n0=b.parts.length;b.frame(Math.sin(a*rad)*r,0,Math.cos(a*rad)*r,a,()=>{fn(i,a);if(to-from>=360&&n>5)rim(n,r,n0,i)})}},
    // Places that touch neither each other nor what is already built (houses, paths, water): fn(x, z, i).
    // area [w,d], around at. clear: free studs around what is built. avoid false: only gap counts, or more [x,z,r] and [x0,z0,x1,z1].
    scatter:({n=10,area=[60,60],at=[0,0],gap=4,clear=2,avoid=[],where}={},fn)=>{
      if(typeof fn!=='function')throw Error('scatter({n, area, gap}, (x, z) => ...)')
      const built=avoid===false?null:taken(b.parts.filter(p=>mats[p.m]?.mat!=='Water'),clear),busy=avoid===false?()=>false:(x,z)=>built(x,z)||b.pools.some(w=>(!land||land.at(x,z)<w.y+.4)&&over(w,x,z)),out=Array.isArray(avoid)?avoid:[]
      // The places come from a chance of their own, and are kept: the version with plain parts puts everything on the same spots.
      const own=random(Math.floor(rng.next()*4294967296)),old=spots?.[b.spots.length],put=old??[];if(!old)for(let k=0;k<n*40&&put.length<n;k++){const x=at[0]+own.range(-.5,.5)*area[0],z=at[1]+own.range(-.5,.5)*area[1],[wx,,wz]=add(b.f.p,app(b.f.r,[x*b.f.s,0,z*b.f.s]));if(put.some(q=>Math.hypot(q[0]-x,q[1]-z)<gap)||out.some(q=>q.length===3?Math.hypot(q[0]-x,q[1]-z)<q[2]:x>q[0]&&x<q[2]&&z>q[1]&&z<q[3])||where&&!where(x,z)||busy(wx,wz))continue;put.push([x,z])};b.spots.push(put)
      spot++;try{put.forEach(([x,z],i)=>fn(x,z,i))}finally{spot--};return put.length
    },
    clamp:(x,a=0,z=1)=>Math.max(a,Math.min(z,x)),height:(x,z)=>ground(x,z),
    rand:(a=0,z=1)=>rng.range(a,z),pick:l=>rng.pick(l),
    box:(size,at,m,o)=>{b.box(size,place(at),m,o);check()},cyl:(r,h,at,m,o)=>{b.cyl(r,h,place(at),m,o);check()},
    ball:(r,at,m,o={})=>{const q=place(at);if(Array.isArray(r))b.part('ball',r.map(x=>x*2),[q[0],q[1]-r[1],q[2]],m,o);else b.ball(r,q,m,o);check()},
    wedge:(size,at,m,o)=>{b.wedge(size,place(at),m,o);check()},bar:(a,z,t,m,o)=>{b.bar(a,z,t,m,o);check()},rod:(a,z,r,m,o)=>{b.rod(a,z,r,m,o);check()},
    cone:(r,h,at,m,o={})=>{b.mesh(shapes.lathe([[r,0],[o.top??0,h]],{sides:o.sides??20}),m,{...o,at:place(at)});check()},
    // The ground of a map: size [w,d], h(x,z) in studs. In Roblox it becomes real terrain.
    land:({size=[200,200],h=()=>0,mat='ground',step,at=[0,0],paint}={})=>{
      if(!Array.isArray(size)||!size.every(x=>num(x)&&x>0&&x<=2048))throw Error('land: size [w, d] from 1 to 2048 studs. A person is 5 tall')
      step??=Math.max(1.5,Math.min(4,Math.max(...size)/110))
      const nx=Math.min(256,Math.ceil(size[0]/step)),nz=Math.min(256,Math.ceil(size[1]/step)),sx=size[0]/nx,sz=size[1]/nz,x0=at[0]-size[0]/2,z0=at[1]-size[1]/2,H=new Float64Array((nx+1)*(nz+1)),kinds=[],K=[]
      b.mat(mat)
      for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const x=x0+i*sx,z=z0+j*sz,y=h(x,z);if(!num(y))throw Error('land: h(x,z) must give a number');H[j*(nx+1)+i]=Math.round(y*100)/100;const m=paint?.(x,z,y)??mat;b.mat(m);let k=kinds.indexOf(m);if(k<0)k=kinds.push(m)-1;K.push(k)}
      const held=new Float32Array(H.length)
      // Builders level the ground before they build. A place that was already level stays.
      const level=([cx,cy,cz],[hw,hd],turn,soft)=>{const c=Math.cos(turn),s=Math.sin(turn),far=Math.hypot(hw,hd)+soft;for(let j=Math.max(0,Math.ceil((cz-far-z0)/sz));j<=Math.min(nz,(cz+far-z0)/sz);j++)for(let i=Math.max(0,Math.ceil((cx-far-x0)/sx));i<=Math.min(nx,(cx+far-x0)/sx);i++){const dx=x0+i*sx-cx,dz=z0+j*sz-cz,d=Math.hypot(Math.max(0,Math.abs(dx*c-dz*s)-hw-Math.max(sx,sz)*.75),Math.max(0,Math.abs(dx*s+dz*c)-hd-Math.max(sx,sz)*.75));if(d>=soft)continue;const t=1-d/soft,k=j*(nx+1)+i,w=t*t*(3-2*t)*(1-held[k]);land.H[k]+=(cy-.06-land.H[k])*w;held[k]=Math.max(held[k],t*t*(3-2*t))}}
      // The whole ground near a frame, point by point: fn(distance, angle, height, x, z) gives the new height and material, or nothing.
      const shape=(f,far,fn)=>{const X=f.p[0],Z=f.p[2],R=far*f.s,c=f.r[0]/Math.hypot(f.r[0],f.r[6]),s=-f.r[6]/Math.hypot(f.r[0],f.r[6]);for(let j=Math.max(0,Math.ceil((Z-R-z0)/sz));j<=Math.min(nz,(Z+R-z0)/sz);j++)for(let i=Math.max(0,Math.ceil((X-R-x0)/sx));i<=Math.min(nx,(X+R-x0)/sx);i++){const dx=x0+i*sx-X,dz=z0+j*sz-Z,d=Math.hypot(dx,dz);if(d>R)continue;const u=(dx*c-dz*s)/f.s,w=(dx*s+dz*c)/f.s,k=j*(nx+1)+i,r=fn(d/f.s,Math.atan2(u,w),land.H[k],u,w);if(!r)continue;if(!num(r[0]))throw Error('the ground needs a number');land.H[k]=r[0];if(r[1]){b.mat(r[1]);let q=kinds.indexOf(r[1]);if(q<0)q=kinds.push(r[1])-1;K[k]=q}}}
      land=b.land={nx,nz,sx,sz,x0,z0,H:[...H],kinds,K,level,shape,bare:!paint,at:(x,z)=>{if(x<x0-12||z<z0-12||x>x0+nx*sx+12||z>z0+nz*sz+12)return 0;return soil(land,x,z)}}
    },
    trace:(name,tall=1)=>{if(!trace)throw Error('trace reads the file that `rtkx make photo` wrote');scene.ref=name;scene.tall=tall;return trace(name,tall)},
    print:(...a)=>{const t=a.map(x=>typeof x==='string'?x:JSON.stringify(x)??String(x)).join(' ').slice(0,300);if(lines.length<40&&lines.reduce((n,l)=>n+l.length,t.length)<1500)lines.push(t);else lines.more=(lines.more??0)+1},
    curve:shapes.curve,rad,noise:(x,z,s=1)=>{ // smooth noise, 0 to 1
      const f=(i,j)=>{let h=Math.imul(i,374761393)+Math.imul(j,668265263)+Math.imul(s,69069)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296},i=Math.floor(x),j=Math.floor(z),a=x-i,c=z-j,u=a*a*(3-2*a),w=c*c*(3-2*c)
      return (f(i,j)*(1-u)+f(i+1,j)*u)*(1-w)+(f(i,j+1)*(1-u)+f(i+1,j+1)*u)*w
    }
  }
  for(const s of ['extrude','inflate','lathe','loft','tube','moulding','branch'])api[s]=(a,o={})=>{
    if(s==='branch'){o=a;const {mat:_,at:__,tone:___,soft:____,...e}=a??{};a={seed:Math.floor(rng.next()*1e6),...e,...(coarse&&{levels:Math.min(2,e.levels??3)})}}
    a=a?.pts?(o={holes:a.holes,...o},a.pts):a
    const {mat='wall',at,size,rx,ry,rz,tone,a:alpha,soft,light,paint,corners,...rest0}=o,rest=corners?{...rest0,soft:false}:rest0,m=shapes[s](a,s==='moulding'?{...rest,simple:coarse||phone}:coarse?{...rest,...(s==='inflate'&&{detail:(rest.detail??1)*.42}),...(s==='tube'&&{steps:Math.min(rest.steps??6,3)}),...(s==='loft'&&!rest.shape&&{sides:Math.min(rest.sides??16,8)})}:rest)
    if(size){for(let i=0;i<m.v.length;i++)m.v[i]*=size[i%3];delete m.flat;delete m.solids}
    b.mesh(m,mat,{at:place(at),rx,ry,rz,tone,a:alpha,soft,light,paint});check()
  }
  for(const [name,piece] of Object.entries(kit)){
    if(api[name])continue
    api[name]=e=>{
      e??={};if(typeof e!=='object')throw Error(name+'({'+piece.fields.split(',')[0]+', ...}): options go inside { }')
      const known=options(piece.fields)
      for(const k of Object.keys(e))if(!known.includes(k)&&!['at','turn','scale','tilt','mat','name','trim','glass','low','over','keep','glow','base'].includes(k))throw Error(name+': unknown option "'+k+'". It takes '+piece.fields)
      const label=e.name??name
      group(label,e,()=>{
        // Each piece takes one number of the recipe's chance, whatever it does inside: parts or meshes, the map is the same.
        const own=rng.next,from=b.parts.length,pools=b.pools.length;rng.next=random(Math.floor(own()*4294967296)).next;let r;try{r=piece.fn(b,e)}finally{rng.next=own}
        if(b.pools.length>pools)for(const p of b.parts.slice(from))if(mats[p.m].mat==='Water')p.pool=1
        {const kit=units.length+1+'';for(let i=from;i<b.parts.length;i++)b.parts[i].kit??=kit;units.push({name,label,o:e,i:from,n:b.parts.length,p:[...b.f.p],s:b.f.s,free:inside===1&&Array.isArray(e.at)&&e.at.length===2||spot>0,high:Array.isArray(e.at)&&e.at.length===3,within:inside>1})}
        if(land&&!WILD.has(name)&&!piece.shape&&!piece.air)foot(b.parts.slice(from),b.f.p[1],land.level)
        if(piece.ground&&r){const y=b.f.p[1]+(r.top??0)*b.f.s;if(r.pts)r.pts.forEach(([x,z,h=0])=>floors.push({x:b.f.p[0]+x,z:b.f.p[2]+z,r:r.w/2,y:y+h*b.f.s}));else floors.push({x:b.f.p[0],z:b.f.p[2],r:r.r,size:r.size,turn:e.turn??0,y:r.wet?-Infinity:y})}
      });check()
    }
  }
  const names=Object.keys(api)
  // What the recipe put together by hand is joined here: small gaps close, props leave the houses, hidden pieces go.
  // Only what the recipe must decide becomes a line.
  const tidy=()=>{
    const S={parts:b.parts,forms:b.forms,uses:b.uses,groups:scene.groups,land},lines=[],top=i=>scene.groups[i].split('/')[0],moves=spots?.[b.spots.length],clear=p=>!p.a&&!/Glass|Water|ForceField|Neon/.test(mats[p.m].mat)
    const s=joints.settle(S,units,{ground,wet:(x,z)=>b.pools.some(w=>(!land||land.at(x,z)<w.y+.4)&&over(w,x,z)),moves});b.spots.push(s.moves);lines.push(...s.lines)
    const own=new Map();for(const p of b.parts){const k=land?top(p.g):'';(own.get(k)??own.set(k,[]).get(k)).push(p)}
    let closed=rims?1:0;for(const [k,l] of own){const hand=l.filter(p=>!p.kit);if((b.grid&&look.lockLayout)||!hand.length||land&&!k||hand.every(p=>p.soft)||l.length>2500)continue
      const r=joints.join(S,l,{others:land?b.parts:null});closed+=r.closed.length;for(const t of r.loose.slice(0,3))lines.push((k&&!t.startsWith(k)?k+': ':'')+t)}
    joints.flicker(b.parts,mats,b.uses)
    const gone=joints.hidden(S,b.parts,clear);if(gone.size)b.parts=b.parts.filter(p=>!gone.has(p))
    if(lines.length)scene.check=lines.slice(0,6);if(closed||gone.size)scene.fixed={closed,hidden:gone.size}
  }
  const context=vm.createContext(Object.assign(Object.create(null),api,{console:{log:api.print},Math,JSON}),{codeGeneration:{strings:false,wasm:false}})
  try{new vm.Script(code,{filename:file}).runInContext(context,{timeout:20000})}
  catch(e){
    let why='';try{why=String(e?.message??e).slice(0,400)}catch{why='it threw something that is not an error'}
    const at=new RegExp(file.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+':(\\d+)').exec(String(e?.stack??''))?.[1],text=/^(\w+) is not defined$/.exec(why)
    const near=text&&names.map(n=>[n,distance(n,text[1])]).sort((a,b)=>a[1]-b[1])[0]
    throw Error('Recipe'+(at?' line '+at:'')+': '+why+(near&&near[1]<=Math.min(2,text[1].length/3)?'. Did you mean '+near[0]+'?':''))
  }
  // Sizes and places that Roblox can hold, before anything is measured.
  for(const p of b.parts){
    const who='Recipe: a piece in "'+(scene.groups[p.g]||'no group')+'" ',own=p.size??p.s??p.v;if(own.concat(p.p,p.r).some(x=>!Number.isFinite(x)))throw Error(who+'has a size or place that is not a number')
    const far=Math.max(...p.p.map(Math.abs));if(far>2e4)throw Error(who+'is '+Math.round(far)+' studs away. Keep everything within 20000')
    if(p.size)p.size=p.size.map(x=>Math.max(.01,Math.abs(x)));if(Math.max(...(p.size??p.s??[0]))>2e4)throw Error(who+'is over 20000 studs long')
  }
  tidy()
  if(land&&!coarse&&look.small!==0&&!look.plain)small(b,land,mats,random(rng.next()*1e9),phone?.35:num(look.small)?look.small:1)
  if(!b.parts.length&&!land)throw Error('Recipe: nothing was built')
  if(named)throw Error('group left open')
  const round=x=>Math.round(x*1e4)/1e4
  scene.look=look;scene.mats=Object.fromEntries(Object.keys(seen).map(k=>[k,look.style==='lowpoly'&&!/Neon|Glass|Water|Metal|Ice|Foil/.test(mats[k].mat)?{...mats[k],mat:'SmoothPlastic'}:mats[k]]))
  if(photo)scene.photo={horizon:photo.horizon,fov:photo.fov,eye:photo.eye,aspect:photo.aspect,roll:photo.roll}
  scene.parts=b.parts.map(({kit,...p})=>({...p,...(p.size&&{size:p.size.map(round)}),p:p.p.map(round),r:p.r.map(round),...(p.v&&{v:p.v.map(round)}),...(p.s&&{s:p.s.map(round)}),...(p.tone&&{tone:Math.round(p.tone*1e3)/1e3})}))
  if(land){const {at,level,shape,bare,...l}=land;l.H=l.H.map(y=>Math.round(y*100)/100)
    // Grass does not hold on a steep side: rock shows there.
    if(bare&&/Grass/.test(mats[l.kinds[0]].mat)){let r=l.kinds.indexOf('rock');for(let j=0;j<=l.nz;j++)for(let i=0;i<=l.nx;i++){const k=j*(l.nx+1)+i,a=l.H[k],dx=((l.H[k+(i<l.nx?1:0)]??a)-l.H[k-(i?1:0)])/l.sx/(i&&i<l.nx?2:1),dz=((l.H[k+(j<l.nz?l.nx+1:0)]??a)-l.H[k-(j?l.nx+1:0)])/l.sz/(j&&j<l.nz?2:1);if(l.K[k]===0&&Math.hypot(dx,dz)>1.05){if(r<0){mats.rock??=color('rock',BASE.rock);seen.rock=1;scene.mats.rock=mats.rock;r=l.kinds.push('rock')-1}l.K[k]=r}}}
    scene.land=l}
  // A wide block of water is a lake too.
  for(const p of b.parts)if(!p.pool&&p.size&&mats[p.m].mat==='Water'&&(p.k==='box'||p.k==='cyl')&&Math.abs(p.r[4])>.99&&p.size[0]*p.size[2]>300){p.pool=1;b.pools.push({k:p.k==='box'?'box':'disc',x:p.p[0],y:round(p.p[1]+p.size[1]/2),z:p.p[2],depth:Math.max(4,p.size[1]),turn:Math.atan2(p.r[2],p.r[8]),...(p.k==='box'?{size:[p.size[0],p.size[2]]}:{r:p.size[0]/2})})}
  if(b.pools.length)scene.pools=b.pools
  if(lines.more)lines.push('and '+lines.more+' more lines');scene.lines=lines;scene.forms=b.forms;scene.uses=b.uses;scene.spots=b.spots
  if(!land){const {lo,hi}=bounds(scene.parts);if(Math.max(...hi.map((x,i)=>x-lo[i]))<.03)throw Error('Recipe: what was built is too small to see')}
  return scene
}
// Triangles of a scene, and those of leaves and stones, that can be drawn with more or fewer.
const TRIS={box:12,wedge:8,cyl:96,ball:220}
function weight(scene){let all=0,soft=0;for(const p of scene.parts){const n=p.form?scene.forms[p.form].f.length/3:p.f?p.f.length/3:TRIS[p.k]??12;all+=n;if(/\.\d+$/.test(p.form??'')&&!/\.(220|260)$/.test(p.form))soft+=n}return {all,soft}}
// The recipe, within what the graphics card can take: when it is too heavy, leaves and stones get fewer triangles. Nothing moves.
function build(code,o={}){
  let s=run(code,o);if(o.coarse||o.fine)return s;if(s.look.style==='blocks')return run(code,{...o,coarse:true,spots:s.spots});const limit=o.limit??(o.phone?15e4:s.photo?5e5:3.8e5);let fine=1
  for(let k=0;k<3;k++){const w=weight(s);if(w.all<=limit||w.soft<w.all*.12||fine<=.08)break;fine=Math.max(.06,fine*Math.min(.8,Math.max(.15,(limit-(w.all-w.soft))/w.soft)));s=run(code,{...o,fine,spots:s.spots})}
  return s
}
function distance(a,b){const d=Array.from({length:a.length+1},(_,i)=>[i]);for(let j=0;j<=b.length;j++)d[0][j]=j;for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[a.length][b.length]}
module.exports={run,build,weight,lens,BASE,TIME,ROBLOX,bounds}
