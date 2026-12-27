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
  const j=k=>rng.range(-k,k),ring=(n,y,R,r,h,a0)=>Array.from({length:n},(_,i)=>{const a=(i+a0)/n*TAU+j(.32);return [Math.sin(a)*R*(1+j(.18)),y+j(.075),Math.cos(a)*R*(1+j(.18)),r*(1+j(.26)),h*(1+j(.22))]})
  if(kind==='tall')return [[0,.48,0,.7,.46],...ring(3,.2,.24,.66,.2,0),...ring(3,.46,.2,.62,.22,.5),...ring(3,.7,.14,.5,.2,.2),[j(.08),.87,j(.08),.32,.13]]
  if(kind==='low')return [[0,.42,0,.58,.42],...ring(5,.28,.54,.42,.28,0),...ring(4,.52,.34,.38,.27,.5),[j(.1),.72,j(.1),.36,.24]]
  if(kind==='flat')return [[0,.52,0,.5,.34],...ring(7,.42,.66,.32,.22,0),...ring(5,.62,.42,.34,.22,.5),...ring(3,.82,.2,.28,.15,.2)]
  return [[0,.5,0,.46,.32],...ring(6,.24,.56,.31,.17,0),...ring(7,.46,.64,.3,.17,.5),...ring(6,.67,.46,.3,.17,.2),...ring(3,.84,.22,.25,.13,.6),[j(.1),.92,j(.1),.18,.08]]
}
function crown(rng,{kind='round',leaves=900,size,droop=.25,hull=9}={}){
  const s=new Soup(),few=leaves<400,P=few?puffs(kind,rng).filter((_,i)=>i%2===0||i<1).map(q=>[q[0],q[1],q[2],q[3]*1.3,q[4]*1.3]):puffs(kind,rng);if(few)hull=leaves<200?5:6;else if(leaves<1000)hull=Math.min(hull,7);const deep=(p,skip,k)=>P.some((q,i)=>i!==skip&&((p[0]-q[0])/q[3]/k)**2+((p[1]-q[1])/q[4]/k)**2+((p[2]-q[2])/q[3]/k)**2<1)
  // The dark inside, uneven, so that light seems to go through the leaves in front of it.
  P.forEach((q,i)=>s.mass([q[0],q[1],q[2]],[q[3]*.68,q[4]*.68,q[3]*.68],hull,Math.max(4,hull*.6|0),-.22,{skip:p=>deep(p,i,.7),bump:n=>.8+.24*Math.abs(Math.sin(n[0]*5+i)*Math.cos(n[2]*6+n[1]*4+i*2))}))
  // Leaves come in small groups that leave one twig, not one by one: the edge of the crown is loose and light passes.
  const area=P.map(q=>q[3]*(q[3]+q[4]*2)),all=area.reduce((a,b)=>a+b,0),K=leaves>1200?4:3,L=size??Math.sqrt(27/leaves)
  P.forEach((q,i)=>{const n=Math.round(leaves*2.5*area[i]/all/K);for(let k=0;k<n;k++){
    const y=1-2*(k+.5)/n,w=Math.sqrt(1-y*y),a=k*2.39996+rng.range(-.5,.5),o=[Math.cos(a)*w,y,Math.sin(a)*w],e=rng.range(.8,1.12),p=[q[0]+o[0]*q[3]*e,q[1]+o[1]*q[4]*e,q[2]+o[2]*q[3]*e];if(deep(p,i,.94)||p[1]<.01)continue
    const N=unit([o[0]/q[3],o[1]/q[4],o[2]/q[3]]),big=unit([p[0],(p[1]-.45)*1.5,p[2]]),t0=(p[1]-.5)*.17+(e-.97)*.55+rng.range(-.03,.03)
    // The twig leans outside and a little down.
    let T=unit(cross(N,[rng.range(-1,1),rng.range(-.5,.5),rng.range(-1,1)]));T=unit([T[0]+N[0]*.45,T[1]+N[1]*.3-droop,T[2]+N[2]*.45]);const side=unit(cross(T,unit([N[0]+rng.range(-.3,.3),N[1]+.35,N[2]+rng.range(-.3,.3)]))),up=unit(cross(side,T)).map(x=>x*(1)),l=L*rng.range(.8,1.2)
    for(let m=0;m<K;m++){const f=K===4?[-.75,.75,-.35,.4][m]:[-.7,.7,0][m],g=K===4?[0,.12,.55,.75][m]:[0,.15,.6][m],b0=mad(p,T,g*l*.9),d=unit([T[0]*(1-Math.abs(f)*.5)+side[0]*f+up[0]*rng.range(-.25,.25),T[1]*(1-Math.abs(f)*.5)+side[1]*f+up[1]*rng.range(-.25,.25)-.1,T[2]*(1-Math.abs(f)*.5)+side[2]*f+up[2]*rng.range(-.25,.25)]),z=l*rng.range(.8,1.15),face=unit([up[0]+rng.range(-.5,.5),up[1]+rng.range(-.25,.55),up[2]+rng.range(-.5,.5)])
      s.leaf(b0,[b0[0]+d[0]*z,b0[1]+d[1]*z*.75,b0[2]+d[2]*z],z*.52,face,unit([N[0]*.6+big[0]*.55+face[0]*.3,N[1]*.6+big[1]*.55+face[1]*.3+.12,N[2]*.6+big[2]*.55+face[2]*.3]),t0+rng.range(-.06,.06),.16)}
  }})
  return s.done()
}
// Trunk with roots and branches that reach the masses. Height 1, the crown starts at `from`.
function trunk(rng,{from=.42,r=.034,lean=.05,to=.8,arms=5,wide=.3,sides=7}={}){
  const s=new Soup(),bend=rng.range(-lean,lean),b2=rng.range(-lean,lean),line=[[0,-.02,0],[bend*.3,from*.45,b2*.2],[bend,from,b2],[bend*.6,to,b2*.4]]
  s.add(shapes.tube(line,{r:[r*1.75,r*1.12,r*.98,r*.9,r*.78,r*.55,r*.2],sides,steps:3}),0)
  for(let i=0;i<4;i++){const a=i/4*TAU+rng.range(-.4,.4);s.add(shapes.tube([[0,.055,0],[Math.sin(a)*r*1.5,.016,Math.cos(a)*r*1.5],[Math.sin(a)*r*3,-.02,Math.cos(a)*r*3]],{r:[r*.85,r*.6,r*.2],sides:4,steps:1}),-.05)}
  for(let i=0;i<arms;i++){const a=i/arms*TAU+rng.range(-.35,.35),y=from*rng.range(.8,1.15),L=wide*rng.range(.55,.8),up=rng.range(.1,.2);s.add(shapes.tube([[bend*y/from*.9,y,b2*y/from*.9],[bend+Math.sin(a)*L*.5,y+up*.75,b2+Math.cos(a)*L*.5],[bend+Math.sin(a)*L,y+up*1.35,b2+Math.cos(a)*L]],{r:[r*.62,r*.42,r*.14],sides:4,steps:2}),.03)}
  return s.done()
}
// Small projected crowns share a dark core and tapered sprays. No per-leaf parts.
function leafSprig(g,q){
  const s=new Soup()
  s.mass([0,.45,0],[.68,.39,.66],q<50?5:7,q<50?3:5,-.2,{bump:()=>g.range(.87,1.11)})
  for(let i=0;i<q;i++){
    const a=i*2.39996,y=g.range(-.8,1),r=Math.sqrt(1-y*y)
    const n=[Math.sin(a)*r,y,Math.cos(a)*r],h=g.range(.72,1.05)
    const root=[n[0]*.52,.45+y*.29,n[2]*.52],tip=[n[0]*h,.45+y*.48,n[2]*h]
    const face=unit([g.range(-.6,.6),1,g.range(-.6,.6)])
    s.leaf(root,tip,g.range(.15,.35)*Math.min(1.65,Math.sqrt(104/q)),face,unit(mad(n,face,.48)),g.range(-.13,.18)+y*.08)
  }
  return s.done()
}
// Hanging foliage: a tapered rachis carrying paired, folded leaflets.
// Low-detail forms retain the silhouette and use fewer leaf pairs.
function frond(g,q){
  const s=new Soup(),stems=q>100?9:5,pairs=q>100?9:6
  for(let j=0;j<stems;j++){
    const a=j*2.39996,r=g.range(.46,.98),len=g.range(.66,1)
    const at=t=>[Math.cos(a)*r*t,-len*(.15*t+.85*t*t),Math.sin(a)*r*t]
    s.add(shapes.tube([at(0),at(.5),at(1)],{sides:3,r:[.018,.01,.003],smooth:false}),-.34)
    for(let i=1;i<=pairs;i++){
      const t=i/(pairs+1),root=at(t)
      for(const sign of [-1,1]){
        const l=g.range(.1,.23)*(q>100?1:1.4)*(1-.36*t)
        const angle=a+sign*g.range(.67,1.4)
        const dir=unit([Math.cos(angle),g.range(-1.65,-.1),Math.sin(angle)])
        const n=unit([Math.cos(a),g.range(.18,1.23),Math.sin(a)])
        const face=unit([g.range(-.4,.4),1,g.range(-.4,.4)])
        s.leaf(root,mad(root,dir,l),l*g.range(.36,.66),face,n,g.range(-.16,.27),.23)
      }
    }
  }
  return s.done()
}
const MAKE={
  frond,
  leafSprig,
  round:(g,q)=>crown(g,{leaves:q}),tall:(g,q)=>crown(g,{kind:'tall',leaves:q,droop:-1.3,size:Math.sqrt(26/q)}),low:(g,q)=>crown(g,{kind:'low',leaves:q,hull:8}),flat:(g,q)=>crown(g,{kind:'flat',leaves:q}),
  trunk:(g)=>trunk(g),slim:(g)=>trunk(g,{from:.5,r:.024,arms:4,wide:.24}),mast:(g)=>trunk(g,{from:.5,r:.019,arms:0,to:.94,lean:.008}),stub:(g)=>trunk(g,{from:.2,r:.03,arms:0,to:.5}),
  // Pine: rings of hanging branches, each one a large leaf with small ones at its sides.
  pine:(g,q)=>{const s=new Soup(),T=Math.max(7,Math.min(15,Math.round(Math.sqrt(q)/3.6))),m=Math.max(6,Math.min(11,Math.round(q/T/16))),pairs=q>900?5:3;s.add(shapes.lathe([[.4,.0],[.34,.1],[.02,.95]],{sides:8}),-.3)
    for(let k=0;k<T;k++){const u=k/(T-1),y=.015+u*.91,R=((1-u)**.9*.98+.05)*g.range(.93,1.05),c=Math.max(5,Math.round(m*(1-u*.4)));for(let i=0;i<c;i++){const a=(i+k*.5)/c*TAU+g.range(-.16,.16),d=[Math.sin(a),0,Math.cos(a)],S=[d[2],0,-d[0]],r=R*g.range(.8,1.1),drop=(.05+.07*(1-u))*g.range(.7,1.3),t0=(u-.5)*.1+g.range(-.045,.045),at=t=>[d[0]*r*t,y+.07*(1-t)-drop*Math.sin(t*1.9)+.028*t*t*t,d[2]*r*t],N=unit([d[0]*.7,.95,d[2]*.7])
      // One branch: needles in pairs, shorter to the end, that hang a little at both sides.
      for(let j=0;j<pairs;j++){const t=.2+j/pairs*.72,o=at(t),l=r*(.36-.2*t)+.02;for(const h of [-1,1])s.leaf(o,[o[0]+(d[0]*.75+S[0]*h*.75)*l,o[1]-.012-l*.16,o[2]+(d[2]*.75+S[2]*h*.75)*l],l*.42,unit([S[0]*h*.35+d[0]*.2,1,S[2]*h*.35+d[2]*.2]),unit([N[0]+S[0]*h*.45,N[1],N[2]+S[2]*h*.45]),t0+(t-.5)*.16+g.range(-.03,.03),-.12)}
      const p=at(.72),e=at(1.02);s.leaf(p,e,r*.12,unit([d[0]*.2,1,d[2]*.2]),N,t0+.1,-.12)}}
    for(let i=0;i<4;i++){const a=i/4*TAU;s.leaf([0,.9,0],[Math.sin(a)*.05,.955,Math.cos(a)*.05],.03,[0,1,0],[Math.sin(a)*.5,.8,Math.cos(a)*.5],.08)}s.leaf([0,.91,0],[.0,1,0],.035,[0,0,1],[0,1,0],.1);return s.done()},
  // Palm leaves around the top of the trunk. Radius 1, y 0 is where they start.
  palm:(g,q)=>{const s=new Soup(),n=q>500?12:9,k=q>500?13:8;for(let i=0;i<n;i++){const a=i/n*TAU+g.range(-.16,.16),lift=g.range(.24,.5)*(i%2?1:.6),d=[Math.sin(a),0,Math.cos(a)],S=[d[2],0,-d[0]],at=t=>[d[0]*t,lift*Math.sin(t*2.2)-.42*t*t*t,d[2]*t];let b=at(0);for(let j=1;j<=6;j++){const e=at(j/6);s.leaf(b,mad(e,d,.03),.03,[0,1,0],[0,1,0],.12);b=e}
      for(let j=1;j<=k;j++){const t=.1+j/k*.88,o=at(t),L=.36*Math.sin(Math.PI*Math.min(1,.16+t*.86))**.7+.05;for(const h of [-1,1])s.leaf(o,[o[0]+(S[0]*h*.8+d[0]*.55)*L,o[1]-L*.42,o[2]+(S[2]*h*.8+d[2]*.55)*L],.075,unit([S[0]*h*.3,1,S[2]*h*.3]),unit([S[0]*h*.45+d[0]*.3,1,S[2]*h*.45+d[2]*.3]),g.range(-.08,.08)+(t-.5)*.1)}}return s.done()},
  palmtrunk:(g)=>{const s=new Soup(),k=g.range(.07,.16),n=13,R=y=>.03*(1-y*.35)+.006,at=y=>[Math.sin(y*1.35)*k,y,0];for(let i=0;i<n;i++){const a=at(i/n),b=at((i+1)/n+.012);s.add(shapes.tube([a,b],{r:[R(i/n)*1.02,R(i/n)*1.22],sides:8,smooth:false}),i%2?.05:-.04)}s.add(shapes.tube([[0,-.02,0],[0,.05,0]],{r:[.055,.034],sides:8,smooth:false}),0);const o=s.done();o.top=at(1);return o},
  // Weeping: a flat crown and long threads of small leaves.
  willow:(g,q)=>{const s=new Soup(),c=crown(g,{kind:'low',leaves:q*.4,droop:.9});for(let i=0;i<c.v.length;i++)s.v.push(i%3===1?.52+c.v[i]*.48:c.v[i]*.82);s.n.push(...c.n);s.f.push(...c.f);s.c.push(...c.c)
    // Each branch leaves the crown, bends over and hangs, with narrow leaves on both sides.
    const n=Math.max(26,Math.round(Math.sqrt(q)*1.15)),w=Math.max(8,Math.min(16,Math.round(q/n/2.2)));for(let i=0;i<n;i++){const a=i*2.39996+g.range(-.2,.2),r=.42+.5*Math.sqrt((i+.5)/n)*g.range(.86,1.08),L=g.range(.42,.82)*(.6+r*.42),y0=.9-r*r*.34+g.range(-.04,.04),x=Math.sin(a),z=Math.cos(a),S=[z,0,-x],at=t=>{const o=r*(.7+.3*Math.min(1,t*3.2)-.05*Math.max(0,t-.4));return [x*o+S[0]*Math.sin(t*3+i)*.025,y0+.05*Math.sin(Math.min(1,t*3.2)*3.14)-L*Math.max(0,t-.12)*1.13,z*o+S[2]*Math.sin(t*3+i)*.025]},N=unit([x,.4,z]),t0=g.range(-.06,.06)
      for(let j=0;j<w;j++){const t=(j+.4)/w,p=at(t),h=j%2?1:-1,l=.1*g.range(.75,1.15)*(1-t*.3);s.leaf(p,[p[0]+(S[0]*h*.45+x*.18)*l,Math.max(.01,p[1]-l*.95),p[2]+(S[2]*h*.45+z*.18)*l],l*.3,unit([x+S[0]*h*.3,.25,z+S[2]*h*.3]),N,t0+g.range(-.05,.05)+.07-t*.13,.1)}}return s.done()},
  bare:(g)=>{const s=new Soup(),grow=(a,d,l,r,n)=>{const m=mad(mad(a,d,l*.5),[g.range(-1,1),0,g.range(-1,1)],l*.08),b=mad(a,d,l);s.add(shapes.tube([a,m,b],{r:[r,r*.82,r*.6],sides:n>1?6:4,steps:2}),0);if(!n)return;for(let i=0,k=n>1?3:2;i<k;i++){const t=(i+g.next()*.6)/k*TAU,w=g.range(.5,.85);grow(b,unit([d[0]+Math.sin(t)*w,d[1]*.8+.25,d[2]+Math.cos(t)*w]),l*g.range(.58,.74),r*.58,n-1)}};grow([0,-.01,0],[g.range(-.05,.05),1,g.range(-.05,.05)],.4,.034,3);return s.done()},
  // Blades of grass. Radius 1, height 1.
  // A tuft: thin blades of different heights that bend to the outside. Radius 1, height 1.
  grass:(g,q)=>{const s=new Soup(),n=q>500?46:q>250?26:12;for(let i=0;i<n;i++){const a=i*2.39996+g.range(-.3,.3),r=Math.sqrt((i+.5)/n)*.62,x=Math.sin(a)*r,z=Math.cos(a)*r,h=g.range(.45,1)*(1-r*.35),b=a+g.range(-.9,.9),w=.05*g.range(.8,1.3),k=h*g.range(.15,.6),S=[Math.cos(b)*w,0,-Math.sin(b)*w],D=[Math.sin(b)*k,0,Math.cos(b)*k],N=unit([D[0]*.6,1,D[2]*.6]),t=g.range(-.1,.1),P=(u,o)=>s.dot([x+D[0]*u*u+S[0]*o,h*(u-.12*u*u*(k/h)),z+D[2]*u*u+S[2]*o],N),A=P(0,-1),B=P(0,1),C=P(.5,.8),E=P(.5,-.8),T=P(1,0);s.f.push(A,B,C,A,C,E,E,C,T);s.c.push(t-.16,t-.07,t+.1)}return s.done()},
  petals:(g)=>{const s=new Soup();for(let i=0;i<6;i++){const a=i/6*TAU;s.leaf([Math.sin(a)*.1,0,Math.cos(a)*.1],[Math.sin(a),.28,Math.cos(a)],.95,[0,1,0],unit([Math.sin(a)*.3,1,Math.cos(a)*.3]),g.range(-.05,.05)+i%2*.05,.12)}return s.done()},
  stem:()=>{const s=new Soup();for(const [x,z] of [[.05,0],[0,.05]]){const N=[0,1,0],A=s.dot([-x,0,-z],N),B=s.dot([x,0,z],N),C=s.dot([x*.6,1,z*.6],N),D=s.dot([-x*.6,1,-z*.6],N);s.f.push(A,B,C,A,C,D);s.c.push(-.05,.05)}s.leaf([0,.25,0],[.3,.5,.06],.16,[0,1,0],[0,1,0],.05);s.leaf([0,.4,0],[-.24,.66,-.1],.14,[0,1,0],[0,1,0],.02);return s.done()},
  // A boulder: broken by planes, then worn: soft edges, small hollows and cracks. Radius 1.
  rock:(g,q)=>{const s=new Soup(),planes=Array.from({length:13},(_,i)=>{const y=1-2*(i+.5)/13,w=Math.sqrt(1-y*y),a=i*2.39996+g.range(-.5,.5);return [unit([Math.cos(a)*w+g.range(-.35,.35),y+g.range(-.3,.3),Math.sin(a)*w+g.range(-.35,.35)]),g.range(.6,.96)]}),m=ball(q>500?4:q>300?3:2),off=g.range(0,40),dark=[]
    for(let i=0;i<m.v.length;i+=3){const d=unit([m.v[i],m.v[i+1],m.v[i+2]]);let r=1.08,near=9;for(const [n,k] of planes){const c=dot(n,d);if(c>.05){const e=k/c;near=Math.min(near,Math.abs(e-r));const h=Math.max(0,.1-Math.abs(e-r))/.1;r=Math.min(r,e)-h*h*.1*.25}}
      const a=ripple([d[0]+off,d[1],d[2]],3.1),b=ripple([d[0],d[1]+off,d[2]],8.3),c=1-Math.abs(ripple([d[2]+off,d[0],d[1]],2.2)*2-1),crack=Math.max(0,c-.93)/.07;r*=1+(a-.5)*.11+(b-.5)*.045-crack*.05;dark.push(-crack*.16+(b-.5)*.1);m.v[i]=d[0]*r;m.v[i+1]=d[1]*r;m.v[i+2]=d[2]*r}
    s.add(m,i=>{const y=(m.v[m.f[i*3]*3+1]+m.v[m.f[i*3+1]*3+1]+m.v[m.f[i*3+2]*3+1])/3;return y*.1+(dark[m.f[i*3]]+dark[m.f[i*3+1]]+dark[m.f[i*3+2]])/3});return s.done()},
  bead:(g)=>{const s=new Soup(),m=ball(1);s.add(m,0);return s.done()},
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
Object.assign(MAKE,require('./mineral.cjs')(Soup,{ball,ripple}))
const cache=new Map()
// kind, a variant from 0, and how many leaves. The same key always gives the same shape.
function form(kind,variant=0,leaves=900){
  const key=kind+'.'+variant+(MAKE[kind]?.length>1?'.'+leaves:'');if(!cache.has(key)){const [base,part]=kind.split('_');const seed=hash(base)+variant*7919;cache.set(key,base==='mountain'||base==='cliff'?rough(base,hash(base)+variant*97,part===undefined?undefined:part==='top'):MAKE[kind](random(seed),leaves,seed))}
  return [key,cache.get(key)]
}
const skin=v=>{form('meteor_body',v);return require('./mineral.cjs').skin(hash('meteor')+v*7919)}
module.exports={form,Soup,puffs,ball,ripple,skin}
