'use strict'
// Things that grow, made once and used many times. A tree has a trunk that splits and real leaves, each one a folded pair of
// triangles that takes the light of the whole crown, so it looks soft and not like loose cards. Every copy in the map shares
// the same shape: the graphics card draws forty trees almost at the price of one.
// A form lives in its own box: crowns have radius 1 and height 1, trunks have height 1. The copy gives the size.
const {random,hash}=require('./geom.cjs'),shapes=require('./shapes.cjs')
const TAU=Math.PI*2,unit=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],mad=(a,b,k)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]
class Soup{
  constructor(){this.v=[];this.n=[];this.f=[];this.c=[]}
  dot(p,n){this.v.push(p[0],p[1],p[2]);this.n.push(n[0],n[1],n[2]);return this.v.length/3-1}
  // A leaf: base, tip, how wide, which way it faces, and the normal that the light sees. The middle line is a fold.
  leaf(a,b,w,face,light,tone,fold=.22){const d=unit([b[0]-a[0],b[1]-a[1],b[2]-a[2]]),s=unit(cross(d,face)),m=mad(a,[b[0]-a[0],b[1]-a[1],b[2]-a[2]],.42),up=w*fold,A=this.dot(a,light),B=this.dot(b,light),L=this.dot(mad(mad(m,s,-w/2),face,up),unit(mad(light,s,-.35))),R=this.dot(mad(mad(m,s,w/2),face,up),unit(mad(light,s,.35)));this.f.push(A,R,B,A,B,L);this.c.push(tone+.035,tone-.035)}
  // A round mass, low in triangles. skip(p) leaves out what nobody sees.
  mass(c,r,a,b,tone,{skip,bump}={}){const id=[];for(let j=0;j<=b;j++)for(let i=0;i<a;i++){const u=i/a*TAU,q=j/b*Math.PI,n=[Math.sin(u)*Math.sin(q),-Math.cos(q),Math.cos(u)*Math.sin(q)],k=bump?bump(n):1;id.push(this.dot([c[0]+n[0]*r[0]*k,c[1]+n[1]*r[1]*k,c[2]+n[2]*r[2]*k],unit([n[0]/r[0],n[1]/r[1],n[2]/r[2]])))}
    for(let j=0;j<b;j++)for(let i=0;i<a;i++){const p=id[j*a+i],q=id[j*a+(i+1)%a],s=id[(j+1)*a+i],t=id[(j+1)*a+(i+1)%a];for(const f of [j?[p,q,t]:null,j<b-1||j===0?[p,t,s]:null])if(f&&!(j===0&&f[1]===q)&&!(skip&&f.every(k=>skip([this.v[k*3],this.v[k*3+1],this.v[k*3+2]])))){this.f.push(...f);this.c.push(tone+(j/b-.5)*.1)}}}
  add(m,tone=0,smooth){ // a shape of shapes.cjs, with its normals
    const at=this.v.length/3,k=m.v.length/3,N=Array.from({length:k},()=>[0,0,0]);for(let i=0;i<m.f.length;i+=3){const [a,b,c]=[m.f[i],m.f[i+1],m.f[i+2]].map(x=>[m.v[x*3],m.v[x*3+1],m.v[x*3+2]]),q=cross([b[0]-a[0],b[1]-a[1],b[2]-a[2]],[c[0]-a[0],c[1]-a[1],c[2]-a[2]]);for(const x of [m.f[i],m.f[i+1],m.f[i+2]])N[x]=mad(N[x],q,1)}
    if(smooth===undefined)for(let i=0;i<k;i++)this.dot([m.v[i*3],m.v[i*3+1],m.v[i*3+2]],unit(N[i]))
    for(let i=0;i<m.f.length;i+=3){if(smooth===false||smooth<1){const P=[0,1,2].map(j=>{const x=m.f[i+j];return [m.v[x*3],m.v[x*3+1],m.v[x*3+2]]}),q=unit(cross([0,1,2].map(j=>P[1][j]-P[0][j]),[0,1,2].map(j=>P[2][j]-P[0][j])));this.f.push(...P.map((p,j)=>this.dot(p,smooth?unit(mad(q,unit(N[m.f[i+j]]),smooth)):q)))}else this.f.push(at+m.f[i],at+m.f[i+1],at+m.f[i+2]);this.c.push(typeof tone==='function'?tone(i/3):tone)}
    return this
  }
  done(){
    // Points that no face uses go away.
    const used=new Map(),v=[],nn=[];this.f=this.f.map(i=>{if(!used.has(i)){used.set(i,v.length/3);v.push(this.v[i*3],this.v[i*3+1],this.v[i*3+2]);nn.push(this.n[i*3],this.n[i*3+1],this.n[i*3+2])}return used.get(i)});this.v=v;this.n=nn
    const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(let i=0;i<this.v.length;i++){const a=i%3,x=this.v[i]=Math.round(this.v[i]*2e3)/2e3;if(x<lo[a])lo[a]=x;if(x>hi[a])hi[a]=x}this.n=this.n.map(x=>Math.round(x*200)/200);this.c=this.c.map(x=>Math.round(x*100)/100);return {v:this.v,n:this.n,f:this.f,c:this.c,lo,hi}}
}
// Where the masses of a crown are, in a box of radius 1 and height 1: [x, y, z, radius across, radius up].
function puffs(kind,rng){
  const j=k=>rng.range(-k,k),ring=(n,y,R,r,h,a0)=>Array.from({length:n},(_,i)=>{const a=(i+a0)/n*TAU+j(.3);return [Math.sin(a)*R*(1+j(.16)),y+j(.085),Math.cos(a)*R*(1+j(.16)),r*(1+j(.24)),h*(1+j(.2))]})
  if(kind==='tall')return [[0,.5,0,.8,.5],[j(.1),.3,j(.1),.92,.27],[j(.1),.76,j(.1),.6,.24]]
  if(kind==='low')return [[0,.42,0,.62,.46],...ring(4,.32,.52,.46,.33,0)]
  if(kind==='flat')return [[0,.55,0,.62,.42],...ring(6,.5,.6,.4,.3,0),...ring(3,.76,.3,.4,.24,.5)]
  return [[0,.5,0,.52,.34],...ring(5,.29,.6,.38,.22,0),...ring(5,.55,.55,.36,.22,.5),...ring(3,.76,.3,.33,.18,.2),[j(.14),.86,j(.14),.27,.14]]
}
function crown(rng,{kind='round',leaves=900,size,droop=.25,hull=9}={}){
  const s=new Soup(),P=puffs(kind,rng),deep=(p,skip,k)=>P.some((q,i)=>i!==skip&&((p[0]-q[0])/q[3]/k)**2+((p[1]-q[1])/q[4]/k)**2+((p[2]-q[2])/q[3]/k)**2<1)
  P.forEach((q,i)=>s.mass([q[0],q[1],q[2]],[q[3]*.84,q[4]*.84,q[3]*.84],hull,Math.max(4,hull*.6|0),-.2,{skip:p=>deep(p,i,.8)}))
  const area=P.map(q=>q[3]*(q[3]+q[4]*2)),all=area.reduce((a,b)=>a+b,0),L=size??Math.sqrt(27/leaves)
  P.forEach((q,i)=>{const n=Math.round(leaves*1.35*area[i]/all);for(let k=0;k<n;k++){
    const y=1-2*(k+.5)/n,w=Math.sqrt(1-y*y),a=k*2.39996+rng.range(-.5,.5),o=[Math.cos(a)*w,y,Math.sin(a)*w],e=rng.range(.86,1.1),p=[q[0]+o[0]*q[3]*e,q[1]+o[1]*q[4]*e,q[2]+o[2]*q[3]*e];if(deep(p,i,.93)||p[1]<.02)continue
    const N=unit([o[0]/q[3],o[1]/q[4],o[2]/q[3]]),big=unit([p[0],(p[1]-.45)*1.5,p[2]]),face=unit([N[0]+rng.range(-.6,.6),N[1]+rng.range(-.3,.7),N[2]+rng.range(-.6,.6)]);let d=unit(cross(face,[rng.range(-1,1),rng.range(-.4,.4),rng.range(-1,1)]));d=unit([d[0],d[1]-droop,d[2]]);const l=L*rng.range(.72,1.25)
    const b=[p[0]+d[0]*l,p[1]+d[1]*l*.62,p[2]+d[2]*l];s.leaf(p,b,l*.5,face,unit([N[0]*.55+big[0]*.6+face[0]*.28,N[1]*.55+big[1]*.6+face[1]*.28+.12,N[2]*.55+big[2]*.6+face[2]*.28]),rng.range(-.07,.07)+(p[1]-.5)*.2+(e-.98)*.5)
  }})
  return s.done()
}
// Trunk with roots and branches that reach the masses. Height 1, the crown starts at `from`.
function trunk(rng,{from=.42,r=.034,lean=.05,to=.8,arms=5,wide=.3,sides=7}={}){
  const s=new Soup(),bend=rng.range(-lean,lean),b2=rng.range(-lean,lean),line=[[0,-.02,0],[bend*.3,from*.45,b2*.2],[bend,from,b2],[bend*.6,to,b2*.4]]
  s.add(shapes.tube(line,{r:[r*1.75,r*1.12,r*.98,r*.9,r*.78,r*.55,r*.2],sides,steps:4}),0)
  for(let i=0;i<4;i++){const a=i/4*TAU+rng.range(-.4,.4);s.add(shapes.tube([[0,.055,0],[Math.sin(a)*r*1.5,.016,Math.cos(a)*r*1.5],[Math.sin(a)*r*3,-.02,Math.cos(a)*r*3]],{r:[r*.85,r*.6,r*.2],sides:5,steps:2}),-.05)}
  for(let i=0;i<arms;i++){const a=i/arms*TAU+rng.range(-.35,.35),y=from*rng.range(.8,1.15),L=wide*rng.range(.55,.8),up=rng.range(.1,.2);s.add(shapes.tube([[bend*y/from*.9,y,b2*y/from*.9],[bend+Math.sin(a)*L*.5,y+up*.75,b2+Math.cos(a)*L*.5],[bend+Math.sin(a)*L,y+up*1.35,b2+Math.cos(a)*L]],{r:[r*.62,r*.42,r*.14],sides:5,steps:3}),.03)}
  return s.done()
}
const MAKE={
  round:(g,q)=>crown(g,{leaves:q}),tall:(g,q)=>crown(g,{kind:'tall',leaves:q,droop:-.9,size:Math.sqrt(22/q)}),low:(g,q)=>crown(g,{kind:'low',leaves:q,hull:8}),flat:(g,q)=>crown(g,{kind:'flat',leaves:q}),
  trunk:(g)=>trunk(g),slim:(g)=>trunk(g,{from:.5,r:.024,arms:4,wide:.24}),mast:(g)=>trunk(g,{from:.5,r:.019,arms:0,to:.94,lean:.008}),stub:(g)=>trunk(g,{from:.2,r:.03,arms:0,to:.5}),
  // Pine: rings of hanging branches, each one a large leaf with small ones at its sides.
  pine:(g,q)=>{const s=new Soup(),T=Math.max(6,Math.min(12,Math.round(Math.sqrt(q)/3.1))),m=Math.max(6,Math.round(q/T/8));s.add(shapes.lathe([[.5,.0],[.42,.1],[.02,.96]],{sides:8}),-.24)
    for(let k=0;k<T;k++){const u=k/(T-1),y=.02+u*.9,R=(1-u)**.86*.96+.07,c=Math.max(5,Math.round(m*(1-u*.45)));for(let i=0;i<c;i++){const a=(i+k*.5)/c*TAU+g.range(-.12,.12),d=[Math.sin(a),0,Math.cos(a)],r=R*g.range(.86,1.08),drop=.055+.05*(1-u),p=[d[0]*r*.12,y+.075,d[2]*r*.12],e=[d[0]*r,y-drop*.4+g.range(-.012,.012),d[2]*r],N=unit([d[0]*.75,.85,d[2]*.75]),t=(u-.5)*.12+g.range(-.05,.05);s.leaf(p,e,R*.46,unit([d[0]*.25,1,d[2]*.25]),N,t,-.16)
      const S=[d[2],0,-d[0]];for(const [f,h] of [[.38,-1],[.38,1],[.68,-1],[.68,1]]){const o=mad(p,[e[0]-p[0],e[1]-p[1],e[2]-p[2]],f);s.leaf(o,[o[0]+(d[0]*.62+S[0]*h*.7)*R*.36,o[1]-.035-.02*(1-u),o[2]+(d[2]*.62+S[2]*h*.7)*R*.36],R*.2,[0,1,0],unit([N[0]+S[0]*h*.4,N[1],N[2]+S[2]*h*.4]),t+.07,-.2)}}}
    s.leaf([0,.9,0],[.0,1,0],.07,[0,0,1],[0,1,0],.08);return s.done()},
  // Palm leaves around the top of the trunk. Radius 1, y 0 is where they start.
  palm:(g,q)=>{const s=new Soup(),n=q>500?12:9,k=q>500?13:8;for(let i=0;i<n;i++){const a=i/n*TAU+g.range(-.16,.16),lift=g.range(.24,.5)*(i%2?1:.6),d=[Math.sin(a),0,Math.cos(a)],S=[d[2],0,-d[0]],at=t=>[d[0]*t,lift*Math.sin(t*2.2)-.42*t*t*t,d[2]*t];let b=at(0);for(let j=1;j<=6;j++){const e=at(j/6);s.leaf(b,mad(e,d,.03),.03,[0,1,0],[0,1,0],.12);b=e}
      for(let j=1;j<=k;j++){const t=.1+j/k*.88,o=at(t),L=.36*Math.sin(Math.PI*Math.min(1,.16+t*.86))**.7+.05;for(const h of [-1,1])s.leaf(o,[o[0]+(S[0]*h*.8+d[0]*.55)*L,o[1]-L*.42,o[2]+(S[2]*h*.8+d[2]*.55)*L],.075,unit([S[0]*h*.3,1,S[2]*h*.3]),unit([S[0]*h*.45+d[0]*.3,1,S[2]*h*.45+d[2]*.3]),g.range(-.08,.08)+(t-.5)*.1)}}return s.done()},
  palmtrunk:(g)=>{const s=new Soup(),k=g.range(.07,.16),n=13,R=y=>.03*(1-y*.35)+.006,at=y=>[Math.sin(y*1.35)*k,y,0];for(let i=0;i<n;i++){const a=at(i/n),b=at((i+1)/n+.012);s.add(shapes.tube([a,b],{r:[R(i/n)*1.02,R(i/n)*1.22],sides:8,smooth:false}),i%2?.05:-.04)}s.add(shapes.tube([[0,-.02,0],[0,.05,0]],{r:[.055,.034],sides:8,smooth:false}),0);const o=s.done();o.top=at(1);return o},
  // Weeping: a flat crown and long threads of small leaves.
  willow:(g,q)=>{const s=new Soup(),c=crown(g,{kind:'flat',leaves:q*.45});for(let i=0;i<c.v.length;i++)s.v.push(i%3===1?.5+c.v[i]*.5:i%3===0||i%3===2?c.v[i]*.9:c.v[i]);s.n.push(...c.n);s.f.push(...c.f);s.c.push(...c.c)
    const n=Math.round(q/9);for(let i=0;i<n;i++){const a=i*2.39996,r=Math.sqrt((i+.5)/n)*.98,L=g.range(.4,.72)*(.55+r*.5),x=Math.sin(a)*r,z=Math.cos(a)*r,y0=.72-r*r*.12,N=unit([x,.35,z]);for(let j=0;j<6;j++){const y=y0-L*j/6,o=1+j*.012,h=j%2?1:-1;s.leaf([x*o,y,z*o],[x*o+z*h*.05,y-L/4.4,z*o-x*h*.05],.075,unit([x+z*h*.8,.2,z-x*h*.8]),N,g.range(-.07,.07)+.06-j*.015)}}return s.done()},
  bare:(g)=>{const s=new Soup(),grow=(a,d,l,r,n)=>{const m=mad(mad(a,d,l*.5),[g.range(-1,1),0,g.range(-1,1)],l*.08),b=mad(a,d,l);s.add(shapes.tube([a,m,b],{r:[r,r*.82,r*.6],sides:n>1?6:4,steps:2}),0);if(!n)return;for(let i=0,k=n>1?3:2;i<k;i++){const t=(i+g.next()*.6)/k*TAU,w=g.range(.5,.85);grow(b,unit([d[0]+Math.sin(t)*w,d[1]*.8+.25,d[2]+Math.cos(t)*w]),l*g.range(.58,.74),r*.58,n-1)}};grow([0,-.01,0],[g.range(-.05,.05),1,g.range(-.05,.05)],.4,.034,3);return s.done()},
  // Blades of grass. Radius 1, height 1.
  grass:(g,q)=>{const s=new Soup(),n=q>500?22:12;for(let i=0;i<n;i++){const a=i*2.39996,r=Math.sqrt((i+.5)/n)*.8,x=Math.sin(a)*r,z=Math.cos(a)*r,h=g.range(.55,1),b=g.range(0,TAU),w=.13,k=h*g.range(.2,.5),S=[Math.cos(b)*w,0,-Math.sin(b)*w],D=[Math.sin(b)*k,0,Math.cos(b)*k],N=unit([x*.4,1,z*.4]),t=g.range(-.08,.08),A=s.dot([x-S[0],0,z-S[2]],N),B=s.dot([x+S[0],0,z+S[2]],N),m=[x+D[0]*.35,h*.6,z+D[2]*.35],C=s.dot([m[0]+S[0]*.7,m[1],m[2]+S[2]*.7],N),E=s.dot([m[0]-S[0]*.7,m[1],m[2]-S[2]*.7],N),T=s.dot([x+D[0],h,z+D[2]],N);s.f.push(A,B,C,A,C,E,E,C,T);s.c.push(t-.14,t-.05,t+.1)}return s.done()},
  petals:(g)=>{const s=new Soup();for(let i=0;i<6;i++){const a=i/6*TAU;s.leaf([Math.sin(a)*.1,0,Math.cos(a)*.1],[Math.sin(a),.28,Math.cos(a)],.95,[0,1,0],unit([Math.sin(a)*.3,1,Math.cos(a)*.3]),g.range(-.05,.05)+i%2*.05,.12)}return s.done()},
  stem:()=>{const s=new Soup();for(const [x,z] of [[.05,0],[0,.05]]){const N=[0,1,0],A=s.dot([-x,0,-z],N),B=s.dot([x,0,z],N),C=s.dot([x*.6,1,z*.6],N),D=s.dot([-x*.6,1,-z*.6],N);s.f.push(A,B,C,A,C,D);s.c.push(-.05,.05)}s.leaf([0,.25,0],[.3,.5,.06],.16,[0,1,0],[0,1,0],.05);s.leaf([0,.4,0],[-.24,.66,-.1],.14,[0,1,0],[0,1,0],.02);return s.done()},
  // A boulder: a ball cut by planes, with worn corners. Radius 1.
  rock:(g,q)=>{const s=new Soup(),planes=Array.from({length:15},(_,i)=>{const y=1-2*(i+.5)/15,w=Math.sqrt(1-y*y),a=i*2.39996+g.range(-.5,.5);return [unit([Math.cos(a)*w+g.range(-.3,.3),y+g.range(-.25,.25),Math.sin(a)*w+g.range(-.3,.3)]),g.range(.62,.95)]}),m=ball(q>500?3:2);for(let i=0;i<m.v.length;i+=3){const d=unit([m.v[i],m.v[i+1],m.v[i+2]]);let r=1.1;for(const [n,k] of planes){const c=dot(n,d);if(c>.05)r=Math.min(r,k/c)}r*=1+(ripple(d,3)-.5)*.05;m.v[i]=d[0]*r;m.v[i+1]=d[1]*r;m.v[i+2]=d[2]*r}
    s.add(m,i=>{const y=(m.v[m.f[i*3]*3+1]+m.v[m.f[i*3+1]*3+1]+m.v[m.f[i*3+2]*3+1])/3;return y*.09+((i*37)%11/11-.5)*.05},.45);return s.done()},
  cloud:(g)=>{const s=new Soup(),P=[[0,.1,0,.52,.62],[-.42,-.06,.06,.38,.44],[.42,-.04,-.06,.42,.48],[-.75,-.18,-.04,.24,.28],[.78,-.18,.05,.24,.28],[.12,-.05,.3,.36,.4],[-.14,-.06,-.28,.34,.4]];P.forEach((q,i)=>s.mass([q[0],q[1]*.6,q[2]],[q[3],q[4],q[3]],12,8,.02,{skip:p=>P.some((o,j)=>j!==i&&((p[0]-o[0])/o[3])**2+((p[1]-o[1]*.6)/o[4])**2+((p[2]-o[2])/o[3])**2<.92),bump:n=>n[1]<-.2?1+(n[1]+.2)*.55:1+g.next()*.03}));return s.done()}
}
const ripple=(d,f)=>{let a=0,w=.5;for(let i=0;i<3;i++){a+=(Math.sin(d[0]*f*1.7+d[1]*f*2.3+i*4)*Math.sin(d[1]*f*1.9-d[2]*f*2.1+i*2)*.5+.5)*w;w*=.5;f*=2.1}return a/.875}
function ball(n){let v=[[0,1,0],[1,0,0],[0,0,1],[-1,0,0],[0,0,-1],[0,-1,0]],f=[[0,2,1],[0,3,2],[0,4,3],[0,1,4],[5,1,2],[5,2,3],[5,3,4],[5,4,1]];for(let k=0;k<n;k++){const m=new Map(),mid=(a,b)=>{const q=a<b?a+','+b:b+','+a;if(!m.has(q)){m.set(q,v.length);v.push(unit([v[a][0]+v[b][0],v[a][1]+v[b][1],v[a][2]+v[b][2]]))}return m.get(q)};f=f.flatMap(([a,b,c])=>{const x=mid(a,b),y=mid(b,c),z=mid(c,a);return [[a,x,z],[b,y,x],[c,z,y],[x,y,z]]})}return {v:v.flat(),f:f.flat()}}
// Mountains and cliffs: a skin over a rough shape. High faces can wear snow or grass in a form of their own.
function rough(kind,seed,high){
  const g=random(seed),off=[g.range(0,50),g.range(0,50)],N=(x,z)=>{let a=0,w=.5,f=1;for(let i=0;i<5;i++){const s=(p,q)=>{let h=Math.imul(p,374761393)+Math.imul(q,668265263)+Math.imul(seed+i,69069)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296},X=x*f+off[0],Z=z*f+off[1],p=Math.floor(X),q=Math.floor(Z),u=X-p,v=Z-q,c=u*u*(3-2*u),d=v*v*(3-2*v),t=(s(p,q)*(1-c)+s(p+1,q)*c)*(1-d)+(s(p,q+1)*(1-c)+s(p+1,q+1)*c)*d;a+=(1-Math.abs(t*2-1))*w;w*=.5;f*=2.05}return a/.97}
  const v=[],f=[],s=new Soup()
  if(kind==='mountain'){const R=22,A=40;for(let j=0;j<=R;j++)for(let i=0;i<A;i++){const r=(j/R)**.85,a=i/A*TAU,x=Math.sin(a)*r,z=Math.cos(a)*r,k=N(x*2.1,z*2.1),y=Math.max(-.02,(1-r)**1.25*(.52+k*.62)+(1-r)*r*(k-.45)*.75);v.push(x*(1+(k-.5)*.1),j===R?-.03:Math.min(1,y),z*(1+(k-.5)*.1))}for(let j=0;j<R;j++)for(let i=0;i<A;i++){const a=j*A+i,b=j*A+(i+1)%A,c=a+A,d=b+A;f.push(a,c,d,a,d,b)}}
  else{const W=26,H=11;for(let j=0;j<=H+4;j++)for(let i=0;i<=W;i++){const x=i/W*2-1,t=Math.min(1,j/H),e=1-Math.abs(x)**6,k=N(x*2.6,t*1.3+3),back=j>H?(j-H)/4:0,q=N(x*3+9,2),y=j>H?.86+q*.14*(1-back*.4):t*(.86+q*.14),z=j>H?.35-back*1.3+(k-.5)*.12*(1-back):.62-t*.28+(k-.5)*.6*e+Math.floor(t*4+k)*-.035;v.push(x*(1-.05*t),(j?y:-.06)*(.35+.65*e),z*(.3+.7*e))}for(let j=0;j<H+4;j++)for(let i=0;i<W;i++){const a=j*(W+1)+i,b=a+1,c=a+W+1,d=c+1;f.push(a,b,d,a,d,c)}}
  const pick=[];for(let i=0;i<f.length;i+=3){const P=[0,1,2].map(k=>{const x=f[i+k]*3;return [v[x],v[x+1],v[x+2]]}),n=unit(cross([0,1,2].map(k=>P[1][k]-P[0][k]),[0,1,2].map(k=>P[2][k]-P[0][k]))),y=(P[0][1]+P[1][1]+P[2][1])/3,top=kind==='mountain'?y>.52+((i*31)%17/17-.5)*.12&&n[1]>.32:n[1]>.72&&y>.5;if(high===undefined||top===high)pick.push(f[i],f[i+1],f[i+2])}
  s.add({v,f:pick},i=>((i*53)%13/13-.5)*.07);return s.done()
}
const cache=new Map()
// kind, a variant from 0, and how many leaves. The same key always gives the same shape.
function form(kind,variant=0,leaves=900){
  const key=kind+'.'+variant+(MAKE[kind]?.length>1?'.'+leaves:'');if(!cache.has(key)){const [base,part]=kind.split('_');cache.set(key,base==='mountain'||base==='cliff'?rough(base,hash(base)+variant*97,part===undefined?undefined:part==='top'):MAKE[kind](random(hash(kind)+variant*7919),leaves))}
  return [key,cache.get(key)]
}
module.exports={form,Soup,puffs}
