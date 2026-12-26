'use strict'
// Pieces of a map. Each one takes a few options and gives many well made parts, in its own frame: front is +Z, bottom is y 0.
// Nothing here copies a known place. The recipe decides the place, the kit only knows how things are built.
const {rad}=require('./geom.cjs')
const kit={},num=(v,d)=>typeof v==='number'?v:d,pair=(v,d)=>Array.isArray(v)?v:typeof v==='number'?[v,v]:d
const K=(name,fields,fn,o={})=>{kit[name]={fields,fn,...o}}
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
  for(const x of [-1,1])b.box([.7,.6,D],[x*(W/2-1.2),h-.98,0],'wooddark')
  const c=Math.max(2,Math.round(D/9)+1)
  if(e.posts!==0)for(let i=0;i<c;i++)for(const x of [-1,1]){const z=-D/2+.6+(D-1.2)*i/(c-1);b.cyl(.45,h+5+(e.rail?3:1.1),[x*(W/2+.1),-5,z],'wooddark');b.cyl(.56,.35,[x*(W/2+.1),h+(e.rail?3:1.1)-.1,z],m)}
  if(e.rail)for(const x of [-1,1])for(const y of [1.3,2.5])b.box([.3,.35,D-1],[x*(W/2+.1),h+y,0],m)
  return {top:h,size:[W,D]}
},{ground:1})
K('stairs','w 10, steps 6, rise 1, run 1.6, mat, side MAT',(b,e)=>{
  const w=num(e.w,10),n=num(e.steps,6),rise=num(e.rise,1),run=num(e.run,1.6),m=e.mat??'stone'
  for(let i=0;i<n;i++){b.box([w,rise*(n-i)-.14,run],[0,0,run*(i+.5)],m);b.box([w+.2,.18,run+.22],[0,rise*(n-i)-.16,run*(i+.5)+.05],e.side??'trim')}
  if(e.side)for(const x of [-1,1])b.wedge([.9,rise*n+.7,run*n],[x*(w/2+.45),0,run*n/2],e.side,{ry:180})
})
K('water','size [w,d] or r, mat, depth 3',(b,e)=>{
  const m=e.mat??'water',dep=num(e.depth,3)
  if(e.r){b.cyl(e.r,.6,[0,-dep,0],'waterbed',{tone:0});b.cyl(e.r,dep-.5,[0,-dep+.6,0],m,{a:.35,soft:1,tone:0})}
  else{const [W,D]=pair(e.size,[60,60]);b.box([W,.6,D],[0,-dep,0],'waterbed',{tone:0});b.box([W,dep-.5,D],[0,-dep+.6,0],m,{a:.35,soft:1,tone:0})}
  return {top:.1,wet:1,r:e.r,size:e.r?undefined:pair(e.size,[60,60])}
},{ground:1,low:1})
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
  if(e.broken){b.box([r*1.3,r*.9,r*1.2],[r*.2,h-1.3,0],m,{rz:14,ry:30});b.box([r*1.2,r*.9,r*1.4],[r*2.8,0,r*1.2],m,{ry:40,rz:9});return}
  b.cyl(r*1.3,.6,[0,h-1.3,0],t);b.box([r*3,.8,r*3],[0,h-.75,0],t)
})
K('arch','w 10, h 14, t 2.6, mat, trim MAT',(b,e)=>{
  const w=num(e.w,10),t=num(e.t,2.6),m=e.mat??'stone',c=e.trim??'trim',R=w/2,h=Math.max(num(e.h,14),R+4),leg=h-R-1.4,n=11
  for(const x of [-1,1]){b.box([2.2,leg,t],[x*(R+1.1),0,0],m);b.box([3,1.1,t+.8],[x*(R+1.1),0,0],c);b.box([2.9,.7,t+.7],[x*(R+1.1),leg-.5,0],c)}
  for(let i=0;i<n;i++){const a=(i+.5)/n*180,s=Math.sin(a*rad),k=Math.cos(a*rad),key=i===(n-1)/2;b.box([key?3:2.2,Math.PI*(R+2.2)/n*1.02,t+(key?.7:i%2?.16:0)],[k*(R+1.1),leg+s*(R+1.1)-Math.PI*(R+2.2)/n*.51,0],key?c:m,{rz:a})}
})
K('gate','w 14, h 15, mat, trim MAT  (beam gate, two posts and a curved top)',(b,e)=>{
  const w=num(e.w,14),h=num(e.h,15),m=e.mat??'accent',t=e.trim??'dark'
  for(const x of [-1,1]){b.rod([x*(w/2+.5),0,0],[x*w/2*.95,h-1.5,0],.85,m);b.cyl(1.3,1.6,[x*(w/2+.5),0,0],t)}
  b.box([w+2,1.1,1.1],[0,h*.72,0],m);b.box([1.6,h*.2,.7],[0,h*.76,0],t)
  for(let i=-3;i<=3;i++){const c=(w+7)/7,y=h-1.4+i*i*.13;b.box([c*1.05,1.15,1.7],[i*c,y,0],m,{rz:i*3.1,tone:0});b.box([c*1.07,.5,2.3],[i*c,y+1.1,0],t,{rz:i*3.1,tone:0})}
})
// Roofs over a w x d body, starting at y.
function roof(b,w,d,y,o){
  const style=o.style??'gable',m=o.mat??'roof',t=o.trim??'wooddark',over=o.over??1.4
  if(style==='none')return y
  if(style==='flat'){b.box([w+.8,.6,d+.8],[0,y,0],t);for(const [x,z,a,c] of [[0,1,w+1.6,.8],[0,-1,w+1.6,.8],[1,0,.8,d],[-1,0,.8,d]])b.box([a,1.7,c],[x*(w/2+.4),y+.1,z*(d/2+.4)],o.wall??'trim');return y+1.8}
  if(style==='gable'){
    const h=o.h??w*.45,half=w/2+over,sl=h*half/(w/2),len=Math.hypot(half,sl),ang=Math.atan2(sl,half)/rad,rows=Math.max(3,Math.round(len/2.3)),D=d+over*2,step=len/rows
    // Two wedges close each end wall. The body between them is hidden by the roof.
    for(const x of [-1,1])b.wedge([d-.1,h,w/2],[x*w/4,y,0],o.wall??'wall',{ry:-x*90,tone:0})
    for(const x of [-1,1])for(let i=0;i<rows;i++){
      const u=(i+.5)*step,cx=x*(half-u*Math.cos(ang*rad)),cy=y+h-sl+u*Math.sin(ang*rad)
      b.box([step+.45,.42,D-(i%2)*.3],[cx,cy+.02,0],m,{rz:-x*(ang-4),tone:.09})
    }
    b.box([1.1,.8,D+.5],[0,y+h+.12,0],o.ridge??t)
    for(const x of [-1,1])for(const z of [-1,1])b.box([len+.3,.75,.4],[x*half/2,y+h-sl/2-.55,z*(D/2-.05)],t,{rz:-x*ang})
    return y+h+.9
  }
  if(style==='cone'){const r=w/2+over,h=o.h??r*2,n=Math.max(7,Math.round(h/1.5));for(let i=0;i<n;i++)b.cyl(r*(1-i/n)+.12,h/n+.1,[0,y+h*i/n,0],m,{tone:.08});b.cyl(.22,3,[0,y+h,0],t);b.ball(.55,[0,y+h+1,0],'gold');return y+h+3}
  if(style==='dome'){const r=w/2+.2,n=8;b.cyl(r+.5,.7,[0,y,0],t);for(let i=0;i<n;i++){const a=i/n*90;b.cyl(Math.cos(a*rad)*r,r/n*1.35,[0,y+.6+Math.sin(a*rad)*r,0],m,{tone:.05})}b.cyl(.25,2.4,[0,y+r+.6,0],'gold');b.ball(.6,[0,y+r+2.6,0],'gold');return y+r+3}
  // hip, and pagoda with its curve and raised corners
  const curve=style==='pagoda',h=o.h??Math.min(w,d)*(curve?.42:.4),n=Math.max(5,Math.round(h/.9)),W=w/2+over*(curve?1.9:1),D=d/2+over*(curve?1.9:1),cut=Math.min(W,D)*(o.keep??.94)
  for(let i=0;i<n;i++){const u=i/n,c=(curve?1-(1-u)**1.75:u)*cut;b.box([(W-c)*2,h/n+.12,(D-c)*2],[0,y+h*u,0],m,{tone:.07})}
  if(curve){for(const x of [-1,1])for(const z of [-1,1]){b.bar([x*(W-3.2),y+.7,z*(D-3.2)],[x*(W+.5),y+1.5,z*(D+.5)],.8,o.ridge??t);b.box([.9,.9,.9],[x*(W+.6),y+1.3,z*(D+.6)],'gold',{ry:45})}}
  b.box([(W-cut)*2+1.4,.9,(D-cut)*2+1.4],[0,y+h,0],o.ridge??t)
  return y+h+1
}
// A roof that goes around: a tower with several eaves, a kiosk, a temple. sides 4, 6, 8 or more.
K('skirt','r OUTER, r0 INNER (0 = to a point), h, sides 8, curve 0..1, mat, trim MAT (hips and edge), band 0|1 (edge band in trim), tiles 1, lift (raised corners), turn0',(b,e)=>{
  const n=num(e.sides,8),R=num(e.r,12),r0=num(e.r0,R*.6),H=num(e.h,4),c=num(e.curve,.5),m=e.mat??'roof',t=e.trim??'trim',lift=num(e.lift,H*.08),st=c?4:1,half=Math.PI/n,cs=Math.cos(half)
  const at=u=>[R+(r0-R)*u,H*(u*(1-c)+u**2.1*c)] // radius of the corners and height
  for(let k=0;k<n;k++)b.frame(0,0,0,360*k/n+num(e.turn0,0),()=>{
    const v=[],f=[],put=(x,y,z)=>{v.push(x,y,z);return v.length/3-1},edge=[]
    for(let i=0;i<=st;i++){const [r,y]=at(i/st),w=r*Math.sin(half),z=r*cs,q=(1-i/st)**3*lift;edge.push([w,y+q,z,y]);put(-w,y+q,z);put(0,y,z);put(w,y+q,z)}
    for(let i=0;i<st;i++)for(const j of [0,1]){const a=i*3+j,d=a+3;f.push(a,a+1,d+1,a,d+1,d)}
    const top=v.length/3;for(let i=0;i<top;i++)v.push(v[i*3],v[i*3+1]-.35,v[i*3+2]);for(let i=0;i<f.length&&i<st*12;i+=3)f.push(top+f[i],top+f[i+2],top+f[i+1])
    b.mesh({v,f},m,{tone:.04})
    // The band at the edge, the ribs of the tiles and the hips.
    const [w0,,z0]=edge[0],[w1,y1,z1]=at(.16)&&[at(.16)[0]*Math.sin(half),at(.16)[1],at(.16)[0]*cs]
    if(e.band!==0){for(const s of [-1,1])b.bar([0,-.05,z0+.02],[s*w0,lift-.05,z0+.02],[.5,.55],t);b.bar([-w1,y1+.12+lift*.5,z1],[w1,y1+.12+lift*.5,z1],[.35,.3],t)}
    if(e.tiles!==0){const q=Math.max(3,Math.round(w0*2/Math.max(1.1,w0/7)));for(let i=1;i<q;i++){const x=-1+2*i/q;if(Math.abs(x)>.97)continue;for(let s=0;s<st;s++){const [a,ya]=[edge[s],edge[s][3]+Math.abs(x)*(edge[s][1]-edge[s][3])],[d,yd]=[edge[s+1],edge[s+1][3]+Math.abs(x)*(edge[s+1][1]-edge[s+1][3])];b.bar([x*a[0],ya+.1,a[2]],[x*d[0],yd+.1,d[2]],[.34,.26],m,{tone:.1})}}}
    for(let s=0;s<st;s++)b.rod([edge[s][0],edge[s][1]+.16,edge[s][2]],[edge[s+1][0],edge[s+1][1]+.16,edge[s+1][2]],Math.max(.22,R*.018),t,{tone:0})
    if(lift>.3)b.rod([w0*1.0,lift+.1,z0],[w0*1.05,lift+.7,z0*1.05],Math.max(.2,R*.016),t,{tone:0})
  })
})
// Posts, railing and a wall with windows around a tower of any number of sides.
K('gallery','r (posts), r0 (wall inside), h, sides 8, posts 3 (on each side), mat (posts), wallmat, rail MAT, win MAT, floor MAT, turn0',(b,e)=>{
  const n=num(e.sides,8),R=num(e.r,12),r0=num(e.r0,R*.8),h=num(e.h,8),p=num(e.posts,3),m=e.mat??'accent',half=Math.PI/n,rl=e.rail??m,cs=Math.cos(half),th=Math.max(.35,R*.03)
  for(let k=0;k<n;k++)b.frame(0,0,0,360*k/n+num(e.turn0,0),()=>{
    const w=R*Math.sin(half),z=R*cs,wi=r0*Math.sin(half),zi=r0*cs
    b.box([w*2.12,h*.08,z*.35],[0,-h*.08,z*.86],e.floor??'trim',{tone:0});b.box([wi*2,h,.5],[0,0,zi-.25],e.wallmat??m,{tone:0})
    const q=Math.max(2,Math.round(wi/2.2));for(let i=0;i<q;i++){const x=-wi+wi*2*(i+.5)/q,ww=wi*2/q*.72;b.box([ww,h*.56,.3],[x,h*.2,zi+.05],e.win??'dark',{tone:0});b.box([ww*.08,h*.56-.1,.4],[x,h*.2+.05,zi+.08],rl);for(const y of [.38,.58])b.box([ww-.1,h*.02,.42],[x,h*y,zi+.08],rl)}
    for(let i=0;i<=p;i++){const x=-w+w*2*i/p;if(i===p)continue;b.box([th,h,th],[x,0,z-th/2],m);b.box([th*2.1,h*.07,th*1.6],[x,h*.86,z-th/2],e.trim??'trim')}
    b.box([w*2-.02,h*.07,th*1.1],[0,h*.93+.04,z-th/2],e.trim??'trim');for(const y of [.05,.24])b.box([w*2,h*.025,th*.6],[0,h*y,z-th/2],rl,{tone:0});const c=Math.round(w*2/1.1);for(let i=0;i<c;i++)b.box([th*.35,h*.2,th*.35],[-w+w*2*(i+.5)/c,h*.05,z-th/2],rl,{tone:0})
  })
})
function opening(b,x,y,z,w,h,o){ // a window on a face that looks to +Z
  b.box([w+.9,h+.9,.35],[x,y-.45,z],o.trim);b.box([w,h,.5],[x,y,z],o.glass,{tone:0})
  b.box([.22,h-.08,.62],[x,y+.04,z],o.trim);b.box([w-.08,.22,.62],[x,y+h/2,z],o.trim);b.box([w+1.5,.35,1],[x,y-.7,z+.2],o.trim)
  if(o.shutter)for(const s of [-1,1])b.box([w*.45,h+.4,.28],[x+s*(w*.75+.45),y-.2,z+.12],o.shutter)
  if(o.flowers&&b.rng.chance(.6)){b.box([w+.6,.7,.8],[x,y-1.35,z+.65],'wood');for(let i=0;i<4;i++)b.ball(.38,[x-w/2+w*(i+.5)/4,y-.5,z+.7],i%2?'flower':'leaf',{soft:1})}
}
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
          else opening(b,x,y+fh*.36,depth,Math.min(3,gap*.42),fh*.36,o)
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
  const top=roof(b,w,d,H+1.2,{style:e.roof??'gable',mat:e.roofmat,trim:t,wall:m,h:e.roofh})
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
  for(let i=0;i<n;i++){const u=(i+.5)/n,tilt=-Math.atan2(y((i+1)/n)-y(i/n),L/n)/rad;b.box([w,.45,L/n*1.03],[0,y(u)-.2,-L/2+L*u],m,{rx:tilt})}
  if(e.rail!==0)for(const x of [-1,1]){const c=Math.max(4,Math.round(L/5));for(let i=0;i<=c;i++){const u=i/c;b.box([.7,3.6,.7],[x*(w/2-.2),y(u)-.2,-L/2+L*u],'wooddark');if(i<c){const v=(i+1)/c;for(const h of [1.7,3])b.bar([x*(w/2-.2),y(u)+h,-L/2+L*u],[x*(w/2-.2),y(v)+h,-L/2+L*v],.35,m)}}}
})
K('stall','size [w,d], mat, cloth MAT, goods 1',(b,e)=>{
  const [w,d]=pair(e.size,[10,7]),m=e.mat??'wood',c=e.cloth??'accent',n=Math.max(5,Math.round(w/1.5)|1)
  b.box([w,.4,d],[0,0,0],'wooddark');b.box([w-.6,2.8,1.8],[0,.4,d/2-1.4],m);b.box([w+.2,.35,2.5],[0,3.2,d/2-1.3],'trim')
  for(const x of [-1,1]){b.box([.5,8.4,.5],[x*(w/2-.3),.4,d/2-.4],'wooddark');b.box([.5,10,.5],[x*(w/2-.3),.4,-d/2+.4],'wooddark')}
  for(let i=0;i<n;i++){const s=(w+1.4)/n,x=-(w+1.4)/2+s*(i+.5);b.box([s,.25,d+2.2],[x,9.35,.5],i%2?'cloth':c,{rx:12,tone:0});b.box([s,1,.22],[x,7.3,d/2+1.55],i%2?'cloth':c,{tone:0,soft:1})}
  if(e.goods!==0)for(let i=0;i<4;i++)b.frame(-w/2+w*(i+.5)/4,3.55,d/2-1.3,b.rng.range(-8,8),()=>{b.box([1.8,.6,1.5],[0,0,0],'wood');for(let k=0;k<3;k++)b.ball(.42,[-.5+k*.5,.75,b.rng.range(-.3,.3)],b.rng.pick(['flower','leaf','gold','accent']),{soft:1})})
})
K('fountain','r 8, mat, trim',(b,e)=>{
  const r=num(e.r,8),m=e.mat??'stone',t=e.trim??'trim',n=16
  b.cyl(r+1.4,.5,[0,0,0],t);b.cyl(r-.5,1.5,[0,0,0],'waterbed',{tone:0});b.cyl(r-.5,.35,[0,1.5,0],'water',{a:.3,soft:1,tone:0})
  for(let i=0;i<n;i++){const a=i/n*360,L=2*(r+.6)*Math.tan(180/n*rad)+.05;b.box([L,2.2,1.2],[Math.sin(a*rad)*r,0,Math.cos(a*rad)*r],m,{ry:a});b.box([L+.1,.4,1.7],[Math.sin(a*rad)*r,2.18,Math.cos(a*rad)*r],t,{ry:a,tone:0})}
  b.cyl(r*.2,5.4,[0,.5,0],m);b.cyl(r*.27,.7,[0,3,0],t);b.cyl(r*.46,.5,[0,5.3,0],t);b.cyl(r*.42,.75,[0,5.4,0],'water',{a:.3,soft:1,tone:0});b.cyl(r*.1,2.6,[0,5.8,0],m);b.cyl(r*.2,.45,[0,8.3,0],t);b.ball(r*.1,[0,9.1,0],'gold')
  for(let i=0;i<8;i++){const a=i*45*rad;b.bar([Math.sin(a)*r*.4,6,Math.cos(a)*r*.4],[Math.sin(a)*r*.56,1.8,Math.cos(a)*r*.56],.3,'foam',{a:.45,soft:1})}
})
K('lamp','h 11, style post|lantern|torch|modern|stone, mat, glow MAT',(b,e)=>{
  const h=num(e.h,11),s=e.style??'post',m=e.mat??(s==='torch'?'wood':s==='stone'?'stone':'metal'),g=e.glow??'light',light=[num(e.range,22),1]
  if(s==='stone'){b.box([3,.8,3],[0,0,0],m);b.cyl(.8,h*.4,[0,.8,0],m);b.box([2.8,.7,2.8],[0,h*.4+.7,0],m);b.box([1.7,1.9,1.7],[0,h*.4+1.4,0],g,{light});for(const x of [-1,1])for(const z of [-1,1])b.box([.35,1.9,.35],[x*.95,h*.4+1.4,z*.95],m);b.box([3.6,.5,3.6],[0,h*.4+3.3,0],m);b.box([2.3,.6,2.3],[0,h*.4+3.8,0],m);b.ball(.45,[0,h*.4+4.7,0],m);return}
  if(s==='torch'){b.cyl(.35,h*.6,[0,0,0],m);b.cyl(.7,.9,[0,h*.6-.3,0],'metal');b.ball(.75,[0,h*.6+1.1,0],'fire',{soft:1,light});b.ball(.45,[0,h*.6+2,0],g,{soft:1});return}
  b.cyl(.9,.7,[0,0,0],m);b.cyl(.55,1,[0,.7,0],m);b.cyl(.28,h-1.5,[0,1.5,0],m)
  if(s==='modern'){b.box([3.4,.35,.6],[1.4,h-.2,0],m);b.box([1.8,.2,.5],[1.9,h-.4,0],g,{light});return}
  if(s==='lantern'){b.box([2.6,.3,.3],[1.1,h-.3,0],m);b.box([1.2,1.7,1.2],[2,h-2.4,0],g,{light});b.box([1.5,.3,1.5],[2,h-.7,0],m);b.box([1.5,.25,1.5],[2,h-2.65,0],m);return}
  b.box([1.5,.3,1.5],[0,h,0],m);b.box([1.15,1.8,1.15],[0,h+.3,0],g,{light});b.box([1.9,.35,1.9],[0,h+2.1,0],m);b.box([1.1,.4,1.1],[0,h+2.45,0],m);b.ball(.28,[0,h+3.1,0],m)
})
K('banner','h 14, w 3, mat, pole MAT',(b,e)=>{
  const h=num(e.h,14),w=num(e.w,3),m=e.mat??'accent',L=h*.55
  b.cyl(.8,.6,[0,0,0],'stone');b.cyl(.25,h,[0,.6,0],e.pole??'metal');b.ball(.45,[0,h+.9,0],'gold');b.box([w+1,.28,.28],[w/2-.3,h-.8,0],e.pole??'metal')
  b.box([w,L,.18],[w/2+.1,h-.9-L,0],m,{soft:1,tone:0});b.box([w*.62,L*.5,.26],[w/2+.1,h-.9-L*.72,0],'cloth',{soft:1,tone:0});for(const x of [0,1])b.wedge([.18,w*.4,w/2],[w/2+.1+(x?1:-1)*w/4,h-.9-L-w*.4,0],m,{rx:180,ry:x?90:-90,soft:1,tone:0})
})
K('garland','from [x,y,z], to [x,y,z], mats [..], sag 3, lights 0|1',(b,e)=>{
  const a=e.from??[-10,10,0],c=e.to??[10,10,0],sag=num(e.sag,3),n=Math.max(5,Math.round(Math.hypot(c[0]-a[0],c[2]-a[2])/2.2)),mats=e.mats??['accent','cloth','gold','leaf']
  const q=u=>[a[0]+(c[0]-a[0])*u,a[1]+(c[1]-a[1])*u-Math.sin(u*Math.PI)*sag,a[2]+(c[2]-a[2])*u],turn=Math.atan2(-(c[2]-a[2]),c[0]-a[0])/rad
  for(let i=0;i<n;i++){b.rod(q(i/n),q((i+1)/n),.07,'rope',{soft:1});const p=q((i+.5)/n);if(e.lights)b.ball(.38,[p[0],p[1]-.4,p[2]],'light',{soft:1});else b.box([1.1,1.3,.1],[p[0],p[1]-1.35,p[2]],mats[i%mats.length],{ry:turn,soft:1,tone:0})}
},{air:1})
K('bench','w 6, mat',(b,e)=>{const w=num(e.w,6),m=e.mat??'wood';for(const z of [-.55,0,.55])b.box([w,.28,.46],[0,1.7,z],m);for(const y of [2.7,3.4])b.box([w,.5,.22],[0,y,-1],m,{rx:-8});for(const x of [-1,1]){b.box([.4,1.7,1.7],[x*(w/2-.6),0,0],'metal');b.box([.35,2.3,.3],[x*(w/2-.6),1.7,-.95],'metal',{rx:-8})}})
K('table','r 2.4, seats 4, mat, parasol MAT',(b,e)=>{const r=num(e.r,2.4),m=e.mat??'wood';b.cyl(.4,2.8,[0,0,0],'wooddark');b.cyl(1.1,.3,[0,0,0],'wooddark');b.cyl(r,.35,[0,2.8,0],m);for(let i=0,n=num(e.seats,4);i<n;i++){const a=(i+.5)/n*2*Math.PI;b.cyl(.8,1.7,[Math.sin(a)*(r+1.3),0,Math.cos(a)*(r+1.3)],'wooddark');b.cyl(.9,.25,[Math.sin(a)*(r+1.3),1.7,Math.cos(a)*(r+1.3)],m)}if(e.parasol){b.cyl(.15,6,[0,3.1,0],'wooddark');for(let i=0;i<4;i++)b.cyl((r+1.6)*(1-i*.24),.36,[0,8.6+i*.34,0],i%2?'cloth':e.parasol,{tone:0})}})
K('crates','n 4, mat',(b,e)=>{const n=num(e.n,4),m=e.mat??'wood';for(let i=0;i<n;i++){const top=i>=Math.ceil(n*.65),j=top?i-Math.ceil(n*.65):i,s=b.rng.range(2.2,2.9);b.frame((j%2)*3.2-1.6+(top?.6:0),top?2.8:0,Math.floor(j/2)*3.1-1.2,b.rng.range(-12,12),()=>{b.box([s,s,s],[0,0,0],m);for(const x of [-1,1])for(const z of [-1,1])b.box([.35,s+.12,.35],[x*(s/2-.08),-.02,z*(s/2-.08)],'wooddark')})}})
K('barrel','n 1, mat',(b,e)=>{for(let i=0,n=num(e.n,1);i<n;i++){const x=(i%3)*2.7-(n>1?1.3:0),z=Math.floor(i/3)*2.6+(i%2)*.5;b.cyl(1.05,3.2,[x,0,z],e.mat??'wood');b.cyl(1.2,1.5,[x,.85,z],e.mat??'wood',{tone:.06});for(const y of [.55,2.3])b.cyl(1.26,.22,[x,y,z],'metal');b.cyl(.9,.1,[x,3.2,z],'wooddark')}})
K('cart','mat, cloth MAT',(b,e)=>{const m=e.mat??'wood';b.box([4.4,.4,7],[0,2.2,0],m);for(const x of [-1,1]){b.box([.3,1.6,7],[x*2.1,2.6,0],m);for(let i=0;i<8;i++)b.box([.35,3.4,.3],[x*2.7,.2,0],'wooddark',{rx:i*22.5});b.cyl(.5,.8,[x*2.7,1.5,0],'metal',{rz:90});b.bar([x*1.6,2.4,3.4],[x*1.1,2.8,8],.3,'wooddark')}b.box([4.2,1.6,.3],[0,2.6,-3.4],m);for(let i=0;i<5;i++)b.ball(.8,[b.rng.range(-1.2,1.2),3.4,b.rng.range(-2.4,2.4)],b.rng.pick(['leaf','gold','flower']),{soft:1})})
K('sign','w 4, h 6, mat, face MAT',(b,e)=>{const w=num(e.w,4),h=num(e.h,6);b.box([.5,h,.5],[0,0,0],'wooddark');b.box([w,1.9,.35],[0,h-2.2,.3],e.mat??'wood');b.box([w-.5,1.4,.42],[0,h-1.95,.3],e.face??'trim',{tone:0});b.box([w*.6,.14,.5],[0,h-1.2,.3],'dark');b.box([w*.42,.14,.5],[0,h-1.6,.3],'dark')})
K('boat','len 14, mat, sail MAT',(b,e)=>{const L=num(e.len,14),m=e.mat??'wood',n=7;for(let i=0;i<n;i++){const u=(i+.5)/n,w=L*.3*Math.sin(Math.PI*(.16+u*.84))**.7+.3,z=-L/2+L*u;b.box([w,.6,L/n+.05],[0,-.4+Math.abs(u-.5)**3*4,z],'wooddark');for(const x of [-1,1])b.box([.35,1.7,L/n+.25],[x*w/2,-.1+Math.abs(u-.5)**3*7,z],m,{rz:-x*12})}for(const z of [-.18,.15])b.box([L*.27,.3,1.2],[0,1,z*L],m);if(e.sail){b.cyl(.25,L,[0,.2,L*.08],'wooddark');for(let i=0;i<5;i++)b.box([.15,L*.15,L*.42*(1-i*.17)],[.1+Math.sin(i*.7)*.3,L*.16+i*L*.148,L*.08-L*.21*(1-i*.17)],e.sail,{soft:1,tone:0})}})
// Nature
K('tree','style round|pine|palm|blossom|bare|cypress, h 16, wide .33 (of h), detail .8, mat (leaf), trunk MAT',(b,e)=>{
  const s=e.style??'round',h=num(e.h,16)*b.rng.range(.88,1.12),t=e.trunk??'trunk',m=e.mat??(s==='blossom'?'blossom':s==='pine'?'pine':'leaf'),lean=b.rng.range(-5,5)
  if(s==='pine'){b.cyl(h*.035+.2,h*.3,[0,0,0],t);const n=5;for(let i=0;i<n;i++){const u=i/n,r=h*.24*(1-u*.8);b.cyl(r,h*.055,[0,h*(.17+u*.72),0],m,{tone:.09});b.cyl(r*.74,h*.06,[0,h*(.222+u*.72),0],m,{tone:.09});b.cyl(r*.45,h*.05,[0,h*(.28+u*.72),0],m,{tone:.09})}if(e.snow)for(let i=0;i<n;i++)b.cyl(h*.24*(1-i/n*.8)*.7,h*.02,[0,h*(.28+i/n*.72),0],'snow',{tone:0});return}
  if(s==='cypress'){b.cyl(.5,h*.16,[0,0,0],t);for(let i=0;i<8;i++)b.cyl(h*.1*Math.sin(Math.PI*(.14+i/8*.84))+.15,h*.13,[0,h*(.1+i*.108),0],m);return}
  if(s==='palm'){let p=[0,0,0];const n=6,k=b.rng.range(.6,1.5);for(let i=0;i<n;i++){const u=(i+1)/n,q=[Math.sin(u*1.3)*k*h*.17,h*u,0];b.rod(p,[q[0],q[1]+.2,q[2]],h*.036*(1-u*.35)+.15,i%2?t:'wood');p=q}
    for(let i=0;i<9;i++)b.frame(p[0],p[1],p[2],i*40+b.rng.range(-8,8),()=>{const L=h*.17;b.bar([0,.2,0],[0,L*.32,L],[1.5,.22],m,{soft:1});b.bar([0,L*.32,L*.96],[0,L*.02,L*2],[1.7,.2],m,{soft:1});b.bar([0,L*.04,L*1.94],[0,-L*.75,L*2.65],[1,.18],m,{soft:1})})
    for(let i=0;i<3;i++)b.ball(.5,[p[0]+Math.sin(i*2.1)*.8,p[1]-.5,Math.cos(i*2.1)*.8],'wooddark');return}
  if(s==='bare'){const grow=(a,dir,len,r,n)=>{const c=a.map((v,i)=>v+dir[i]*len);b.rod(a,c,r,t);if(!n)return;for(let i=0;i<(n>1?3:2);i++){const g=b.rng.range(0,6.28),w=b.rng.range(.45,.85),d=[dir[0]+Math.sin(g)*w,dir[1]*.8+.2,dir[2]+Math.cos(g)*w],q=Math.hypot(...d);grow(c,d.map(v=>v/q),len*b.rng.range(.55,.75),r*.62,n-1)}};grow([0,0,0],[lean*.01,1,0],h*.36,h*.034+.15,3);return}
  // round and blossom: a bent trunk, two branches, a crown of balls in several tones
  const c=[Math.sin(lean*rad)*h*.5,h*.52,0];b.cyl(h*.06+.2,.6,[0,0,0],t);b.rod([0,0,0],[c[0]*.6,h*.33,0],h*.038+.22,t);b.rod([c[0]*.6,h*.31,0],c,h*.03+.15,t)
  for(const x of [-1,1])b.rod([c[0]*.7,h*.38,0],[c[0]+x*h*.17,h*.56,x*h*.07],h*.018+.12,t)
  b.frame(c[0],h*.44,0,0,()=>crown(b,h*num(e.wide,.33),h*.58,m,num(e.detail,.8)))
  if(s==='blossom')for(let i=0;i<9;i++)b.box([.5,.07,.4],[b.rng.range(-h*.4,h*.4),.02+i*.004,b.rng.range(-h*.4,h*.4)],m,{ry:b.rng.range(0,90),soft:1})
},{nature:1})
// The leaves of a tree as a loose cloud: round inside, broken at the edge. wide and high in studs, from the bottom of the leaves.
const crown=(b,r,h,m,d=1)=>{
  const n=Math.round(16*d),spot=(k,g)=>{const y=1-2*(k+.5)/g,q=Math.sqrt(1-y*y),a=k*2.39996+b.rng.range(-.35,.35);return [Math.cos(a)*q,y,Math.sin(a)*q]}
  b.ball(Math.min(r,h/2)*.62,[0,h*.5,0],m,{tone:-.06});for(let k=0;k<n;k++){const [x,y,z]=spot(k,n),s=b.rng.range(.3,.46),o=b.rng.range(.56,.78);b.ball(Math.min(r,h/2)*s,[x*r*o,h/2+y*h/2*o,z*r*o],m,{tone:.05+.09*Math.abs(y)})}
  // Loose leaves: thin plates that leave the round shape at every angle.
  const l=Math.round(80*d);for(let k=0;k<l;k++){const [x,y,z]=spot(k,l),s=Math.max(.6,Math.min(2.2,r*b.rng.range(.14,.26))),o=b.rng.range(.76,.97);b.box([s,s*.14,s*b.rng.range(.5,.8)],[x*r*o,h/2+y*h/2*o,z*r*o],m,{rx:b.rng.range(-70,70),ry:b.rng.range(0,360),rz:b.rng.range(-70,70),soft:1,tone:.2})}
}
K('crown','r 6, h 8, mat, detail 1  (only the leaves; at gives their bottom)',(b,e)=>crown(b,num(e.r,6),num(e.h,num(e.r,6)*1.3),e.mat??'leaf',num(e.detail,1)),{nature:1})
K('bush','r 1.8, mat, flowers MAT',(b,e)=>{const r=num(e.r,1.8),m=e.mat??'leaf';b.ball(r,[0,r*.6,0],m);b.ball(r*.75,[r*.9,r*.45,r*.2],m,{tone:.13});b.ball(r*.7,[-r*.75,r*.45,-r*.35],m,{tone:.13});if(e.flowers)for(let i=0;i<6;i++){const a=i*1.05;b.ball(.28,[Math.sin(a)*r*.85,r*(.75+(i%3)*.2),Math.cos(a)*r*.85],e.flowers,{soft:1})}},{nature:1})
K('rock','r 2.5, mat, moss MAT',(b,e)=>{const r=num(e.r,2.5),m=e.mat??'rock';b.box([r*1.9,r*1.25,r*1.6],[0,-r*.2,0],m,{rx:b.rng.range(-14,14),ry:b.rng.range(0,90),rz:b.rng.range(-14,14)});b.box([r*1.25,r*1.05,r*1.2],[r*.75,-r*.25,r*.45],m,{rx:b.rng.range(-20,20),ry:b.rng.range(0,90),rz:b.rng.range(-20,20),tone:.12});b.box([r*.9,r*.7,r*.8],[-r*.8,-r*.2,r*.5],m,{ry:b.rng.range(0,90),rz:b.rng.range(-22,22),tone:.12});if(e.moss)b.box([r*1.4,r*.2,r*1.1],[0,r*.93,0],e.moss,{ry:30,rz:6})},{nature:1})
K('cliff','w 30, h 20, d 10, mat, top MAT',(b,e)=>{const w=num(e.w,30),h=num(e.h,20),d=num(e.d,10),m=e.mat??'rock',n=Math.max(3,Math.round(w/6));for(let i=0;i<n;i++)for(let j=0;j<2;j++){const H=h*(j?b.rng.range(.8,1.05):b.rng.range(.45,.75)),x=-w/2+w*(i+.5)/n;b.box([w/n*b.rng.range(1.15,1.5),H,d*b.rng.range(.6,.85)],[x,-1,(j?-.22:.22)*d],m,{ry:b.rng.range(-16,16),rz:b.rng.range(-4,4),tone:.12});if(e.top&&j)b.box([w/n*1.35,1,d*.75],[x,H-1.3,-.22*d],e.top,{ry:b.rng.range(-12,12)})}},{nature:1})
K('mountain','r 40, h 50, mat, snow 0|1',(b,e)=>{const r=num(e.r,40),h=num(e.h,50),m=e.mat??'rock';for(let k=0;k<4;k++){const ox=k?b.rng.range(-.45,.45)*r:0,oz=k?b.rng.range(-.35,.35)*r:0,s=k?b.rng.range(.4,.7):1,n=7;for(let i=0;i<n;i++){const u=i/n;b.box([r*1.5*s*(1-u)**.85+2,h*s/n*1.25,r*1.35*s*(1-u)**.85+2],[ox,h*s*u-1,oz],e.snow&&u>.55?'snow':m,{ry:i*23+k*40,rz:b.rng.range(-3,3),tone:.08})}}},{nature:1})
K('grass','n 5, h 1.4, mat',(b,e)=>{const h=num(e.h,1.4);for(let i=0,n=num(e.n,5);i<n;i++)b.wedge([.14,h*b.rng.range(.7,1.2),.5],[b.rng.range(-.8,.8),-.05,b.rng.range(-.8,.8)],e.mat??'leaf',{ry:b.rng.range(0,360),rz:b.rng.range(-16,16),soft:1,tone:.15})},{nature:1})
K('flowers','n 6, r 2, mats [..]',(b,e)=>{const r=num(e.r,2),mats=e.mats??['flower','accent','gold'];for(let i=0,n=num(e.n,6);i<n;i++){const x=b.rng.range(-r,r),z=b.rng.range(-r,r),h=b.rng.range(.8,1.5);b.box([.12,h,.12],[x,-.05,z],'leaf',{soft:1});b.ball(.34,[x,h,z],mats[i%mats.length],{soft:1})}},{nature:1})
K('crystal','h 8, mat',(b,e)=>{const h=num(e.h,8),m=e.mat??'crystal';for(let i=0;i<5;i++){const H=h*(i?b.rng.range(.3,.65):1),w=H*.17,a=i*72;b.frame(i?Math.sin(a*rad)*h*.16:0,-.3,i?Math.cos(a*rad)*h*.16:0,a,()=>{for(const t of [0,45])b.box([w,H,w],[0,0,0],m,{rx:i?b.rng.range(14,26):3,ry:t,tone:.07});},1)}b.box([h*.5,.6,h*.5],[0,-.3,0],'rock',{ry:20})},{nature:1})
K('mushroom','h 5, mat',(b,e)=>{const h=num(e.h,5);b.cyl(h*.11,h*.62,[0,0,0],'cloth');for(let i=0;i<4;i++)b.cyl(h*.42*Math.cos(i*.42),h*.1,[0,h*(.56+i*.085),0],e.mat??'accent',{tone:.04});for(let i=0;i<6;i++){const a=i*60*rad;b.ball(h*.05,[Math.sin(a)*h*.3,h*.72,Math.cos(a)*h*.3],'cloth')}},{nature:1})
K('cloud','r 8, mat',(b,e)=>{const r=num(e.r,8);for(let i=0;i<6;i++)b.ball(r*b.rng.range(.45,.85),[(i-2.5)*r*.55,b.rng.range(-.15,.2)*r,b.rng.range(-.3,.3)*r],e.mat??'cloud',{soft:1,a:.05,tone:0})},{air:1})
// Plain shapes, for what the kit does not know.
K('box','size [w,h,d], mat, rx, ry, rz, a, soft',(b,e)=>{b.box(e.size??[4,4,4],[0,0,0],e.mat??'wall',{...e,tone:0})},{raw:1})
K('cyl','r, h, mat, rx, rz, a, soft',(b,e)=>{b.cyl(num(e.r,2),num(e.h,4),[0,0,0],e.mat??'wall',{...e,tone:0})},{raw:1})
K('ball','r, mat, a, soft',(b,e)=>{const r=num(e.r,2);b.ball(r,[0,r,0],e.mat??'wall',{...e,tone:0})},{raw:1})
K('wedge','size [w,h,d], mat, rx, ry, rz',(b,e)=>{b.wedge(e.size??[4,4,4],[0,0,0],e.mat??'wall',{...e,tone:0})},{raw:1})
K('roof','size [w,d], style gable|hip|pagoda|flat|cone|dome, h, mat, trim',(b,e)=>{const [w,d]=pair(e.size,[18,14]);roof(b,w,d,0,{...e})})
module.exports={kit}
