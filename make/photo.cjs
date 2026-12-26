'use strict'
// Measures a reference picture on this computer, so nobody has to guess numbers from it.
// An object on a plain background gives its exact outline and color areas. A place gives its colors, sky and skyline.
const {resize,read,crop}=require('./image.cjs'),{LIN}=require('./render.cjs')
const f=t=>t>.008856?Math.cbrt(t):7.787*t+16/116
const lab=(r,g,b)=>{const R=LIN[r],G=LIN[g],B=LIN[b],y=f(R*.2126+G*.7152+B*.0722);return [116*y-16,500*(f((R*.4124+G*.3576+B*.1805)/.9505)-y),200*(y-f((R*.0193+G*.1192+B*.9505)/1.089))]}
const labs=p=>{const o=new Float32Array(p.w*p.h*3);for(let i=0;i<p.w*p.h;i++){const c=lab(p.rgb[i*3],p.rgb[i*3+1],p.rgb[i*3+2]);o[i*3]=c[0];o[i*3+1]=c[1];o[i*3+2]=c[2]}return o}
const hex=c=>'#'+c.map(x=>Math.max(0,Math.min(255,Math.round(x))).toString(16).padStart(2,'0')).join('')
const small=(p,max)=>{const k=Math.min(1,max/Math.max(p.w,p.h));return resize(p,Math.max(1,Math.round(p.w*k)),Math.max(1,Math.round(p.h*k)))}
// k-means with fixed starts, so the same picture always gives the same answer. L counts less: light changes, color stays.
function groups(L,list,k,wl=.5,turns=14){
  const at=i=>[L[i*3]*wl,L[i*3+1],L[i*3+2]],step=Math.max(1,Math.floor(list.length/6000)),S=[];for(let i=0;i<list.length;i+=step)S.push(at(list[i]))
  const C=[S.reduce((a,b)=>a.map((x,i)=>x+b[i]),[0,0,0]).map(x=>x/S.length)],d2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2
  C[0]=S.reduce((m,s)=>d2(s,C[0])<d2(m,C[0])?s:m,S[0])
  while(C.length<k){let best=S[0],d=-1;const D=S.map(s=>Math.min(...C.map(c=>d2(s,c)))),sorted=[...D].sort((a,b)=>a-b),cap=sorted[Math.floor(D.length*.985)];S.forEach((s,i)=>{if(D[i]<=cap&&D[i]>d){d=D[i];best=s}});if(d<9)break;C.push([...best])}
  for(let t=0;t<turns;t++){const n=C.map(()=>[0,0,0,0]);for(const s of S){let b=0,d=Infinity;C.forEach((c,i)=>{const e=d2(s,c);if(e<d){d=e;b=i}});for(let i=0;i<3;i++)n[b][i]+=s[i];n[b][3]++}n.forEach((q,i)=>{if(q[3])C[i]=q.slice(0,3).map(x=>x/q[3])})}
  return {C,near:i=>{const s=at(i);let b=0,d=Infinity;C.forEach((c,j)=>{const e=d2(s,c);if(e<d){d=e;b=j}});return b}}
}
// The background is a smooth surface: fitted from the border, it follows a gradient of light. From the border, a walk goes on
// through what looks like it, or like its shadow, and stops at every sharp line. What is never reached is the object.
function surface(L,w,h,list){
  const T=i=>{const x=(i%w)/w-.5,y=(i/w|0)/h-.5;return [1,x,y,x*x,x*y,y*y]};let use=list,C
  for(let k=0;k<3;k++){
    C=[0,1,2].map(a=>{const M=Array.from({length:6},()=>new Float64Array(7));for(const i of use){const t=T(i),v=L[i*3+a];for(let r=0;r<6;r++){for(let c=0;c<6;c++)M[r][c]+=t[r]*t[c];M[r][6]+=t[r]*v}}for(let r=0;r<6;r++)M[r][r]+=1e-3*use.length*(r?1:0)+1e-9
      for(let r=0;r<6;r++){let q=r;for(let j=r+1;j<6;j++)if(Math.abs(M[j][r])>Math.abs(M[q][r]))q=j;[M[r],M[q]]=[M[q],M[r]];for(let j=0;j<6;j++)if(j!==r){const f=M[j][r]/M[r][r];for(let c=r;c<7;c++)M[j][c]-=f*M[r][c]}}
      return M.map((m,r)=>m[6]/m[r])})
    const e=use.map(i=>{const t=T(i);return Math.hypot(...[0,1,2].map(a=>L[i*3+a]-t.reduce((s,x,j)=>s+x*C[a][j],0)))}),lim=Math.max(3,[...e].sort((x,y)=>x-y)[Math.floor(e.length*.8)]*1.6);use=use.filter((_,i)=>e[i]<=lim)
  }
  return i=>{const t=T(i);return C.map(c=>t.reduce((s,x,j)=>s+x*c[j],0))}
}
// Smallest cut between background and object through the pixels in doubt (Dinic). Gives the ones that are background.
function split(L,w,h,seen,doubt,own){
  const N=doubt.length+2,id=new Int32Array(w*h).fill(-1);doubt.forEach((i,k)=>id[i]=k+2)
  const head=new Int32Array(N).fill(-1),to=[],cap=[],next=[],arc=(a,b,c,d)=>{to.push(b);cap.push(c);next.push(head[a]);head[a]=to.length-1;to.push(a);cap.push(d);next.push(head[b]);head[b]=to.length-1}
  const tie=(i,j)=>{const g=(L[i*3]-L[j*3])**2+(L[i*3+1]-L[j*3+1])**2+(L[i*3+2]-L[j*3+2])**2;return Math.exp(-g/18)+.002}
  for(const i of doubt){const x=i%w,k=id[i];for(const j of [x<w-1?i+1:-1,i+w<w*h?i+w:-1,x?i-1:-1,i-w])if(j>=0){const c=tie(i,j);if(id[j]>=0){if(j>i)arc(k,id[j],c,c)}else if(seen[j])arc(0,k,c,0);else arc(k,1,c,0)}arc(0,k,.012,0);const o=own?.(i);if(o)arc(k,1,o,0)}
  const level=new Int32Array(N),it=new Int32Array(N),path=[]
  for(let turn=0;turn<400;turn++){
    level.fill(-1);level[0]=0;const q=[0];for(let k=0;k<q.length;k++)for(let e=head[q[k]];e>=0;e=next[e])if(cap[e]>1e-6&&level[to[e]]<0){level[to[e]]=level[q[k]]+1;q.push(to[e])}
    if(level[1]<0)break
    it.set(head);let u=0;path.length=0
    for(;;){
      if(u===1){let f=Infinity;for(const e of path)f=Math.min(f,cap[e]);let back=0;for(let k=path.length-1;k>=0;k--){cap[path[k]]-=f;cap[path[k]^1]+=f;if(cap[path[k]]<=1e-6)back=k}u=to[path[back]^1];path.length=back;continue}
      let e=it[u];while(e>=0&&!(cap[e]>1e-6&&level[to[e]]===level[u]+1))e=next[e];it[u]=e
      if(e>=0){path.push(e);u=to[e]}else{level[u]=-1;if(!path.length)break;u=to[path.pop()^1]}
    }
  }
  return doubt.filter((_,k)=>level[k+2]>=0)
}
function cutout(p,forced){
  const {w,h}=p,n=w*h,out=new Uint8Array(n)
  if(p.a){let c=0;for(let i=0;i<n;i++)if(p.a[i]>=128){out[i]=1;c++}return {mask:out,plain:c<n*.97?1:0,back:null,touch:0}}
  const L=labs(p),rim=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(x<3||y<3||x>=w-3||y>=h-3)rim.push(y*w+x)
  const back=surface(L,w,h,rim),G=new Float32Array(n),R=new Float32Array(n),shade=new Uint8Array(n)
  // In a picture without colors a gray piece looks like a shadow, so only a light shade counts as one.
  let tinted=0;for(let i=0;i<n;i+=7)if(Math.hypot(L[i*3+1],L[i*3+2])>5)tinted++;const dark=tinted>n/7*.004?.52:.2
  for(let i=0;i<n;i++){
    const x=i%w,y=i/w|0,b=back(i),dl=L[i*3]-b[0],dc=Math.hypot(L[i*3+1]-b[1],L[i*3+2]-b[2]);R[i]=Math.hypot(dl,dc*1.4);shade[i]=dl<0&&dl>-dark*b[0]&&dc<4.5+Math.abs(dl)*.2?1:0
    if(x&&y&&x<w-1&&y<h-1){let g=0;for(let a=0;a<3;a++){const at=j=>L[j*3+a];g+=((at(i+1)-at(i-1))/2)**2+((at(i+w)-at(i-w))/2)**2}G[i]=Math.sqrt(g)}
  }
  const rg=rim.map(i=>G[i]).sort((a,b)=>a-b),rr=rim.map(i=>R[i]).sort((a,b)=>a-b),noise=rg[Math.floor(rg.length*.95)],wall=Math.max(3.4,Math.min(9,noise*2.5)),T=Math.max(6,Math.min(20,rr[Math.floor(rr.length*.9)]*1.8+3))
  const pass=i=>G[i]<wall*.62&&(R[i]<T*1.3||shade[i]===1),seen=new Uint8Array(n),q=rim.filter(i=>R[i]<T*1.6);q.forEach(i=>seen[i]=1)
  for(let k=0;k<q.length;k++){const i=q[k],x=i%w,y=i/w|0;for(const j of [x?i-1:-1,x<w-1?i+1:-1,y?i-w:-1,y<h-1?i+w:-1])if(j>=0&&!seen[j]&&pass(j)){seen[j]=1;q.push(j)}}
  // What is neither reached nor clearly another color is in doubt: the border goes along the sharpest line there.
  const sure=i=>R[i]>=T*1.4&&!shade[i],doubt=[];for(let i=0;i<n;i++)if(!seen[i]&&!sure(i))doubt.push(i)
  if(doubt.length&&doubt.length<n*.4)for(const i of split(L,w,h,seen,doubt))seen[i]=1
  for(let i=0;i<n;i++)if(forced)if(forced[i]===1)seen[i]=0;else if(forced[i]===2)seen[i]=1
  const grow=(m,r,v)=>{for(let k=0;k<r;k++){const e=[];for(let i=w;i<n-w;i++)if(m[i]!==v&&(m[i-1]===v||m[i+1]===v||m[i-w]===v||m[i+w]===v))e.push(i);for(const i of e)m[i]=v}}
  for(let i=0;i<n;i++)out[i]=seen[i]?0:1
  const parts=blobs(out,w,h);if(parts.length){const top=parts[0].n;out.fill(0);for(const b of parts)if(b.n>top*.02&&b.n>n*.0004)for(const i of b.list)out[i]=1}
  // What the walk could not reach is inside. It opens again only when it is a real hole.
  const away=new Uint8Array(n),qq=rim.filter(i=>!out[i]);qq.forEach(i=>away[i]=1);for(let k=0;k<qq.length;k++){const i=qq[k],x=i%w,y=i/w|0;for(const j of [x?i-1:-1,x<w-1?i+1:-1,y?i-w:-1,y<h-1?i+w:-1])if(j>=0&&!out[j]&&!away[j]){away[j]=1;qq.push(j)}}
  for(let i=0;i<n;i++)if(!away[i]&&!(forced&&forced[i]===2))out[i]=1
  // Background seen through the object, as inside a ring: smooth, and the same color as the surface there.
  const inner=new Uint8Array(n);for(let i=0;i<n;i++)if(out[i]&&G[i]<wall*.62&&R[i]<T)inner[i]=1
  for(const b of blobs(inner,w,h))if(b.n>n*.0012){let edge=0,deep=0;for(const i of b.list)if(shade[i]||R[i]<T*.5)deep++;for(const i of b.list)if(!inner[i-1]||!inner[i+1]||!inner[i-w]||!inner[i+w])edge++;const own=new Uint8Array(n);for(const i of b.list)own[i]=1;grow(own,Math.max(3,Math.round(Math.max(w,h)/130)),0);if(deep>b.n*.8&&b.list.some(i=>own[i]))for(const i of b.list)out[i]=0}
  // Close slits and drop hairs.
  const r=Math.max(1,Math.round(Math.max(w,h)/300))
  const ring=Uint8Array.from(out);grow(out,r,1);grow(out,r,0);for(let i=0;i<n;i++)if(ring[i]&&!(forced&&forced[i]===2))out[i]=1
  // Around the border once more, now with both sides known: the line goes where the color jumps. The soft shadow and the
  // light that the object throws on the background fall outside.
  {
    const band=Math.max(4,Math.round(Math.max(w,h)/75)),core=Uint8Array.from(out),wide=Uint8Array.from(out);grow(core,band,0);grow(wide,3,1)
    const again=[],far=new Uint8Array(n);for(let i=0;i<n;i++){if(forced?.[i]===2||!wide[i]&&!forced?.[i])far[i]=1;else if(!core[i]&&!forced?.[i]&&i>=w&&i<n-w&&i%w&&i%w<w-1)again.push(i)}
    const tint=i=>{const b=back(i),dl=L[i*3]-b[0];return dl<2&&dl>-Math.min(.6,dark*1.15)*b[0]&&Math.hypot(L[i*3+1]-b[1],L[i*3+2]-b[2])<16}
    if(again.length<n*.3){
      const was=Uint8Array.from(out);for(const i of again)out[i]=1;for(const i of split(L,w,h,far,again,i=>R[i]>T*1.4&&!tint(i)?.35:0))out[i]=0
      // A dark line inside the object is not a way through it.
      const slit=new Uint8Array(n);for(let i=0;i<n;i++)if(was[i]&&!out[i])slit[i]=1;for(const b of blobs(slit,w,h)){let open=0,rim=0;for(const i of b.list)for(const j of [i-1,i+1,i-w,i+w])if(!slit[j]){rim++;if(!out[j])open++}if(open<rim*.12)for(const i of b.list)out[i]=1}
    }
  }
  // Thin leftovers of shadow around the object: they stick out, and they look like darker background.
  const thick=Uint8Array.from(out);grow(thick,r+1,0);grow(thick,r+2,1);for(let i=0;i<n;i++)if(out[i]&&!thick[i]&&!(forced&&forced[i])&&(shade[i]||R[i]<T*1.4))out[i]=0
  return {mask:out,plain:rim.filter(i=>seen[i]).length/rim.length,back:hex(mean(p,rim)),touch:rim.filter(i=>out[i]).length/rim.length}
}
const mean=(p,l)=>{const s=[0,0,0];for(const i of l)for(let a=0;a<3;a++)s[a]+=p.rgb[i*3+a];return s.map(x=>x/(l.length||1))}
const median=(p,l)=>[0,1,2].map(a=>{const c=new Uint32Array(256);for(const i of l)c[p.rgb[i*3+a]]++;let s=0,k=0;while(k<255&&(s+=c[k])<l.length/2)k++;return k})
function blobs(m,w,h){const seen=new Uint8Array(m.length),out=[];for(let s=0;s<m.length;s++)if(m[s]&&!seen[s]){const q=[s];seen[s]=1;for(let k=0;k<q.length;k++){const i=q[k],x=i%w,y=i/w|0;for(const j of [x?i-1:-1,x<w-1?i+1:-1,y?i-w:-1,y<h-1?i+w:-1])if(j>=0&&m[j]&&!seen[j]){seen[j]=1;q.push(j)}}out.push({n:q.length,list:q})}return out.sort((a,b)=>b.n-a.n)}
function blur(m,w,h,r=1){let a=Float32Array.from(m),b=new Float32Array(m.length);for(let k=0;k<r;k++){for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;b[i]=((x?a[i-1]:0)+2*a[i]+(x<w-1?a[i+1]:0))/4}for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;a[i]=((y?b[i-w]:0)+2*b[i]+(y<h-1?b[i+w]:0))/4}}return a}
// Loops around the mask, between pixels. Outer loops and holes, longest first.
function loops(m,w,h){
  const a=blur(m,w,h,1),at=(x,y)=>x<0||y<0||x>=w||y>=h?0:a[y*w+x],next=new Map(),key=(x,y,s)=>(y*(w+3)+x)*2+s
  const P=(x,y,s)=>{const u=at(x,y),v=s?at(x,y+1):at(x+1,y),t=(.5-u)/((v-u)||1e-9);return s?[x+.5,y+.5+t]:[x+.5+t,y+.5]}
  const link=(p,q)=>next.set(key(...p),q)
  for(let y=-1;y<h;y++)for(let x=-1;x<w;x++){
    const c=(at(x,y)>=.5?1:0)|(at(x+1,y)>=.5?2:0)|(at(x+1,y+1)>=.5?4:0)|(at(x,y+1)>=.5?8:0);if(!c||c===15)continue
    const X=x+1,Y=y+1,T=[X,Y,0],B=[X,Y+1,0],l=[X,Y,1],r=[X+1,Y,1],e={1:[[l,T]],2:[[T,r]],3:[[l,r]],4:[[r,B]],5:[[l,T],[r,B]],6:[[T,B]],7:[[l,B]],8:[[B,l]],9:[[B,T]],10:[[T,r],[B,l]],11:[[B,r]],12:[[r,l]],13:[[r,T]],14:[[T,l]]}[c]
    for(const [p,q] of e)link(p,q)
  }
  const out=[],used=new Set()
  for(const k of next.keys()){if(used.has(k))continue;const l=[];let c=k;while(!used.has(c)&&next.has(c)){used.add(c);const q=next.get(c);l.push(P(q[0]-1,q[1]-1,q[2]));c=key(...q)}if(l.length>7)out.push(l)}
  const A=l=>{let s=0;for(let i=0,j=l.length-1;i<l.length;j=i++)s+=l[j][0]*l[i][1]-l[i][0]*l[j][1];return s/2}
  return out.map(l=>({l,a:A(l)})).sort((x,y)=>Math.abs(y.a)-Math.abs(x.a))
}
// The steps of the pixels go, the corners stay.
function soften(l,s=1.5){
  const n=l.length,at=i=>l[(i%n+n)%n],k=Math.min(n>>2,Math.ceil(s*3));if(k<2)return l
  return l.map((p,i)=>{const a=at(i-k),b=at(i+k),u=[p[0]-a[0],p[1]-a[1]],v=[b[0]-p[0],b[1]-p[1]],c=(u[0]*v[0]+u[1]*v[1])/((Math.hypot(...u)*Math.hypot(...v))||1);if(c<.55)return p;let x=0,y=0,w=0;for(let j=-k;j<=k;j++){const g=Math.exp(-j*j/(2*s*s)),q=at(i+j);x+=q[0]*g;y+=q[1]*g;w+=g}return [x/w,y/w]})
}
function simplify(l,tol){ // Douglas-Peucker on a closed line
  let far=0,d=0;l.forEach((p,i)=>{const e=Math.hypot(p[0]-l[0][0],p[1]-l[0][1]);if(e>d){d=e;far=i}})
  const cut=(a,b)=>{let k=-1,m=tol;const [x,y]=l[a],q=l[b%l.length],dx=q[0]-x,dy=q[1]-y,n=Math.hypot(dx,dy)||1;for(let i=a+1;i<b;i++){const e=Math.abs((l[i][0]-x)*dy-(l[i][1]-y)*dx)/n;if(e>m){m=e;k=i}}return k<0?[l[a]]:[...cut(a,k),...cut(k,b)]}
  return [...cut(0,far),...cut(far,l.length)]
}
function turn(p,mask,deg){
  if(Math.abs(deg)<.4)return {p,mask};const c=Math.cos(deg*Math.PI/180),s=Math.sin(deg*Math.PI/180),w=Math.ceil(Math.abs(p.w*c)+Math.abs(p.h*s))+2,h=Math.ceil(Math.abs(p.w*s)+Math.abs(p.h*c))+2,rgb=new Uint8Array(w*h*3),m=new Uint8Array(w*h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=(x-w/2)*c+(y-h/2)*s+p.w/2,v=-(x-w/2)*s+(y-h/2)*c+p.h/2,i=Math.floor(u),j=Math.floor(v);if(i<0||j<0||i>=p.w-1||j>=p.h-1)continue;const a=u-i,b=v-j,o=j*p.w+i,q=(y*w+x);let k=0;for(const [n,g] of [[o,(1-a)*(1-b)],[o+1,a*(1-b)],[o+p.w,(1-a)*b],[o+p.w+1,a*b]]){k+=mask[n]*g;for(let z=0;z<3;z++)rgb[q*3+z]+=p.rgb[n*3+z]*g}m[q]=k>=.5?1:0}
  return {p:{w,h,rgb},mask:m}
}
const box=(m,w)=>{let a=Infinity,b=Infinity,c=-1,d=-1;for(let i=0;i<m.length;i++)if(m[i]){const x=i%w,y=i/w|0;if(x<a)a=x;if(x>c)c=x;if(y<b)b=y;if(y>d)d=y}return [a,b,c+1,d+1]}
// Polygons given by whoever looks at the picture: add (object for sure) and drop (background for sure), in pixels of the picture.
function drawn(p0,p,add,drop){if(!add.length&&!drop.length)return null;const {inside}=require('./shapes.cjs'),m=new Uint8Array(p.w*p.h);for(const [l,v] of [[drop,2],[add,1]])for(const q of l)for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++)if(inside(q,(x+.5)*p0.w/p.w,(y+.5)*p0.h/p.h))m[y*p.w+x]=v;return m}
function object(p0,{max=900,flip=false,keep=false,areas=6,even=true,add=[],drop=[]}={}){
  let p=small(p0,max),{mask,plain,back,touch}=cutout(p,drawn(p0,p,add,drop));const n=mask.reduce((a,b)=>a+b,0);if(n<200)throw Error('Nothing stands out from the background. Give the box of the object: --box x0,y0,x1,y1')
  // The long side of the object goes upright, the side that was up stays up.
  let mx=0,my=0,xx=0,yy=0,xy=0;for(let i=0;i<mask.length;i++)if(mask[i]){mx+=i%p.w;my+=i/p.w|0}mx/=n;my/=n;for(let i=0;i<mask.length;i++)if(mask[i]){const x=i%p.w-mx,y=(i/p.w|0)-my;xx+=x*x;yy+=y*y;xy+=x*y}
  const t=Math.atan2(2*xy,xx-yy)/2,r=Math.hypot(xx-yy,2*xy),ratio=Math.sqrt((xx+yy+r)/Math.max(1,xx+yy-r));let deg=0
  if(ratio>2.2&&!keep){deg=t*180/Math.PI+90;while(deg>90)deg-=180;while(deg<=-90)deg+=180;deg=-deg}
  let q=turn(p,mask,deg),b=box(q.mask,q.p.w)
  if(ratio>2.2&&!keep&&Math.abs(deg)>55){ // lying down: the end that gets thin goes up
    const wide=y=>{let s=0;for(let x=b[0];x<b[2];x++)s+=q.mask[y*q.p.w+x];return s},H=b[3]-b[1],a=[0,0];for(let k=0;k<H*.12;k++){a[0]+=wide(b[1]+k);a[1]+=wide(b[3]-1-k)}if(a[0]>a[1]){q=turn(p,mask,deg+180);deg+=180}
  }
  if(flip){q=turn(p,mask,deg+180);deg+=180}
  p=q.p;mask=q.mask;b=box(mask,p.w)
  // How alike left and right are, around the best middle line. When they nearly match, each side corrects the other:
  // a wide piece missing on one side is filled, a thin fringe on one side goes.
  const alike=()=>{let best=0,axis=(b[0]+b[2])/2;const W=b[2]-b[0],l=[];for(let i=0;i<mask.length;i++)if(mask[i])l.push(i);for(let s=axis-W*.12;s<=axis+W*.12;s+=.5){let a=0;for(const i of l){const x=i%p.w,j=Math.round(2*s-x);if(j>=0&&j<p.w&&mask[i-x+j])a++}if(a>best){best=a;axis=s}}return {best:best/l.length,axis}}
  let {best,axis}=alike();const first=best
  if(even&&best>=.84&&best<.995){
    const {w,h}=p,M=(i)=>{const x=i%w,j=Math.round(2*axis-x);return j>=0&&j<w?i-x+j:-1},odd=new Uint8Array(w*h),core=new Uint8Array(w*h);for(let i=0;i<w*h;i++){const j=M(i);if(j>=0&&mask[j]&&!mask[i])odd[i]=1}
    const r=Math.max(2,Math.round((b[3]-b[1])/330));for(let y=r;y<h-r;y++)for(let x=r;x<w-r;x++){let k=1;for(let d=-r;d<=r&&k;d++)if(!odd[y*w+x+d]||!odd[(y+d)*w+x])k=0;core[y*w+x]=k}
    // A piece that only one side has is real when its border is sharp. A shadow ends softly, and goes.
    const L=labs(p),sharp=l=>{let s=0,n=0;for(const i of l){const j=M(i);if(j<0)continue;for(const d of [-1,1,-w,w])if(mask[j]&&!mask[j+d]&&j-3*w>0&&j+3*w<w*h){const a=(j-d*2)*3,b=(j+d*3)*3;s+=Math.hypot(L[a]-L[b],L[a+1]-L[b+1],L[a+2]-L[b+2]);n++}}return n?s/n:99}
    const fill=new Uint8Array(w*h);for(const c of blobs(odd,w,h))if(c.list.some(i=>core[i])&&sharp(c.list)>5)for(const i of c.list)fill[i]=1
    for(let i=0;i<w*h;i++)if(odd[i]){if(fill[i])mask[i]=1;else{const j=M(i);if(j>=0)mask[j]=0}}
    const big=blobs(mask,w,h)[0];mask.fill(0);for(const i of big.list)mask[i]=1
    b=box(mask,w);({best,axis}=alike())
  }
  const {w,h}=p,H=b[3]-b[1],W=b[2]-b[0]
  // Units: height 1, x 0 in the middle, y 0 at the bottom.
  const cx=(b[0]+b[2])/2,to=l=>l.map(([x,y])=>[Math.round((x-cx)/H*1e4)/1e4,Math.round((b[3]-y)/H*1e4)/1e4]),shape=(m,tol)=>{const L=loops(m,w,h);if(!L.length)return null;const s=Math.sign(L[0].a),out=[to(simplify(soften(L[0].l,H/420),tol))],holes=L.slice(1).filter(l=>Math.sign(l.a)!==s&&Math.abs(l.a)>Math.max(12,Math.abs(L[0].a)*.002)).map(l=>to(simplify(soften(l.l,H/420),tol))).filter(l=>l.length>2);return out[0].length>2?{pts:out[0],holes}:null}
  const tol=Math.max(.55,H/1100),all=shape(mask,tol),list=[];for(let i=0;i<mask.length;i++)if(mask[i])list.push(i)
  // Color areas: groups of color, cleaned by their neighbours, then split into pieces.
  const L=labs(p),g=groups(L,list,areas,.45),kind=new Int8Array(w*h).fill(-1);for(const i of list)kind[i]=g.near(i)
  for(let k=0;k<4;k++){const was=Int8Array.from(kind);for(const i of list){const c={};let m=0,v=was[i];for(const d of [-w-1,-w,-w+1,-1,0,1,w-1,w,w+1]){const j=was[i+d];if(j>=0){c[j]=(c[j]??0)+1;if(c[j]>m||c[j]===m&&j===was[i]){m=c[j];v=j}}}kind[i]=v}}
  const regions=[];for(let k=0;k<g.C.length;k++){const m=new Uint8Array(w*h);for(const i of list)if(kind[i]===k)m[i]=1;for(const q of blobs(m,w,h)){if(q.n<Math.max(30,list.length*.004))break;const o=new Uint8Array(w*h);for(const i of q.list)o[i]=1;const s=shape(o,tol);if(!s)continue;const e=box(o,w);regions.push({color:hex(median(p,q.list)),area:q.n/list.length,box:[(e[0]-cx)/H,(b[3]-e[3])/H,(e[2]-cx)/H,(b[3]-e[1])/H].map(x=>Math.round(x*1e3)/1e3),...s})}}
  regions.sort((a,b)=>b.area-a.area)
  const width=Array.from({length:13},(_,k)=>{const y=Math.min(b[3]-1,Math.round(b[3]-1-(H-1)*k/12));let a=-1,z=-1;for(let x=b[0];x<b[2];x++)if(mask[y*w+x]){if(a<0)a=x;z=x+1}return a<0?0:Math.round((z-a)/H*1e3)/1e3})
  const k=Math.min(1,Math.sqrt(30000/(W*H))),pw=Math.max(1,Math.round(W*k)),ph=Math.max(1,Math.round(H*k)),paint=resize(crop({w,h,rgb:p.rgb},b[0]+8<=b[2]&&b[1]+8<=b[3]?b:[0,0,w,h]),pw,ph)
  return {kind:'object',plain,back,touch,turned:Math.round(deg*10)/10,ratio:Math.round(W/H*1e3)/1e3,same:Math.round(first*100)/100,evened:first!==best,axis:Math.round((axis-cx)/H*1e3)/1e3,width,all,regions:regions.slice(0,14).map((r,i)=>({id:'r'+(i+1),...r,area:Math.round(r.area*1e3)/1e3})),paint:{w:pw,h:ph,rgb:Buffer.from(paint.rgb).toString('base64')},p,mask,bounds:b}
}
// What a recipe gets from a traced picture, in studs: heights from the bottom, x 0 in the middle.
function tracing(t,tall=1){
  const S=l=>l.map(([x,y])=>[x*tall,y*tall]),one=r=>({pts:S(r.pts),holes:r.holes.map(S),color:r.color,box:r.box?.map(x=>x*tall)}),half=(l,a,s,v)=>{const o=[];l.forEach((p,i)=>{const q=l[(i+1)%l.length],m=s*(p[a]-v)>=0,n=s*(q[a]-v)>=0;if(m)o.push(p);if(m!==n){const u=(v-p[a])/(q[a]-p[a]);o.push([p[0]+(q[0]-p[0])*u,p[1]+(q[1]-p[1])*u])}});return o}
  const out={h:tall,w:t.ratio*tall,all:one(t.all),paint:t.paint}
  for(const r of t.regions)out[r.id]=one(r)
  // The part of the outline between two heights (and two sides): the blade, the guard, the handle.
  out.cut=(y0,y1,x0=-1e9,x1=1e9)=>{const c=l=>half(half(half(half(l,1,1,y0),1,-1,y1),0,1,x0),0,-1,x1);const p=c(out.all.pts);if(p.length<3)throw Error('trace: nothing of the outline between heights '+y0+' and '+y1+' (it is '+tall+' tall)');return {pts:p,holes:out.all.holes.map(c).filter(h=>h.length>2)}}
  // Both sides equal, from the average of left and right.
  out.even=r=>{const p=r.pts??r,ys=[...new Set(p.map(q=>q[1]))].sort((a,b)=>a-b),at=y=>{const x=[];p.forEach((a,i)=>{const b=p[(i+1)%p.length];if(a[1]>y!==b[1]>y)x.push(a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]))});return x.length?(Math.max(...x)-Math.min(...x))/2:0},e=(ys.at(-1)-ys[0])*1e-4,R=ys.map(y=>[Math.max(at(Math.min(ys.at(-1)-e,Math.max(ys[0]+e,y))),1e-3),y]);return {pts:[...R,...R.map(([x,y])=>[-x,y]).reverse()],holes:[]}}
  out.width=y=>{const u=Math.max(0,Math.min(11.999,y/tall*12)),i=Math.floor(u);return (t.width[i]+(t.width[i+1]-t.width[i])*(u-i))*tall}
  return out
}
// The object upright on ruled paper, in the units of the recipe. Coordinates can be read from it instead of guessed.
function paper(t,tall=1,size=900){
  const {blank,text,resize}=require('./image.cjs'),[x0,y0,x1,y1]=t.bounds,H=y1-y0,W=x1-x0,k=(size-56)/H,pad=46,w=Math.round(W*k)+pad+22,h=size,papers=[[244,246,248],[150,166,190],[28,34,48]],mid=(()=>{const l=[];for(let i=0;i<t.mask.length;i+=37)if(t.mask[i])l.push(lab(t.p.rgb[i*3],t.p.rgb[i*3+1],t.p.rgb[i*3+2]));return l})(),sheet=papers.map(c=>[c,mid.filter(q=>{const b=lab(...c);return Math.hypot(q[0]-b[0],q[1]-b[1],q[2]-b[2])<16}).length]).sort((a,b)=>a[1]-b[1])[0][0],ink=sheet[0]<60?[150,190,255]:[20,60,160],o=blank(w,h,sheet),px=resize({w:t.p.w,h:t.p.h,rgb:t.p.rgb},Math.round(t.p.w*k),Math.round(t.p.h*k)),cx=pad+W*k/2,base=h-34
  const step=[.01,.02,.05,.1,.2,.25,.5,1,2,5,10,20].find(s=>tall/s<=16)??50,u=H*k/tall
  const line=(x,y,c,a)=>{if(x<0||y<0||x>=w||y>=h)return;const i=(y*w+x)*3;for(let j=0;j<3;j++)o.rgb[i+j]=o.rgb[i+j]*(1-a)+c[j]*a}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const sx=Math.round(x-pad+x0*k),sy=Math.round(y-(base-H*k)+y0*k),mx=Math.floor(sx/k),my=Math.floor(sy/k);if(mx<0||my<0||mx>=t.p.w||my>=t.p.h||sx>=px.w||sy>=px.h)continue;const i=(y*w+x)*3,j=(sy*px.w+sx)*3,on=t.mask[my*t.p.w+mx];if(on)for(let a=0;a<3;a++)o.rgb[i+a]=px.rgb[j+a]}
  const num=v=>String(Math.round(v*100)/100)
  for(let v=0;v<=tall*1.0001;v+=step/2){const y=Math.round(base-v*u),big=Math.abs(v/step-Math.round(v/step))<1e-6;for(let x=pad-6;x<w;x++)line(x,y,ink,big?.42:.16);if(big)text(o,num(v),2,y-5,2,ink)}
  for(let s of [-1,1])for(let v=s>0?0:step/2;v*u<=W*k/2+8;v+=step/2){const x=Math.round(cx+s*v*u),big=Math.abs(v/step-Math.round(v/step))<1e-6;for(let y=0;y<base+6;y++)line(x,y,ink,big?.42:.16);if(big&&(v||s>0)&&(step*u>34||Math.round(v/step)%2===0))text(o,num(s*v),x-6,base+12,2,ink)}
  return o
}
// The photo of a place with its own rulers: 0 to 1 across and down, as photo(...).spot and at read them.
function ruled(p0,width=760){
  const {resize,text,label}=require('./image.cjs'),w=Math.min(width,p0.w),h=Math.round(w*p0.h/p0.w),p=resize(p0,w,h),o={w,h,rgb:Uint8Array.from(p.rgb)}
  for(let k=1;k<20;k++){const big=k%2===0,X=Math.round(w*k/20),Y=Math.round(h*k/20),dot=(x,y)=>{const i=(y*w+x)*3,l=o.rgb[i]+o.rgb[i+1]+o.rgb[i+2]>380?0:255;for(let a=0;a<3;a++)o.rgb[i+a]=o.rgb[i+a]*(big?.55:.8)+l*(big?.45:.2)};for(let y=0;y<h;y+=big?1:2)dot(X,y);for(let x=0;x<w;x+=big?1:2)dot(x,Y);if(big){label(o,'.'+k/2,X-9,0);label(o,'.'+k/2,0,Y-6)}}
  void text;return o
}
const COLORS=[['black',10,0,0],['dark gray',35,0,0],['gray',58,0,0],['light gray',80,0,0],['white',96,0,0],['red',45,60,40],['dark red',25,40,25],['orange',65,35,65],['brown',38,18,28],['tan',72,6,24],['yellow',85,0,70],['gold',68,8,50],['green',50,-35,35],['dark green',30,-20,20],['light green',78,-30,35],['teal',55,-28,-8],['light blue',75,-10,-22],['blue',45,10,-50],['dark blue',22,8,-28],['purple',40,40,-40],['pink',72,35,2]]
const word=h=>{const c=lab(...[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)));return COLORS.map(([n,...d])=>[n,(c[0]-d[0])**2*.6+(c[1]-d[1])**2+(c[2]-d[2])**2]).sort((a,b)=>a[1]-b[1])[0][0]}
function place(p0){
  const p=small(p0,480),{w,h}=p,L=labs(p),n=w*h,all=Array.from({length:n},(_,i)=>i)
  // Sky: what connects to the top edge with little change from pixel to pixel.
  const sky=new Uint8Array(n),q=[];for(let x=0;x<w;x++){q.push(x);sky[x]=1}
  const top=[0,1,2].map(a=>{const v=[];for(let x=0;x<w;x++)v.push(L[x*3+a]);return v.sort((c,d)=>c-d)[w>>1]})
  for(let k=0;k<q.length;k++){const i=q[k],x=i%w,y=i/w|0;for(const j of [x?i-1:-1,x<w-1?i+1:-1,y<h-1?i+w:-1])if(j>=0&&!sky[j]&&Math.hypot(L[j*3]-L[i*3],L[j*3+1]-L[i*3+1],L[j*3+2]-L[i*3+2])<4.5&&Math.abs(L[j*3+1]-top[1])<16&&Math.abs(L[j*3+2]-top[2])<34&&L[j*3]>top[0]-30){sky[j]=1;q.push(j)}}
  const line=Array.from({length:w},(_,x)=>{let y=0;while(y<h&&sky[y*w+x])y++;return y/h}),share=q.length/n,has=share>.06&&share<.9
  const rest=has?all.filter(i=>!sky[i]):all,g=groups(L,rest,8,.8),by=g.C.map(()=>[]);for(const i of rest)by[g.near(i)].push(i)
  const palette=by.filter(l=>l.length>n*.008).sort((a,b)=>b.length-a.length).map(l=>{let x=0,y=0;for(const i of l){x+=i%w;y+=i/w|0}return {color:hex(median(p,l)),share:Math.round(l.length/n*100),at:[Math.round(x/l.length/w*100)/100,Math.round(y/l.length/h*100)/100]}})
  const rows=(a,b)=>hex(median(p,q.filter(i=>{const y=(i/w|0)/h;return y>=a&&y<b})))
  const low=has?Math.max(...line):0,skyColors=has?[rows(0,.06),rows(Math.max(0,share-.1),low)]:null,light=mean(p,all),bright=lab(...light.map(Math.round))
  return {kind:'place',sky:has?{share:Math.round(share*100),colors:skyColors,line:Array.from({length:12},(_,i)=>{const s=line.slice(Math.floor(w*i/12),Math.floor(w*(i+1)/12)).sort((a,b)=>a-b);return Math.round(s[s.length>>1]*100)/100})}:null,palette,light:Math.round(bright[0]),warm:Math.round(bright[2])}
}
module.exports={paper,ruled,read,object,place,tracing,lab,labs,hex,groups,small,word,median,blobs,box}
