'use strict'
// Are the pieces really joined? Looks at the finished shapes: what does not touch anything, what floats, what stands inside
// another thing. Small faults are closed here, at no cost for the model. Only what needs a decision becomes a line of text.
const {bounds,app,add,soil}=require('./geom.cjs')
const back=(r,[x,y,z])=>[r[0]*x+r[3]*y+r[6]*z,r[1]*x+r[4]*y+r[7]*z,r[2]*x+r[5]*y+r[8]*z],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.hypot(a[0],a[1],a[2])
// Closest point of a triangle.
function onTri(p,a,b,c){
  const ab=sub(b,a),ac=sub(c,a),ap=sub(p,a),d1=dot(ab,ap),d2=dot(ac,ap);if(d1<=0&&d2<=0)return a
  const bp=sub(p,b),d3=dot(ab,bp),d4=dot(ac,bp);if(d3>=0&&d4<=d3)return b
  const vc=d1*d4-d3*d2;if(vc<=0&&d1>=0&&d3<=0){const v=d1/(d1-d3);return [a[0]+ab[0]*v,a[1]+ab[1]*v,a[2]+ab[2]*v]}
  const cp=sub(p,c),d5=dot(ab,cp),d6=dot(ac,cp);if(d6>=0&&d5<=d6)return c
  const vb=d5*d2-d1*d6;if(vb<=0&&d2>=0&&d6<=0){const w=d2/(d2-d6);return [a[0]+ac[0]*w,a[1]+ac[1]*w,a[2]+ac[2]*w]}
  const va=d3*d6-d5*d4;if(va<=0&&d4-d3>=0&&d5-d6>=0){const w=(d4-d3)/(d4-d3+d5-d6);return [b[0]+(c[0]-b[0])*w,b[1]+(c[1]-b[1])*w,b[2]+(c[2]-b[2])*w]}
  const q=1/(va+vb+vc),v=vb*q,w=vc*q;return [a[0]+ab[0]*v+ac[0]*w,a[1]+ab[1]*v+ac[1]*w,a[2]+ab[2]*v+ac[2]*w]
}
// One piece ready to be asked: near(p) gives the closest point of its skin and if p is inside.
class Body{
  constructor(p,scene){
    this.p=p;this.b=bounds([p]);this.solid=!!p.size
    if(p.size)return
    const F=p.form?scene.forms[p.form]:null,V=F?F.v:p.v,s=p.s??[1,1,1],n=V.length/3,W=Array(n);for(let i=0;i<n;i++)W[i]=add(p.p,app(p.r,[V[i*3]*s[0],V[i*3+1]*s[1],V[i*3+2]*s[2]]))
    this.W=W;this.f=F?F.f:p.f;const k=this.f.length/3,d=this.b.hi.map((x,i)=>x-this.b.lo[i]);this.cell=Math.max(...d)/Math.max(2,Math.min(14,Math.cbrt(k)))||1;this.grid=null
  }
  cells(){if(this.grid)return this.grid;const g=this.grid=new Map(),c=this.cell;for(let t=0;t<this.f.length;t+=3){const P=[this.W[this.f[t]],this.W[this.f[t+1]],this.W[this.f[t+2]]],lo=[0,1,2].map(a=>Math.floor((Math.min(P[0][a],P[1][a],P[2][a])-this.b.lo[a])/c)),hi=[0,1,2].map(a=>Math.floor((Math.max(P[0][a],P[1][a],P[2][a])-this.b.lo[a])/c));for(let i=lo[0];i<=hi[0];i++)for(let j=lo[1];j<=hi[1];j++)for(let k=lo[2];k<=hi[2];k++){const q=i*4096*4096+j*4096+k;(g.get(q)??g.set(q,[]).get(q)).push(t)}}return g}
  points(n=48){
    if(this.pts)return this.pts;const o=[],p=this.p
    if(p.size){const [w,h,d]=p.size.map(x=>x/2),R=(x,y,z)=>o.push(add(p.p,app(p.r,[x*w,y*h,z*d])));if(p.k==='box'||p.k==='wedge'){for(const x of [-1,-.33,.33,1])for(const y of p.k==='wedge'?[-1]:[-1,-.33,.33,1])for(const z of [-1,-.33,.33,1])if(p.k==='wedge'||Math.max(Math.abs(x),Math.abs(y),Math.abs(z))===1)R(x,y,z);if(p.k==='wedge')for(const x of [-1,0,1])for(const t of [0,.33,.66,1])R(x,t*2-1,t*2-1),R(x,t*2-1,1)}else if(p.k==='cyl')for(let i=0;i<12;i++)for(const y of [-1,-.5,0,.5,1]){const a=i/12*6.283;R(Math.sin(a),y,Math.cos(a));if(Math.abs(y)===1)R(Math.sin(a)*.5,y,Math.cos(a)*.5)}else for(let i=0;i<40;i++){const y=1-2*(i+.5)/40,q=Math.sqrt(1-y*y);R(Math.sin(i*2.4)*q,y,Math.cos(i*2.4)*q)}}
    else{const k=this.f.length/3,step=Math.max(1,Math.floor(k/n));for(let t=0;t<k;t+=step){const [a,b,c]=[0,1,2].map(j=>this.W[this.f[t*3+j]]);o.push([(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3,(a[2]+b[2]+c[2])/3])}const m=this.W.length,s=Math.max(1,Math.floor(m/(n*1.5)));for(let i=0;i<m;i+=s)o.push(this.W[i]);for(let a=0;a<3;a++){let l=this.W[0],h=l;for(const q of this.W){if(q[a]<l[a])l=q;if(q[a]>h[a])h=q}o.push(l,h)}}
    return this.pts=o
  }
  // [distance to the skin (below 0 inside), closest point]. far: do not look further than this.
  near(q,far=Infinity){
    const p=this.p
    if(p.size){
      const l=back(p.r,sub(q,p.p)),h=p.size.map(x=>x/2),out=(c,d)=>[d,add(p.p,app(p.r,c))]
      if(p.k==='ball'){const m=Math.hypot(l[0]/h[0],l[1]/h[1],l[2]/h[2])||1e-6,c=l.map(x=>x/m);return out(c,(m<1?-1:1)*len(sub(l,c)))}
      if(p.k==='cyl'){const r=Math.hypot(l[0]/h[0],l[2]/h[2])||1e-6,k=Math.min(1,1/r),c=[l[0]*k,Math.max(-h[1],Math.min(h[1],l[1])),l[2]*k];if(r<1&&Math.abs(l[1])<h[1]){const side=(1-r)*Math.min(h[0],h[2]),cap=h[1]-Math.abs(l[1]);return side<cap?out([l[0]/r,l[1],l[2]/r],-side):out([l[0],Math.sign(l[1]||1)*h[1],l[2]],-cap)}return out(c,len(sub(l,c)))}
      if(p.k==='wedge'){const a=[-h[0],-h[1],-h[2]],b=[-h[0],-h[1],h[2]],c=[-h[0],h[1],h[2]],[x,y,z]=l,n=Math.hypot(h[1],h[2]),s=(y*h[2]-z*h[1])/n;if(Math.abs(x)<=h[0]&&y>=-h[1]&&z<=h[2]&&s<=0){const e=[[h[0]-Math.abs(x),[Math.sign(x||1)*h[0],y,z]],[y+h[1],[x,-h[1],z]],[h[2]-z,[x,y,h[2]]],[-s,[x,y-s*h[2]/n,z+s*h[1]/n]]].sort((p,q)=>p[0]-q[0])[0];return out(e[1],-e[0])}let best=null;const X=Math.max(-h[0],Math.min(h[0],x)),k=onTri([X,y,z],[X,a[1],a[2]],[X,b[1],b[2]],[X,c[1],c[2]]);best=[X,k[1],k[2]];return out(best,len(sub(l,best)))}
      const c=l.map((x,i)=>Math.max(-h[i],Math.min(h[i],x)));if(l.every((x,i)=>Math.abs(x)<h[i])){const e=h.map((x,i)=>x-Math.abs(l[i])),a=e.indexOf(Math.min(...e));const k=[...l];k[a]=Math.sign(l[a]||1)*h[a];return out(k,-e[a])}return out(c,len(sub(l,c)))
    }
    const g=this.cells(),c=this.cell,o=[0,1,2].map(a=>Math.floor((q[a]-this.b.lo[a])/c)),seen=new Set();let best=far,at=null
    const top=[0,1,2].map(a=>Math.ceil((this.b.hi[a]-this.b.lo[a])/c)),max=Math.min(40,Math.max(...o.map((x,a)=>Math.max(Math.abs(x),Math.abs(top[a]-x)))))
    for(let r=0;r<=max&&(r-1)*c<best;r++)for(let i=o[0]-r;i<=o[0]+r;i++)for(let j=o[1]-r;j<=o[1]+r;j++)for(let k=o[2]-r;k<=o[2]+r;k++){if(Math.max(Math.abs(i-o[0]),Math.abs(j-o[1]),Math.abs(k-o[2]))!==r||i<0||j<0||k<0)continue;const l=g.get(i*4096*4096+j*4096+k);if(l)for(const t of l)if(!seen.has(t)){seen.add(t);const e=onTri(q,this.W[this.f[t]],this.W[this.f[t+1]],this.W[this.f[t+2]]),d=len(sub(q,e));if(d<best){best=d;at=e}}}
    if(!at)return [best,null];return [this.inside(q)?-best:best,at]
  }
  inside(q){ // how many faces a line to one side goes through
    for(let a=0;a<3;a++)if(q[a]<this.b.lo[a]||q[a]>this.b.hi[a])return false
    const g=this.cells(),c=this.cell,j=Math.floor((q[1]+1.7e-5-this.b.lo[1])/c),k=Math.floor((q[2]+2.3e-5-this.b.lo[2])/c),y=q[1]+1.7e-5,z=q[2]+2.3e-5,seen=new Set();let n=0
    for(let i=Math.floor((q[0]-this.b.lo[0])/c);i<=Math.ceil((this.b.hi[0]-this.b.lo[0])/c);i++)for(const t of g.get(i*4096*4096+j*4096+k)??[])if(!seen.has(t)){seen.add(t);const [A,B,C]=[this.W[this.f[t]],this.W[this.f[t+1]],this.W[this.f[t+2]]],d=(B[1]-A[1])*(C[2]-A[2])-(B[2]-A[2])*(C[1]-A[1]);if(Math.abs(d)<1e-14)continue;const u=((y-A[1])*(C[2]-A[2])-(z-A[2])*(C[1]-A[1]))/d,v=((B[1]-A[1])*(z-A[2])-(B[2]-A[2])*(y-A[1]))/d;if(u<0||v<0||u+v>1)continue;if(A[0]+(B[0]-A[0])*u+(C[0]-A[0])*v>q[0])n++}
    return n%2===1
  }
}
// How far apart two pieces are, and from where to where. Below 0 they go into each other.
function gap(A,B,far=Infinity){
  let best=[far,null,null];for(const [a,b,swap] of [[A,B,0],[B,A,1]])for(const q of a.points()){let m=0;for(let i=0;i<3;i++)m+=Math.max(0,b.b.lo[i]-q[i],q[i]-b.b.hi[i])**2;if(Math.sqrt(m)>=best[0])continue;const [d,at]=b.near(q,Math.max(.01,best[0]===Infinity?1e9:best[0]));if(at&&d<best[0]){best=swap?[d,at,q]:[d,q,at];if(d<0)return best}}
  // From the closest samples, go back and forth between the two skins: long pieces that cross far from their corners meet here.
  const two=A.solid&&B.solid;let q=best[2]??(two?B.p.p:null);if(q)for(let i=0;i<(two?40:8);i++){const [da,a]=A.near(q,best[0]===Infinity?1e9:best[0]*1.5+.1);if(!a)break;if(da<=0)return [Math.min(da,-1e-9),a,q];const [db,c]=B.near(a,best[0]===Infinity?1e9:best[0]*1.5+.1);if(!c)break;if(db<=0)return [Math.min(db,-1e-9),a,c];const step=len(sub(c,q));if(db<best[0])best=[db,a,c];q=c;if(step<1e-4)break}
  return best
}
const boxGap=(a,b)=>{let m=0;for(let i=0;i<3;i++)m+=Math.max(0,a.lo[i]-b.hi[i],b.lo[i]-a.hi[i])**2;return Math.sqrt(m)}
// Families of pieces that touch. pre: a name for pieces that already belong together.
function families(bodies,tol,pre){
  const n=bodies.length,up=bodies.map((_,i)=>i),root=i=>{while(up[i]!==i)i=up[i]=up[up[i]];return i},first=new Map();if(pre)bodies.forEach((b,i)=>{const k=pre(b.p);if(k===undefined)return;if(first.has(k))up[root(i)]=root(first.get(k));else first.set(k,i)})
  const by=[...bodies.keys()].sort((a,b)=>bodies[a].b.lo[0]-bodies[b].b.lo[0]);for(let x=0;x<n;x++){const i=by[x],A=bodies[i];for(let y=x+1;y<n;y++){const j=by[y],B=bodies[j];if(B.b.lo[0]>A.b.hi[0]+tol)break;if(root(i)===root(j)||boxGap(A.b,B.b)>tol)continue;if(gap(A,B,tol*1.001)[0]<=tol)up[root(i)]=root(j)}}
  const out=new Map();bodies.forEach((b,i)=>{const r=root(i);(out.get(r)??out.set(r,[]).get(r)).push(b)});return [...out.values()]
}
const mass=l=>{const b=bounds(l.map(x=>x.p));return len(sub(b.hi,b.lo))+l.length*1e-6}
function shift(scene,parts,d){const uses=new Set();for(const p of parts){p.p=p.p.map((x,i)=>x+d[i]);if(p.u&&!uses.has(p.u)){uses.add(p.u);const u=scene.uses[p.u-1];u.p=u.p.map((x,i)=>x+d[i])}}}
// The height of the finished ground.
const ground=scene=>scene.land&&((x,z)=>soil(scene.land,x,z))
// Loose pieces of things that the recipe builds by hand. Gives what it closed and what it could not.
function join(scene,parts,{fix=true,others,label=p=>p.kit&&scene.groups[p.g]?scene.groups[p.g].split('/').at(-1):(p.m[0]==='#'?'':p.m+' ')+({cyl:'cylinder',mesh:'shape'}[p.k]??p.k)}={}){
  const list=parts.filter(p=>!p.ray);if(list.length<2||list.length>4000)return {closed:[],loose:[]}
  const all=bounds(list),size=len(sub(all.hi,all.lo)),tol=Math.max(.004,size*.0012),bodies=list.map(p=>new Body(p,scene)),closed=[],loose=[];let F=families(bodies,tol,p=>p.kit)
  if(F.length<2)return {closed,loose}
  // What stands on the same floor is held by the floor.
  const low=Math.max(tol,Math.min(.12,(all.hi[1]-all.lo[1])*.02)),land=ground(scene),stands=l=>l.some(b=>b.b.lo[1]<=(land?Math.max(all.lo[1],land((b.b.lo[0]+b.b.hi[0])/2,(b.b.lo[2]+b.b.hi[2])/2)):0)+low),grounded=F=>{const a=F.filter(stands);return a.length>1?[a.flat(),...F.filter(l=>!stands(l))]:F}
  F.sort((a,b)=>mass(b)-mass(a))
  // Many equal blocks with even gaps, as in a ring made of boxes: each one gets a little longer, towards its neighbours.
  const single=F.filter(l=>l.length===1&&['box','cyl'].includes(l[0].p.k));if(fix&&single.length>=4){let n=0;for(const [b] of single){for(const [c] of single){if(c===b||boxGap(b.b,c.b)>Math.max(...b.p.size)*.35)continue;const g=gap(b,c,Math.max(...b.p.size)*.35);if(!g[1]||g[0]<=tol)continue;const d=back(b.p.r,sub(g[2],g[1])),a=[0,1,2].reduce((m,i)=>Math.abs(d[i])>Math.abs(d[m])?i:m,0);if(Math.abs(d[a])<g[0]*.75||g[0]>b.p.size[a]*.35)continue;b.want=b.want??[0,0,0];b.want[a]=Math.max(b.want[a],g[0]*1.06+tol)}}
    for(const [b] of single)if(b.want){b.p.size=b.p.size.map((x,i)=>x+b.want[i]);n++}if(n){closed.push(n+' blocks of '+label(single[0][0].p)+' now touch');for(const l of single)l[0]=new Body(l[0].p,scene);F=families(F.flat(),tol,p=>p.kit)}}
  F=grounded(F).sort((a,b)=>mass(b)-mass(a))
  const main=F[0];for(const l of F.slice(1)){
    let best=[Infinity];for(const a of l)for(const b of main){if(boxGap(a.b,b.b)>=best[0])continue;const g=gap(a,b,best[0]);if(g[1]&&g[0]<best[0])best=g}
    const own=mass(l),d=best[0];if(!best[1]||d<=tol){main.push(...l);continue}
    const name=label(l[0].p),to=label(main[0].p),n=l.length>1?name+' ('+l.length+' pieces)':name
    if(fix&&d<=Math.max(size*.03,Math.min(own*.3,size*.09))){const v=sub(best[2],best[1]),k=(d+Math.min(own*.05,size*.006)+tol)/d;shift(scene,l.map(x=>x.p),v.map(x=>x*k));closed.push(n+' moved '+Math.round(d*k*100)/100+' to touch');main.push(...l.map(x=>new Body(x.p,scene)))}
    else if(others&&others.some(p=>!parts.includes(p)&&l.some(a=>{const b=bounds([p]);return boxGap(a.b,b)<=tol&&gap(a,new Body(p,scene),tol*2)[0]<=tol})))main.push(...l)
    else loose.push((l[0].p.kit||!scene.groups?.[l[0].p.g]?'':scene.groups[l[0].p.g]+': ')+n+' is '+Math.round(d*100)/100+' away from the rest'+(to!==name?' ('+to+')':''))
  }
  return {closed,loose}
}
// Props that may step aside, what they may not stand in, and what may hang in the air.
const PROP={tree:o=>Math.min(7,(o.h??16)*({pine:.27,cypress:.13,willow:.42,acacia:.46,palm:.2}[o.style]??.33)*.62),bush:o=>(o.r??1.8)*.8,rock:o=>(o.r??2.5)*.6,lamp:()=>.6,bench:o=>(o.w??6)/2,table:()=>2.6,crates:()=>2.6,barrel:()=>1.4,cart:()=>4,sign:()=>1,mushroom:()=>1.5,crystal:o=>(o.h??5)*.3,flowers:()=>1,grass:()=>.6},BUILT=new Set(['house','tower','tiers','fountain','wall','stall','gate','arch','well','pillar']),AIR=new Set(['cloud','garland','banner','crown','roof','skirt','beam','band','gem','bridge','deck','boat','gallery','path','cracks','floor','water'])
// Goes over a whole scene. units: the pieces of the kit in it, {name,i,n,o,p}. Gives lines for what only the recipe can settle.
function settle(scene,units,{ground,wet=()=>false,moves}={}){
  const notes=[],out=[],named=new Map(),say=(k,t)=>{const x=named.get(k);if(x)x.n++;else{const q={t,n:1};named.set(k,q);notes.push(q)}},parts=u=>scene.parts.slice(u.i,u.n),r2=x=>Math.round(x*10)/10
  const built=units.filter(u=>BUILT.has(u.name)).map(u=>({u,l:parts(u).filter(p=>!p.ray&&!p.soft).map(p=>({p,b:bounds([p])}))})).filter(x=>x.l.length).map(x=>({...x,b:{lo:[0,1,2].map(i=>Math.min(...x.l.map(q=>q.b.lo[i]))),hi:[0,1,2].map(i=>Math.max(...x.l.map(q=>q.b.hi[i])))}}))
  // How deep a round place goes into what is built, seen from above, up to the height of a person.
  const into=(x,z,r,y,skip)=>{let deep=0,who=null;for(const w of built){if(w.u===skip||x+r<w.b.lo[0]||x-r>w.b.hi[0]||z+r<w.b.lo[2]||z-r>w.b.hi[2])continue;for(const {p,b} of w.l){if(b.lo[1]>y+7||b.hi[1]<y+.5||x+r<b.lo[0]||x-r>b.hi[0]||z+r<b.lo[2]||z-r>b.hi[2])continue;let d;if(p.size&&Math.abs(p.r[4])>.98){const dx=x-p.p[0],dz=z-p.p[2],a=Math.abs(p.r[0]*dx+p.r[6]*dz)-p.size[0]/2,c=Math.abs(p.r[2]*dx+p.r[8]*dz)-p.size[2]/2;d=r-(a>0&&c>0?Math.hypot(a,c):Math.max(a,c))}else{const a=Math.max(b.lo[0]-x,x-b.hi[0]),c=Math.max(b.lo[2]-z,z-b.hi[2]);d=r-(a>0&&c>0?Math.hypot(a,c):Math.max(a,c))}if(d>deep){deep=d;who=w}}}return [deep,who]}
  units.forEach((u,k)=>{
    const f=PROP[u.name];if(!f)return;let m=moves?.[k];const [x,y,z]=u.p
    if(!moves){const r=f(u.o)*u.s,[d,w]=into(x,z,r,y);if(d<=Math.max(.25,r*.25))return
      if(!u.free){say('in'+u.name+w.u.label,u.label+' stands inside '+w.u.label);return}
      for(let q=1;q<=7&&!m;q++)for(let a=0;a<12;a++){const X=x+Math.sin(a*.5236)*q*1.6,Z=z+Math.cos(a*.5236)*q*1.6;if(into(X,Z,r,ground(X,Z))[0]>.05||wet(X,Z))continue;m=[r2(X-x),r2(Z-z)];break}
      if(!m){say('in'+u.name+w.u.label,u.label+' stands inside '+w.u.label);return}}
    if(m){out[k]=m;shift(scene,parts(u),[m[0],ground(x+m[0],z+m[1])-ground(x,z),m[1]])}
  })
  for(const w of built)for(const v of built)if(v.u.i>w.u.i&&w.u.name===v.u.name&&w.u.name!=='wall'){const d=[0,2].map(a=>Math.min(w.b.hi[a],v.b.hi[a])-Math.max(w.b.lo[a],v.b.lo[a]));if(d.every(x=>x>0)&&d[0]*d[1]>.6*Math.min(...[w,v].map(q=>(q.b.hi[0]-q.b.lo[0])*(q.b.hi[2]-q.b.lo[2]))))say('two'+w.u.name,'two '+w.u.label+' stand in the same place')}
  // In the air with nothing under it.
  for(const u of units){if(AIR.has(u.name)||!u.high||u.within)continue;const l=parts(u);if(!l.length)continue;const b=bounds(l),x=(b.lo[0]+b.hi[0])/2,z=(b.lo[2]+b.hi[2])/2,h=b.lo[1]-ground(x,z);if(h<.5)continue
    const near=scene.parts.filter((p,i)=>(i<u.i||i>=u.n)&&!p.ray&&boxGap(bounds([p]),b)<.3);if(near.length)continue;if(h<1.2)shift(scene,l,[0,-h-.05,0]);else say('air'+u.name,u.label+' floats '+r2(h)+' studs above the ground')}
  return {lines:notes.map(q=>q.t+(q.n>1?' ('+q.n+' times)':'')),moves:out}
}
// Two faces of different things on the same plane flicker. The smaller one comes out by a hair, and so do its twins in the
// copies of the same thing, so that copies stay equal.
function flicker(parts,mats,uses){
  const flat=parts.filter(p=>p.k==='box'&&!p.ray),cell=16,twins=new Map(),name=new Map(),count=new Map();let total=0
  for(const p of parts)if(p.u&&uses){const i=count.get(p.u)??0;count.set(p.u,i+1);const k=uses[p.u-1].key+'|'+uses[p.u-1].s+'|'+i;name.set(p,k);(twins.get(k)??twins.set(k,[]).get(k)).push(p)}
  for(const grow of [.024,.014,.034]){
    const grid=new Map(),B=new Map();flat.forEach(p=>{const b=bounds([p]);B.set(p,b);for(let i=Math.floor(b.lo[0]/cell);i<=Math.floor(b.hi[0]/cell);i++)for(let j=Math.floor(b.lo[2]/cell);j<=Math.floor(b.hi[2]/cell);j++){const k=i+','+j;(grid.get(k)??grid.set(k,[]).get(k)).push(p)}})
    const todo=new Map()
    for(const l of grid.values()){l.sort((p,q)=>B.get(p).lo[1]-B.get(q).lo[1]);for(let i=0;i<l.length;i++)for(let j=i+1;j<l.length;j++){
      const a=l[i],b=l[j],A=B.get(a),C=B.get(b);if(C.lo[1]>A.hi[1]+.002)break;if(a.m===b.m&&!mats?.[a.m]?.vary||boxGap(A,C)>.002)continue
      if(![0,1,2].every(c=>a.r[c]*b.r[c]+a.r[3+c]*b.r[3+c]+a.r[6+c]*b.r[6+c]>.99999))continue
      const d=back(a.r,sub(b.p,a.p));for(let c=0;c<3;c++)for(const x of [d[c]+(b.size[c]-a.size[c])/2,-d[c]+(b.size[c]-a.size[c])/2])if(Math.abs(x)<.003&&[0,1,2].every(q=>q===c||(a.size[q]+b.size[q])/2-Math.abs(d[q])>.04)){const s=a.size[0]*a.size[1]*a.size[2]<b.size[0]*b.size[1]*b.size[2]?a:b,k=(name.get(s)??'')+c;if(!name.has(s))todo.set(s,(todo.get(s)??new Set()).add(c));else todo.set(k,[name.get(s),c]);break}
    }}
    if(!todo.size)break
    for(const [k,v] of todo){if(typeof k==='string'){for(const p of twins.get(v[0]))p.size=p.size.map((x,q)=>q===v[1]?x+grow:x)}else for(const c of v)k.size=k.size.map((x,q)=>q===c?x+grow:x);total++}
  }
  return total
}
// A piece wholly inside a solid one is never seen. It only costs.
function hidden(scene,parts,opaque){
  const solid=parts.filter(p=>['box','cyl'].includes(p.k)&&opaque(p)&&Math.min(...p.size)>.3).map(p=>({p,b:bounds([p])})).sort((a,b)=>a.b.lo[0]-b.b.lo[0]),gone=new Set()
  for(const p of parts){if(!p.size||p.light||p.u)continue;const b=bounds([p]);for(const s of solid){if(s.b.lo[0]>b.lo[0])break;if(s.p===p||gone.has(s.p)||[0,1,2].some(i=>s.b.lo[i]>b.lo[i]||s.b.hi[i]<b.hi[i]))continue;const B=s.body??=new Body(s.p,scene);if(new Body(p,scene).points().every(q=>B.near(q)[0]<-.004)){gone.add(p);break}}}
  return gone
}
module.exports={settle,flicker,hidden,Body,gap,families,join,shift,boxGap}
