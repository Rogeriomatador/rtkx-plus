'use strict'
// Free shapes. Each one gives {v:[x,y,z,...], f:[a,b,c,...], smooth}, in its own frame. Faces turn outside.
// A shape is what a kit cannot foresee: the outline of a blade, a carved guard, a vase, a hull, a horn.
const TAU=Math.PI*2
const area=p=>{let a=0;for(let i=0,j=p.length-1;i<p.length;j=i++)a+=p[j][0]*p[i][1]-p[i][0]*p[j][1];return a/2}
const ccw=p=>area(p)<0?[...p].reverse():p
const clean=p=>{const o=p.filter((q,i)=>{const n=p[(i+1)%p.length];return Math.hypot(q[0]-n[0],q[1]-n[1])>1e-6});if(o.length<3)throw Error('An outline needs 3 different points or more');return o}
const inside=(p,x,y)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if(p[i][1]>y!==p[j][1]>y&&x<(p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0])c=!c;return c}
const segment=(x,y,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t)}
const edge=(loops,x,y)=>{let d=Infinity;for(const p of loops)for(let i=0,j=p.length-1;i<p.length;j=i++){const e=segment(x,y,p[j],p[i]);if(e<d)d=e}return d}
// Ear clipping. Holes join the outline by a bridge.
function triangles(outline,holes=[]){
  let p=ccw(clean(outline)).map(q=>[...q])
  for(const h of holes.map(h=>ccw(clean(h)).reverse()).sort((a,b)=>Math.max(...b.map(q=>q[0]))-Math.max(...a.map(q=>q[0])))){
    let k=0;h.forEach((q,i)=>{if(q[0]>h[k][0])k=i})
    let best=-1,d=Infinity
    p.forEach((q,i)=>{const e=Math.hypot(q[0]-h[k][0],q[1]-h[k][1]);if(q[0]>=h[k][0]-1e-9&&e<d){d=e;best=i}})
    if(best<0)p.forEach((q,i)=>{const e=Math.hypot(q[0]-h[k][0],q[1]-h[k][1]);if(e<d){d=e;best=i}})
    p=[...p.slice(0,best+1),...h.slice(k),...h.slice(0,k+1),...p.slice(best)]
  }
  const idx=p.map((_,i)=>i),f=[],cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
  let guard=idx.length*idx.length+10
  while(idx.length>3&&guard-->0){
    let cut=false
    for(let i=0;i<idx.length;i++){
      const a=p[idx[(i+idx.length-1)%idx.length]],b=p[idx[i]],c=p[idx[(i+1)%idx.length]]
      if(cross(a,b,c)<=1e-12)continue
      if(idx.some(k=>{const q=p[k];return q!==a&&q!==b&&q!==c&&!(q[0]===a[0]&&q[1]===a[1])&&!(q[0]===b[0]&&q[1]===b[1])&&!(q[0]===c[0]&&q[1]===c[1])&&cross(a,b,q)>=0&&cross(b,c,q)>=0&&cross(c,a,q)>=0}))continue
      f.push(idx[(i+idx.length-1)%idx.length],idx[i],idx[(i+1)%idx.length]);idx.splice(i,1);cut=true;break
    }
    if(!cut)idx.splice(idx.findIndex((k,i)=>Math.abs(cross(p[idx[(i+idx.length-1)%idx.length]],p[k],p[idx[(i+1)%idx.length]]))<1e-9)+1||1,1)
  }
  if(idx.length===3)f.push(...idx)
  return {p,f}
}
// Points moved to the inside, along the bisector. Enough for a bevel.
function inset(p,d){
  const n=p.length
  return p.map((b,i)=>{
    const a=p[(i+n-1)%n],c=p[(i+1)%n],u=[b[0]-a[0],b[1]-a[1]],w=[c[0]-b[0],c[1]-b[1]],lu=Math.hypot(...u)||1,lw=Math.hypot(...w)||1
    const nx=-(u[1]/lu+w[1]/lw),ny=u[0]/lu+w[0]/lw,l=Math.hypot(nx,ny)||1,k=Math.min(2.5,2/l)
    return [b[0]+nx/l*d*k,b[1]+ny/l*d*k]
  })
}
// Points given by hand along a soft line get a soft line. Real corners stay: only turns under 38 degrees are rounded, and
// the point beside a corner keeps its direction, so a blade runs clean to a sharp tip.
function ease(p,on=true){
  if(on===false||p.length<6||p.length>90)return p;const n=p.length,turn=p.map((b,i)=>{const a=p[(i+n-1)%n],c=p[(i+1)%n],u=[b[0]-a[0],b[1]-a[1]],w=[c[0]-b[0],c[1]-b[1]];return Math.abs(Math.atan2(u[0]*w[1]-u[1]*w[0],u[0]*w[0]+u[1]*w[1]))/TAU*360}),out=[]
  for(let i=0;i<n;i++){const b=p[i],c=p[(i+1)%n],s0=turn[i]<38,s1=turn[(i+1)%n]<38;out.push(b);if(!s0&&!s1||Math.max(s0?turn[i]:0,s1?turn[(i+1)%n]:0)<2.5)continue
    const a=s0?p[(i+n-1)%n]:null,d=s1?p[(i+2)%n]:null,L=Math.hypot(c[0]-b[0],c[1]-b[1]),dir=(p,q,r)=>{const l=Math.hypot(q[0]-p[0],q[1]-p[1])||1,m=Math.hypot(r[0]-q[0],r[1]-q[1])||1,x=(q[0]-p[0])/l*m+(r[0]-q[0])/m*l,y=(q[1]-p[1])/l*m+(r[1]-q[1])/m*l,k=Math.hypot(x,y)||1;return [x/k,y/k]}
    const m1=d&&dir(b,c,d),m0=a&&dir(a,b,c),chord=[(c[0]-b[0])/L,(c[1]-b[1])/L],flip=m=>{const k=2*(m[0]*chord[0]+m[1]*chord[1]);return [chord[0]*k-m[0],chord[1]*k-m[1]]},t0=m0??flip(m1),t1=m1??flip(m0)
    for(let k=1;k<4;k++){const t=k/4,h0=2*t**3-3*t*t+1,h1=t**3-2*t*t+t,h2=3*t*t-2*t**3,h3=t**3-t*t;out.push([b[0]*h0+t0[0]*L*h1+c[0]*h2+t1[0]*L*h3,b[1]*h0+t0[1]*L*h1+c[1]*h2+t1[1]*L*h3])}}
  return out
}
// A flat outline [[x,y]..] with depth along z. bevel cuts its corners at 45 degrees.
function extrude(outline,{depth=1,bevel=0,holes=[],soft=true}={}){
  const o=ccw(ease(clean(outline),soft)),v=[],f=[],z=depth/2,b=Math.min(bevel,z)
  const rings=b?[[o,-z+b],[o,z-b]]:[[o,-z],[o,z]],top=b?inset(o,b):o,{p,f:t}=triangles(top,holes)
  const put=(q,h)=>{v.push(q[0],q[1],h);return v.length/3-1},side=(A,B)=>{for(let i=0;i<A.length;i++){const j=(i+1)%A.length;f.push(A[i],A[j],B[j],A[i],B[j],B[i])}}
  const R=rings.map(([r,h])=>r.map(q=>put(q,h)));side(R[0],R[1])
  if(b){const back=top.map(q=>put(q,-z)),front=top.map(q=>put(q,z));side(back,R[0]);side(R[1],front)}
  for(const h of holes){const c=ccw(clean(h)).reverse();side(c.map(q=>put(q,-z)),c.map(q=>put(q,z)))}
  const F=p.map(q=>put(q,z)),B=p.map(q=>put(q,-z))
  for(let i=0;i<t.length;i+=3){f.push(F[t[i]],F[t[i+1]],F[t[i+2]],B[t[i]],B[t[i+2]],B[t[i+1]])}
  return {v,f,flat:b?{p:triangles(o,holes).p,t:triangles(o,holes).f,depth}:{p,t,depth}}
}
// Bowyer-Watson. A few hundred points, so the plain version is fast enough.
function delaunay(pts){
  const n=pts.length;let lo=[Infinity,Infinity],hi=[-Infinity,-Infinity]
  for(const p of pts)for(const i of [0,1]){lo[i]=Math.min(lo[i],p[i]);hi[i]=Math.max(hi[i],p[i])}
  const s=Math.max(hi[0]-lo[0],hi[1]-lo[1])*20||1,cx=(lo[0]+hi[0])/2,cy=(lo[1]+hi[1])/2,P=[...pts,[cx-s,cy-s],[cx+s,cy-s],[cx,cy+s]]
  const make=(a,b,c)=>{const [ax,ay]=P[a],[bx,by]=P[b],[qx,qy]=P[c],d=2*(ax*(by-qy)+bx*(qy-ay)+qx*(ay-by))||1e-12,A=ax*ax+ay*ay,B=bx*bx+by*by,C=qx*qx+qy*qy,x=(A*(by-qy)+B*(qy-ay)+C*(ay-by))/d,y=(A*(qx-bx)+B*(ax-qx)+C*(bx-ax))/d;return [a,b,c,x,y,(ax-x)**2+(ay-y)**2]}
  let T=[make(n,n+1,n+2)]
  const order=[...pts.keys()].sort((a,b)=>pts[a][0]-pts[b][0]),done=[]
  for(const i of order){
    const [x,y]=P[i],edges=new Map(),keep=[]
    for(const t of T){
      const dx=x-t[3]
      if(dx>0&&dx*dx>t[5]){done.push(t);continue} // sorted by x: this circle can no longer change
      if(dx*dx+(y-t[4])**2>t[5]){keep.push(t);continue}
      for(const [a,b] of [[t[0],t[1]],[t[1],t[2]],[t[2],t[0]]]){const k=a<b?a+','+b:b+','+a;edges.set(k,edges.has(k)?null:[a,b])}
    }
    for(const e of edges.values())if(e)keep.push(make(e[0],e[1],i))
    T=keep
  }
  return [...done,...T].filter(t=>t[0]<n&&t[1]<n&&t[2]<n).map(t=>{const [a,b,c]=t,k=(P[b][0]-P[a][0])*(P[c][1]-P[a][1])-(P[b][1]-P[a][1])*(P[c][0]-P[a][0]);return k<0?[a,c,b]:[a,b,c]})
}
const PROFILE={
  // u: 0 at the outline, 1 at the middle of the widest place. Gives the share of the depth.
  flat:u=>Math.min(1,u*8),bevel:u=>Math.min(1,u/.35),round:u=>Math.sqrt(1-(1-Math.min(1,u))**2),ridge:u=>u,
  blade:u=>u<.4?u/.4*.8:.8+.2*Math.min(1,(u-.4)/.2)
}
// A long piece with one left and one right side at every height is cut across. The middle line then runs clean to the tip.
function rows(o,up,f0,{depth,back,rim,detail,profile}){
  const a=up?1:0,ts=o.map(p=>p[a]),lo=Math.min(...ts),hi=Math.max(...ts),L=hi-lo
  const cut=t=>{const c=[];for(let k=0,j=o.length-1;k<o.length;j=k++){const p=o[j],q=o[k];if(p[a]>t!==q[a]>t)c.push(p[1-a]+(q[1-a]-p[1-a])*(t-p[a])/(q[a]-p[a]))}return c.sort((x,y)=>x-y)}
  const n=Math.max(6,Math.round(26*detail)),e=L*1e-4;let T=[...ts.map(t=>Math.min(hi-e,Math.max(lo+e,t))),...Array.from({length:n+1},(_,i)=>lo+e+(L-2*e)*i/n)].sort((x,y)=>x-y)
  T=T.filter((t,i)=>!i||t-T[i-1]>L*.006/detail);if(T.at(-1)<hi-e)T[T.length-1]=hi-e
  const S=T.map(cut);if(S.some(c=>c.length!==2))return null
  const wide=Math.max(...S.map(c=>c[1]-c[0])),U={bevel:[0,.175,.5,.825,1],ridge:[0,.5,1],flat:[0,.0625,.9375,1],blade:[0,.2,.3,.5,.7,.8,1]}[profile]??[0,.07,.2,.35,.5,.65,.8,.93,1],m=U.length,v=[],f=[]
  for(const side of back?[1,-1]:[1,0])T.forEach((t,i)=>{const [l,r]=S[i],w=r-l,k=Math.sqrt(Math.max(.02,w/wide));for(const u of U){const x=l+w*u,z=Math.max(rim,u===0||u===1?rim:depth*f0(2*Math.min(u,1-u))*k)/2*side;up?v.push(x,t,z):v.push(t,x,z)}})
  const N=T.length*m,put=(p,q,r)=>up?f.push(p,q,r):f.push(p,r,q)
  for(let i=0;i<T.length-1;i++)for(let j=0;j<m-1;j++){const p=i*m+j,q=p+1,r=p+m,s=r+1;put(p,q,s);put(p,s,r);put(N+p,N+s,N+q);put(N+p,N+r,N+s)}
  if(rim||!back)for(let i=0;i<T.length-1;i++)for(const j of [0,m-1]){const p=i*m+j,r=p+m;if(j){put(p,N+p,N+r);put(p,N+r,r)}else{put(p,N+r,N+p);put(p,r,N+r)}}
  return {v,f,smooth:profile==='round'?40:18}
}
// An outline that swells to the middle: a blade with its edge, a leaf, a carved ornament, armour. Both sides, or only the front.
function inflate(outline,{depth=.2,profile='round',detail=1,back=true,holes=[],edge:rim=0,soft=true}={}){
  const f0=typeof profile==='function'?profile:PROFILE[profile];if(!f0)throw Error('profile is '+Object.keys(PROFILE).join(', '))
  const o=ccw(ease(clean(outline),soft)),loops=[o,...holes.map(h=>ccw(clean(h)).reverse())]
  let lo=[Infinity,Infinity],hi=[-Infinity,-Infinity];for(const p of o)for(const i of [0,1]){lo[i]=Math.min(lo[i],p[i]);hi[i]=Math.max(hi[i],p[i])}
  const W=hi[0]-lo[0],H=hi[1]-lo[1],A=Math.abs(area(o)),s=Math.sqrt(A/(170*detail*detail))
  const strip=!holes.length&&(H>W*2.2||W>H*2.2)&&rows(o,H>W,f0,{depth,back,rim,detail,profile});if(strip)return strip
  const pts=[],ring=[],isIn=(x,y)=>inside(o,x,y)&&!holes.some(h=>inside(h,x,y))
  for(const l of loops){const start=pts.length;l.forEach((a,i)=>{const b=l[(i+1)%l.length],n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/s));for(let k=0;k<n;k++)pts.push([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n])});ring.push([start,pts.length])}
  const rims=pts.length,h=s*.87;let far=0
  for(let j=0,y=lo[1]+h/2;y<hi[1];y+=h,j++)for(let x=lo[0]+(j%2?s:s/2);x<hi[0];x+=s)if(isIn(x,y)){const d=edge(loops,x,y);if(d>s*.45)pts.push([x,y,d])}
  for(let i=rims;i<pts.length;i++)far=Math.max(far,pts[i][2])
  // A line of points where a bevel ends, so its border is clean and not a row of chips.
  const turnAt=far*({flat:.125,bevel:.35,blade:.4}[profile]??0)
  if(turnAt>s*.12){const add=[];for(const l of loops){const c=[];l.forEach((a,i)=>{const b=l[(i+1)%l.length],n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/s));for(let k=0;k<n;k++)c.push([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n])});for(const q of inset(c,turnAt)){if(!isIn(q[0],q[1]))continue;const d=edge(loops,q[0],q[1]);if(d>turnAt*.8&&!add.some(p=>Math.hypot(p[0]-q[0],p[1]-q[1])<s*.35))add.push([q[0],q[1],turnAt*1.02])}}
    for(let i=pts.length-1;i>=rims;i--)if(pts[i][2]<turnAt*1.6&&(pts[i][2]<turnAt*1.05||add.some(p=>Math.hypot(p[0]-pts[i][0],p[1]-pts[i][1])<s*.5)))pts.splice(i,1);pts.push(...add)}
  const T=delaunay(pts).filter(([a,b,c])=>isIn((pts[a][0]+pts[b][0]+pts[c][0])/3,(pts[a][1]+pts[b][1]+pts[c][1])/3)),z=pts.map((p,i)=>i<rims?rim/2:Math.max(rim,depth*f0(p[2]/(far||1)))/2)
  const v=[],f=[],n=pts.length;pts.forEach((p,i)=>v.push(p[0],p[1],z[i]));pts.forEach((p,i)=>v.push(p[0],p[1],back?-z[i]:0))
  for(const [a,b,c] of T)f.push(a,b,c,n+a,n+c,n+b)
  if(rim||!back)for(const [a,b] of ring)for(let i=a;i<b;i++){const j=i+1<b?i+1:a;f.push(n+i,n+j,j,n+i,j,i)}
  return {v,f,smooth:profile==='round'||profile==='flat'?40:28}
}
// Round things about the y axis: [[radius,y]..] from the bottom to the top.
function lathe(profile,{sides=24,from=0,to=360}={}){
  const full=to-from>=360,n=Math.max(3,Math.round(sides)),m=full?n:n+1,v=[],f=[]
  for(const [r,y] of profile)for(let i=0;i<m;i++){const a=(from+(to-from)*i/n)/360*TAU;v.push(Math.sin(a)*Math.max(r,1e-4),y,Math.cos(a)*Math.max(r,1e-4))}
  for(let j=0;j<profile.length-1;j++)for(let i=0;i<n;i++){const a=j*m+i,b=j*m+(i+1)%m,c=a+m,d=b+m;f.push(a,b,d,a,d,c)}
  for(const [j,up] of [[0,false],[profile.length-1,true]])if(profile[j][0]>1e-3){const c=v.length/3;v.push(0,profile[j][1],0);for(let i=0;i<n;i++){const a=j*m+i,b=j*m+(i+1)%m;up?f.push(a,b,c):f.push(b,a,c)}}
  // The same thing made of cylinders, for a place that has no free meshes.
  const solids=[];if(full&&sides>6){const big=Math.max(...profile.map(p=>p[0]));for(let j=0;j<profile.length-1;j++){const [r,y]=profile[j],[q,z]=profile[j+1];if(Math.abs(z-y)<1e-6)continue;const k=Math.max(1,Math.min(7,Math.ceil(Math.abs(q-r)/(big*.07))));for(let i=0;i<k;i++){const u=(i+.5)/k;solids.push({k:'cyl',r:r+(q-r)*u,a:[0,y+(z-y)*i/k,0],b:[0,y+(z-y)*(i+1)/k,0]})}}}
  return {v,f,smooth:44,...(solids.length&&{solids})}
}
const SECTION={
  round:n=>Array.from({length:n},(_,i)=>[Math.cos(i/n*TAU)/2,Math.sin(i/n*TAU)/2]),
  square:()=>[[.5,-.5],[.5,.5],[-.5,.5],[-.5,-.5]],diamond:()=>[[.5,0],[0,.5],[-.5,0],[0,-.5]],
  hex:()=>[[.5,0],[.25,.5],[-.25,.5],[-.5,0],[-.25,-.5],[.25,-.5]],soft:()=>[[.5,-.3],[.5,.3],[.3,.5],[-.3,.5],[-.5,.3],[-.5,-.3],[-.3,-.5],[.3,-.5]]
}
const section=(s,n)=>{const p=Array.isArray(s)?s:SECTION[s??'round']?.(n);if(!p)throw Error('section is '+Object.keys(SECTION).join(', ')+' or [[x,y]..]');return ccw(p)}
// Sections one after the other: [{at:[x,y,z], w, d, turn}..]. Each lies flat (x and z) unless tube turns it along a line.
function rings(list,shape,frames,closed){
  const v=[],f=[],n=shape.length
  list.forEach((s,k)=>{const c=Math.cos((s.turn??0)/360*TAU),q=Math.sin((s.turn??0)/360*TAU),F=frames[k];for(const [x,y] of shape){const a=(x*c-y*q)*s.w,b=(x*q+y*c)*s.d;v.push(s.at[0]+F[0][0]*a+F[1][0]*b,s.at[1]+F[0][1]*a+F[1][1]*b,s.at[2]+F[0][2]*a+F[1][2]*b)}})
  if(closed){const m=list.length;for(let k=0;k<m;k++)for(let i=0;i<n;i++){const o=(k+1)%m*n,a=k*n+i,b=k*n+(i+1)%n,c=o+i,d=o+(i+1)%n;f.push(a,d,b,a,c,d)}return {v,f}}
  for(let k=0;k<list.length-1;k++)for(let i=0;i<n;i++){const a=k*n+i,b=k*n+(i+1)%n,c=a+n,d=b+n;f.push(a,d,b,a,c,d)}
  for(const [k,up] of [[0,false],[list.length-1,true]]){const c=v.length/3;v.push(...list[k].at);for(let i=0;i<n;i++){const a=k*n+i,b=k*n+(i+1)%n;up?f.push(a,c,b):f.push(b,c,a)}}
  return {v,f}
}
function loft(list,{shape,sides=16,smooth}={}){
  if(!Array.isArray(list)||list.length<2)throw Error('loft needs two sections or more: [{y,w,d}..]')
  const s=section(shape,sides),l=list.map(q=>({w:q.w??1,d:q.d??q.w??1,turn:q.turn,at:q.at??[q.x??0,q.y??0,q.z??0]}))
  return {...rings(l,s,l.map(()=>[[1,0,0],[0,0,1]])),smooth:smooth??(['round',undefined].includes(shape)?44:20)}
}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],unit=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
// A smooth line through the points.
function curve(p,n=8){
  if(p.length<3)return p.map(q=>[...q]);const out=[]
  for(let i=0;i<p.length-1;i++){const a=p[Math.max(0,i-1)],b=p[i],c=p[i+1],d=p[Math.min(p.length-1,i+2)];for(let k=0;k<n;k++){const t=k/n;out.push(b.map((_,j)=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t**3)))}}
  out.push([...p.at(-1)]);return out
}
// Points that go around and stop one step before the start are a ring: a ring has no seam.
function loops(p,r){
  if(p.length<5)return false;const R=Array.isArray(r)?r:[r];if(Math.abs(R[0]-R.at(-1))>Math.max(R[0],R.at(-1))*.3)return false
  const n=p.length,c=[0,1,2].map(a=>p.reduce((s,q)=>s+q[a],0)/n),D=(a,b)=>Math.hypot(...sub(a,b)),gap=D(p[0],p[n-1]);let L=0;for(let i=1;i<n;i++)L+=D(p[i],p[i-1]);if(gap>L/(n-1)*1.35)return false
  let N=[0,0,0];p.forEach((q,i)=>{const k=cross(sub(q,c),sub(p[(i+1)%n],c));N=N.map((x,a)=>x+k[a])});N=unit(N);let turn=0;for(let i=1;i<n;i++){const u=sub(p[i-1],c),w=sub(p[i],c);turn+=Math.atan2(dot(cross(u,w),N),dot(u,w))}
  return turn>TAU*.72&&turn<TAU*1.02
}
// r: a number, or a list spread along the line: [.3,.2,0] ends in a point. closed joins the end to the start.
function tube(pts,{r=.2,sides=10,shape,smooth=true,steps=6,flat=1,twist=0,closed}={}){
  closed??=loops(pts,r);if(closed&&Math.hypot(...sub(pts[0],pts.at(-1)))<1e-6)pts=pts.slice(0,-1)
  if(closed&&pts.length<3)closed=false
  const p=closed?(smooth?curve([pts.at(-1),...pts,pts[0],pts[1]],steps).slice(steps,steps*(pts.length+1)):pts):smooth&&pts.length>2?curve(pts,steps):pts,R=Array.isArray(r)?r:[r,r],n=p.length
  if(n<2)throw Error('tube needs two points or more')
  const at=u=>{const x=u*(R.length-1),i=Math.min(R.length-2,Math.floor(x));return R[i]+(R[i+1]-R[i])*(x-i)}
  let side;const next=(q,t)=>{side=side?unit(sub(side,t.map(x=>x*dot(side,t)))):unit(cross(Math.abs(t[1])>.9?[0,0,1]:[0,1,0],t));return [side,cross(side,t)]},way=i=>closed?unit(sub(p[(i+1)%n],p[(i+n-1)%n])):unit(sub(p[Math.min(n-1,i+1)],p[Math.max(0,i-1)]))
  // Carry the side along the line, so the section never spins by itself. A ring shares out what is left when it meets its start.
  const frames=p.map((q,i)=>next(q,way(i)));let slip=0;if(closed){const [a,b]=frames[0],e=next(p[0],way(0))[0];slip=Math.atan2(dot(e,b),dot(e,a))/TAU*360}
  const solids=[];if((!shape||shape==='round')&&flat>=.5){
    // As few straight pieces as the eye allows: a new one starts where the line leaves the last by a third of its thickness.
    const all=closed?[...p,p[0]]:p,N=all.length,R=i=>Math.max(.02,at(i/(N-1))),off=(a,b,c)=>{const d=b.map((x,j)=>x-a[j]),e=c.map((x,j)=>x-a[j]),l=Math.hypot(...d)||1,t=Math.max(0,Math.min(1,(e[0]*d[0]+e[1]*d[1]+e[2]*d[2])/l/l));return Math.hypot(...e.map((x,j)=>x-d[j]*t))},few=[0]
    for(let i=1;i<N-1;i++){const s=few.at(-1);let far=Math.abs(R(i+1)-R(s))>R(s)*.3;for(let k=s+1;k<=i&&!far;k++)far=off(all[s],all[i+1],all[k])>R(k)*.34;if(far)few.push(i)}
    few.push(N-1);for(let j=0;j<few.length-1;j++){const a=few[j],b=few[j+1];solids.push({k:'cyl',r:(R(a)+R(b))/2,a:all[a],b:all[b]});if(j||closed)solids.push({k:'ball',r:R(a),a:all[a]})}
  }
  return {...rings(p.map((q,i)=>{const w=Math.max(1e-3,at(i/(closed?n:n-1))*2);return {at:q,w,d:w*flat,turn:twist*i/(n-1)-slip*i/n}}),section(shape,sides),frames,closed),smooth:shape&&shape!=='round'?20:50,...(solids.length&&{solids})}
}
// Something that splits: roots, antlers, coral, a dry bush, lightning. Each arm starts inside the one before it, so nothing is loose.
function branch({from=[0,0,0],dir=[0,1,0],len=6,r=.4,levels=3,kids=3,spread=.7,bend=.25,lift=.2,sides=7,seed=1,jag=0}={}){
  let s=seed*2654435761>>>0;const rnd=(a=0,b=1)=>{s=Math.imul(s^s>>>15,2246822519)+0x9E3779B9>>>0;let t=Math.imul(s^s>>>13,3266489917);return a+(b-a)*(((t^t>>>16)>>>0)/4294967296)}
  const v=[],f=[],solids=[],grow=(a,d,l,w,n)=>{
    const k=jag?4:3,p=[a];let q=a,e=d;for(let i=1;i<=k;i++){const b=jag||bend;e=unit([e[0]+rnd(-b,b),e[1]+rnd(-b,b)*.6+(jag?0:lift*.12),e[2]+rnd(-b,b)]);q=q.map((x,j)=>x+e[j]*l/k);p.push(q)}
    const m=tube(p,{r:[w,w*.8,n?w*.62:w*.08],sides:Math.max(3,Math.round(sides*(n+1)/(levels+1))+1),steps:jag?1:3,smooth:!jag,closed:false}),o=v.length/3;for(const x of m.v)v.push(x);for(const i of m.f)f.push(i+o);solids.push(...m.solids??[])
    if(!n)return;for(let i=0;i<kids;i++){const u=i===0?1:rnd(.45,.95),j=Math.min(k-1,Math.floor(u*k)),t=u*k-j,at=p[j].map((x,c)=>x+(p[j+1][c]-x)*t),g=(i+rnd(-.3,.3))/kids*TAU+n,X=unit(cross(e,Math.abs(e[1])>.9?[1,0,0]:[0,1,0])),Y=cross(X,e),z=i===0?spread*.35:spread*rnd(.7,1.3);grow(at,unit([0,1,2].map(c=>e[c]+(X[c]*Math.cos(g)+Y[c]*Math.sin(g))*z+(c===1?lift:0))),l*rnd(.55,.8),w*(i===0?.62:.5),n-1)}
  }
  grow(from,unit(dir),len,r,levels);return {v,f,smooth:50,solids}
}
// Sweep in a facade plane. Unit tangents keep a corner's bisector independent
// of the length of its neighbors. Limit the miter at narrow Gothic cusps.
function moulding(points,{width=.2,depth=width,profile='square',closed=false,simple=false}={}){
  if(![width,depth].every(x=>Number.isFinite(x)&&x>0))throw Error('Positive moulding width and depth required')
  const p=[]
  for(const q of points){
    if(!Array.isArray(q)||q.length!==3||!q.every(Number.isFinite)||(p.length&&Math.abs(q[2]-p[0][2])>1e-6))throw Error('Moulding needs a planar XY path')
    if(!p.length||Math.hypot(...sub(q,p.at(-1)))>1e-6)p.push(q)
  }
  if(closed&&p.length&&Math.hypot(...sub(p[0],p.at(-1)))<1e-6)p.pop()
  const n=p.length
  if(n<(closed?3:2))throw Error('Too few distinct moulding points')
  const profiles={
    square:SECTION.square(),bevel:[[.5,-.5],[.5,.28],[.31,.5],[-.31,.5],[-.5,.28],[-.5,-.5]],
    step:[[.5,-.5],[.5,.1],[.32,.1],[.32,.5],[-.32,.5],[-.32,.1],[-.5,.1],[-.5,-.5]]
  }
  if(!Object.hasOwn(profiles,profile))throw Error('Moulding profile is square, bevel or step')
  const dirs=[],solids=[]
  for(let i=0;i<(closed?n:n-1);i++){
    const a=p[i],b=p[(i+1)%n]
    dirs.push(unit(sub(b,a)))
    solids.push({k:'trim',a,b,r:width/2,depth,normal:[0,0,1]})
  }
  const frames=p.map((_,i)=>{
    const a=dirs[i-1]??(closed?dirs.at(-1):dirs[0]),b=dirs[i]??dirs.at(-1)
    const t=unit(a.map((x,j)=>x+b[j]))
    if(Math.hypot(...t)<.5)throw Error('Moulding doubles back')
    const scale=1/Math.max(.4,dot(a,t))
    return [[t[1]*scale,-t[0]*scale,0],[0,0,1]]
  })
  const shape=profiles[simple?'square':profile]
  return {...rings(p.map(at=>({at,w:width,d:depth})),shape,frames,closed),smooth:12,solids}
}
module.exports={moulding,extrude,inflate,lathe,loft,tube,branch,curve,triangles,delaunay,inside,edge,area,ccw,inset,PROFILE,SECTION}
