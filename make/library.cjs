'use strict'
// Splits a scene in two: models that repeat (made once, then copied) and plain parts. A copy costs the graphics card almost
// nothing, so forty trees or two hundred windows weigh as much as their few models.
const {createHash}=require('node:crypto'),{I,app}=require('./geom.cjs'),{triangles,hex}=require('./render.cjs')
const LIMIT=20000,back=(r,[x,y,z])=>[r[0]*x+r[3]*y+r[6]*z,r[1]*x+r[4]*y+r[7]*z,r[2]*x+r[5]*y+r[8]*z],turn=(a,b)=>{const o=Array(9);for(let i=0;i<3;i++)for(let j=0;j<3;j++)o[i*3+j]=a[i]*b[j]+a[3+i]*b[3+j]+a[6+i]*b[6+j];return o}
// Triangles as points that are shared. ratio: how much each face is lighter or darker than its material.
function weld(T,base,k0=0,k1=T.id.length){
  const v=[],n=[],f=[],c=[],seen=new Map(),lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(let t=k0;t<k1;t++){for(let j=0;j<3;j++){const o=t*9+j*3,p=[T.V[o],T.V[o+1],T.V[o+2]],q=[T.N[o],T.N[o+1],T.N[o+2]],k=p.map(x=>Math.round(x*2e3)).join()+'|'+q.map(x=>Math.round(x*50)).join();let i=seen.get(k);if(i===undefined){i=v.length/3;seen.set(k,i);v.push(...p);n.push(...q);for(let a=0;a<3;a++){lo[a]=Math.min(lo[a],p[a]);hi[a]=Math.max(hi[a],p[a])}}f.push(i)}for(let a=0;a<3;a++)c.push(T.C[t*3+a]/(base[a]||1e-3))}
  return {v,n,f,c,lo,hi}
}
function library(scene){
  const items=new Map(),places=[],rest=[],uses=new Map(),name=k=>'rtkx_'+createHash('sha256').update(k).digest('hex').slice(0,10)
  const item=(key,make)=>{const k=name(key);if(!items.has(k))items.set(k,{name:k,...make()});return k}
  const flat=(parts,m)=>weld(triangles({parts,mats:{[m]:scene.mats[m]}}),hex(scene.mats[m].hex))
  const put=p=>{
    const own={p:p.p,r:p.r,m:p.m,tone:p.tone,g:p.g,soft:p.soft,a:p.a}
    if(p.form){const F=scene.forms[p.form];places.push({...own,s:p.s,item:item(p.form,()=>({v:F.v,n:F.n,f:F.f,c:F.c.flatMap(x=>[1+x*2.1,1+x*2.1,1+x*2.1]),lo:F.lo,hi:F.hi,m:p.m}))})}
    else if(p.k==='mesh'&&scene.mats[p.m].mat!=='Water')places.push({...own,s:[1,1,1],solid:1,item:item('free'+p.m+JSON.stringify([p.v,p.f,p.smooth,p.paint]),()=>({...flat([{...p,p:[0,0,0],r:I,tone:0,g:0}],p.m),m:p.m}))})
    // A small solid of a piece that goes as a model goes as a copy of a plain unit shape.
    else if((p.alt||p.u)&&p.size&&!p.light&&scene.mats[p.m].mat!=='Water')places.push({...own,s:p.size,solid:1,item:item('unit '+p.k,()=>({...flat([{k:p.k,size:[1,1,1],p:[0,0,0],r:I,m:p.m,g:0}],p.m),m:p.m}))})
    else rest.push(p)
  }
  // Keep materials, groups and collision flags separate. Batch only opt-in static
  // contours, in spatial chunks, without splitting individual meshes at the limit.
  const chunks=new Map()
  scene.parts.forEach((p,i)=>{
    if(scene.look?.batch&&p.k==='mesh'&&!p.form&&!p.u&&!p.a&&!p.light&&!p.paint&&p.f.length<30000&&!/Water|Glass/.test(scene.mats[p.m].mat)){
      const center=[0,0,0]
      for(let j=0;j<p.v.length;j++)center[j%3]+=p.v[j]*3/p.v.length
      const cell=app(p.r,center).map((x,j)=>Math.round((x+p.p[j])/48))
      const key=JSON.stringify([p.g,p.m,!!p.soft,cell])
      if(!chunks.has(key))chunks.set(key,[])
      chunks.get(key).push(p)
      return
    }
    if(p.u&&!p.light&&scene.mats[p.m].mat!=='Water')(uses.get(p.u)??uses.set(p.u,[]).get(p.u)).push(i);else put(p)})
  for(const list of chunks.values()){
    for(let start=0;start<list.length;){
      let end=start,n=0
      while(end<list.length&&n+list[end].f.length<=30000)n+=list[end++].f.length
      const p=list[start],parts=list.slice(start,end)
      start=end
      if(parts.length===1){put(p);continue}
      const m=p.m,data=flat(parts,m)
      const key='batch '+m+JSON.stringify([data.v,data.f,data.n,data.c])
      places.push({p:[0,0,0],r:I,s:[1,1,1],m,g:p.g,soft:p.soft,solid:1,item:item(key,()=>({...data,m}))})
    }
  }
  // Pieces used many times: every material of the piece becomes one model.
  const kinds=new Map();for(const [u,l] of uses){const k=scene.uses[u-1].key;(kinds.get(k)??kinds.set(k,[]).get(k)).push([u,l])}
  for(const [key,list] of kinds){
    const [u0,l0]=list[0],by=new Map(),o=scene.uses[u0-1];for(const i of l0){const p=scene.parts[i],k=p.m+'|'+(p.a??0)+'|'+(p.soft??0);(by.get(k)??by.set(k,[]).get(k)).push(p)}
    if(by.size>=l0.length-1){for(const [,l] of list)for(const i of l)put(scene.parts[i]);continue}
    const local=p=>{const d=back(o.r,p.p.map((x,a)=>x-o.p[a])).map(x=>x/o.s),q={...p,p:d,r:turn(o.r,p.r)};if(p.size)q.size=p.size.map(x=>x/o.s);if(p.v)q.v=p.v.map(x=>x/o.s);if(p.s)q.s=p.s.map(x=>x/o.s);return q}
    for(const [k,parts] of by){
      const T=triangles({parts:parts.map(local),mats:{[parts[0].m]:scene.mats[parts[0].m]},forms:scene.forms}),b=hex(scene.mats[parts[0].m].hex)
      for(let a=0,part=0;a<T.id.length;a+=LIMIT,part++){const id=item(key+'|'+k+'|'+part,()=>({...weld(T,b,a,Math.min(T.id.length,a+LIMIT)),m:parts[0].m}));for(const [u] of list){const w=scene.uses[u-1];places.push({item:id,p:w.p,r:w.r,s:[w.s,w.s,w.s],m:parts[0].m,g:scene.parts[list.find(x=>x[0]===u)[1][0]].g,soft:parts[0].soft,a:parts[0].a,solid:1})}}
    }
  }
  return {items:[...items.values()],places,rest}
}
const TRIS={box:12,wedge:8,cyl:96,ball:220}
// What the scene weighs in the game. Groups of draws are an estimate: equal models with an equal material go in one.
function cost(scene,L=library(scene)){
  const by=new Map(L.items.map(i=>[i.name,i.f.length/3])),draw=new Set();let tris=0,seen=0;for(const p of L.places){tris+=by.get(p.item);draw.add(p.item+p.m+(p.a??0))}for(const p of L.rest){tris+=TRIS[p.k]??(p.f?.length??0)/3;draw.add(p.k+p.m+(p.a??0));seen++}
  return {pieces:L.places.length+seen,parts:seen,copies:L.places.length,models:L.items.length,triangles:tris,draws:draw.size}
}
// Blocks that sit whole inside another solid block are never seen.
function bury(parts,mats){
  const cell=16,grid=new Map(),out=[],open=m=>/Glass|Ice|ForceField|Neon|Water/.test(mats[m].mat);let n=0
  parts.forEach((p,i)=>{if(p.k!=='box'||p.a||open(p.m)||Math.min(...p.size)<1.2)return;const r=Math.hypot(...p.size)/2;if(r>90)return;for(let x=Math.floor((p.p[0]-r)/cell);x<=(p.p[0]+r)/cell;x++)for(let z=Math.floor((p.p[2]-r)/cell);z<=(p.p[2]+r)/cell;z++){const k=x+','+z;(grid.get(k)??grid.set(k,[]).get(k)).push(i)}})
  parts.forEach((p,i)=>{
    const l=p.light||!p.size?null:grid.get(Math.floor(p.p[0]/cell)+','+Math.floor(p.p[2]/cell));if(!l){out.push(p);return}
    const h=p.size.map(x=>x/2),V=Math.max(...p.size);const hid=l.some(j=>{if(j===i)return false;const q=parts[j];if(Math.max(...q.size)<V)return false;const H=q.size.map(x=>x/2-.02);for(let c=0;c<8;c++){const w=app(p.r,[c&1?h[0]:-h[0],c&2?h[1]:-h[1],c&4?h[2]:-h[2]]),d=back(q.r,[p.p[0]+w[0]-q.p[0],p.p[1]+w[1]-q.p[1],p.p[2]+w[2]-q.p[2]]);if(Math.abs(d[0])>H[0]||Math.abs(d[1])>H[1]||Math.abs(d[2])>H[2])return false}return true})
    if(hid)n++;else out.push(p)
  })
  return {parts:out,hidden:n}
}
// A model as bytes: points in its own box, directions, faces and how light each face is. Small enough for a page or a script.
function pack(x){
  const n=x.v.length/3,f=x.f.length/3,b=Buffer.alloc(8+n*9+f*7),c=x.lo.map((a,i)=>(a+x.hi[i])/2),h=x.lo.map((a,i)=>Math.max(1e-4,(x.hi[i]-a)/2)),wide=x.c.length===f*3;b.writeUInt32LE(n,0);b.writeUInt32LE(f,4);let o=8
  for(let i=0;i<n;i++){for(let j=0;j<3;j++)b.writeInt16LE(Math.round((x.v[i*3+j]-c[j])/h[j]*32767),o+j*2);for(let j=0;j<3;j++)b.writeInt8(Math.max(-127,Math.min(127,Math.round(x.n[i*3+j]*127))),o+6+j);o+=9}
  for(let i=0;i<f;i++){for(let j=0;j<3;j++)b.writeUInt16LE(x.f[i*3+j],o+j*2);b[o+6]=Math.max(0,Math.min(255,Math.round((wide?x.c[i*3]*.3+x.c[i*3+1]*.59+x.c[i*3+2]*.11:1+x.c[i]*2.1)*128)));o+=7}
  return {c,h,data:Buffer.concat([b,Buffer.alloc((3-b.length%3)%3)]).toString('base64')}
}
module.exports={library,cost,bury,weld,pack}
