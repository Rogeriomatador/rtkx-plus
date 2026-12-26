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
  return {next,range:(a,b)=>a+(b-a)*next(),pick:l=>l[Math.floor(next()*l.length)],chance:p=>next()<p}
}
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0}
// Collects parts inside nested frames.
class Builder{
  constructor(rng,mat){this.parts=[];this.rng=rng;this.mat=mat;this.f={p:[0,0,0],r:I,s:1}}
  frame(x,y,z,turn,fn,scale=1,tilt){
    const old=this.f,r=mul(old.r,tilt?euler(tilt[0],turn,tilt[1]):turn?ry(turn):I)
    this.f={p:add(old.p,app(old.r,[x*old.s,y*old.s,z*old.s])),r,s:old.s*scale}
    try{fn(this)}finally{this.f=old}
  }
  // x,z centre, y bottom before rotation. o: {rx,ry,rz (degrees, about the centre), a transparency, soft no collision, tone, light}
  part(k,[w,h,d],[x,y,z],m,o={}){
    const f=this.f,s=f.s,turn=o.rx||o.ry||o.rz
    const p={k,size:[w*s,h*s,d*s],p:add(f.p,app(f.r,[x*s,(y+h/2)*s,z*s])),r:turn?mul(f.r,euler(o.rx,o.ry,o.rz)):f.r,m:this.mat(m)}
    if(o.tone!==0&&p.m.vary)p.tone=(this.rng.next()-.5)*2*(o.tone??p.m.vary)
    if(o.a)p.a=o.a
    if(o.soft)p.soft=1
    if(o.light)p.light=o.light
    this.parts.push(p)
    return p
  }
  box(size,at,m,o){return this.part('box',size,at,m,o)}
  cyl(r,h,at,m,o){return this.part('cyl',[r*2,h,r*2],at,m,o)}
  ball(r,at,m,o){return this.part('ball',[r*2,r*2,r*2],[at[0],at[1]-r,at[2]],m,o)} // a ball gives its centre
  wedge(size,at,m,o){return this.part('wedge',size,at,m,o)}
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
const corners=p=>{const [w,h,d]=p.size.map(x=>x/2),out=[];for(const x of [-w,w])for(const y of [-h,h])for(const z of [-d,d])out.push(add(p.p,app(p.r,[x,y,z])));return out}
function bounds(parts){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
  for(const p of parts){
    // Half extents of a rotated box, without its eight corners.
    for(let i=0;i<3;i++){const e=(Math.abs(p.r[i*3])*p.size[0]+Math.abs(p.r[i*3+1])*p.size[1]+Math.abs(p.r[i*3+2])*p.size[2])/2;lo[i]=Math.min(lo[i],p.p[i]-e);hi[i]=Math.max(hi[i],p.p[i]+e)}
  }
  return {lo,hi}
}
module.exports={Builder,random,hash,mul,app,add,euler,ry,rx,rz,I,corners,bounds,rad}
