'use strict'
// Pieces of a map. Each one takes a few options and gives many well made parts, in its own frame: front is +Z, bottom is y 0.
// Nothing here copies a known place. The recipe decides the place, the kit only knows how things are built.
const {rad}=require('./geom.cjs'),{form,puffs,skin}=require('./nature.cjs'),shapes=require('./shapes.cjs'),{curve}=shapes,{split,draw}=require('./mineral.cjs')
const kit={},num=(v,d)=>typeof v==='number'?v:d,pair=(v,d)=>Array.isArray(v)?v:typeof v==='number'?[v,v]:d
const K=(name,fields,fn,o={})=>{kit[name]={fields,fn:o.same?(b,e)=>{const {at,turn,scale,tilt,name:_,...own}=e;void at;void turn;void scale;void tilt;void _;b.same(name+JSON.stringify(own),()=>fn(b,e))}:o.nature||o.alt?(b,e)=>{const w=b.alt;b.alt=1;try{return fn(b,e)}finally{b.alt=w}}:fn,...o}}
// Ground pieces register the height people walk on. Later pieces stand on it by themselves.
K('floor','size [w,d] or r, h .6, mat, edge MAT, edgew 1.5, tile STUDS, mat2 (checker), rings [[r,MAT]..]',(b,e)=>{
  const h=num(e.h,.6),m=e.mat??'ground',edge=e.edge,w=num(e.edgew,1.5)
  if(e.r){
    if(edge){b.cyl(e.r,h,[0,0,0],edge);b.cyl(e.r-w,h+.12,[0,0,0],m,{tone:0})}else b.cyl(e.r,h,[0,0,0],m,{tone:0})
    ;(e.rings??[]).forEach(([r,x],i)=>b.cyl(r,h+.12+(i+1)*.05,[0,0,0],x,{tone:0}))
    return {top:h+(edge?.12:0),r:e.r}
  }
  const [W,D]=pair(e.size,[40,40])
  if(!e.tile){b.box([W,h,D],[0,0,0],edge??m,{tone:0});if(edge)b.box([W-w*2,h+.12,D-w*2],[0,0,0],m,{tone:0});return {top:h+(edge?.12:0),size:[W,D]}}
  if(edge)b.box([W,h,D],[0,0,0],edge,{tone:0})
  const iw=W-(edge?w*2:0),id=D-(edge?w*2:0),t=Math.max(e.tile,Math.sqrt(iw*id/900)),nx=Math.max(1,Math.round(iw/t)),nz=Math.max(1,Math.round(id/t)),sx=iw/nx,sz=id/nz
  b.box([iw,h-.04,id],[0,0,0],e.gapmat??edge??'dark',{tone:0})
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++)b.box([sx-.22,h+.12,sz-.22],[-iw/2+sx*(i+.5),0,-id/2+sz*(j+.5)],e.mat2&&(i+j)%2?e.mat2:m)
  return {top:h+.12,size:[W,D]}
},{ground:1})
K('path','pts [[x,z]..], w 8, h .35, mat, edge MAT, stones 1',(b,e)=>{
  const w=num(e.w,8),h=num(e.h,.35),m=e.mat??'path';let pts=(e.pts??[[0,-20],[0,20]]).map(([x,z])=>[x,0,z])
  // On a land it follows the hills: short pieces, with the height evened out.
  if(b.land){
    const long=pts;pts=[];long.forEach((q,i)=>{const n=long[i+1];if(!n)return pts.push(q);const c=Math.max(1,Math.ceil(Math.hypot(n[0]-q[0],n[2]-q[2])/6));for(let k=0;k<c;k++)pts.push([q[0]+(n[0]-q[0])*k/c,0,q[2]+(n[2]-q[2])*k/c])})
    for(const q of pts)q[1]=b.height(q[0],q[2]);for(let r=0;r<3;r++){const y=pts.map(q=>q[1]);pts.forEach((q,i)=>{if(i&&i<pts.length-1)q[1]=(y[i-1]+2*y[i]+y[i+1])/4})}
    pts.forEach((q,i)=>{const n=pts[i+1]??q;b.level([(q[0]+n[0])/2,Math.min(q[1],n[1]),(q[2]+n[2])/2],[w/2+1,Math.hypot(n[0]-q[0],n[2]-q[2])/2+1],Math.atan2(n[0]-q[0],n[2]-q[2]),5)})
  }
  const deep=b.land?1.2:0
  pts.forEach(([x,y,z],i)=>{
    // Joints sit a hair lower, so no two faces share a plane.
    if(e.edge)b.cyl(w/2+.8,h-.14+deep,[x,y-deep,z],e.edge,{tone:0})
    b.cyl(w/2-.02,h-.03+deep,[x,y-deep,z],m,{tone:0})
    const n=pts[i+1]
    if(!n)return
    const flat=Math.hypot(n[0]-x,n[2]-z),dy=n[1]-y,len=Math.hypot(flat,dy),turn=Math.atan2(n[0]-x,n[2]-z)/rad
    b.frame((x+n[0])/2,(y+n[1])/2,(z+n[2])/2,turn,()=>{
      if(e.edge)b.box([w+1.6,h-.1+deep,len],[0,-deep,0],e.edge,{tone:0})
      b.box([w,h+deep,len],[0,-deep,0],m,{tone:0})
      if(e.stones!==0)for(let k=0,c=Math.min(60,b.land?Math.floor(len*w/26+b.rng.next()):Math.round(len*w/26));k<c;k++)b.box([b.rng.range(1.1,2.6),h+.05+k%4*.012+deep,b.rng.range(.9,2)],[b.rng.range(-w/2+1.4,w/2-1.4),-deep,b.rng.range(-len/2,len/2)],m,{ry:b.rng.range(-14,14),tone:.12})
    },1,[-Math.atan2(dy,flat)/rad,0])
  })
  return {top:h,pts:pts.map(q=>[q[0],q[2],q[1]]),w}
},{ground:1})
K('deck','size [w,d], h 1.2, mat, posts 1, rail 0|1',(b,e)=>{
  const [W,D]=pair(e.size,[12,30]),h=num(e.h,1.2),m=e.mat??'wood',n=Math.max(2,Math.round(D/1.7)),s=D/n
  for(let i=0;i<n;i++)b.box([W+b.rng.range(-.25,.25),.35,s-.16],[b.rng.range(-.1,.1),h-.35+b.rng.range(-.03,.03),-D/2+s*(i+.5)],m,{ry:b.rng.range(-.6,.6)})
  for(const x of [-1,1])b.box([.7,.62,D],[x*(W/2-1.2),h-.92,0],'wooddark')
  const c=Math.max(2,Math.round(D/9)+1)
  if(e.posts!==0)for(let i=0;i<c;i++)for(const x of [-1,1]){const z=-D/2+.6+(D-1.2)*i/(c-1);b.cyl(.45,h+5+(e.rail?3:1.1),[x*(W/2+.1),-5,z],'wooddark');b.cyl(.56,.35,[x*(W/2+.1),h+(e.rail?3:1.1)-.1,z],m)}
  if(e.rail)for(const x of [-1,1])for(const y of [1.3,2.5])b.box([.3,.35,D-.9],[x*(W/2+.1),h+y,0],m)
  return {top:h,size:[W,D]}
},{ground:1})
K('stairs','w 10, steps 6, rise 1, run 1.6, mat, side MAT',(b,e)=>{
  const w=num(e.w,10),n=num(e.steps,6),rise=num(e.rise,1),run=num(e.run,1.6),m=e.mat??'stone'
  for(let i=0;i<n;i++){b.box([w,rise*(n-i)-.14,run],[0,0,run*(i+.5)],m);b.box([w+.2,.18,run+.22],[0,rise*(n-i)-.16,run*(i+.5)+.05],e.side??'trim')}
  if(e.side)for(const x of [-1,1])b.wedge([.9,rise*n+.7,run*n],[x*(w/2+.45),0,run*n/2],e.side,{ry:180})
})
K('water','size [w,d] or r, mat, depth 3',(b,e)=>{
  const m=e.mat??'water',dep=num(e.depth,3),S=pair(e.size,[60,60]);b.pool(e.r?{k:'disc',r:e.r}:{k:'box',size:S},.1,dep)
  if(e.r){b.cyl(e.r,.6,[0,-dep,0],'waterbed',{tone:0});b.cyl(e.r,dep-.5,[0,-dep+.6,0],m,{soft:1,tone:0})}
  else{const [W,D]=pair(e.size,[60,60]);b.box([W,.6,D],[0,-dep,0],'waterbed',{tone:0});b.box([W,dep-.5,D],[0,-dep+.6,0],m,{soft:1,tone:0})}
  return {top:.1,wet:1,r:e.r,size:e.r?undefined:pair(e.size,[60,60])}
},{ground:1,low:1})
// The ground itself, changed by a word. They need land(...) first. Later pieces stand on the new ground.
const need=(b,n)=>{if(!b.land)throw Error(n+' changes the ground. Call land({size, h, mat}) before it')}
// Uneven all around, and the same at 0 and 360 degrees. Gives about -1 to 1.
const wobble=(b)=>{const k=[2,3,5,9].map((f,i)=>[f,b.rng.range(0,6.28),[.5,.3,.2,.12][i]]);return a=>k.reduce((s,[f,p,w])=>s+Math.sin(a*f+p)*w,0)}
const fade=u=>{const t=Math.max(0,Math.min(1,u));return t*t*(3-2*t)}
K('hill','r 30, h 12, flat 0..1 (level top), mat',(b,e)=>{need(b,'hill');const r=num(e.r,30),h=num(e.h,12),f=num(e.flat,0),w=wobble(b);b.land.shape(b.f,r*1.2,(d,a,y)=>{const u=d/(r*(1+w(a)*.12));if(u>=1)return;const k=f?fade((1-u)/(1-f*.85)):(1-u*u)**1.6;return [y+h*k*(f?1:1+w(a*1.7+d*.05)*.07),e.mat&&k>.08?e.mat:0]})},{shape:1})
K('crater','r 24, depth .34 (of r), rim .12 (of r), mat, dust MAT (rays around), rocks 10, glow MAT (hot bottom)',(b,e)=>{
  need(b,'crater');const r=num(e.r,24),D=r*num(e.depth,.34),L=r*num(e.rim,.12),m=e.mat??'rock',dust=e.dust??m,w=wobble(b),v=wobble(b),ray=b.rng.range(0,6.28),y0=b.f.p[1],peak=r>38?D*.32:0
  b.land.shape(b.f,r*2.6,(d,a,y)=>{
    const R=r*(1+w(a)*.07),u=d/R;if(u<1){const t=(1-u*u)**.8,step=Math.sin(u*9+w(a))*.035*(u>.35&&u<.95?1:0);return [y*(1-t)+y0*t-D*(t-step)+L*(1+v(a)*.45)*u**5+peak*Math.exp(-((u/.16)**2)),e.glow&&u<.34+w(a*2)*.05?e.glow:m]}
    const k=Math.exp(-(u-1)*3.6),q=Math.abs(Math.sin(a*4.5+ray+w(a)*.6))**5*(1.55-u*.5)+(1.28-u)*2.6+v(a*2)*.12;return [y+L*(1+v(a)*.45)*k*(1+w(a*3)*.12),q>.42?(u<1.12?m:dust):0]
  })
  const n=num(e.rocks,10);for(let i=0;i<n;i++){const a=(i+b.rng.next()*.8)/n*6.283,d=r*(i%3?b.rng.range(.98,1.6):b.rng.range(.55,.9)),x=Math.sin(a)*d,z=Math.cos(a)*d;b.frame(x,b.height(x,z),z,0,()=>kit.rock.fn(b,{r:r*b.rng.range(.03,.085)*(i%4?1:1.6),mat:m}))}
  if(e.glow)b.frame(0,b.height(0,0),0,0,()=>{b.ball(.5,[0,1.5,0],e.glow,{soft:1,light:[Math.min(60,r*1.6),2]})})
},{shape:1})
// The surface sits a little under the ground around it. The shore is sand unless told.
K('lake','r 20, depth 6, shore MAT, y (height of the water), mat',(b,e)=>{
  need(b,'lake');const r=num(e.r,20),D=num(e.depth,6),w=wobble(b),R=a=>r*(1+w(a)*.13),f=b.f.s;let low=Infinity;for(let i=0;i<24;i++){const a=i/24*6.283;low=Math.min(low,b.height(Math.sin(a)*R(a),Math.cos(a)*R(a)))}
  const Y=e.y===undefined?low-.5:(e.y-b.f.p[1])/b.f.s;b.shore(b.f,Y,r*1.55,(d,a)=>d-R(a),D,e.shore??'sand',e.y!==undefined)
  b.pool({k:'disc',r:r*1.2},Y,D);b.part('cyl',[r*2.4,.12,r*2.4],[0,Y-.12,0],e.mat??'water',{soft:1,tone:0});void f
},{wild:1})
K('river','pts [[x,z]..], w 14, depth 4, shore MAT, y (height of the water), mat',(b,e)=>{
  need(b,'river');const W=num(e.w,14),D=num(e.depth,4),line=curve((e.pts??[[-60,0],[0,6],[60,0]]).map(([x,z])=>[x,0,z]),6).map(q=>[q[0],q[2]]),w=wobble(b),far=(x,z)=>{let k=Infinity,at=0;for(let i=0;i<line.length-1;i++){const [ax,az]=line[i],dx=line[i+1][0]-ax,dz=line[i+1][1]-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1))),d=Math.hypot(x-ax-dx*t,z-az-dz*t);if(d<k){k=d;at=i+t}}return [k,at]}
  const Y=e.y===undefined?Math.min(...line.map(([x,z])=>b.height(x,z)))-.5:(e.y-b.f.p[1])/b.f.s,reach=Math.max(...line.map(q=>Math.hypot(...q)))+W*2.2
  b.shore(b.f,Y,reach,(d,a,x,z)=>{const [k,t]=far(x,z);return k-W/2*(1+w(t*.35)*.22)},D,e.shore??'sand',e.y!==undefined)
  const V=[],F=[];line.forEach(([x,z],i)=>{const a=line[Math.max(0,i-1)],c=line[Math.min(line.length-1,i+1)],l=Math.hypot(c[0]-a[0],c[1]-a[1])||1,nx=(c[1]-a[1])/l,nz=-(c[0]-a[0])/l;V.push(x+nx*W*.8,0,z+nz*W*.8,x-nx*W*.8,0,z-nz*W*.8);if(i){const k=i*2;F.push(k-2,k-1,k,k-1,k+1,k)}})
  b.pool({k:'line',pts:line,w:W*1.6},Y,D);b.mesh({v:V,f:F},e.mat??'water',{at:[0,Y,0],soft:1})
},{wild:1})
// Walls follow points. `open` [[x,z,width]..] leaves passages.
function run(e){
  if(e.pts)return e.closed?[...e.pts,e.pts[0]]:e.pts
  if(e.r){const n=num(e.sides,Math.max(8,Math.round(e.r/3)));return Array.from({length:n+1},(_,i)=>[Math.sin(i/n*2*Math.PI)*e.r,Math.cos(i/n*2*Math.PI)*e.r])}
  const [W,D]=pair(e.size,[60,60]).map(v=>v/2)
  return [[-W,D],[W,D],[W,-D],[-W,-D],[-W,D]]
}
// Pieces of each straight run that no opening covers: fn(centre along, length, isStart, isEnd).
function spans(b,e,fn){
  const pts=run(e),open=(e.open??[]).map(([x,z,w])=>[x,z,w/2])
  for(let i=0;i<pts.length-1;i++){
    const [ax,az]=pts[i],[bx,bz]=pts[i+1],len=Math.hypot(bx-ax,bz-az),ux=(bx-ax)/len,uz=(bz-az)/len
    let free=[[0,len]]
    for(const [x,z,h] of open){
      const t=(x-ax)*ux+(z-az)*uz
      if(Math.abs((x-ax)*uz-(z-az)*ux)>2.5||t<-h||t>len+h)continue
      free=free.flatMap(([a,c])=>t+h<=a||t-h>=c?[[a,c]]:[[a,t-h],[t+h,c]].filter(([p,q])=>q-p>.4))
    }
    b.frame(ax,0,az,Math.atan2(ux,uz)/rad,()=>free.forEach(([a,c])=>fn((a+c)/2,c-a,a,c,len)))
  }
}
function pier(b,x,z,h,t,m,cap,ball){
  b.box([t+.9,h+.5,t+.9],[x,0,z],m);b.box([t+1.5,.7,t+1.5],[x,0,z],cap);b.box([t+1.5,.55,t+1.5],[x,h+.5,z],cap)
  if(ball)b.ball((t+.6)/2,[x,h+1.05+(t+.6)/2,z],cap);else b.box([t+.6,.5,t+.6],[x,h+1.05,z],cap)
}
K('wall','pts|size|r, h 8, t 1.6, mat, cap MAT, every STUDS (piers), crenel 0|1, ball 0|1, open [[x,z,w]..]',(b,e)=>{
  const h=num(e.h,8),t=num(e.t,1.6),m=e.mat??'stone',cap=e.cap??'trim'
  spans(b,e,(mid,len,from,to)=>{
    b.box([t,h,len],[0,0,mid],m);b.box([t+.7,h*.12+.3,len+.16],[0,0,mid],e.base??cap)
    if(!e.crenel)b.box([t+.8,.6,len+.24],[0,h-.05,mid],cap)
    else{b.box([t+.5,.5,len+.24],[0,h-.05,mid],cap);const n=Math.max(1,Math.round(len/3.6)),s=len/n;for(let i=0;i<n;i++)b.box([t,1.7,s*.55],[0,h+.45,from+s*(i+.5)],m)}
    // A few raised stones keep a long face from looking empty.
    for(let k=0,c=Math.min(26,Math.round(len*h/46));k<c;k++)b.box([t+.22+k%3*.02,b.rng.range(.5,.95),b.rng.range(1.1,2.3)],[0,b.rng.range(h*.18+.3,h*.86),b.rng.range(from+1.3,to-1.3)],m,{tone:.14})
    const every=num(e.every,0)
    if(every){const n=Math.max(1,Math.round(len/every));for(let i=0;i<=n;i++)pier(b,0,from+len*i/n,h,t,m,cap,e.ball)}
  })
})
K('fence','pts|size|r, h 3.4, mat, style rail|picket|rope|iron, open [[x,z,w]..]',(b,e)=>{
  const h=num(e.h,3.4),m=e.mat??(e.style==='iron'?'metal':'wood'),s=e.style??'rail'
  spans(b,e,(mid,len,from,to)=>{
    const n=Math.max(1,Math.round(len/(s==='rope'?6:7)))
    for(let i=0;i<=n;i++){const z=from+len*i/n;b.box([.55,h+.3,.55],[0,0,z],m);b.box([.8,.25,.8],[0,h+.3,z],m)}
    if(s==='rope')for(let i=0;i<n;i++){const a=from+len*i/n,c=len/n;for(const y of [.55,.9])for(let k=0;k<3;k++){const q=u=>h*y-Math.sin(u*Math.PI)*.7;b.rod([0,q(k/3),a+c*k/3],[0,q((k+1)/3),a+c*(k+1)/3],.11,'rope')}}
    else for(const y of [.35,.8])b.box([.28,.4,len],[0,h*y,mid],m)
    if(s==='picket'||s==='iron'){const c=Math.round(len/(s==='iron'?1.1:1.25));for(let i=0;i<c;i++){const z=from+len*(i+.5)/c;b.box(s==='iron'?[.16,h+.5,.16]:[.22,h*.95,.8],[s==='iron'?0:.22,.1,z],m)}}
  })
})
K('hedge','pts|size|r, h 4, t 2.4, mat, open',(b,e)=>{
  const h=num(e.h,4),t=num(e.t,2.4),m=e.mat??'leaf'
  spans(b,e,(mid,len)=>{b.box([t,h,len],[0,0,mid],m);for(let i=0,n=Math.round(len/2.2);i<n;i++)b.box([t+b.rng.range(.15,.6),b.rng.range(.9,1.8),b.rng.range(1.3,2.6)],[0,b.rng.range(h*.15,h-.9),mid-len/2+len*(i+.5)/n],m,{tone:.14,soft:1})})
})
K('pillar','h 14, r 1.5, mat, trim MAT, square 0|1, broken 0|1',(b,e)=>{
  const r=num(e.r,1.5),m=e.mat??'stone',t=e.trim??'trim',h=num(e.h,14)*(e.broken?b.rng.range(.35,.75):1)
  b.box([r*3.2,.8,r*3.2],[0,0,0],t);b.cyl(r*1.35,.7,[0,.8,0],t)
  if(e.square)b.box([r*2,h-2.6,r*2],[0,1.5,0],m);else{b.cyl(r,h-2.6,[0,1.5,0],m);for(let i=0;i<8;i++)b.box([r*.28,h-2.7,r*.2],[Math.sin(i*45*rad)*r*.97,1.5,Math.cos(i*45*rad)*r*.97],m,{ry:i*45,tone:.07})}
  if(e.broken){b.box([r*1.3,r*.9,r*1.2],[r*.2,h-1.3,0],m,{rz:14,ry:30});b.box([r*1.2,r*.9,r*1.4],[r*2.05,0,r*1.1],m,{ry:40,rz:9});return}
  b.cyl(r*1.3,.6,[0,h-1.3,0],t);b.box([r*3,.8,r*3],[0,h-.75,0],t)
},{same:1})
K('arch','w 10, h 14, t 2.6, mat, trim MAT',(b,e)=>{
  const w=num(e.w,10),t=num(e.t,2.6),m=e.mat??'stone',c=e.trim??'trim',R=w/2,h=Math.max(num(e.h,14),R+4),leg=h-R-1.4,n=11
  for(const x of [-1,1]){b.box([2.2,leg,t],[x*(R+1.1),0,0],m);b.box([3,1.1,t+.8],[x*(R+1.1),0,0],c);b.box([2.9,.7,t+.7],[x*(R+1.1),leg-.5,0],c)}
  for(let i=0;i<n;i++){const a=(i+.5)/n*180,s=Math.sin(a*rad),k=Math.cos(a*rad),key=i===(n-1)/2;b.box([key?3:2.2,Math.PI*(R+2.2)/n*1.02,t+(key?.7:i%2?.16:0)],[k*(R+1.1),leg+s*(R+1.1)-Math.PI*(R+2.2)/n*.51,0],key?c:m,{rz:a})}
})
K('gate','w 14, h 15, mat, trim MAT  (beam gate, two posts and a curved top)',(b,e)=>{
  const w=num(e.w,14),h=num(e.h,15),m=e.mat??'accent',t=e.trim??'dark'
  for(const x of [-1,1]){b.rod([x*(w/2+.5),0,0],[x*w/2*.95,h-1.2+(w/2*.95/((w+7)/7))**2*.13,0],.85,m);b.cyl(1.3,1.6,[x*(w/2+.5),0,0],t)}
  b.box([w+2,1.1,1.1],[0,h*.72,0],m);b.box([1.6,h*.2,.7],[0,h*.76,0],t)
  for(let i=-3;i<=3;i++){const c=(w+7)/7,y=h-1.4+i*i*.13;b.box([c*1.05,1.15,1.7],[i*c,y,0],m,{rz:i*3.1,tone:0});b.box([c*1.07,.5,2.3],[i*c,y+1.1,0],t,{rz:i*3.1,tone:0})}
})
// A roof needs a roof's surface: a color on cloth or plastic gets tiles.
const ROOFS=/Tiles|Shingles|Wood|Slate|Metal|Grass|Foil|Plate|Snow|Ice|Glass|Neon|Sand|Rock|Cobble/
const tiled=(b,m)=>b.look&&!ROOFS.test(b.look(m).mat)?m+'~ClayRoofTiles':m
// Rows of tiles as one skin: each row starts a little outside the one under it, with a worn lip. ring(u) gives the line at
// height u, from the edge (0) to the top (1), always with the same number of points.
function courses(ring,n,lip=.3){
  const v=[],f=[],k=ring(0).length,put=l=>{const o=v.length/3;for(const q of l)v.push(...q);return o},link=(a,b)=>{for(let i=0;i<k;i++){const j=(i+1)%k;f.push(a+i,a+j,b+j,a+i,b+j,b+i)}}
  for(let r=0;r<n;r++){const A=ring(r/n),B=ring((r+1)/n),c=[0,1,2].map(x=>A.reduce((s,q)=>s+q[x],0)/k),out=(q,d,y)=>{const l=Math.hypot(q[0]-c[0],q[2]-c[2])||1;return [q[0]+(q[0]-c[0])/l*d,q[1]+y,q[2]+(q[2]-c[2])/l*d]}
    const a=put(A.map(q=>out(q,lip*.1,-lip*.55))),e=put(A.map(q=>out(q,lip*.34,-lip*.05))),d=put(A.map(q=>out(q,lip*.2,lip*.42))),z=put(B.map(q=>out(q,0,lip*.12)));link(a,e);link(e,d);link(d,z)}
  const o=v.length/3,T=ring(1),c=[0,1,2].map(x=>T.reduce((s,q)=>s+q[x],0)/k);for(const q of T)v.push(...q);v.push(...c);for(let i=0;i<k;i++)f.push(o+i,o+(i+1)%k,o+k);return {v,f,smooth:32}
}
// Roofs over a w x d body, starting at y.
function roof(b,w,d,y,o){
  const style=o.style??'gable',m=tiled(b,o.mat??'roof'),t=o.trim??'wooddark',over=o.over??1.4
  if(style==='none')return y
  if(style==='flat'){b.box([w+.8,.6,d+.8],[0,y,0],t);for(const [x,z,a,c] of [[0,1,w+1.6,.8],[0,-1,w+1.6,.8],[1,0,.8,d],[-1,0,.8,d]])b.box([a,1.7,c],[x*(w/2+.4),y+.1,z*(d/2+.4)],o.wall??'trim');return y+1.8}
  if(style==='gable'){
    const h=o.h??w*.45,half=w/2+over,sl=h*half/(w/2),len=Math.hypot(half,sl),ang=Math.atan2(sl,half)/rad,rows=Math.max(3,Math.round(len/2.3)),D=d+over*2,step=len/rows
    // Two wedges close each end wall. The body between them is hidden by the roof.
    for(const x of [-1,1])b.wedge([d-.1,h,w/2],[x*w/4,y,0],o.wall??'wall',{ry:-x*90,tone:0})
    if(b.solid)for(const x of [-1,1])for(let i=0;i<rows;i++){
      const u=(i+.5)*step,cx=x*(half-u*Math.cos(ang*rad)),cy=y+h-sl+u*Math.sin(ang*rad)
      b.box([step+.45,.42,D-(i%2)*.3],[cx,cy+.02,0],m,{rz:-x*(ang-4),tone:.09})
    }
    else for(const x of [-1,1]){ // one sheet for each side: rows of tiles with a lip, a little hollow in the middle as old roofs are
      const c=Math.max(5,Math.round(len/1.25)),v=[],f=[],nz=6,nx=Math.sin(ang*rad)*x,ny=Math.cos(ang*rad),P=(u,z,e)=>{const s=-.16*Math.sin(u*Math.PI)*(1-(2*z)**2*.5)*Math.min(1,len/9);return [x*(half-u*half)+nx*(e+s),y+h-sl+u*sl+ny*(e+s)+.1,z*D]}
      for(let r=0;r<c;r++)for(const [u,e] of [[r/c-.012,-.02],[r/c-.012,.34],[(r+1)/c,.12]])for(let k=0;k<=nz;k++)v.push(...P(u,k/nz-.5,e))
      const W=nz+1;for(let r=0;r<c*3-1;r++)for(let k=0;k<nz;k++){const a=r*W+k,q=x>0?[a,a+W,a+W+1,a,a+W+1,a+1]:[a,a+W+1,a+W,a,a+1,a+W+1];f.push(...q)}
      for(const k of [0,nz]){const o=v.length/3;for(let r=0;r<c;r++){const u0=r/c-.012,u1=(r+1)/c,z=k/nz-.5,i=v.length/3;v.push(...P(u0,z,-.02),...P(u0,z,.34),...P(u1,z,.12),...P(u1,z,-.02));f.push(...((k?1:-1)*x>0?[i,i+1,i+2,i,i+2,i+3]:[i,i+2,i+1,i,i+3,i+2]))}void o}
      b.mesh({v,f,smooth:30},m,{tone:0});b.box([len+.1,.16,D-.2],[x*half/2-nx*.1,y+h-sl/2-.12,0],t,{rz:-x*ang,tone:0})
      const q=Math.max(3,Math.round(D/2.2));for(let i=0;i<q;i++)b.box([1.5,.32,.3],[x*(half-.75),y+h-sl+.75*Math.tan(ang*rad)-.52,-D/2+D*(i+.5)/q],t,{rz:-x*ang,tone:0}) // ends of the rafters
    }
    if(b.solid)b.box([1.1,.8,D+.5],[0,y+h+.12,0],o.ridge??t);else{const q=Math.max(4,Math.round(D/1.5));b.box([.7,.5,D+.2],[0,y+h-.1,0],t,{tone:0});for(let i=0;i<q;i++)b.cyl(.46+(i%2)*.05,D/q+.12,[0,y+h+.22-(D/q+.12)/2,-D/2+D*(i+.5)/q],o.ridge??m,{rx:90,tone:0})}
    for(const x of [-1,1])for(const z of [-1,1])b.box([len+.3,.75,.4],[x*half/2,y+h-sl/2-.55,z*(D/2-.05)],t,{rz:-x*ang})
    // The end walls: wood that carries the roof, or a small window.
    if(o.frame&&h>4)for(const z of [-1,1]){const F=z*(d/2+.02),H=h*.9;b.box([.55,H,.45],[0,y,F],t,{tone:0});b.box([w*.52,.5,.47],[0,y+h*.42,F],t,{tone:0});for(const x of [-1,1])b.bar([x*w*.36,y+.1,F],[x*.25,y+h*.4,F],[.42,.44],t,{tone:0});b.box([w+.3,.55,.5],[0,y-.3,F],t,{tone:0})}
    else if(o.frame!==0&&h>4.4)for(const z of [-1,1]){const F=z*(d/2+.02),q=Math.min(1.25,h*.17);if(b.solid)b.cyl(q,.4,[0,y+h*.36-.2,F],t,{rx:90});else b.mesh(shapes.tube(Array.from({length:16},(_,i)=>[Math.sin(i/16*6.2832)*q,Math.cos(i/16*6.2832)*q,0]),{r:.2,sides:6,steps:2,closed:true}),t,{at:[0,y+h*.36,F+z*.1]});b.cyl(q*.95,.36,[0,y+h*.36-.18,F],o.glass??'glass',{rx:90,tone:0});b.box([.14,q*1.9,.5],[0,y+h*.36-q*.95,F],t,{tone:0});b.box([q*1.9,.14,.5],[0,y+h*.36-.07,F],t,{tone:0})}
    return y+h+.9
  }
  const spike=(Y,s=1)=>{if(b.solid){b.cyl(.22,3*s,[0,Y,0],t);b.ball(.55*s,[0,Y+1*s,0],'gold')}else b.mesh(shapes.lathe([[.5,-.4],[.34,.1],[.2,.4],[.55,.8],[.62,1.1],[.5,1.4],[.16,1.7],[.24,1.95],[.1,2.2],[.02,3.4]].map(q=>[q[0]*s,q[1]*s]),{sides:14}),'gold',{at:[0,Y,0]})}
  if(style==='cone'){const r=w/2+over,h=o.h??r*2,n=Math.max(7,Math.round(h/1.5));if(b.solid)for(let i=0;i<n;i++)b.cyl(r*(1-i/n)+.12,h/n+.1,[0,y+h*i/n,0],m,{tone:.08});else{b.cyl(r+.06,.3,[0,y-.28,0],t,{tone:0});b.mesh(courses(u=>{const q=r*((1-u)*.93+.07*(1-u)**5)+.05,Y=y+h*u;return Array.from({length:30},(_,i)=>[Math.sin(i/30*6.2832)*q,Y,Math.cos(i/30*6.2832)*q])},Math.max(8,Math.round(h/1.05)),.34),m,{tone:0})}spike(y+h);return y+h+3}
  if(style==='dome'){const r=w/2+.2,n=8;b.cyl(r+.5,.7,[0,y,0],t);if(b.solid)for(let i=0;i<n;i++){const a=i/n*90;b.cyl(Math.cos(a*rad)*r,r/n*1.75,[0,y+.6+Math.sin(a*rad)*r,0],m,{tone:.05})}else{const line=Array.from({length:13},(_,i)=>{const a=i/12*90*rad;return [Math.cos(a)*r+(i===12?.05:0),Math.sin(a)*r*1.02]});b.mesh(shapes.lathe(line,{sides:36}),m,{at:[0,y+.6,0],tone:0});for(let k=0;k<8;k++)b.mesh(shapes.tube(line.map(([q,h])=>[Math.sin(k*45*rad)*q,h,Math.cos(k*45*rad)*q]),{r:[.24,.2,.12],sides:6,steps:1}),t,{at:[0,y+.6,0],tone:0})}
    spike(y+r+.5,1.1);return y+r+3}
  // hip, and pagoda with its curve and raised corners
  const curve=style==='pagoda',h=o.h??Math.min(w,d)*(curve?.42:.4),n=Math.max(5,Math.round(h/.9)),W=w/2+over*(curve?1.9:1),D=d/2+over*(curve?1.9:1),cut=Math.min(W,D)*(o.keep??.94)
  if(b.solid)for(let i=0;i<n;i++){const u=i/n,c=(curve?1-(1-u)**1.75:u)*cut;b.box([(W-c)*2,h/n+.12,(D-c)*2],[0,y+h*u,0],m,{tone:.07})}
  else{
    const q=6,side=u=>{const c=cut*u,a=W-c,e=D-c,Y=y+h*(curve?u**1.75*.82+u*.18:u),out=[];for(const [x0,z0,x1,z1] of [[-1,1,1,1],[1,1,1,-1],[1,-1,-1,-1],[-1,-1,-1,1]])for(let i=0;i<q;i++){const t=i/q,k=Math.abs(t*2-1)**3*(curve?(1-u)**2.2*h*.2:0);out.push([(x0+(x1-x0)*t)*a,Y+k,(z0+(z1-z0)*t)*e])}return out}
    b.mesh(courses(side,Math.max(5,Math.round(Math.hypot(cut,h)/1.15)),.34),m,{tone:0});b.box([W*2-.6,.3,D*2-.6],[0,y-.22,0],t,{tone:0})
    // The four edges carry round tiles.
    for(const x of [-1,1])for(const z of [-1,1]){const l=Array.from({length:7},(_,i)=>{const u=i/6,c=cut*u;return [x*(W-c),y+h*(curve?u**1.75*.82+u*.18:u)+(curve?(1-u)**2.2*h*.2:0)+.24,z*(D-c)]});b.mesh(shapes.tube(l,{r:.3,sides:8,steps:2}),o.ridge??m,{tone:0});if(!curve)b.ball(.36,[l[0][0],l[0][1],l[0][2]],o.ridge??m,{tone:0})}
  }
  if(curve){for(const x of [-1,1])for(const z of [-1,1]){if(b.solid)b.bar([x*(W-3.2),y+.7,z*(D-3.2)],[x*(W+.5),y+1.5,z*(D+.5)],.8,o.ridge??t);const Y=b.solid?y+1.3:y+h*.2+.1;b.solid?b.box([.9,.9,.9],[x*(W+.6),Y,z*(D+.6)],'gold',{ry:45}):b.mesh(shapes.tube([[x*(W-.4),Y,z*(D-.4)],[x*(W+.35),Y+.3,z*(D+.35)],[x*(W+.8),Y+1.2,z*(D+.8)]],{r:[.32,.26,.05],sides:7}),'gold',{tone:0})}}
  b.box([(W-cut)*2+1.4,.9,(D-cut)*2+1.4],[0,y+h,0],o.ridge??t)
  return y+h+1
}
// A roof that goes around: a tower with several eaves, a kiosk, a temple. sides 4, 6, 8 or more.
K('skirt','r OUTER, r0 INNER (0 = to a point), h, sides 8, curve 0..1, mat, trim MAT (hips and edge), border .16 (share of the roof in trim), tiles 1, lift (raised corners), brackets MAT|0 (carved wood under the edge), turn0',(b,e)=>{
  const n=num(e.sides,8),R=num(e.r,12),r0=num(e.r0,R*.6),H=num(e.h,4),c=num(e.curve,.5),m=e.mat??'roof',t=e.trim??'trim',lift=num(e.lift,H*.08),st=c?b.solid?2:6:1,half=Math.PI/n,cs=Math.cos(half),sn=Math.sin(half),B=num(e.border,.16),under=e.brackets===undefined?'wooddark':e.brackets
  const at=u=>[R+(r0-R)*u,H*(u*(1-c)+u**2.1*c)],xs=b.solid?B?[-1,-1+B*.6,1-B*.6,1]:[-1,1]:B?[-1,-1+B*.6,-.45,0,.45,1-B*.6,1]:[-1,-.5,0,.5,1] // radius of the corners and height
  const us=B?[0,B,...Array.from({length:st-1},(_,i)=>B+(1-B)*(i+1)/st),1]:Array.from({length:st+1},(_,i)=>i/st)
  const key='skirt'+JSON.stringify([n,R,r0,H,c,m,t,lift,B,under,e.band,e.tiles])
  for(let k=0;k<n;k++)b.frame(0,0,0,360*k/n+num(e.turn0,0),()=>b.same(key,()=>{
    const P=(x,u)=>{const [r,y]=at(u);return [x*r*sn,y+(1-u)**3*lift*Math.abs(x)**2.2,r*cs]},sheet=pick=>{const v=[],f=[];for(let i=0;i<us.length-1;i++)for(let j=0;j<xs.length-1;j++){const edge=B&&(i===0||j===0||j===xs.length-2);if(!!edge!==pick)continue;const o=v.length/3;for(const [x,u] of [[xs[j],us[i]],[xs[j+1],us[i]],[xs[j+1],us[i+1]],[xs[j],us[i+1]]])v.push(...P(x,u));f.push(o,o+1,o+2,o,o+2,o+3)}return {v,f}}
    b.mesh(sheet(false),m,{tone:0});if(B)b.mesh(sheet(true),t,{tone:0})
    // The dark side that is seen from below, and the edge.
    {const v=[],f=[];xs.forEach((x,i)=>{v.push(...P(x,0).map((q,a)=>a===1?q-.42:q),...P(x*.98,Math.min(.75,(R-r0*.96)/(R-r0||1)*.8)).map((q,a)=>a===1?Math.min(q,H*.2)-.5:q));if(i){const o=i*2;f.push(o-2,o-1,o+1,o-2,o+1,o)}});b.mesh({v,f},under||t,{tone:0})}
    const L=b.solid?2:8;if(e.band!==0)for(let i=0;i<L;i++)b.bar(P(-1+2*i/L,0).map((q,a)=>a===1?q-.12:q+(a===2?.03:0)),P(-1+2*(i+1)/L,0).map((q,a)=>a===1?q-.12:q+(a===2?.03:0)),[.42,.5],t,{tone:0})
    const w0=R*sn
    if(e.tiles!==0){const q=Math.max(4,Math.round(w0*2/Math.max(b.solid?1.7:.95,w0/(b.solid?5:9)))),z=b.solid?1:us.length-1;for(let i=1;i<q;i++){const x=-1+2*i/q,own=B&&Math.abs(x)>1-B*.6?t:m;for(let s=0;s<z;s++){const u=b.solid?0:us[s],w=b.solid?.8:us[s+1],a=P(x,u),d=P(x,w);b.bar([a[0],a[1]+.1,a[2]],[d[0],d[1]+.1,d[2]],[.3,.26],B&&(b.solid?false:s===0)?t:own,{tone:.05})}if(!b.solid){const a=P(x,0);b.cyl(.2,.16,[a[0],a[1]-.06,a[2]+.1],t,{rx:90,tone:0})}}}
    for(let s=0;s<us.length-1;s++){const a=P(1,us[s]),d=P(1,us[s+1]);b.rod([a[0],a[1]+.18,a[2]],[d[0],d[1]+.18,d[2]],Math.max(.24,R*.02),t,{tone:0})}
    // Small figures near the end of the hip, and the raised tip.
    if(lift>.3){const a=P(1,0),q=Math.max(.2,R*.016);b.rod([a[0],a[1]+.16,a[2]],[a[0]*1.05,a[1]+.95,a[2]*1.05],q,t,{tone:0});if(!b.solid)for(const u of [.1,.18,.26]){const d=P(1,u);b.box([q*1.3,q*3.4,q*1.3],[d[0],d[1]+.3,d[2]],t,{tone:0,ry:half/rad})}}
    // Brackets: rows of small blocks that carry the edge.
    if(under&&r0>0&&R-r0>1.6){const rows=b.solid?1:3;for(let q=0;q<rows;q++){const u=.2+q*.17,[r]=at(u),w=r*sn*.95,z=r*cs,k=Math.max(4,Math.round(w*2/1.15)),y=-.5-q*.3;for(let i=0;i<k;i++)b.box([w*2/k*(q%2?.5:.62),.34,.62],[-w+w*2*(i+.5)/k,y,z],q%2?t:under,{tone:.03});b.box([w*2,.16,.4],[0,y-.14,z-.1],under,{tone:0})}}
  }))
})
// Posts, railing and a wall with windows around a tower of any number of sides.
K('gallery','r (posts), r0 (wall inside), h, sides 8, posts 3 (on each side), mat (posts), wallmat, rail MAT, win MAT, floor MAT, frieze MAT|0 (carved band under the roof), turn0',(b,e)=>{
  const n=num(e.sides,8),R=num(e.r,12),r0=num(e.r0,R*.8),h=num(e.h,8),p=num(e.posts,3),m=e.mat??'accent',half=Math.PI/n,rl=e.rail??m,cs=Math.cos(half),th=Math.max(.35,R*.03),fz=e.frieze===undefined?'trim':e.frieze,key='gallery'+JSON.stringify(e)
  for(let k=0;k<n;k++)b.frame(0,0,0,360*k/n+num(e.turn0,0),()=>b.same(key,()=>{
    const w=R*Math.sin(half),z=R*cs,wi=r0*Math.sin(half),zi=r0*cs
    b.box([w*2.12,h*.08,z*.35],[0,-h*.08,z*.86],e.floor??'trim',{tone:0});b.box([w*2.08,h*.05,.3],[0,-h*.065,z*1.035],rl,{tone:0});b.box([wi*2,h,.5],[0,0,zi-.25],e.wallmat??m,{tone:0})
    // Windows with a lattice.
    const q=Math.max(2,Math.round(wi/2.2));for(let i=0;i<q;i++){const x=-wi+wi*2*(i+.5)/q,ww=wi*2/q*.74,y=h*.17,hh=h*.6,nx=b.solid?1:4,ny=b.solid?2:6;b.box([ww+.24,hh+.24,.16],[x,y-.12,zi+.02],rl,{tone:0});b.box([ww,hh,.2],[x,y,zi+.04],e.win??'dark',{tone:0});for(let a=1;a<nx+1;a++)b.box([ww*.035,hh-.04,.3],[x-ww/2+ww*a/(nx+1),y+.02,zi+.05],rl,{tone:0});for(let a=1;a<ny;a++)b.box([ww-.04,ww*.035,.27],[x,y+hh*a/ny,zi+.05],rl,{tone:0});if(!b.solid)b.box([ww-.02,hh*.24,.34],[x,y+.02,zi+.05],e.wallmat??m,{tone:0})}
    for(let i=0;i<=p;i++){const x=-w+w*2*i/p;if(i===p)continue;b.solid?b.box([th,h,th],[x,0,z-th/2],m):b.cyl(th*.55,h,[x,0,z-th/2],m,{tone:0});b.box([th*1.5,h*.035,th*1.5],[x,0,z-th/2],e.trim??'trim',{tone:0})
      // Carved corners between post and beam.
      const g=w*2/p;for(const s of [-1,1])b.wedge([th*.4,h*.1,g*.2],[x+(s>0?0:g)+s*(g*.1+th*.4),h*.74,z-th/2],fz||rl,{rx:180,ry:s>0?-90:90,tone:0})}
    if(fz){b.box([w*2-.02,h*.1,th*.7],[0,h*.84,z-th/2],fz,{tone:0});const c=Math.max(5,Math.round(w*2/(b.solid?2.6:1.1))|1);for(let i=0;i<c;i++){const x=-w+w*2*(i+.5)/c,s=w*2/c;b.box([s*.62,h*.062,th*.86],[x,h*.859,z-th/2],i%2?rl:e.floor??'trim',{tone:0});if(!b.solid)b.box([s*.26,h*.034,th],[x,h*.873,z-th/2],i%2?'gold':e.win??'dark',{tone:0})}}
    b.box([w*2-.02,h*.07,th*1.1],[0,h*.93+.04,z-th/2],e.trim??'trim',{tone:0});for(const y of [.05,.24])b.box([w*2,h*.025,th*.6],[0,h*y,z-th/2],rl,{tone:0});const c=Math.round(w*2/(b.solid?1.9:.85));for(let i=0;i<c;i++)b.box([th*.3,h*.2,th*.3],[-w+w*2*(i+.5)/c,h*.05,z-th/2],rl,{tone:0});if(!b.solid)b.box([w*2,h*.018,th*.45],[0,h*.17,z-th/2],rl,{tone:0})
  }))
})
const opening=(b,x,y,z,w,h,o)=>b.frame(x,y,z,0,()=>b.same('window'+JSON.stringify([w,h,o.trim,o.glass,o.shutter]),()=>window(b,0,0,0,w,h,o)))
function window(b,x,y,z,w,h,o){ // on a face that looks to +Z
  b.box([w+.9,h+.9,.35],[x,y-.45,z],o.trim);b.box([w,h,.5],[x,y,z],o.glass,{tone:0})
  b.box([.22,h-.08,.62],[x,y+.04,z],o.trim);b.box([w-.08,.22,.62],[x,y+h/2,z],o.trim);b.box([w+1.5,.35,1],[x,y-.7,z+.2],o.trim)
  if(o.shutter)for(const s of [-1,1])b.box([w*.45,h+.4,.28],[x+s*(w*.75+.45),y-.2,z+.12],o.shutter)
}
function flowerbox(b,x,y,z,w){b.frame(x,y,z,0,()=>b.same('flowerbox'+w,()=>{b.box([w+.6,.7,.8],[0,-1.35,.65],'wood',{tone:0});for(let i=0;i<4;i++){const q=-w/2+w*(i+.5)/4;if(b.solid)b.ball(.38,[q,-.5,.7],i%2?'flower':'leaf',{soft:1});else{b.copy(form('low',i%3,90),[.5,.6,.45],[q,-.75,.7],'leaf',{soft:1,ry:i*50});b.copy(form('petals',i%3),[.24,.24,.24],[q-.15,-.2,.9],'flower',{rx:40,soft:1,ry:i*30});b.copy(form('petals',(i+1)%3),[.2,.2,.2],[q+.2,-.32,1],i%2?'cloth':'flower',{rx:50,soft:1})}}}))}
K('house','size [w,d], floors 1, fh 9, mat, trim, roof gable|hip|pagoda|flat|cone|dome|none, roofmat, style plain|timber|panel|modern, shutter MAT, chimney 0|1, awning MAT, door 1, base MAT',(b,e)=>{
  const [w,d]=pair(e.size,[18,14]),fl=num(e.floors,1),fh=num(e.fh,9),m=e.mat??'wall',t=e.trim??'wooddark',style=e.style??'plain',H=fl*fh
  b.box([w+1.2,1.2,d+1.2],[0,0,0],e.base??'stone');b.box([w,H,d],[0,1.2,0],m,{tone:0})
  const o={trim:t,glass:e.glass??'glass',shutter:e.shutter,flowers:style!=='modern'}
  for(let f=0;f<fl;f++){
    const y=1.2+f*fh
    if(f){b.box([w+.9,.7,d+.9],[0,y-.35,0],t)}
    for(let s=0;s<4;s++){
      const L=s%2?d:w,depth=(s%2?w:d)/2
      b.frame(0,0,0,s*90,()=>{
        const n=Math.max(1,Math.floor((L-3)/6.5)),gap=L/n
        for(let i=0;i<n;i++){
          const x=-L/2+gap*(i+.5),door=s===0&&f===0&&e.door!==0&&i===Math.floor(n/2)
          if(door){b.box([4.4,7.4,.5],[x,y,depth],t);b.box([3.4,6.6,.75],[x,y,depth],e.doormat??'wood');b.ball(.2,[x+1.2,y+3.2,depth+.42],'gold');b.box([5.4,.6,2.4],[x,y-1.2,depth+1.4],'stone');b.box([5.6,.4,2],[x,y+7.5,depth+.8],t)
            if(e.awning)for(let k=0;k<6;k++)b.box([1.35,.25,3.6],[x-3.4+k*1.36,y+8.1,depth+1.7],k%2?'cloth':e.awning,{rx:16,tone:0})}
          else if(style==='modern')b.box([gap-1.2,fh*.62,.5],[x,y+fh*.2,depth],o.glass,{tone:0})
          else{const ww=Math.round(Math.min(3,gap*.42)*50)/50;opening(b,x,y+fh*.36,depth,ww,fh*.36,o);if(o.flowers&&b.rng.chance(.6))flowerbox(b,x,y+fh*.36,depth,ww)}
        }
        if(style==='timber'){
          for(let i=0;i<=n;i++)b.box([.6,fh-.04,.45],[-L/2+gap*i+(i===0?.1:i===n?-.1:0),y,depth],t)
          for(const yy of [0,fh-.66])b.box([L+.3,.6,.5],[0,y+yy,depth+.02],t)
          for(let i=0;i<n;i+=2)b.bar([-L/2+gap*i+.4,y+.5,depth+.08],[-L/2+gap*i+Math.min(gap*.3,2.2),y+fh*.34,depth+.08],.42,t)
        }
        if(style==='panel')for(let i=0;i<=n*2;i++)b.box([.35,fh-.04,.3],[-L/2+L*i/(n*2)+(i===0?.04:i===n*2?-.04:0),y,depth+.02],t)
        if(style==='plain')for(const x of [-1,1])for(let k=0;k<fh/1.6-.5;k++)b.box([k%2?1.9:1.3,1.35,.3],[x*(L/2+.14-(k%2?.95:.65)),y+.1+k*1.6,depth],'trim')
      })
    }
  }
  const top=roof(b,w,d,H+1.2,{style:e.roof??'gable',mat:e.roofmat,trim:t,wall:m,h:e.roofh,glass:o.glass,frame:style==='timber'?1:style==='modern'?0:undefined})
  if(e.chimney){b.box([2.2,(top-H)*.9+2.5,2.2],[w*.27,H+1,-d*.2],'stone');b.box([2.8,.6,2.8],[w*.27,H+1+(top-H)*.9+2.4,-d*.2],'trim')}
})
K('tower','r 6, h 30, mat, trim, square 0|1, top cone|crenel|dome|pagoda, roofmat',(b,e)=>{
  const r=num(e.r,6),h=num(e.h,30),m=e.mat??'stone',t=e.trim??'trim',sq=e.square
  const drum=(R,H,y,x,o)=>sq?b.box([R*2,H,R*2],[0,y,0],x,o):b.cyl(R,H,[0,y,0],x,o)
  drum(r+1,1.6,0,t);drum(r+.5,1.2,1.6,m);drum(r,h-2,2,m,{tone:0});for(let y=h*.34;y<h-4;y+=h*.3)drum(r+.35,.7,y,t)
  for(let k=0,n=Math.round(h*r/9);k<n;k++){const a=sq?b.rng.pick([0,90,180,270]):b.rng.range(0,360);b.frame(0,0,0,a,()=>b.box([b.rng.range(1.2,2.4),b.rng.range(.6,1),.5],[sq?b.rng.range(-r+1.4,r-1.4):0,b.rng.range(3,h-3),r-.12],m,{tone:.14}))}
  for(let i=0;i<4;i++)b.frame(0,0,0,i*90,()=>{for(const y of [h*.2,h*.5,h*.78]){b.box([1.7,3.6,.6],[0,y,r-.1],t);b.box([1,3,.8],[0,y+.3,r-.1],'dark')}})
  const top=e.top??'crenel'
  if(top==='crenel'){drum(r+1.2,1.2,h,t);drum(r+1,.9,h+1.2,m);const n=sq?4*Math.round(r/1.6):Math.round(r*2.2);for(let i=0;i<n;i++){let x,z,a;if(sq){const s=Math.floor(i/(n/4)),u=(i%(n/4)+.5)/(n/4)*2-1;a=s*90;[x,z]=[[u,1],[1,-u],[-u,-1],[-1,u]][s].map(v=>v*(r+.6))}else{a=i/n*360;x=Math.sin(a*rad)*(r+.6);z=Math.cos(a*rad)*(r+.6)}b.box([sq?1.5:2*Math.PI*(r+1)/n*.55,1.9,.9],[x,h+2.1,z],m,{ry:a})}}
  else{drum(r+.9,1,h,t);roof(b,r*2,r*2,h+1,{style:top==='pagoda'?'pagoda':top,mat:e.roofmat,trim:t})}
})
K('tiers','r INNER (arc) or size [w,d] INNER, rows 5, depth 3, rise 2, arc [from,to] degrees (0 is +Z), mat, mat2, wallmat, crowd 0..1',(b,e)=>{
  const rows=num(e.rows,5),dep=num(e.depth,3),rise=num(e.rise,2),m=e.mat??'stone',m2=e.mat2??m,low=num(e.low,3)
  const seat=(i,x,z,L,a)=>b.frame(x,0,z,a,()=>{
    const y=low+rise*i
    b.box([L,y,dep+.05],[0,0,dep/2],i%2?m2:m,{tone:.05});b.box([L-.1,.35,dep*.45],[0,y-.02,dep*.3],e.trim??'trim',{tone:0})
    if(e.crowd)for(let k=0,n=Math.floor(L/2.1);k<n;k++)if(b.rng.chance(e.crowd)){const px=-L/2+L*(k+.5)/n,c=b.rng.pick(['accent','cloth','flower','roof','leaf','gold']);b.box([1.1,1.5,.8],[px,y+.33,dep*.55],c,{soft:1});b.ball(.5,[px,y+2.3,dep*.55],'skin',{soft:1})}
  })
  if(e.r){
    const [a0,a1]=e.arc??[0,360],full=a1-a0>=360
    for(let i=0;i<rows;i++){const R=e.r+dep*i,n=Math.max(6,Math.round((a1-a0)*rad*(R+dep)/9)),s=(a1-a0)/n,L=2*(R+dep)*Math.tan(s/2*rad)+.05;for(let k=0;k<n;k++){const a=a0+s*(k+.5);seat(i,Math.sin(a*rad)*R,Math.cos(a*rad)*R,L,a)}}
    const R=e.r+dep*rows,n=Math.max(6,Math.round((a1-a0)*rad*R/10)),s=(a1-a0)/n,H=low+rise*rows+num(e.wallh,4)
    for(let k=0;k<n;k++){const a=a0+s*(k+.5),L=2*(R+1.6)*Math.tan(s/2*rad)+.05;b.frame(Math.sin(a*rad)*R,0,Math.cos(a*rad)*R,a,()=>{b.box([L,H,1.6],[0,0,.8],e.wallmat??m,{tone:.05});b.box([L,.8,2.3],[0,H-.02,.8],e.trim??'trim',{tone:0});b.box([1.4,H+1.4,2.6],[L/2,0,.9],e.trim??'trim')})}
    if(!full){} return
  }
  const [W,D]=pair(e.size,[60,40]),sides=e.sides??[0,1,2,3]
  for(const s of sides)b.frame(0,0,0,s*90,()=>{const L=s%2?D:W,off=(s%2?W:D)/2;for(let i=0;i<rows;i++)seat(i,0,off+dep*i,L,0);b.box([L,low+rise*rows+4,1.4],[0,0,off+dep*rows+.7],e.wallmat??m);b.box([L+.4,.8,2],[0,low+rise*rows+3.98,off+dep*rows+.7],e.trim??'trim')})
})
K('bridge','len 30, w 8, arc 4, mat, rail 1',(b,e)=>{
  const L=num(e.len,30),w=num(e.w,8),A=num(e.arc,4),m=e.mat??'wood',n=Math.round(L/1.8),y=u=>A*Math.sin(u*Math.PI)+.6
  for(let i=0;i<n;i++){const u=(i+.5)/n,tilt=-Math.atan2(y((i+1)/n)-y(i/n),L/n)/rad;b.box([w,.45,L/n*1.12],[0,y(u)-.2,-L/2+L*u],m,{rx:tilt})}
  if(e.rail!==0)for(const x of [-1,1]){const c=Math.max(4,Math.round(L/5));for(let i=0;i<=c;i++){const u=i/c;b.box([.7,3.6,.7],[x*(w/2-.2),y(u)-.2,-L/2+L*u],'wooddark');if(i<c){const v=(i+1)/c;for(const h of [1.7,3])b.bar([x*(w/2-.2),y(u)+h,-L/2+L*u],[x*(w/2-.2),y(v)+h,-L/2+L*v],.35,m)}}}
})
K('stall','size [w,d], mat, cloth MAT, goods 1',(b,e)=>{
  const [w,d]=pair(e.size,[10,7]),m=e.mat??'wood',c=e.cloth??'accent',n=Math.max(5,Math.round(w/1.5)|1)
  b.box([w,.4,d],[0,0,0],'wooddark');b.box([w-.6,2.8,1.8],[0,.4,d/2-1.4],m);b.box([w+.2,.35,2.5],[0,3.2,d/2-1.3],'trim')
  for(const x of [-1,1]){b.box([.5,8.5,.5],[x*(w/2-.3),.4,d/2-.4],'wooddark');b.box([.5,10,.5],[x*(w/2-.3),.4,-d/2+.4],'wooddark')}
  for(let i=0;i<n;i++){const s=(w+1.4)/n,x=-(w+1.4)/2+s*(i+.5);b.box([s,.25,d+2.2],[x,9.35,.5],i%2?'cloth':c,{rx:12,tone:0});b.box([s,1.2,.22],[x,7.3,d/2+1.5],i%2?'cloth':c,{tone:0,soft:1})}
  if(e.goods!==0)for(let i=0;i<4;i++)b.frame(-w/2+w*(i+.5)/4,3.55,d/2-1.3,b.rng.range(-8,8),()=>{b.box([1.8,.6,1.5],[0,0,0],'wood');for(let k=0;k<3;k++)b.ball(.42,[-.5+k*.5,.75,b.rng.range(-.3,.3)],b.rng.pick(['flower','leaf','gold','accent']),{soft:1})})
},{same:1})
K('fountain','r 8, mat, trim',(b,e)=>{
  const r=num(e.r,8),m=e.mat??'stone',t=e.trim??'trim',n=16
  b.cyl(r+1.4,.5,[0,0,0],t);b.cyl(r-.5,1.5,[0,0,0],'waterbed',{tone:0});b.cyl(r-.5,.35,[0,1.5,0],'water',{soft:1,tone:0})
  for(let i=0;i<n;i++){const a=i/n*360,L=2*(r+.6)*Math.tan(180/n*rad)+.05;b.box([L,2.2,1.2],[Math.sin(a*rad)*r,0,Math.cos(a*rad)*r],m,{ry:a});b.box([L+.1,.4,1.7],[Math.sin(a*rad)*r,2.18,Math.cos(a*rad)*r],t,{ry:a,tone:0})}
  b.cyl(r*.2,5.4,[0,.5,0],m);b.cyl(r*.27,.7,[0,3,0],t);b.cyl(r*.46,.5,[0,5.3,0],t);b.cyl(r*.42,.75,[0,5.4,0],'water',{soft:1,tone:0});b.cyl(r*.1,2.6,[0,5.8,0],m);b.cyl(r*.2,.45,[0,8.3,0],t);b.ball(r*.1,[0,9.1,0],'gold')
  for(let i=0;i<8;i++){const a=i*45*rad;b.bar([Math.sin(a)*r*.4,6,Math.cos(a)*r*.4],[Math.sin(a)*r*.56,1.8,Math.cos(a)*r*.56],.3,'foam',{a:.45,soft:1})}
},{same:1})
K('lamp','h 11, style post|lantern|torch|modern|stone, mat, glow MAT',(b,e)=>{
  const h=num(e.h,11),s=e.style??'post',m=e.mat??(s==='torch'?'wood':s==='stone'?'stone':'metal'),g=e.glow??'light',light=[num(e.range,22),1]
  if(s==='stone'){b.box([3,.8,3],[0,0,0],m);b.cyl(.8,h*.4,[0,.8,0],m);b.box([2.8,.7,2.8],[0,h*.4+.7,0],m);b.box([1.7,1.9,1.7],[0,h*.4+1.4,0],g,{light});for(const x of [-1,1])for(const z of [-1,1])b.box([.35,1.9,.35],[x*.95,h*.4+1.4,z*.95],m);b.box([3.6,.5,3.6],[0,h*.4+3.3,0],m);b.box([2.3,.6,2.3],[0,h*.4+3.8,0],m);b.ball(.45,[0,h*.4+4.7,0],m);return}
  if(s==='torch'){b.cyl(.35,h*.6,[0,0,0],m);b.cyl(.7,.9,[0,h*.6-.3,0],'metal');b.ball(.75,[0,h*.6+1.1,0],'fire',{soft:1,light});b.ball(.45,[0,h*.6+2,0],g,{soft:1});return}
  b.cyl(.9,.7,[0,0,0],m);b.cyl(.55,1,[0,.7,0],m);b.cyl(.28,h-1.5,[0,1.5,0],m)
  if(s==='modern'){b.box([3.4,.35,.6],[1.4,h-.2,0],m);b.box([1.8,.2,.5],[1.9,h-.4,0],g,{light});return}
  if(s==='lantern'){b.box([2.6,.3,.3],[1.1,h-.42,0],m);b.box([1.2,1.75,1.2],[2,h-2.42,0],g,{light});b.box([1.5,.3,1.5],[2,h-.7,0],m);b.box([1.5,.25,1.5],[2,h-2.65,0],m);return}
  b.box([1.5,.3,1.5],[0,h,0],m);b.box([1.15,1.8,1.15],[0,h+.3,0],g,{light});b.box([1.9,.35,1.9],[0,h+2.1,0],m);b.box([1.1,.4,1.1],[0,h+2.45,0],m);b.ball(.28,[0,h+3.1,0],m)
},{same:1})
K('beam','r 3, h 60, top 1 (width up there, 1 is the same as below), mat, range 40  (a soft shaft of light, with dust in it)',(b,e)=>{const r=num(e.r,3),h=num(e.h,60),m=e.mat??'light';b.cyl(r*1.6,h,[0,0,0],m,{a:.75,soft:1,tone:0});Object.assign(b.parts.at(-1),{ray:1,top:Math.max(0,Math.min(2,num(e.top,1)))});b.ball(r*.22,[0,.4,0],m,{a:1,soft:1,tone:0,light:[num(e.range,40),2.5]})},{air:1})
K('banner','h 14, w 3, mat, pole MAT',(b,e)=>{
  const h=num(e.h,14),w=num(e.w,3),m=e.mat??'accent',L=h*.55
  b.cyl(.8,.6,[0,0,0],'stone');b.cyl(.25,h,[0,.6,0],e.pole??'metal');b.ball(.45,[0,h+.9,0],'gold');b.box([w+1,.28,.28],[w/2-.3,h-.8,0],e.pole??'metal')
  b.box([w,L+.15,.18],[w/2+.1,h-.9-L,0],m,{soft:1,tone:0});b.box([w*.62,L*.5,.26],[w/2+.1,h-.9-L*.72,0],'cloth',{soft:1,tone:0});for(const x of [0,1])b.wedge([.18,w*.4,w/2],[w/2+.1+(x?1:-1)*w/4,h-.9-L-w*.4,0],m,{rx:180,ry:x?90:-90,soft:1,tone:0})
},{same:1})
K('garland','from [x,y,z], to [x,y,z], mats [..], sag 3, lights 0|1',(b,e)=>{
  const a=e.from??[-10,10,0],c=e.to??[10,10,0],sag=num(e.sag,3),n=Math.max(5,Math.round(Math.hypot(c[0]-a[0],c[2]-a[2])/2.2)),mats=e.mats??['accent','cloth','gold','leaf']
  const q=u=>[a[0]+(c[0]-a[0])*u,a[1]+(c[1]-a[1])*u-Math.sin(u*Math.PI)*sag,a[2]+(c[2]-a[2])*u],turn=Math.atan2(-(c[2]-a[2]),c[0]-a[0])/rad
  for(let i=0;i<n;i++){b.rod(q(i/n),q((i+1)/n),.07,'rope',{soft:1});const p=q((i+.5)/n);if(e.lights)b.ball(.38,[p[0],p[1]-.4,p[2]],'light',{soft:1});else b.box([1.1,1.35,.1],[p[0],p[1]-1.35,p[2]],mats[i%mats.length],{ry:turn,soft:1,tone:0})}
},{air:1})
K('bench','w 6, mat',(b,e)=>{const w=num(e.w,6),m=e.mat??'wood';for(const z of [-.55,0,.55])b.box([w,.28,.46],[0,1.66,z],m);for(const y of [2.7,3.4])b.box([w,.5,.22],[0,y,-.84-(y-1.7)*.14],m,{rx:-8});for(const x of [-1,1]){b.box([.4,1.7,1.7],[x*(w/2-.6),0,0],'metal');b.box([.35,2.3,.3],[x*(w/2-.6),1.7,-.95],'metal',{rx:-8})}},{same:1})
K('table','r 2.4, seats 4, mat, parasol MAT',(b,e)=>{const r=num(e.r,2.4),m=e.mat??'wood';b.cyl(.4,2.8,[0,0,0],'wooddark');b.cyl(1.1,.3,[0,0,0],'wooddark');b.cyl(r,.35,[0,2.8,0],m);for(let i=0,n=num(e.seats,4);i<n;i++){const a=(i+.5)/n*2*Math.PI;b.cyl(.8,1.7,[Math.sin(a)*(r+1.3),0,Math.cos(a)*(r+1.3)],'wooddark');b.cyl(.9,.25,[Math.sin(a)*(r+1.3),1.7,Math.cos(a)*(r+1.3)],m)}if(e.parasol){b.cyl(.15,6,[0,3.1,0],'wooddark');for(let i=0;i<4;i++)b.cyl((r+1.6)*(1-i*.24),.36,[0,8.6+i*.34,0],i%2?'cloth':e.parasol,{tone:0})}},{same:1})
K('crates','n 4, mat',(b,e)=>{const n=num(e.n,4),m=e.mat??'wood',S=[];for(let i=0;i<n;i++){const top=i>=Math.ceil(n*.65),j=top?i-Math.ceil(n*.65):i,s=S[i]=b.rng.range(2.2,2.9);b.frame((j%2)*3.2-1.6+(top?.6:0),top?S[j]+.04:0,Math.floor(j/2)*3.1-1.2,b.rng.range(-12,12),()=>{b.box([s,s,s],[0,0,0],m);for(const x of [-1,1])for(const z of [-1,1])b.box([.35,s+.12,.35],[x*(s/2-.08),-.02,z*(s/2-.08)],'wooddark')})}})
K('barrel','n 1, mat',(b,e)=>{for(let i=0,n=num(e.n,1);i<n;i++){const x=(i%3)*2.7-(n>1?1.3:0),z=Math.floor(i/3)*2.6+(i%2)*.5;b.cyl(1.05,3.2,[x,0,z],e.mat??'wood');b.cyl(1.2,1.5,[x,.85,z],e.mat??'wood',{tone:.06});for(const y of [.55,2.3])b.cyl(1.26,.22,[x,y,z],'metal');b.cyl(.9,.1,[x,3.2,z],'wooddark')}},{same:1})
K('cart','mat, cloth MAT',(b,e)=>{const m=e.mat??'wood';b.box([4.4,.4,7],[0,2.2,0],m);for(const x of [-1,1]){b.box([.3,1.6,7],[x*2.1,2.6,0],m);for(let i=0;i<8;i++)b.box([.35,3.4,.3],[x*2.7,.2,0],'wooddark',{rx:i*22.5});b.cyl(.5,.9,[x*2.6,1.45,0],'metal',{rz:90});if(x>0)b.cyl(.22,5.2,[0,-.7,0],'wooddark',{rz:90});b.bar([x*1.6,2.4,3.4],[x*1.1,2.8,8],.3,'wooddark')}b.box([4.2,1.6,.3],[0,2.6,-3.4],m);for(let i=0;i<5;i++)b.ball(.8,[b.rng.range(-1.2,1.2),3.3,b.rng.range(-2.4,2.4)],b.rng.pick(['leaf','gold','flower']),{soft:1})},{same:1})
K('sign','w 4, h 6, mat, face MAT',(b,e)=>{const w=num(e.w,4),h=num(e.h,6);b.box([.5,h,.5],[0,0,0],'wooddark');b.box([w,1.9,.35],[0,h-2.2,.3],e.mat??'wood');b.box([w-.5,1.4,.42],[0,h-1.95,.3],e.face??'trim',{tone:0});b.box([w*.6,.14,.5],[0,h-1.2,.3],'dark');b.box([w*.42,.14,.5],[0,h-1.6,.3],'dark')},{same:1})
K('boat','len 14, mat, sail MAT',(b,e)=>{const L=num(e.len,14),m=e.mat??'wood',n=7;for(let i=0;i<n;i++){const u=(i+.5)/n,w=L*.3*Math.sin(Math.PI*(.16+u*.84))**.7+.3,z=-L/2+L*u;b.box([w,.6,L/n+.05],[0,-.4+Math.abs(u-.5)**3*4,z],'wooddark');for(const x of [-1,1])b.box([.35,1.7,L/n+.25],[x*w/2,-.1+Math.abs(u-.5)**3*7,z],m,{rz:-x*12})}for(const z of [-.18,.15])b.box([L*.27,.3,1.2],[0,1,z*L],m);if(e.sail){b.cyl(.25,L,[0,.2,L*.08],'wooddark');for(let i=0;i<5;i++)b.box([.15,L*.15,L*.42*(1-i*.17)],[.1+Math.sin(i*.7)*.3,L*.16+i*L*.148,L*.08-L*.21*(1-i*.17)],e.sail,{soft:1,tone:0})}},{same:1})
// Nature
// Nature. Shapes come from nature.cjs and every copy shares them. b.solid asks for plain parts instead, for a place with no meshes.
const LEAVES={round:'round',blossom:'round',cypress:'tall',poplar:'tall',acacia:'flat'}
// How many leaves: by size, by the weight that the whole scene may have and, with a photo, by how near it is to the camera,
// so that what stands in front keeps small leaves and what is far pays for it.
const amount=(b,r,d)=>{const far=b.lens?Math.hypot(b.f.p[0],b.f.p[2]):0,k=(b.fine??1)**(b.lens?Math.max(.2,Math.min(1.7,far/70)):1)*(b.phone?.3:1)*(b.lens?Math.max(.2,Math.min(1.3,60/(far||1))):1);return [500,1400,3000,5200].reduce((a,n,i)=>r*d*k>=[.7,2.2,4.6,9][i]?n:a,220)}
// The leaves of a tree: r and h in studs, from the bottom of the leaves.
function foliage(b,kind,v,r,d){
  if(b.grid&&(kind==='round'||kind==='low')){
    const pixels=r*b.f.s*b.grid/Math.max(1,Math.hypot(b.f.p[0],b.f.p[2]))
    if(pixels<12)return form('leafSprig',0,b.phone?18:40)
    if(pixels<22||b.phone&&pixels<57)return form('leafSprig',v%2,b.phone?46:86)
  }
  return form(kind,v,amount(b,r,d))
}
function leaves(b,r,h,m,d,kind='round'){
  // A crown much taller than wide is a pile of crowns: one stretched crown has leaves as long as those of a willow.
  if(b.piled!==false&&kind!=='flat'&&h>r*(kind==='tall'?4:2)){const n=Math.ceil(h/(r*(kind==='tall'?2.6:1.35))),H=h/(1+(n-1)*.68);b.piled=false;try{for(let i=0;i<n;i++){const a=b.rng.range(0,6.28),o=r*(i?.16:0),k=b.rng.range(.84,1.04);b.frame(Math.sin(a)*o,H*.68*i,Math.cos(a)*o,0,()=>leaves(b,r*k,H,m,d,kind))}}finally{delete b.piled}return}
  const v=Math.floor(b.rng.next()*3),turn=b.rng.range(0,360),shift=b.rng.range(-.03,.03)
  if(!b.solid){b.copy(foliage(b,kind,v,Math.min(r,h),d),[r*b.rng.range(.94,1.06),h,r*b.rng.range(.94,1.06)],[0,0,0],m,{ry:turn,soft:1,shift});return}
  if(b.grid){const p=puffs(kind,b.rng);for(const [x,y,z,a,c] of p.filter((_,i)=>i===0||i%4===1))b.part('ball',[a*r*2.72,c*h*2.72,a*r*2.72],[x*r,(y-c*1.36)*h,z*r],m,{tone:0,soft:1});return}
  b.frame(0,0,0,turn,()=>puffs(kind,b.rng).forEach(([x,y,z,a,c],i)=>{b.part('ball',[a*r*2.06,c*h*2.06,a*r*2.06],[x*r,(y-c)*h,z*r],m,{tone:0,soft:1}).tone=shift+(y-.5)*.14-(i?0:.04)}))
}
const wood=(b,kind,h,t,w=h)=>b.copy(form(kind,Math.floor(b.rng.next()*3)),[w,h,w],[0,0,0],t,{ry:b.rng.range(0,360)})
K('tree','style round|pine|palm|blossom|willow|cypress|acacia|bare, h 16, wide .33 (of h), detail 1, mat (leaf), trunk MAT, snow 0|1',(b,e)=>{
  const s=e.style??'round',h=num(e.h,16)*b.rng.range(.88,1.12),t=e.trunk??'trunk',m=e.mat??(s==='blossom'?'blossom':s==='pine'?'pine':'leaf'),d=num(e.detail,1),w=num(e.wide,{pine:.27,cypress:.13,willow:.42,acacia:.46,palm:.36}[s]??.33)*h
  if(s==='pine'){
    if(b.solid){b.cyl(h*.022+.15,h*.3,[0,0,0],t);const n=7;for(let i=0;i<n;i++){const u=i/n,r=w*(1-u*.88),y=.13+u*.8;b.cyl(r,h*.03,[0,h*y,0],m,{tone:.08});b.cyl(r*.78,h*.045,[0,h*(y+.028),0],m,{tone:.08});b.cyl(r*.52,h*.055,[0,h*(y+.066),0],m,{tone:.08})}return}
    wood(b,'mast',h*.72,t);b.copy(form('pine',Math.floor(b.rng.next()*3),amount(b,w*1.4,d)),[w,h*.88,w],[0,h*.12,0],m,{ry:b.rng.range(0,360),soft:1,shift:b.rng.range(-.03,.03)});if(e.snow)b.copy(form('pine',0,260),[w*.9,h*.86,w*.9],[0,h*.165,0],'snow',{soft:1});return
  }
  if(s==='palm'){
    if(b.solid){let p=[0,0,0];const k=b.rng.range(.6,1.5);for(let i=0;i<6;i++){const u=(i+1)/6,q=[Math.sin(u*1.3)*k*h*.12,h*u,0];b.rod(p,[q[0],q[1]+.2,q[2]],h*.03*(1-u*.35)+.12,i%2?t:'wood');p=q}
      for(let i=0;i<9;i++)b.frame(p[0],p[1],p[2],i*40+b.rng.range(-8,8),()=>{const L=w*.42;b.bar([0,.2,0],[0,L*.32,L],[1.5,.22],m,{soft:1});b.bar([0,L*.32,L*.96],[0,L*.02,L*2],[1.7,.2],m,{soft:1});b.bar([0,L*.04,L*1.94],[0,-L*.75,L*2.65],[1,.18],m,{soft:1})});return}
    const f=form('palmtrunk',Math.floor(b.rng.next()*3)),y=b.rng.range(0,360),c=Math.cos(y*rad),q=Math.sin(y*rad),x=f[1].top[0]*h;b.copy(f,[h,h,h],[0,0,0],t,{ry:y});b.copy(form('palm',Math.floor(b.rng.next()*3),amount(b,w,d)),[w,w,w],[x*c,h*.995,-x*q],m,{ry:b.rng.range(0,360),soft:1,shift:b.rng.range(-.03,.03)});for(let i=0;i<3;i++)b.ball(h*.022,[x*c+Math.sin(i*2.1)*h*.03,h*.97,-x*q+Math.cos(i*2.1)*h*.03],'wooddark',{soft:1});return
  }
  if(s==='bare'&&!b.solid){wood(b,'bare',h,t);return}
  if(s==='bare'){const grow=(a,dir,len,r,n)=>{const c=a.map((v,i)=>v+dir[i]*len);b.rod(a,c,r,t);if(!n)return;for(let i=0;i<(n>1?3:2);i++){const g=b.rng.range(0,6.28),w=b.rng.range(.45,.85),d=[dir[0]+Math.sin(g)*w,dir[1]*.8+.2,dir[2]+Math.cos(g)*w],q=Math.hypot(...d);grow(c,d.map(v=>v/q),len*b.rng.range(.55,.75),r*.62,n-1)}};grow([0,0,0],[.03,1,0],h*.36,h*.034+.15,2);return}
  if(s==='willow'){if(b.solid)b.cyl(h*.045+.15,h*.62,[0,0,0],t);else{wood(b,'trunk',h,t);b.copy(form('willow',Math.floor(b.rng.next()*3),amount(b,w*1.3,d)),[w,h*.92,w],[0,h*.08,0],m,{ry:b.rng.range(0,360),soft:1,shift:b.rng.range(-.03,.03)});return}}
  const kind=LEAVES[s]??'round',from=s==='cypress'?.06:s==='acacia'?.62:.36,high=s==='cypress'?.94:s==='acacia'?.34:.66
  if(b.solid){if(s!=='willow'){b.cyl(h*.036+.15,h*(from+high*.45),[0,0,0],t);b.cyl(h*.055+.2,h*.04,[0,0,0],t)}}else wood(b,s==='cypress'?'stub':'trunk',h,t)
  b.piled=false;try{b.frame(0,h*from,0,0,()=>leaves(b,w,h*high,m,d,s==='willow'?'flat':kind))}finally{delete b.piled}
  if(s==='blossom')for(let i=0;i<9;i++)b.box([.5,.07,.4],[b.rng.range(-h*.4,h*.4),.02+i*.004,b.rng.range(-h*.4,h*.4)],m,{ry:b.rng.range(0,90),soft:1})
},{nature:1})
K('frond','r 1, h 1.5, mat, detail 1 (hanging leaves, at is the stem)',(b,e)=>{
  const r=num(e.r,1),h=num(e.h,1.5),m=e.mat??'leaf'
  if(!(r>0&&h>0))throw Error('frond needs positive r and h')
  if(b.solid){b.part('ball',[r*1.4,h*.91,r*1.2],[0,-h*.92,0],m,{soft:1});return}
  const v=Math.floor(b.rng.next()*3)
  b.copy(form('frond',v,b.phone||num(e.detail,1)<.5?60:162),[r,h,r],[0,0,0],m,{ry:b.rng.range(0,360),soft:1})
},{nature:1})
K('crown','r 6, h 8, mat, detail 1, style round|tall|flat  (only the leaves; at gives their bottom)',(b,e)=>leaves(b,num(e.r,6),num(e.h,num(e.r,6)*1.3),e.mat??'leaf',num(e.detail,1),e.style==='tall'?'tall':e.style==='flat'?'flat':'round'),{nature:1})
K('bush','r 1.8, mat, flowers MAT',(b,e)=>{const r=num(e.r,1.8),m=e.mat??'leaf';if(b.solid){b.ball(r,[0,r*.6,0],m);b.ball(r*.75,[r*.9,r*.45,r*.2],m,{tone:.13});b.ball(r*.7,[-r*.75,r*.45,-r*.35],m,{tone:.13})}else b.copy(foliage(b,'low',Math.floor(b.rng.next()*3),r*1.3,1),[r*1.5,r*1.7,r*1.5],[0,-r*.1,0],m,{ry:b.rng.range(0,360),soft:1,shift:b.rng.range(-.04,.04)});if(e.flowers)for(let i=0;i<7;i++){const a=i*2.4,q=Math.sqrt((i+.5)/7);if(b.solid)b.ball(.28,[Math.sin(a)*r*q*1.1,r*(1.5-q*.7),Math.cos(a)*r*q*1.1],e.flowers,{soft:1});else b.copy(form('petals',i%3),[.42,.42,.42],[Math.sin(a)*r*q*1.1,r*(1.42-q*.72),Math.cos(a)*r*q*1.1],e.flowers,{ry:a*50,rx:Math.cos(a)*q*50,rz:-Math.sin(a)*q*50,soft:1})}},{nature:1})
K('rock','r 2.5, mat, moss MAT, n 1',(b,e)=>{const r=num(e.r,2.5),m=e.mat??'rock',one=(x,z,q)=>{const sink=b.rng.range(.18,.34);b.rock(x,z,q*1.12);if(b.solid){b.box([q*1.6,q*1.15,q*1.4],[x,-q*sink,z],m,{rx:b.rng.range(-14,14),ry:b.rng.range(0,90),rz:b.rng.range(-14,14),tone:.1});return}b.copy(form('rock',Math.floor(b.rng.next()*5),q>1.2&&!b.phone?900:260),[q*b.rng.range(.9,1.25),q*b.rng.range(.7,1),q*b.rng.range(.85,1.1)],[x,q*(.62-sink),z],m,{ry:b.rng.range(0,360),rx:b.rng.range(-12,12),rz:b.rng.range(-12,12),shift:b.rng.range(-.05,.05)})}
  one(0,0,r);one(r*.95,r*.55,r*.5);one(-r*.8,r*.75,r*.34);for(let i=1;i<num(e.n,1);i++){const a=b.rng.range(0,6.28),d=r*b.rng.range(1.3,2.4);one(Math.sin(a)*d,Math.cos(a)*d,r*b.rng.range(.25,.7))}
  if(e.moss)b.solid?b.box([r*1.2,r*.2,r],[0,r*.72,0],e.moss,{ry:30,rz:6}):b.copy(form('low',1,260),[r*.8,r*.35,r*.8],[0,r*.95,0],e.moss,{soft:1})},{nature:1})
K('cliff','w 30, h 20, d 10, mat, top MAT',(b,e)=>{const w=num(e.w,30),h=num(e.h,20),d=num(e.d,10),m=e.mat??'rock',n=Math.max(3,Math.round(w/6));if(!b.solid){const v=Math.floor(b.rng.next()*3),at=[0,-.4,0],s=[w/2,h,d];if(e.top){b.copy(form('cliff_base',v),s,at,m);b.copy(form('cliff_top',v),s,at,e.top)}else b.copy(form('cliff',v),s,at,m);return}
  for(let i=0;i<n;i++)for(let j=0;j<2;j++){const H=h*(j?b.rng.range(.8,1.05):b.rng.range(.45,.75)),x=-w/2+w*(i+.5)/n;b.box([w/n*b.rng.range(1.15,1.5),H,d*b.rng.range(.6,.85)],[x,-1,(j?-.22:.22)*d],m,{ry:b.rng.range(-16,16),rz:b.rng.range(-4,4),tone:.12});if(e.top&&j)b.box([w/n*1.35,1,d*.75],[x,H-1.3,-.22*d],e.top,{ry:b.rng.range(-12,12)})}},{nature:1})
K('mountain','r 40, h 50, mat, snow 0|1',(b,e)=>{const r=num(e.r,40),h=num(e.h,50),m=e.mat??'rock';if(!b.solid){const v=Math.floor(b.rng.next()*4),s=[r*1.15,h,r*1.15],o={ry:b.rng.range(0,360)};if(e.snow){b.copy(form('mountain_base',v),s,[0,-.5,0],m,o);b.copy(form('mountain_top',v),s,[0,-.5,0],'snow',o)}else b.copy(form('mountain',v),s,[0,-.5,0],m,o);return}
  for(let k=0;k<4;k++){const ox=k?b.rng.range(-.45,.45)*r:0,oz=k?b.rng.range(-.35,.35)*r:0,s=k?b.rng.range(.4,.7):1,n=7;for(let i=0;i<n;i++){const u=i/n;b.box([r*1.5*s*(1-u)**.85+2,h*s/n*1.25,r*1.35*s*(1-u)**.85+2],[ox,h*s*u-1,oz],e.snow&&u>.55?'snow':m,{ry:i*23+k*40,rz:b.rng.range(-3,3),tone:.08})}}},{nature:1})
K('grass','n 5, r 1.4, h 1.4, mat',(b,e)=>{const h=num(e.h,1.4),r=num(e.r,1.4),n=num(e.n,5);if(!b.solid){for(let i=0;i<Math.max(1,n/3);i++){const a=i*2.4,q=i?r*.9:0;b.copy(form('grass',i%3,n>8?900:260),[r*.8,h*b.rng.range(.85,1.2),r*.8],[Math.sin(a)*q,-.05,Math.cos(a)*q],e.mat??'leaf',{ry:b.rng.range(0,360),soft:1,shift:b.rng.range(-.04,.06)})}return}
  for(let i=0;i<n;i++)b.wedge([.14,h*b.rng.range(.7,1.2),.5],[b.rng.range(-.8,.8),-.05,b.rng.range(-.8,.8)],e.mat??'leaf',{ry:b.rng.range(0,360),rz:b.rng.range(-16,16),soft:1,tone:.15})},{nature:1})
K('flowers','n 6, r 2, mats [..]',(b,e)=>{const r=num(e.r,2),mats=e.mats??['flower','accent','gold'];for(let i=0,n=num(e.n,6);i<n;i++){const x=b.rng.range(-r,r),z=b.rng.range(-r,r),h=b.rng.range(.8,1.5),m=mats[i%mats.length];if(b.solid){b.box([.12,h,.12],[x,-.05,z],'leaf',{soft:1});b.ball(.34,[x,h,z],m,{soft:1})}else{b.copy(form('stem',0),[h,h,h],[x,-.05,z],'leaf',{ry:i*70,soft:1});b.copy(form('petals',i%3),[.44,.44,.44],[x,h-.08,z],m,{ry:i*40,rx:b.rng.range(-16,16),soft:1});b.copy(form('bead'),[.12,.12,.12],[x,h+.04,z],m==='gold'?'wood':'gold',{soft:1})}}},{nature:1})
// Crystals: clear sides over a lit heart. `base 0` leaves out the stone at the foot.
const shine=(b,m)=>{const x=b.look?.(m)?.mat;return x==='Neon'?'neon':x==='Glass'||x==='Ice'||x==='ForceField'||x==='SmoothPlastic'?'clear':'dull'}
K('crystal','h 8, mat, glow MAT (light inside), base MAT|0, n 1 (how many families)',(b,e)=>{
  const h=num(e.h,8),m=e.mat??'crystal',base=e.base??'rock';for(let j=0,n=num(e.n,1);j<n;j++){const H=h*(j?b.rng.range(.35,.7):1),q=j?h*.5:0,a=j*2.4+.5,x=Math.sin(a)*q,z=Math.cos(a)*q,w=H*.92,v=Math.floor(b.rng.next()*4),ry=b.rng.range(0,360)
    if(b.solid){for(let i=0;i<5;i++){const k=H*(i?b.rng.range(.35,.7):1),t=k*.15,g=i*72+20;b.frame(x+(i?Math.sin(g*rad)*H*.13:0),-.2,z+(i?Math.cos(g*rad)*H*.13:0),g,()=>{b.frame(0,0,0,0,()=>{b.box([t,k*.8,t],[0,0,0],m,{tone:.05});b.wedge([t,k*.2,t/2],[0,k*.8,-t/4],m,{tone:0});b.wedge([t,k*.2,t/2],[0,k*.8,t/4],m,{ry:180,tone:0})},1,[i?b.rng.range(14,30):2,0])})}if(base)b.ball(H*.2,[x,-H*.06,z],base);continue}
    const f=form(base?'cluster':'spray',v,H>3&&!b.phone?900:260),clear=shine(b,m)==='clear';b.copy(f,[w,H,w],[x,0,z],m,{ry,a:clear?.22:0});if(e.glow||clear&&H>1.5)b.copy(form('spray',v),[w*.34,H*.62,w*.34],[x,.05,z],e.glow??m,{ry,soft:1,glow:1})
    if(base)b.copy(form('rock',v,260),[H*.3,H*.13,H*.27],[x,H*.01,z],base,{ry})}
  if(e.glow)b.ball(h*.05,[0,h*.12,0],e.glow,{soft:1,tone:0,light:[h*3.4,1.4]})
},{nature:1})
// A cut stone, alone or held by its metal: a cup under it and claws that go over the edge.
const CUTS=['round','oval','square','long','drop']
K('gem','r 1, cut round|oval|square|long|drop, mat, set MAT (cup and claws), claws 4',(b,e)=>{
  const r=num(e.r,1),cut=CUTS.includes(e.cut)?e.cut:'round',m=e.mat??'crystal',s=e.set,y=s?r*.62:r*.84,L={oval:1.35,long:1.5,square:.72,drop:1}[cut]??1,W=cut==='square'?.72:1
  if(b.solid)b.part('ball',[r*2*W,r*.9,r*2*L],[0,y-r*.5,0],m,{tone:0});else b.copy(form('gem'+cut,0),[r,r,r],[0,y,0],m,{ry:cut==='square'?45:0})
  if(!s)return;const n=num(e.claws,4),X=(a,k)=>[Math.sin(a)*r*W*k,Math.cos(a)*r*L*k]
  b.mesh(shapes.tube(Array.from({length:20},(_,i)=>{const [x,z]=X(i/20*2*Math.PI,.8);return [x,0,z]}),{r:r*.12,sides:8,steps:2,closed:true}),s,{at:[0,y-r*.3,0]});b.mesh(shapes.tube(Array.from({length:16},(_,i)=>{const [x,z]=X(i/16*2*Math.PI,.42);return [x,0,z]}),{r:r*.14,sides:8,steps:2,closed:true}),s,{at:[0,r*.1,0]})
  for(let i=0;i<n;i++){const a=(i+.5)/n*2*Math.PI,q=X(a,.34),k=X(a,.88),t=X(a,1.04),o=X(a,.84);b.mesh(shapes.tube([[q[0],r*.02,q[1]],[k[0],y-r*.28,k[1]],[t[0],y+r*.03,t[1]],[o[0],y+r*.2,o[1]]],{r:[r*.1,r*.095,r*.1,r*.075],sides:7,steps:4}),s);b.ball(r*.1,[o[0],y+r*.2,o[1]],s,{tone:0})}
},{raw:1})
// A ring for a finger, a bracelet, a crown: one closed band, always in one piece.
K('band','r 3 (inside), w 1.2 (width), t .4 (thickness), mat, style plain|twist|groove|vine, trim MAT, gem MAT, cut round|oval|square|long|drop, size 1.1 (gem), side 0..5 (small gems on each shoulder), flat 0|1 (lies down)',(b,e)=>{
  const r=num(e.r,3),w=num(e.w,r*.32),t=num(e.t,r*.12),m=e.mat??'gold',tr=e.trim??m,G=e.gem,g=num(e.size,r*.42),st=e.style??'plain',lay=()=>{
    // Goes around in the plane x y, wide along z. The shoulders grow towards the stone.
    const N=b.solid?28:96,S=[[.5,0],[.44,.62],[.2,.95],[0,1],[-.2,.95],[-.44,.62],[-.5,0],[-.3,-.12],[.3,-.12]],v=[],f=[],k=S.length,grow=a=>G?1+.55*Math.max(0,Math.cos(a))**6:1
    for(let i=0;i<N;i++){const a=i/N*2*Math.PI,q=grow(a);for(const [x,y] of S){let o=t*y*q;if(st==='groove'&&Math.abs(x)<.25)o-=t*.34;const R=r+o;v.push(Math.sin(a)*R,Math.cos(a)*R,x*w*(G?.8+.4*(q-1):1))}}
    for(let i=0;i<N;i++)for(let j=0;j<k;j++){const A=i*k+j,B=i*k+(j+1)%k,C=(i+1)%N*k+j,D=(i+1)%N*k+(j+1)%k;f.push(A,B,D,A,D,C)}
    const ring=[];for(let i=0;i<N/2;i++){const a=i/(N/2)*2*Math.PI,c=(i+1)/(N/2)*2*Math.PI;ring.push({k:'cyl',r:Math.max(t*.55,w*.3),a:[Math.sin(a)*(r+t*.45),Math.cos(a)*(r+t*.45),0],b:[Math.sin(c)*(r+t*.45),Math.cos(c)*(r+t*.45),0]})}
    if(st!=='twist')b.mesh({v,f,smooth:34,solids:ring},m)
    else for(const o of [0,1,2])b.mesh(shapes.tube(Array.from({length:48},(_,i)=>{const a=i/48*2*Math.PI,c=a*7+o*2.094,R=r+t*.5+Math.cos(c)*t*.36;return [Math.sin(a)*R,Math.cos(a)*R,Math.sin(c)*w*.22]}),{r:Math.max(t*.42,w*.2),sides:8,steps:2,closed:true}),o?m:tr)
    if(st==='groove')b.mesh(shapes.tube(Array.from({length:48},(_,i)=>{const a=i/48*2*Math.PI,R=r+t*.7*grow(a);return [Math.sin(a)*R,Math.cos(a)*R,0]}),{r:w*.12,flat:.6,sides:8,steps:2,closed:true}),tr)
    if(st==='vine'){for(const o of [0,1])b.mesh(shapes.tube(Array.from({length:60},(_,i)=>{const a=i/60*2*Math.PI,R=r+t*.92*grow(a);return [Math.sin(a)*R,Math.cos(a)*R,Math.sin(a*6+o*Math.PI)*w*.26]}),{r:w*.075,sides:6,steps:2,closed:true}),tr);if(!b.solid)for(let i=0;i<24;i++){const a=(i+.5)/24*2*Math.PI;if(G&&Math.abs(Math.sin(a/2))<.18)continue;const R=r+t*.95;b.frame(Math.sin(a)*R,Math.cos(a)*R,Math.sin(a*6)*w*.26,0,()=>b.copy(form('gemdrop',0),[w*.13,w*.09,w*.2],[0,0,0],tr,{rz:-a/rad,ry:i*50}))}}
    if(G){b.frame(0,r+t*.78*grow(0),0,0,()=>kit.gem.fn(b,{r:g,cut:e.cut,mat:G,set:tr,claws:g>r*.3?6:4}))
      for(let i=1,n=num(e.side,0);i<=n;i++)for(const s of [-1,1]){const q=g*.3*(1-i*.08),a=s*((g*1.05+q)/(r+t)+(i-1)*q*2.15/(r+t)),R=r+t*.86*grow(a);b.frame(Math.sin(a)*R,Math.cos(a)*R,0,0,()=>b.frame(0,0,0,0,()=>kit.gem.fn(b,{r:q,mat:G,set:tr,claws:4}),1,[0,-a/rad]))}}
  }
  if(e.flat)b.frame(0,w/2,0,0,lay,1,[-90,0]);else b.frame(0,r+t,0,0,lay)
})
// A rock from the sky: burnt skin, light in its cracks, crystals that grew out of it.
K('meteor','r 7, mat (skin), glow MAT (cracks), gems MAT|0 (crystals that grow on it), n 7 (how many), sink .35 (how deep it sits), heat 0|1 (light around)',(b,e)=>{
  const r=num(e.r,7),m=e.mat??'rock',g=e.glow??'fire',c=e.gems,sink=num(e.sink,.35),v=Math.floor(b.rng.next()*4),ry=b.rng.range(0,360),y=r*(1-sink*1.6),big=b.phone?300:900
  if(b.solid){b.ball(r*.9,[0,y,0],m);for(let i=0;i<10;i++){const a=i*2.4,h=1-2*(i+.5)/10,q=Math.sqrt(1-h*h);b.ball(r*b.rng.range(.3,.42),[Math.sin(a)*q*r*.66,y+h*r*.62,Math.cos(a)*q*r*.66],m,{tone:.09})}for(let i=0;i<9;i++){const a=i*2.4,q=u=>{const h=.9-u*1.1,s=Math.sqrt(1-h*h),w=a+Math.sin(u*9+i)*.25;return [Math.sin(w)*s*r*.95,y+h*r*.93,Math.cos(w)*s*r*.95]};for(let k=0;k<4;k++)b.rod(q(k/4),q((k+1)/4),r*.03*(1.3-k*.25),g,{soft:1})}}
  else{const s=[r,r*.94,r*1.04];b.copy(form('meteor_body',v,big),s,[0,y,0],m,{ry});b.copy(form('meteor_vein',v,big),s,[0,y,0],g,{ry,soft:1,glow:1})}
  if(c){const R=b.solid?()=>.95:skin(v),clear=shine(b,c)==='clear';for(let i=0,n=num(e.n,7);i<n;i++){
    // Each family stands on the real skin and points out of it: a large one near the top, two medium, then small ones.
    const h=i?.82-1.05*i/n:.93,q=Math.sqrt(Math.max(0,1-h*h)),a=i*2.39996+b.rng.range(-.3,.3),t=a-ry*rad,k=R([Math.sin(t)*q,h,Math.cos(t)*q])*.97,H=r*(i?i<3?b.rng.range(.62,.8):b.rng.range(.26,.46):1),turn=b.rng.range(0,360),f=i%4
    b.frame(Math.sin(a)*q*r*k,y+h*r*k*.96,Math.cos(a)*q*r*k,0,()=>b.frame(0,0,0,a/rad,()=>{if(b.solid)return kit.crystal.fn(b,{h:H,mat:c,base:0});b.copy(form('cluster',f,b.phone?260:900),[H*.9,H,H*.9],[0,0,0],c,{ry:turn,a:clear?.16:0});if(clear&&i<3)b.copy(form('spray',f),[H*.26,H*.5,H*.26],[0,0,0],c,{ry:turn,soft:1,glow:1})},1,[Math.acos(h)/rad*.96,0]))}}
  if(e.heat!==0)b.ball(r*.1,[0,y,0],g,{soft:1,tone:0,light:[r*5,1.1]})
},{nature:1})
// Cracks with light that run over the ground from one point and split.
K('cracks','r 14 (reach), n 7, w .5, mat, from 0 (free middle)',(b,e)=>{
  // A crack that went under a rock would come out on the other side as a loose line. It goes around, or it ends there.
  const r=num(e.r,14),n=num(e.n,7),w=num(e.w,r*.016),m=e.mat??'fire',r0=num(e.from,0),rocks=b.stones().filter(q=>Math.hypot(q.x,q.z)>r0+q.r*.3),free=(x,z)=>!rocks.some(q=>Math.hypot(x-q.x,z-q.z)<q.r)
  const lines=split(b.rng,Array.from({length:n},(_,i)=>{const a=(i+b.rng.range(-.25,.25))/n*2*Math.PI;return [[Math.sin(a)*r0,Math.cos(a)*r0],a]}),{steps:Math.max(5,Math.round((r-r0)/(r*.085))),step:r*.085,width:w,bend:.42,odds:.3,levels:2},(p,a,l)=>{for(const k of [0,.45,-.45,.9,-.9,1.35,-1.35]){const q=[p[0]+Math.sin(a+k)*l,p[1]+Math.cos(a+k)*l];if(free((p[0]+q[0])/2,(p[1]+q[1])/2)&&free(...q))return {p:q,a:a+k}}return null})
  // Plain parts: straight bars that lie on the ground, one for each step of the walk.
  if(b.solid){for(const l of lines)for(let i=0;i<l.length-1;i++){const [[p,q],[o,k]]=[l[i],l[i+1]],y=(x,z)=>b.height(x,z)+.02;b.rod([p[0],y(...p),p[1]],[o[0],y(...o),o[1]],Math.max(.06,(q+k)/2),m,{soft:1,tone:0})}return}
  const v=[],f=[];for(const one of lines){const own=draw(b.rng,one,3,.16)
    // Close points, so that the light follows every bump of the ground.
    const l=[];own.forEach(([p,q],i)=>{const n=own[i+1];l.push([p,q]);if(!n)return;const c=Math.ceil(Math.hypot(n[0][0]-p[0],n[0][1]-p[1])/1.1),bx=b.rng.range(-.12,.12);for(let k=1;k<c;k++){const t=k/c,s=Math.sin(t*3.1416)*bx;l.push([[p[0]+(n[0][0]-p[0])*t+(n[0][1]-p[1])*s,p[1]+(n[0][1]-p[1])*t-(n[0][0]-p[0])*s],(q+(n[1]-q)*t)*b.rng.range(.8,1.2)])}})
    l.forEach(([p,q],i)=>{const a=l[Math.max(0,i-1)][0],c=l[Math.min(l.length-1,i+1)][0],k=Math.hypot(c[0]-a[0],c[1]-a[1])||1,nx=(c[1]-a[1])/k,nz=-(c[0]-a[0])/k,y=b.height(p[0],p[1]),L=b.height(p[0]+nx*q,p[1]+nz*q),R=b.height(p[0]-nx*q,p[1]-nz*q),o=v.length/3;v.push(p[0]+nx*q,L-.25,p[1]+nz*q,p[0],Math.max(y,(L+R)/2)+.2,p[1],p[0]-nx*q,R-.25,p[1]-nz*q);if(i)f.push(o-3,o+1,o,o-3,o-2,o+1,o-2,o+2,o+1,o-2,o-1,o+2)})}
  b.mesh({v,f},m,{soft:1,tone:0})
},{wild:1})
K('mushroom','h 5, mat',(b,e)=>{const h=num(e.h,5);b.cyl(h*.11,h*.62,[0,0,0],'cloth');for(let i=0;i<4;i++)b.cyl(h*.42*Math.cos(i*.42),h*.1,[0,h*(.56+i*.085),0],e.mat??'accent',{tone:.04});for(let i=0;i<6;i++){const a=i*60*rad;b.ball(h*.05,[Math.sin(a)*h*.3,h*.72,Math.cos(a)*h*.3],'cloth')}},{nature:1})
K('cloud','r 8, mat',(b,e)=>{const r=num(e.r,8);if(!b.solid){b.copy(form('cloud',Math.floor(b.rng.next()*3)),[r*1.6,r*.8,r*1.1],[0,0,0],e.mat??'cloud',{ry:b.rng.range(-25,25),soft:1});return}for(let i=0;i<6;i++)b.ball(r*b.rng.range(.45,.85),[(i-2.5)*r*.55,b.rng.range(-.15,.2)*r,b.rng.range(-.3,.3)*r],e.mat??'cloud',{soft:1,a:.05,tone:0})},{air:1,alt:1})
// Plain shapes, for what the kit does not know.
K('box','size [w,h,d], mat, rx, ry, rz, a, soft',(b,e)=>{b.box(e.size??[4,4,4],[0,0,0],e.mat??'wall',{...e,tone:0})},{raw:1})
K('cyl','r, h, mat, rx, rz, a, soft',(b,e)=>{b.cyl(num(e.r,2),num(e.h,4),[0,0,0],e.mat??'wall',{...e,tone:0})},{raw:1})
K('ball','r, mat, a, soft',(b,e)=>{const r=num(e.r,2);b.ball(r,[0,r,0],e.mat??'wall',{...e,tone:0})},{raw:1})
K('wedge','size [w,h,d], mat, rx, ry, rz',(b,e)=>{b.wedge(e.size??[4,4,4],[0,0,0],e.mat??'wall',{...e,tone:0})},{raw:1})
K('roof','size [w,d], style gable|hip|pagoda|flat|cone|dome, h, mat, trim',(b,e)=>{const [w,d]=pair(e.size,[18,14]);roof(b,w,d,0,{...e})})
module.exports={kit}
