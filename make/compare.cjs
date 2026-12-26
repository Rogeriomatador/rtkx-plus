'use strict'
// Says how near a drawing is to its picture, in numbers and names, so that looking again is only needed at the end.
const {prepare,draw,raster,triangles,lensCam,look,view,hex,srgb,LIN}=require('./render.cjs'),{lab,small,labs,word}=require('./photo.cjs'),{blank,paste,label,resize,text,crop}=require('./image.cjs')
const rad=Math.PI/180,code=c=>'#'+c.map(x=>Math.max(0,Math.min(255,Math.round(x))).toString(16).padStart(2,'0')).join('')
const middle=l=>{const o=[...l].sort((a,b)=>a-b);return o[o.length>>1]??0}
// The traced object as a target: its mask and colors on a grid of `rows` lines, in the units of the recipe.
function target(t,tall,rows=300){
  const {paint}=t,{inside}=require('./shapes.cjs'),k=rows/tall,w=Math.ceil((t.ratio*1.5+.1)*rows),h=Math.round(rows*1.16),mask=new Uint8Array(w*h),rgb=new Uint8Array(w*h*3),raw=Buffer.from(paint.rgb,'base64'),pts=t.all.pts,holes=t.all.holes
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=(x+.5-w/2)/rows,v=(h-rows*.08-y-.5)/rows;if(v<0||v>1||!inside(pts,u,v)||holes.some(l=>inside(l,u,v)))continue;const i=y*w+x,a=Math.max(0,Math.min(paint.w-1,Math.floor((u/t.ratio+.5)*paint.w))),b=Math.max(0,Math.min(paint.h-1,Math.floor((1-v)*paint.h))),o=(b*paint.w+a)*3;mask[i]=1;for(let c=0;c<3;c++)rgb[i*3+c]=raw[o+c]}
  const p={w,h,rgb};return {w,h,mask,rgb,L:labs(p),k,tall,cam:{pos:[0,(h/2-rows*.08)/k,1e3],dir:[0,0,-1],ortho:h/k}}
}
// Which piece is seen at each point. Plain and quick, for the many tries of a fit.
function seen(scene,cam,w,h){const T=triangles(scene,{fast:true}),r=raster(T,cam,w,h,{buffers:false}),id=new Int32Array(w*h);for(let i=0;i<id.length;i++)id[i]=r.I[i]<0?-2:T.id[r.I[i]];return {id,Z:r.Z}}
// How well each material covers one color of the picture. Light on the picture does not count as an error of shape.
function spread(L,id,kind,w){
  const sum=new Map(),n=id.length;for(let i=0;i<n;i++){const k=kind(i);if(k===null)continue;const s=sum.get(k)??sum.set(k,[0,0,0,0]).get(k);for(let a=0;a<3;a++)s[a]+=L[i*3+a];s[3]++}
  for(const s of sum.values())for(let a=0;a<3;a++)s[a]/=s[3]||1
  let e=0,c=0;for(let i=0;i<n;i++){const k=kind(i);if(k===null)continue;const s=sum.get(k);e+=Math.min(40,Math.hypot((L[i*3]-s[0])*w,L[i*3+1]-s[1],L[i*3+2]-s[2]));c++}
  return c?e/c:0
}
function objectLoss(scene,T,cam=T.cam){
  const {id}=seen(scene,cam,T.w,T.h);let a=0,o=0;for(let i=0;i<id.length;i++){const d=id[i]>=0,m=T.mask[i];if(d&&m)a++;if(d||m)o++}
  const mats=scene.parts.map(p=>p.m),e=spread(T.L,id,i=>T.mask[i]&&id[i]>=0?mats[id[i]]:null,.5)
  return {iou:o?a/o:0,color:e,loss:(1-(o?a/o:0))*100+e*1.2,id}
}
// How much of each material of each group is seen. A fit may move a piece, but not hide it.
function shown(scene,id){const n=new Map();for(const i of id)if(i>=0){const p=scene.parts[i],k=p.g+'|'+p.m;n.set(k,(n.get(k)??0)+1)}return n}
const hidden=(was,now)=>{let s=0;for(const [k,n] of was)if(n>14)s+=Math.max(0,.8-(now.get(k)??0)/n);return s*9}
// A material moved so that the drawing gets the color of the picture, under the light of the drawing.
function recolor(scene,id,photo,drawn,use,w){
  const by=new Map();for(let i=0;i<id.length;i++)if(use(i)&&id[i]!==-2){const m=id[i]<0?scene.land?.kinds[0]:scene.parts[id[i]].m;if(m)(by.get(m)??by.set(m,[]).get(m)).push(i)}
  const out=[];for(const [m,l] of by){
    if(l.length<Math.max(12,id.length*.0004))continue
    // Thin lines take the color of what is beside them in a picture, so their own color stays.
    const own=i=>id[i]!==-2&&id[i]!==undefined&&(id[i]<0?scene.land?.kinds[0]:scene.parts[id[i]].m)===m;if(l.filter(i=>own(i-1)&&own(i+1)&&own(i-w)&&own(i+w)).length<l.length*.3)continue
    // The photo under this material may also show what stands in front of it. Follow the color nearest to the one the recipe names.
    const c0=lab(...[1,3,5].map(a=>parseInt(scene.mats[m].hex.slice(a,a+2),16))),q=l.map(i=>[i,lab(photo[i*3],photo[i*3+1],photo[i*3+2])]);let c=c0,pick=q
    for(let k=0;k<4;k++){pick=q.filter(([,x])=>Math.hypot((x[0]-c[0])*.25,x[1]-c[1],x[2]-c[2])<(k?17:26));if(pick.length<l.length*.12){pick=q;break}c=[0,1,2].map(a=>middle(pick.map(x=>x[1][a])))}
    const P=[0,1,2].map(a=>middle(pick.map(x=>photo[x[0]*3+a]))),D=[0,1,2].map(a=>middle(l.map(i=>drawn[i*3+a]))),p=lab(...P),d=lab(...D),base=hex(scene.mats[m].hex),glow=scene.mats[m].mat==='Neon'
    const fix=code(base.map((b,a)=>srgb(Math.min(1,glow?LIN[P[a]]:b*Math.max(.2,Math.min(4,(LIN[P[a]]+.004)/(LIN[D[a]]+.004)))))))
    // A dark spot of the picture under a colored piece is a shadow or a gap. The piece keeps most of its color and light.
    const was=[1,3,5].map(a=>parseInt(scene.mats[m].hex.slice(a,a+2),16)),keep=()=>{const C0=Math.hypot(c0[1],c0[2]);let f=[1,3,5].map(a=>parseInt(fix.slice(a,a+2),16));for(let t=0;t<10;t++){const q=lab(...f);if(Math.hypot(q[1],q[2])>=C0*.62&&q[0]>=c0[0]*.6)break;f=f.map((x,a)=>x+(was[a]-x)*.16)}return code(f)}
    out.push({m,n:l.length,photo:code(P),drawn:code(D),off:Math.hypot((p[0]-d[0])*.8,p[1]-d[1],p[2]-d[2]),fix:keep()})
  }
  return out.sort((a,b)=>b.off*Math.sqrt(b.n)-a.off*Math.sqrt(a.n))
}
const pct=x=>Math.round(x*100)+'%'
function object(scene,t,tall,{height=760}={}){
  const T=target(t,tall),l=objectLoss(scene,T),P=prepare(scene,{shadow:1024}),H=height,k=H/T.h,W=Math.round(T.w*k),d=draw(P,T.cam,W,H,{ids:true,bare:false}),low=resize({w:W,h:H,rgb:d.rgb},T.w,T.h)
  const both=i=>T.mask[i]&&l.id[i]>=0,colors=recolor(scene,l.id,T.rgb,low.rgb,both,T.w),name=i=>scene.groups[scene.parts[l.id[i]].g]||scene.parts[l.id[i]].m
  // Where the outline is off, by height, with the piece that is there.
  const bands=[];for(let b=0;b<12;b++){const y1=Math.round(T.h-T.k*tall*.0-(T.h*.069)-(b)*T.k*tall/12),y0=Math.round(y1-T.k*tall/12);let miss=0,extra=0,has=0,ml=0,mr=0,el=0,er=0;const who={};for(let y=Math.max(0,y0);y<Math.min(T.h,y1);y++)for(let x=0;x<T.w;x++){const i=y*T.w+x,m=T.mask[i],q=l.id[i]>=0;if(m)has++;if(m&&!q){miss++;x<T.w/2?ml++:mr++}if(q&&!m){extra++;x<T.w/2?el++:er++;const g=name(i);who[g]=(who[g]??0)+1}}const from=b*tall/12,to=from+tall/12;bands.push({from,to,miss,extra,has,ml,mr,el,er,who:Object.entries(who).sort((a,b)=>b[1]-a[1])[0]?.[0]})}
  const u=x=>Math.round(x*100)/100,all=T.mask.reduce((a,b)=>a+b,0),notes=bands.filter(b=>(b.miss+b.extra)>all*.006).sort((a,b)=>(b.miss+b.extra)-(a.miss+a.extra)).slice(0,4).map(b=>{const n=(y=>T.k*tall/12)(),side=(l,r)=>l>r*2.2?' on the left':r>l*2.2?' on the right':'';return 'height '+u(b.from)+' to '+u(b.to)+': '+[b.miss>all*.003?'photo goes '+u(b.miss/n/T.k)+' further'+side(b.ml,b.mr):'',b.extra>all*.003?(b.who??'drawing')+' is '+u(b.extra/n/T.k)+' too wide'+side(b.el,b.er):''].filter(Boolean).join(', ')})
  // Photo, drawing, and where they differ.
  const a=resize({w:T.w,h:T.h,rgb:T.rgb},W,H),bg=[232,235,240];for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(!T.mask[Math.min(T.h-1,y/k|0)*T.w+Math.min(T.w-1,x/k|0)])a.rgb.set(bg,(y*W+x)*3)
  const c=blank(W,H,bg);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const j=Math.min(T.h-1,y/k|0)*T.w+Math.min(T.w-1,x/k|0),m=T.mask[j],q=l.id[j]>=0;if(m||q)c.rgb.set(m&&q?[176,184,196]:m?[226,60,60]:[50,110,235],(y*W+x)*3)}
  const s=blank(W*3+16,H,[18,21,28]);paste(s,a,0,0);paste(s,{w:W,h:H,rgb:d.rgb},W+8,0);paste(s,c,W*2+16,0);label(s,'photo',4,4);label(s,'drawing',W+12,4);label(s,'red missing blue extra',W*2+20,4,1)
  return {picture:s,iou:l.iou,color:l.color,loss:l.loss,colors,text:'outline '+pct(l.iou)+' equal'+(notes.length?'\n  '+notes.join('\n  '):''),id:l.id}
}
// A place: same camera, then colors, borders and the line of the sky.
function edges(L,w,h){const g=new Float32Array(w*h);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;let s=0;for(let a=0;a<3;a++)s+=((L[(i+1)*3+a]-L[(i-1)*3+a]))**2+((L[(i+w)*3+a]-L[(i-w)*3+a]))**2;g[i]=Math.sqrt(s)}return g}
function sceneTarget(photo,width=240){
  const h=Math.round(width*photo.h/photo.w),p=resize(photo,width,h),L=labs(p),E=edges(L,width,h),cut=[...E].sort((a,b)=>a-b)[Math.floor(E.length*.86)]
  // How far each point is from a strong border of the picture.
  const D=new Float32Array(E.length).fill(1e9);for(let i=0;i<E.length;i++)if(E[i]>Math.max(8,cut))D[i]=0
  for(let y=0;y<h;y++)for(let x=0;x<width;x++){const i=y*width+x;if(x)D[i]=Math.min(D[i],D[i-1]+1);if(y)D[i]=Math.min(D[i],D[i-width]+1)}for(let y=h-1;y>=0;y--)for(let x=width-1;x>=0;x--){const i=y*width+x;if(x<width-1)D[i]=Math.min(D[i],D[i+1]+1);if(y<h-1)D[i]=Math.min(D[i],D[i+width]+1)}
  return {w:width,h,rgb:p.rgb,L,D}
}
function sceneLoss(scene,T,cam=lensCam(scene.photo)){
  const {id,Z}=seen(scene,cam,T.w,T.h),mats=scene.parts.map(p=>p.m+'|'+(p.k==='mesh'?0:Math.round(Math.abs(p.r[4])*2)));let d=0,n=0
  // The borders between pieces should fall on borders of the picture.
  const key=i=>id[i]===-2?'sky':id[i]<0?'land':scene.parts[id[i]].m
  for(let y=1;y<T.h;y++)for(let x=1;x<T.w;x++){const i=y*T.w+x,k=key(i);if(k!==key(i-1)||k!==key(i-T.w)||id[i]!==-2&&id[i-1]!==-2&&Math.abs(Z[i]-Z[i-1])>Z[i]*.12){d+=Math.min(12,T.D[i]);n++}}
  const e=spread(T.L,id,i=>id[i]===-2?'sky':id[i]<0?'land':mats[id[i]],.8)
  return {id,color:e,edge:n?d/n:12,loss:e+(n?d/n:12)*1.4}
}
function scene(sc,photo,{width=620}={}){
  const T=sceneTarget(photo),l=sceneLoss(sc,T),P=prepare(sc),h=Math.round(width*photo.h/photo.w),d=draw(P,lensCam(sc.photo),width,h,{ids:true}),low=resize({w:width,h,rgb:d.rgb},T.w,T.h),dl=labs(low),colors=recolor(sc,l.id,T.rgb,low.rgb,()=>true,T.w)
  const NX=8,NY=Math.max(3,Math.round(NX*T.h/T.w)),cells=[];let total=0
  for(let r=0;r<NY;r++)for(let c=0;c<NX;c++){const pa=[0,0,0],da=[0,0,0],who={};let n=0,skyP=0;for(let y=Math.floor(r*T.h/NY);y<Math.floor((r+1)*T.h/NY);y++)for(let x=Math.floor(c*T.w/NX);x<Math.floor((c+1)*T.w/NX);x++){const i=y*T.w+x;for(let a=0;a<3;a++){pa[a]+=T.L[i*3+a];da[a]+=dl[i*3+a]}const g=l.id[i]===-2?'sky':l.id[i]<0?'land':sc.groups[sc.parts[l.id[i]].g]||sc.parts[l.id[i]].m;who[g]=(who[g]??0)+1;n++;skyP+=0}
    const p=pa.map(x=>x/n),q=da.map(x=>x/n),off=Math.hypot((p[0]-q[0])*.8,p[1]-q[1],p[2]-q[2]);total+=off;let R=0,G=0,B=0,m=0;for(let y=Math.floor(r*T.h/NY);y<Math.floor((r+1)*T.h/NY);y+=2)for(let x=Math.floor(c*T.w/NX);x<Math.floor((c+1)*T.w/NX);x+=2){const i=(y*T.w+x)*3;R+=T.rgb[i];G+=T.rgb[i+1];B+=T.rgb[i+2];m++}
    cells.push({name:String.fromCharCode(65+c)+(r+1),off,photo:code([R/m,G/m,B/m]),who:Object.entries(who).sort((a,b)=>b[1]-a[1]).slice(0,2).map(x=>x[0])})}
  const near=Math.max(0,1-total/cells.length/45),worst=[...cells].sort((a,b)=>b.off-a.off).slice(0,5).filter(c=>c.off>14)
  const a=resize(photo,width,h),s=blank(width*2+8,h,[18,21,28]);paste(s,a,0,0);paste(s,{w:width,h,rgb:d.rgb},width+8,0)
  for(const x0 of [0,width+8])rule(s,x0,width,h,NX,NY)
  return {picture:s,colors,near,edge:l.edge,loss:l.loss,id:l.id,text:'colors by area '+pct(near)+' near, borders '+Math.round(l.edge/T.w*1000)/10+'% of the width away on average'+(worst.length?'\n  '+worst.map(c=>c.name+': photo is '+word(c.photo)+' '+c.photo+', drawing shows '+c.who.join(' and ')).join('\n  '):'')}
}
// The real game beside the photo. shot: a picture of Studio taken from the camera of the photo, that is as high as the photo
// and often wider: its middle is the photo.
function screen(sc,photo,shot,{width=560}={}){
  const a=photo.w/photo.h,b=shot.w/shot.h,wide=(p,r)=>{const w=p.h*r;return crop(p,[(p.w-w)/2,0,(p.w+w)/2,p.h])}
  if(b>a*1.01)shot=wide(shot,a);else if(b<a*.99)photo=wide(photo,b)
  const T=sceneTarget(photo),S=sceneTarget(resize(shot,T.w*2,T.h*2)),N=T.w*T.h,pts=[];for(let i=0;i<N;i++)if(!S.D[i])pts.push([i%T.w,i/T.w|0])
  // How far the borders are, and whether a small move of the camera would explain it.
  const off=(dx,dy)=>{let d=0,n=0;for(const [x,y] of pts){const u=x+dx,v=y+dy;if(u<0||v<0||u>=T.w||v>=T.h)continue;d+=Math.min(12,T.D[v*T.w+u]);n++}return n?d/n:12},here=off(0,0);let best=[here,0,0]
  for(let dy=-12;dy<=12;dy++)for(let dx=-12;dx<=12;dx++){const d=off(dx,dy);if(d<best[0])best=[d,dx,dy]}
  const light=t=>{let s=0;for(let i=0;i<N;i++)s+=LIN[t.rgb[i*3]]*.21+LIN[t.rgb[i*3+1]]*.72+LIN[t.rgb[i*3+2]]*.07;return s/N},k=light(S)/(light(T)+1e-4)
  const cam=lensCam({...sc.photo,aspect:photo.w/photo.h}),id=seen(sc,cam,T.w,T.h).id,drawn=labs(resize(draw(prepare(sc),cam,T.w*2,T.h*2,{ids:true}),T.w,T.h)),NX=8,NY=Math.max(3,Math.round(NX*T.h/T.w)),cells=[];let own=0
  for(let r=0;r<NY;r++)for(let c=0;c<NX;c++){const p=[0,0,0],q=[0,0,0],d=[0,0,0],P=[0,0,0],Q=[0,0,0],who={};let n=0;for(let y=Math.floor(r*T.h/NY);y<Math.floor((r+1)*T.h/NY);y++)for(let x=Math.floor(c*T.w/NX);x<Math.floor((c+1)*T.w/NX);x++){const i=y*T.w+x;for(let j=0;j<3;j++){p[j]+=T.L[i*3+j];q[j]+=S.L[i*3+j];d[j]+=drawn[i*3+j];P[j]+=T.rgb[i*3+j];Q[j]+=S.rgb[i*3+j]}const g=id[i]===-2?'sky':id[i]<0?'land':sc.groups[sc.parts[id[i]].g]||sc.parts[id[i]].m;who[g]=(who[g]??0)+1;n++}
    const far=(u,v)=>Math.hypot((u[0]-v[0])*.8,u[1]-v[1],u[2]-v[2])/n;own+=far(q,d);cells.push({name:String.fromCharCode(65+c)+(r+1),off:far(p,q),up:(q[0]-p[0])/n,photo:code(P.map(x=>x/n)),shot:code(Q.map(x=>x/n)),who:Object.entries(who).sort((u,v)=>v[1]-u[1])[0][0]})}
  const near=x=>Math.max(0,1-x/cells.length/45),like=near(cells.reduce((s,c)=>s+c.off,0)),same=near(own),worst=[...cells].sort((u,v)=>v.off-u.off).slice(0,5).filter(c=>c.off>8),h=Math.round(width*photo.h/photo.w),s=blank(width*2+8,h),part=x=>Math.round(Math.abs(x)/T.w*1000)/10+'%'
  paste(s,resize(photo,width,h),0,0);paste(s,resize(shot,width,h),width+8,0);for(const x of [0,width+8])rule(s,x,width,h,NX,NY)
  const t=['Studio against the photo: colors by area '+pct(like)+' near, borders '+Math.round(here/T.w*1000)/10+'% of the width away','Studio against the drawing: '+pct(same)+' near'+(same<.75?'. What they show differs: run build with --light, or the picture is not from the camera of the photo':'')]
  if(k>1.25||k<.8)t.push('  light: Studio is '+(k>1?Math.round(k*10)/10+' times as bright as the photo':'only '+pct(k)+' as bright as the photo')+'. Change power, light or shade in look')
  if(best[0]<here*.88&&Math.hypot(best[1],best[2])>=2)t.push('  place: the borders fit better '+[best[1]?part(best[1])+(best[1]>0?' to the right':' to the left'):'',best[2]?part(best[2])+(best[2]>0?' lower':' higher'):''].filter(Boolean).join(' and '))
  for(const c of worst)t.push('  '+c.name+' ('+c.who+'): photo '+c.photo+' '+word(c.photo)+', Studio '+c.shot+' '+word(c.shot)+(Math.abs(c.up)>7?c.up>0?', too bright':', too dark':''))
  return {picture:s,near:like,same,edge:here,light:k,move:best.slice(1),text:t.join('\n')}
}
// The same squares and letters over a picture, to talk about a place in it.
function rule(s,x0,width,h,NX,NY){for(let c=1;c<NX;c++)for(let y=0;y<h;y+=5){const o=(y*s.w+x0+Math.round(c*width/NX))*3;s.rgb.fill(255,o,o+3)}for(let r=1;r<NY;r++)for(let x=0;x<width;x+=5){const o=(Math.round(r*h/NY)*s.w+x0+x)*3;s.rgb.fill(255,o,o+3)}for(let c=0;c<NX;c++)text(s,String.fromCharCode(65+c),x0+Math.round((c+.5)*width/NX),3,2,[255,230,90]);for(let r=0;r<NY;r++)text(s,String(r+1),x0+3,Math.round((r+.5)*h/NY),2,[255,230,90])}
module.exports={screen,shown,hidden,target,objectLoss,object,sceneTarget,sceneLoss,scene,recolor,seen}
void rad;void small;void look;void view
