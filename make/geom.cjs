'use strict'
// Parts, frames and seeded randomness. A part is {k,size,p,r,m,...}: k box|cyl|ball|wedge|corner, p its centre, r a 3x3 rotation by rows.
// Y is up. Builders give the bottom of a part, so things stack without halves.
const rad=Math.PI/180
const I=[1,0,0,0,1,0,0,0,1]
const mul=(a,b)=>{const o=Array(9);for(let i=0;i<3;i++)for(let j=0;j<3;j++)o[i*3+j]=a[i*3]*b[j]+a[i*3+1]*b[3+j]+a[i*3+2]*b[6+j];return o}
const app=(r,[x,y,z])=>[r[0]*x+r[1]*y+r[2]*z,r[3]*x+r[4]*y+r[5]*z,r[6]*x+r[7]*y+r[8]*z]
const rx=a=>{const c=Math.cos(a*rad),s=Math.sin(a*rad);return [1,0,0,0,c,-s,0,s,c]}
const ry=a=>{const c=Math.cos(a*rad),s=Math.sin(a*rad);return [c,0,s,0,1,0,-s,0,c]}
const rz=a=>{const c=Math.cos(a*rad),s=Math.sin(a*rad);return [c,-s,0,s,c,0,0,0,1]}
// Same order as CFrame.Angles(rx,ry,rz).
const euler=(x=0,y=0,z=0)=>mul(mul(x?rx(x):I,y?ry(y):I),z?rz(z):I)
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
function random(seed){ // mulberry32: the same recipe always gives the same map
  let s=seed>>>0
  const next=()=>{s=s+0x6D2B79F5>>>0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
  // Through o, so that a piece can be given a chance of its own for a while.
  const o={next,range:(a,b)=>a+(b-a)*o.next(),pick:l=>l[Math.floor(o.next()*l.length)],chance:p=>o.next()<p};return o
}
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0}
// Collects parts inside nested frames.
class Builder{
  constructor(rng,mat){this.parts=[];this.rng=rng;this.mat=mat;this.f={p:[0,0,0],r:I,s:1};this.g=0;this.forms={};this.uses=[];this.use=0;this.pools=[];this.rocks=[];this.alt=0}
  frame(x,y,z,turn,fn,scale=1,tilt){
    const old=this.f,r=mul(old.r,tilt?euler(tilt[0],turn,tilt[1]):turn?ry(turn):I)
    this.f={p:add(old.p,app(old.r,[x*old.s,y*old.s,z*old.s])),r,s:old.s*scale}
    try{fn(this)}finally{this.f=old}
  }
  // The land under a point of this frame, and a level place cut into it: middle, half sizes, turn, soft edge.
  height(x,z){if(!this.land)return 0;const f=this.f,q=add(f.p,app(f.r,[x*f.s,0,z*f.s]));return (this.land.at(q[0],q[2])-f.p[1])/f.s}
  // Rocks that lie on the ground, seen from this frame.
  rock(x,z,r){const f=this.f,q=add(f.p,app(f.r,[x*f.s,0,z*f.s]));this.rocks.push([q[0],q[2],r*f.s])}
  stones(){const f=this.f;return this.rocks.map(([x,z,r])=>{const d=[x-f.p[0],z-f.p[2]];return {x:(f.r[0]*d[0]+f.r[6]*d[1])/f.s,z:(f.r[2]*d[0]+f.r[8]*d[1])/f.s,r:r/f.s}})}
  level([x,y,z],[w,d],turn=0,soft=7){if(!this.land)return;const f=this.f,q=add(f.p,app(f.r,[x*f.s,y*f.s,z*f.s]));this.land.level(q,[w*f.s,d*f.s],turn+Math.atan2(f.r[2],f.r[8]),soft)}
  // Water that Roblox makes as real water: its outline seen from above, the height of the surface and the depth.
  pool(o,y,depth){const f=this.f,q=add(f.p,app(f.r,[0,y*f.s,0])),R=v=>Math.round(v*100)/100;this.pools.push({k:o.k,x:R(q[0]),y:R(q[1]),z:R(q[2]),depth:R(depth*f.s),turn:Math.atan2(f.r[2],f.r[8]),...(o.r&&{r:R(o.r*f.s)}),...(o.size&&{size:o.size.map(v=>R(v*f.s))}),...(o.pts&&{pts:o.pts.map(([x,z])=>{const p=add(f.p,app(f.r,[x*f.s,0,z*f.s]));return [R(p[0]),R(p[2])]}),w:R(o.w*f.s)})})}
  // A bed under the water, a beach beside it. out(d, a, x, z): studs from the shore, below 0 is water.
  shore(f,y,reach,out,depth,mat,given){const Y=y*f.s+f.p[1];this.land.shape(f,reach,(d,a,h,x,z)=>{const o=out(d,a,x,z)*f.s,D=depth*f.s;if(o<0){const t=Math.min(1,-o/(D*2.1));return [Math.min(h,Y-.3-D*t*(2-t)),mat]}if(o<D*2.4){const t=o/(D*2.4),q=t*t*(3-2*t),w=Y+.12+t*1.6;return [given&&h>w?h:h*q+w*(1-q),t<.42&&(!given||h<w+2)?mat:0]}})}
  // x,z centre, y bottom before rotation. o: {rx,ry,rz (degrees, about the centre), a transparency, soft no collision, tone, light}
  part(k,[w,h,d],[x,y,z],m,o={}){
    const f=this.f,s=f.s,turn=o.rx||o.ry||o.rz
    const p={k,g:this.g,size:[w*s,h*s,d*s],p:add(f.p,app(f.r,[x*s,(y+h/2)*s,z*s])),r:turn?mul(f.r,euler(o.rx,o.ry,o.rz)):f.r,m:this.mat(m)}
    const vary=o.tone??this.vary?.(p.m)
    if(vary)p.tone=(this.rng.next()-.5)*2*vary
    if(o.a)p.a=o.a
    if(o.soft)p.soft=1
    if(o.light)p.light=o.light
    if(this.use)p.u=this.use
    if(this.alt)p.alt=1
    this.parts.push(p)
    return p
  }
  box(size,at,m,o){return this.part('box',size,at,m,o)}
  cyl(r,h,at,m,o){return this.part('cyl',[r*2,h,r*2],at,m,o)}
  ball(r,at,m,o){return this.part('ball',[r*2,r*2,r*2],[at[0],at[1]-r,at[2]],m,o)} // a ball gives its centre
  wedge(size,at,m,o){return this.part('wedge',size,at,m,o)}
  // A free shape from shapes.cjs. at is where its own origin goes.
  mesh({v,f,smooth,flat,solids},m,{at=[0,0,0],...o}={}){
    const F=this.f,s=F.s,r=o.rx||o.ry||o.rz?euler(o.rx,o.ry,o.rz):I,V=Array(v.length)
    for(let i=0;i<v.length;i+=3){const q=add(app(r,[v[i],v[i+1],v[i+2]]),at);V[i]=q[0]*s;V[i+1]=q[1]*s;V[i+2]=q[2]*s}
    const p={k:'mesh',g:this.g,v:V,f,p:[...F.p],r:F.r,m:this.mat(m)}
    if(smooth)p.smooth=smooth
    const put=q=>add(app(r,q),at).map(x=>x*s)
    if(flat)p.flat={a:flat.p.map(([x,y])=>put([x,y,-flat.depth/2])),n:app(r,[0,0,flat.depth]).map(x=>x*s),t:flat.t}
    if(solids)p.solids=solids.map(q=>({k:q.k,r:q.r*s,a:put(q.a),...(q.normal&&{normal:app(r,q.normal),depth:q.depth*s}),...(q.b&&{b:put(q.b)})}))
    if(o.paint)p.paint=o.paint
    const vary=o.tone??0
    if(vary)p.tone=(this.rng.next()-.5)*2*vary
    if(o.a)p.a=o.a
    if(o.soft)p.soft=1
    if(o.light)p.light=o.light
    if(this.use)p.u=this.use
    if(this.alt)p.alt=1
    this.parts.push(p)
    return p
  }
  // A shape of nature.cjs, shared by all its copies. size stretches its box, at is where its origin goes.
  copy([form,shape],size,[x,y,z],m,o={}){
    const f=this.f,s=f.s,S=size.map(v=>v*s),p={k:'mesh',form,s:S,g:this.g,p:add(f.p,app(f.r,[x*s,y*s,z*s])),r:o.rx||o.ry||o.rz?mul(f.r,euler(o.rx,o.ry,o.rz)):f.r,m:this.mat(o.glow?m+'*':m),box:[shape.lo.map((v,i)=>v*S[i]),shape.hi.map((v,i)=>v*S[i])]}
    this.forms[form]=shape
    const vary=o.tone??0
    if(vary)p.tone=(this.rng.next()-.5)*2*vary
    if(o.shift)p.tone=(p.tone??0)+o.shift
    if(o.a)p.a=o.a
    if(o.soft)p.soft=1
    if(this.use)p.u=this.use
    if(this.alt)p.alt=1
    this.parts.push(p)
    return p
  }
  // The same thing in many places (a window, a lamp, one side of a tower). The first one is the model, the others are its copies.
  same(key,fn){
    if(this.use)return fn(this)
    const f=this.f,keep=this.rng.next;this.use=this.uses.push({key,p:f.p,r:f.r,s:f.s});this.rng.next=random(hash(key)).next
    try{fn(this)}finally{this.use=0;this.rng.next=keep}
  }
  // A bar of thickness t (or [w,h]) from a to b.
  bar(a,b,t,m,o={}){
    const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],len=Math.hypot(...d),[w,h]=Array.isArray(t)?t:[t,t]
    const yaw=Math.atan2(d[0],d[2])/rad,pitch=-Math.asin(d[1]/(len||1))/rad
    const c=[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2]
    const f=this.f,p=this.part('box',[w,h,len],[c[0],c[1]-h/2,c[2]],m,o)
    p.r=mul(f.r,mul(ry(yaw),rx(pitch)))
    return p
  }
  rod(a,b,r,m,o={}){ // round bar: a cylinder along the direction
    const p=this.bar(a,b,r*2,m,o)
    p.k='cyl';p.size=[p.size[0],p.size[2],p.size[1]];p.r=mul(p.r,rx(90))
    return p
  }
}
// Corners of a part in the world, for bounds and drawing.
const corners=p=>{if(p.box){const o=[];for(const x of [0,1])for(const y of [0,1])for(const z of [0,1])o.push(add(p.p,app(p.r,[p.box[x][0],p.box[y][1],p.box[z][2]])));return o}const [w,h,d]=p.size.map(x=>x/2),out=[];for(const x of [-w,w])for(const y of [-h,h])for(const z of [-d,d])out.push(add(p.p,app(p.r,[x,y,z])));return out}
function bounds(parts){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
  for(const p of parts){
    if(p.box){const [a,b]=p.box;for(let i=0;i<3;i++){let l=p.p[i],h=p.p[i];for(let j=0;j<3;j++){const x=p.r[i*3+j]*a[j],y=p.r[i*3+j]*b[j];l+=Math.min(x,y);h+=Math.max(x,y)}lo[i]=Math.min(lo[i],l);hi[i]=Math.max(hi[i],h)}continue}
    if(p.k==='mesh'){for(let i=0;i<p.v.length;i+=3){const q=add(p.p,app(p.r,[p.v[i],p.v[i+1],p.v[i+2]]));for(let j=0;j<3;j++){if(q[j]<lo[j])lo[j]=q[j];if(q[j]>hi[j])hi[j]=q[j]}};continue}
    // Half extents of a rotated box, without its eight corners.
    for(let i=0;i<3;i++){const e=(Math.abs(p.r[i*3])*p.size[0]+Math.abs(p.r[i*3+1])*p.size[1]+Math.abs(p.r[i*3+2])*p.size[2])/2;lo[i]=Math.min(lo[i],p.p[i]-e);hi[i]=Math.max(hi[i],p.p[i]+e)}
  }
  return {lo,hi}
}
// Is this place over that water?
function over(w,x,z){
  if(w.k==='line'){for(let i=0;i<w.pts.length-1;i++){const [ax,az]=w.pts[i],dx=w.pts[i+1][0]-ax,dz=w.pts[i+1][1]-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));if(Math.hypot(x-ax-dx*t,z-az-dz*t)<w.w/2)return true}return false}
  const dx=x-w.x,dz=z-w.z;if(w.k==='disc')return Math.hypot(dx,dz)<w.r
  const c=Math.cos(w.turn),s=Math.sin(w.turn);return Math.abs(dx*c-dz*s)<w.size[0]/2&&Math.abs(dx*s+dz*c)<w.size[1]/2
}
// Is there something built on this point? Wide and thin pieces are the ground itself.
function taken(parts,clear){
  const cell=12,grid=new Map()
  for(const p of parts){
    const b=bounds([p]),w=b.hi[0]-b.lo[0],d=b.hi[2]-b.lo[2];if(w>40&&d>40&&b.hi[1]-b.lo[1]<2)continue
    const q={p,b,flat:p.size&&Math.abs(p.r[4])>.98}
    for(let i=Math.floor((b.lo[0]-clear)/cell);i<=Math.floor((b.hi[0]+clear)/cell);i++)for(let j=Math.floor((b.lo[2]-clear)/cell);j<=Math.floor((b.hi[2]+clear)/cell);j++){const k=i+','+j;(grid.get(k)??grid.set(k,[]).get(k)).push(q)}
  }
  return (x,z)=>(grid.get(Math.floor(x/cell)+','+Math.floor(z/cell))??[]).some(({p,b,flat})=>{
    if(x<b.lo[0]-clear||x>b.hi[0]+clear||z<b.lo[2]-clear||z>b.hi[2]+clear)return false
    if(!flat)return true
    const dx=x-p.p[0],dz=z-p.p[2];return Math.abs(p.r[0]*dx+p.r[6]*dz)<p.size[0]/2+clear&&Math.abs(p.r[2]*dx+p.r[8]*dz)<p.size[2]/2+clear
  })
}
// Height of the ground between its points, on a soft curve through them. The drawing has a point between every two; so does this.
const mid=(a,b,c,d)=>{const m=(b+c)*.5625-(a+d)*.0625,lo=Math.min(b,c),hi=Math.max(b,c),k=(hi-lo)*.3;return Math.max(lo-k,Math.min(hi+k,m))}
function soil(l,x,z){
  const {nx,nz,H}=l,W=nx+1,q=(i,j)=>H[Math.max(0,Math.min(nz,j))*W+Math.max(0,Math.min(nx,i))],row=(I,j)=>I%2?mid(q((I>>1)-1,j),q(I>>1,j),q((I>>1)+1,j),q((I>>1)+2,j)):q(I>>1,j),h=(I,J)=>J%2?mid(row(I,(J>>1)-1),row(I,J>>1),row(I,(J>>1)+1),row(I,(J>>1)+2)):row(I,J>>1)
  const u=Math.max(0,Math.min(nx*2-1e-6,(x-l.x0)/l.sx*2)),w=Math.max(0,Math.min(nz*2-1e-6,(z-l.z0)/l.sz*2)),i=Math.floor(u),j=Math.floor(w),a=u-i,c=w-j
  return (h(i,j)*(1-a)+h(i+1,j)*a)*(1-c)+(h(i,j+1)*(1-a)+h(i+1,j+1)*a)*c
}
module.exports={mid,soil,over,taken,Builder,random,hash,mul,app,add,euler,ry,rx,rz,I,corners,bounds,rad}

