'use strict'
// Random things put together by hand, with small mistakes, and an independent look at the finished triangles: is it one
// piece? It shares no code with make/joints.cjs, that closes the gaps.
// node scripts/random-things.cjs [HOW MANY of each kind] [parts]
const {build}=require('../make/program.cjs'),{triangles}=require('../make/render.cjs')
let S=1;const R=()=>{S=Math.imul(S^S>>>15,2246822507)+0x9e3779b9|0;let t=S;t=Math.imul(t^t>>>16,2246822519);t^=t>>>13;return (t>>>0)/4294967296},r=(a,b)=>a+(b-a)*R(),pick=l=>l[Math.floor(R()*l.length)],f=x=>x.toFixed(3)
const G=d=>f(r(-.1,4)*d) // the pieces overlap a little, touch, or leave a gap that a person would see
const makers={
  tower(){let y=0,s='';for(let i=0;i<4+R()*5;i++){const h=r(.5,2.5),w=r(1,3),k=pick(['box','cyl','lathe','extrude']);y+=+G(.09);s+=k==='box'?`box([${f(w)},${f(h)},${f(w)}],[0,${f(y)},0],'stone');`:k==='cyl'?`cyl(${f(w/2)},${f(h)},[0,${f(y)},0],'wood');`:k==='lathe'?`lathe([[${f(w/2)},0],[${f(w*.6)},${f(h/2)}],[${f(w*.4)},${f(h)}]],{mat:'gold',at:[0,${f(y)},0]});`:`extrude([[${f(-w/2)},0],[${f(w/2)},0],[${f(w*.4)},${f(h)}],[${f(-w*.4)},${f(h)}]],{depth:${f(w*.5)},mat:'metal',at:[0,${f(y)},0]});`;y+=h}return s},
  ringOfBlocks(){const n=6+Math.floor(R()*24),q=r(3,9),w=2*q*Math.tan(Math.PI/n)*r(.86,1.04);return `ring(${n},${f(q)},(a,i)=>box([${f(w)},${f(r(.6,2))},${f(r(.6,1.6))}],[0,0,0],i%2?'stone':'gold'))`},
  chain(){let s='',a=[0,1,0];for(let i=0;i<5+R()*5;i++){const b=[a[0]+r(-2,2),a[1]+r(.4,2),a[2]+r(-2,2)];s+=R()<.5?`tube([${JSON.stringify(a)},${JSON.stringify(a.map((x,j)=>(x+b[j])/2+r(-.2,.2)))},${JSON.stringify(b)}],{r:${f(r(.12,.4))},mat:'gold'});`:`rod(${JSON.stringify(a)},${JSON.stringify(b)},${f(r(.12,.4))},'metal');`;a=b.map(x=>x+r(-.05,.05));if(R()<.4)s+=`ball(${f(r(.3,.7))},${JSON.stringify(a)},'crystal');`}return s},
  legs(){const w=r(3,8),d=r(2,6),h=r(2,4),t=r(.2,.5);return `box([${f(w)},${f(t)},${f(d)}],[0,${f(h+ +G(.1))},0],'wood');`+[[-1,-1],[1,-1],[-1,1],[1,1]].map(([x,z])=>`box([.4,${f(h)},.4],[${f(x*(w/2-.4))},0,${f(z*(d/2-.4))}],'wooddark');`).join('')+`box([${f(w)},${f(h)},.3],[0,${f(h+t)},${f(-d/2+.15+ +G(.08))}],'wood')`},
  turned(){let s='',y=0;for(let i=0;i<5;i++){const h=r(1,2.4),z=r(-28,28);s+=`box([${f(r(1,2))},${f(h)},${f(r(1,2))}],[${f(r(-.4,.4))},${f(y+ +G(.1))},${f(r(-.4,.4))}],'stone',{rz:${f(z)},ry:${f(r(0,90))}});`;y+=h*.92}return s},
  sword(){const L=r(4,7),w=r(.5,1.1);return `inflate([[${f(-w/2)},0],[${f(w/2)},0],[${f(w*.4)},${f(L*.8)}],[0,${f(L)}],[${f(-w*.4)},${f(L*.8)}]],{depth:.25,profile:'bevel',mat:'steel',at:[0,${f(1.9+ +G(.08))},0]});box([${f(r(1.4,2.6))},.35,.5],[0,1.55,0],'gold');cyl(.18,1.4,[0,${f(.15-+G(.06))},0],'leather');ball(.3,[0,0,0],'gold');inflate([[-.3,-.3],[.3,-.3],[0,.4]],{depth:.2,mat:'crystal',at:[0,1.75,${f(.25+ +G(.1))}]})`},
  small(){const n=4+Math.floor(R()*6);return `ball(3,[0,3,0],'rock');repeat(${n},i=>{const a=i*2.4,h=.8-i/${n}*1.4,q=Math.sqrt(Math.max(0,1-h*h));ball(${f(r(.3,.8))},[Math.sin(a)*q*${f(3+r(-.1,.35))},3+h*3,Math.cos(a)*q*3.1],'crystal')})`}
}
function islands(scene){
  const size0=(()=>{const T=triangles(scene);let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(let i=0;i<T.V.length;i++){const a=i%3;lo[a]=Math.min(lo[a],T.V[i]);hi[a]=Math.max(hi[a],T.V[i])}return {T,d:Math.hypot(...hi.map((x,i)=>x-lo[i])),low:lo[1]}})(),{T,d,low}=size0
  // Points of every part, dense, in a grid. Two parts are one when points of them are closer than the grid of samples.
  const step=d/90,cell=step*1.0,by=new Map(),n=scene.parts.length,up=[...Array(n).keys()],root=i=>{while(up[i]!==i)i=up[i]=up[up[i]];return i}
  // which part has each triangle: draw parts one by one
  const pts=scene.parts.map(p=>{const t=triangles({...scene,parts:[p]}),o=[];for(let k=0;k<t.V.length;k+=9){const a=[t.V[k],t.V[k+1],t.V[k+2]],b=[t.V[k+3],t.V[k+4],t.V[k+5]],c=[t.V[k+6],t.V[k+7],t.V[k+8]],m=Math.min(60,Math.ceil(Math.max(Math.hypot(...a.map((x,i)=>x-b[i])),Math.hypot(...a.map((x,i)=>x-c[i])),Math.hypot(...b.map((x,i)=>x-c[i])))/step));for(let i=0;i<=m;i++)for(let j=0;j<=m-i;j++)o.push([0,1,2].map(q=>a[q]+(b[q]-a[q])*i/m+(c[q]-a[q])*j/m))}return o})
  pts.forEach((l,i)=>{for(const q of l){const K=q.map(x=>Math.floor(x/cell));for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(let c=-1;c<2;c++){const e=by.get((K[0]+a)+','+(K[1]+b)+','+(K[2]+c));if(e)for(const [j,w] of e)if(root(j)!==root(i)&&Math.hypot(w[0]-q[0],w[1]-q[1],w[2]-q[2])<step*.95)up[root(i)]=root(j)}const k=K.join(',');const e=by.get(k)??by.set(k,[]).get(k);if(!e.some(x=>x[0]===i))e.push([i,q])}})
  // Inside another solid counts as joined: seen by a part whose every point is within the box of another is rare here.
  const floor=pts.map(l=>Math.min(...l.map(q=>q[1]))<low+step),F=new Map();for(let i=0;i<n;i++){const k=root(i);F.set(k,(F.get(k)??false)||floor[i])}
  return {total:F.size,air:[...F.values()].filter(x=>!x).length,parts:n}
}
const thing=(kind,i)=>{S=i*7919+kind.length*104729+1;return makers[kind]()}
if(require.main===module){
  const N=+process.argv[2]||40,coarse=process.argv.includes('parts');let bad=0,told=0,all=0,fixed=0
  for(const k of Object.keys(makers))for(let i=0;i<N;i++){const code=thing(k,i),s=build(code,{coarse}),q=islands(s);all++;if(s.fixed?.closed)fixed++;if(q.air)if(s.check?.length)told++;else{bad++;console.log(k,i,JSON.stringify(q),code.slice(0,200))}}
  console.log(all+' things: '+fixed+' had gaps that were closed, '+told+' still have one and a line says so, '+bad+' have one and nothing says so');process.exitCode=bad?1:0
}
module.exports={islands,thing,kinds:Object.keys(makers)}
