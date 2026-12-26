'use strict'
// Stone that shines: crystals, cut gems, burnt rock with light in its cracks. And the way things split: one walk that leaves
// branches makes veins on a rock, cracks on the ground, roots, coral, antlers and lightning.
const TAU=Math.PI*2,unit=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],mad=(a,b,k)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
// A flat face with corners that nobody shares, so the edge stays sharp.
const face=(s,P,tone)=>{const n=unit(cross([P[1][0]-P[0][0],P[1][1]-P[0][1],P[1][2]-P[0][2]],[P.at(-1)[0]-P[0][0],P.at(-1)[1]-P[0][1],P.at(-1)[2]-P[0][2]])),i=P.map(p=>s.dot(p,n));for(let k=1;k<P.length-1;k++){s.f.push(i[0],i[k],i[k+1]);s.c.push(tone)}}
// One crystal: six uneven sides with worn edges that catch the light, and a point cut by facets of different heights.
function crystal(s,base,dir,r,h,g,shade=0){
  const D=unit(dir),X=unit(cross(D,Math.abs(D[1])>.9?[1,0,0]:[0,1,0])),Y=cross(X,D),turn=g.range(0,TAU),A=[],at=(a,q,y)=>mad(mad(mad(base,D,y),X,Math.cos(a)*q),Y,Math.sin(a)*q)
  for(let i=0;i<6;i++){const a=turn+(i+g.range(-.2,.2))/6*TAU,q=r*g.range(.84,1.1);A.push([a-.085,q,i],[a+.085,q,i])}
  const up=Array.from({length:6},()=>h*g.range(.66,.84)),tip=mad(mad(mad(base,D,h),X,r*g.range(-.28,.28)),Y,r*g.range(-.28,.28)),n=A.length,lit=Array.from({length:6},(_,i)=>(i%2?.2:-.2)+g.range(-.1,.1)),low=.78,L=[-.04,.28,.6]
  for(let i=0;i<n;i++){
    const [a,q,k]=A[i],[b,w,m]=A[(i+1)%n],edge=k===m,side=edge?.2:lit[k],P=(u,v)=>{const y0=up[k],y1=up[m];return [at(a,q*(low+(1-low)*Math.min(1,u*1.6)),y0*u),at(b,w*(low+(1-low)*Math.min(1,v*1.6)),y1*v)]}
    for(let j=0;j<3;j++){const u=L[j],v=j<2?L[j+1]:1,[p0,p1]=P(u,u),[p2,p3]=P(v,v);face(s,[p1,p0,p2,p3],shade+side+(j-1.35)*.2+(edge?0:g.range(-.03,.03)))}
    face(s,[P(1,1)[1],P(1,1)[0],tip],shade+(edge?.28:lit[k]*.9+.13))
  }
}
// A family that grows from one place: a tall one, others that lean away from it, and small ones at the foot.
function cluster(s,g,q){
  crystal(s,[0,-.05,0],[g.range(-.08,.08),1,g.range(-.08,.08)],.15,1.05,g,.02)
  const n=q>500?6:4;for(let i=0;i<n;i++){const a=(i+g.range(-.25,.25))/n*TAU,l=g.range(.3,.75),d=[Math.sin(a)*l,1,Math.cos(a)*l];crystal(s,[Math.sin(a)*.13,-.05,Math.cos(a)*.13],d,g.range(.07,.12),g.range(.45,.82),g,-.03)}
  const k=q>500?13:6;for(let i=0;i<k;i++){const a=i*2.39996+g.range(-.3,.3),R=g.range(.2,.46),l=g.range(.35,1.1);crystal(s,[Math.sin(a)*R,-.03,Math.cos(a)*R],[Math.sin(a)*l,1,Math.cos(a)*l],g.range(.022,.05),g.range(.12,.32),g,-.08)}
}
// A cut stone. Flat top (table), crown, girdle and a point below, each row turned by half a side. Radius 1, y 0 is the girdle.
function gem(s,g,sides,{table=.56,crown=.36,deep=.86,long=1,point=0}={}){
  const R=(a,r)=>{let x=Math.sin(a)*r,z=Math.cos(a)*r;if(point){const t=Math.max(0,z);x*=1-t*.42;z*=1+t*.38}return [x,0,z*long]},ring=(r,y,half)=>Array.from({length:sides},(_,i)=>{const p=R((i+(half?.5:0))/sides*TAU,r);p[1]=y;return p})
  const T=ring(table,crown,0),C=ring((1+table)/2*1.01,crown*.55,1),G=ring(1,.035,0),H=ring(1,-.035,0),P=ring(.56,-deep*.46,1),low=[0,-deep,0],t=()=>g.range(-.17,.2)
  face(s,[...T],.16);for(let i=0;i<sides;i++){const j=(i+1)%sides,h=(i+sides-1)%sides;face(s,[T[j],T[i],C[i]],t());face(s,[T[i],C[h],G[i]],t());face(s,[T[i],G[i],C[i]],t());face(s,[C[i],G[i],G[j]],t());face(s,[G[j],G[i],H[i],H[j]],.3);face(s,[H[j],H[i],P[i]],t()-.05);face(s,[P[i],H[i],P[h]],t()-.05);face(s,[P[i],P[h],low],t()-.1)}
}
// Lines that walk, turn and split. next(point, heading, step) moves over any surface. Gives [[point, width]..] lists.
function split(g,start,{steps=14,step=.1,width=.05,bend=.5,odds=.24,thin=.93,levels=3},next){
  const out=[],go=(p,a,w,n,level)=>{const line=[[p,w]];for(let i=0;i<n;i++){a+=g.range(-bend,bend);const q=next(p,a,step*g.range(.7,1.3));if(!q)break;p=q.p;a=q.a??a;w*=thin;line.push([p,w]);if(level&&i>0&&g.next()<odds)go(p,a+(g.next()<.5?-1:1)*g.range(.55,1.15),w*.72,Math.ceil((n-i)*g.range(.45,.8)),level-1)}line.at(-1)[1]=w*.12;if(line.length>1)out.push(line)}
  for(const [p,a] of start)go(p,a,width,steps,levels);return out
}
// The same line, drawn by hand: soft turns, small shakes, a width that breathes and an end like a hair.
function draw(g,line,k=4,shake=.1){
  const n=line.length,P=i=>line[Math.max(0,Math.min(n-1,i))][0],out=[],all=(n-1)*k,wave=g.range(0,9);if(n<3)return line
  for(let i=0;i<n-1;i++){const [a,b,c,d]=[P(i-1),P(i),P(i+1),P(i+2)],l=Math.hypot(...c.map((x,j)=>x-b[j]))
    for(let j=0;j<k;j++){const t=j/k,t2=t*t,t3=t2*t,at=i*k+j,p=b.map((x,q)=>.5*(2*x+(c[q]-a[q])*t+(2*a[q]-5*x+4*c[q]-d[q])*t2+(3*x-a[q]-3*c[q]+d[q])*t3)+(j?g.range(-1,1)*l*shake/2:0)),w=line[i][1]+(line[i+1][1]-line[i][1])*t;out.push([p,Math.max(.02*line[0][1],w*(1+.28*Math.sin(at*.9+wave)+g.range(-.12,.12))*Math.min(1,((all-at)/all*2.6)**.8))])}}
  out.push([P(n-1),.02*line[0][1]]);return out
}
// Burnt rock with bowls, and light in its cracks. body, vein and heat of one variant fit each other.
const kept=new Map()
function meteor(g,seed,ball,ripple){
  if(kept.has(seed))return kept.get(seed)
  const planes=Array.from({length:12},(_,i)=>{const y=1-2*(i+.5)/12,w=Math.sqrt(1-y*y),a=i*2.39996+g.range(-.6,.6);return [unit([Math.cos(a)*w,y,Math.sin(a)*w]),g.range(.74,.98)]}),pits=Array.from({length:44},(_,i)=>{const y=1-2*(i+.5)/44,w=Math.sqrt(1-y*y),a=i*2.39996+g.range(-.5,.5);return [unit([Math.cos(a)*w,y+g.range(-.1,.1),Math.sin(a)*w]),i%4?g.range(.07,.17):g.range(.2,.36)]}),off=g.range(0,30)
  const R=d=>{let r=1.04;for(const [n,k] of planes){const c=dot(n,d);if(c>.05){const e=k/c,h=Math.max(0,.16-Math.abs(e-r))/.16;r=Math.min(r,e)-h*h*.03}}for(const [c,a] of pits){const t=Math.acos(Math.max(-1,Math.min(1,dot(c,d))))/a;if(t<1.35)r+=t<1?-a*.3*(1-t*t)+.025*t**6:.025*(1.35-t)/.35}return r*(1+(ripple([d[0]+off,d[1],d[2]],3.4)-.5)*.13+(ripple([d[0],d[1]+off,d[2]],9)-.5)*.07)}
  const walk=(d,a,l)=>{const X=unit(cross(d,Math.abs(d[1])>.9?[1,0,0]:[0,1,0])),Y=cross(X,d),t=[0,1,2].map(i=>X[i]*Math.cos(a)+Y[i]*Math.sin(a)),e=unit(mad(d,t,l)),b=mad(t,e,-dot(t,e)),X2=unit(cross(e,Math.abs(e[1])>.9?[1,0,0]:[0,1,0])),Y2=cross(X2,e);return {p:e,a:Math.atan2(dot(b,Y2),dot(b,X2))}}
  const lines=split(g,Array.from({length:5},(_,i)=>{const y=.8-1.7*(i+.5)/5,w=Math.sqrt(1-y*y),a=i*2.39996,h=g.range(0,TAU),p=unit([Math.cos(a)*w,y,Math.sin(a)*w]);return [0,2.1,4.2].map(x=>[p,h+x+g.range(-.3,.3)])}).flat(),{steps:9,step:.12,width:.024,bend:.42,odds:.4,levels:3},walk).map(l=>draw(g,l,3).map(([p,w])=>[unit(p),w]))
  const spots=lines.flat(),near=d=>{let m=9;for(const [p,w] of spots){const x=1-dot(p,d);if(x<.05){const q=Math.sqrt(2*x)/(w+.03);if(q<m)m=q}}return m}
  const o={R,lines,near};kept.set(seed,o);return o
}
// A strip that follows a line over a surface. up(p) is the way out, lift how far over the surface.
function strip(s,line,{at,up,tone=.1,edge}){
  const P=line.map(([p,w],i)=>{const a=at(line[Math.max(0,i-1)][0]),b=at(line[Math.min(line.length-1,i+1)][0]),c=at(p),n=up(p),d=unit([b[0]-a[0],b[1]-a[1],b[2]-a[2]]),S=unit(cross(d,n));return {l:mad(c,S,-w),r:mad(c,S,w),m:mad(c,n,edge??w*.5),n}})
  for(let i=0;i<P.length-1;i++){const a=P[i],b=P[i+1],[A,B,C,D,E,F]=[s.dot(a.l,a.n),s.dot(a.m,a.n),s.dot(a.r,a.n),s.dot(b.l,b.n),s.dot(b.m,b.n),s.dot(b.r,b.n)];s.f.push(A,D,E,A,E,B,B,E,F,B,F,C);s.c.push(tone,tone,tone,tone)}
}
module.exports=(Soup,{ball,ripple})=>{
  const made=fn=>(g,q)=>{const s=new Soup();fn(s,g,q);return s.done()}
  return {
    shard:made((s,g)=>crystal(s,[0,0,0],[0,1,0],1,1,g)),cluster:made(cluster),
    // The same, with a narrow foot, for a place that is not flat.
    spray:made((s,g)=>{crystal(s,[0,-.12,0],[0,1,0],.15,1.12,g,.02);for(let i=0;i<5;i++){const a=(i+g.range(-.25,.25))/5*TAU,l=g.range(.35,.95);crystal(s,[Math.sin(a)*.09,-.12,Math.cos(a)*.09],[Math.sin(a)*l,1,Math.cos(a)*l],g.range(.055,.11),g.range(.42,.85),g,-.03)}}),
    gemround:made((s,g)=>gem(s,g,8)),gemoval:made((s,g)=>gem(s,g,10,{long:1.35,table:.6})),gemsquare:made((s,g)=>gem(s,g,4,{table:.64,crown:.3})),gemlong:made((s,g)=>gem(s,g,8,{long:1.5,table:.66,crown:.28})),gemdrop:made((s,g)=>gem(s,g,12,{point:1})),
    meteor_body:(g,q,seed)=>{const M=meteor(g,seed,ball,ripple),s=new Soup(),m=ball(q>500?4:3),t=[];for(let i=0;i<m.v.length;i+=3){const d=unit([m.v[i],m.v[i+1],m.v[i+2]]),n=M.near(d),k=Math.max(0,1-n/2.2);let r=M.R(d);t.push(-.02-k*.34+(r-.93)*1.5);r-=k*.035;m.v[i]=d[0]*r;m.v[i+1]=d[1]*r;m.v[i+2]=d[2]*r}s.add(m,i=>(t[m.f[i*3]]+t[m.f[i*3+1]]+t[m.f[i*3+2]])/3);return s.done()},
    meteor_vein:(g,q,seed)=>{const M=meteor(g,seed,ball,ripple),s=new Soup();for(const l of M.lines)strip(s,l,{at:d=>{const r=M.R(d)-.012;return [d[0]*r,d[1]*r,d[2]*r]},up:d=>d,tone:.05,edge:.03});return s.done()},
    // Small stones and grains that lie together. Radius 1, almost flat.
    pebbles:(g,q)=>{const s=new Soup(),n=q>500?26:14;for(let i=0;i<n;i++){const a=i*2.39996+g.range(-.6,.6),r=Math.sqrt((i+.5)/n)*g.range(.75,1.05),k=.035+.13*g.next()**2.4,c=[Math.sin(a)*r,k*.3,Math.cos(a)*r],m=ball(k>.09?1:0),e=[k*g.range(.8,1.3),k*g.range(.5,.8),k*g.range(.8,1.3)];for(let j=0;j<m.v.length;j+=3){const w=1+(ripple([m.v[j]+i,m.v[j+1],m.v[j+2]],2)-.5)*.5;for(let x=0;x<3;x++)m.v[j+x]=c[x]+m.v[j+x]*e[x]*w}s.add(m,g.range(-.13,.16))}return s.done()}
  }
}
// How far the skin of a meteor is from its middle, in a direction, once its form was made.
const skin=seed=>kept.get(seed)?.R
Object.assign(module.exports,{split,strip,draw,skin,crystal,face})
