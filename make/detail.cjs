'use strict'
const {blank,resize,paste,text,crop}=require('./image.cjs')
const {labs}=require('./photo.cjs')

// Signed gradients suppress exposure differences. Sample identical pixels at
// every offset: clipping a bad edge must not make one candidate look better.
function gradient(p){
  const {w,h}=p,L=labs(p),g=new Float32Array(w*h*2)
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=y*w+x,k=3*i,a=L[k+3]-L[k-3],b=L[k+3*w]-L[k-3*w]
    const scale=1/Math.sqrt(100+a*a+b*b)
    g[i*2]=a*scale;g[i*2+1]=b*scale
  }
  return g
}
function register(a,b,w,h,rect){
  const [x,y,u,v]=rect,r=Math.min(14,Math.floor(Math.min(u-x,v-y)/4))
  const left=Math.max(r+1,x),right=Math.min(w-r-1,u),top=Math.max(r+1,y),bottom=Math.min(h-r-1,v)
  const stride=Math.max(1,Math.ceil(Math.sqrt(Math.max(0,(right-left)*(bottom-top))/5000)))
  const points=[]
  let aa=0
  for(let j=top;j<bottom;j+=stride)for(let i=left;i<right;i+=stride){
    const t=(j*w+i)*2
    points.push(t);aa+=a[t]**2+a[t+1]**2
  }
  if(r<1||points.length<25||aa<.008*points.length)return {reliable:false,reason:'weak reference edges'}
  const candidates=[]
  for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
    let ab=0,bb=0
    const offset=2*(dy*w+dx)
    for(let j=0;j<points.length;j++){
      const t=points[j],p=t-offset
      ab+=a[t]*b[p]+a[t+1]*b[p+1]
      bb+=b[p]**2+b[p+1]**2
    }
    candidates.push({dx,dy,score:bb>.008*points.length?Math.min(1,Math.max(-1,ab/Math.sqrt(aa*bb))):0})
  }
  const zero=candidates.find(c=>!c.dx&&!c.dy).score
  candidates.sort((a,b)=>b.score-a.score)
  const best=candidates[0],alt=candidates.find(c=>Math.max(Math.abs(c.dx-best.dx),Math.abs(c.dy-best.dy))>=3)
  const reliable=best.score>.27&&Math.max(Math.abs(best.dx),Math.abs(best.dy))<r&&alt&&best.score-alt.score>.044
  return {reliable:!!reliable,score:best.score,zero,searchRadius:r,...(reliable?{dx:best.dx,dy:best.dy}:{reason:'ambiguous or outside search window'})}
}
function details(photo,drawing,boxes){
  const {w,h}=drawing,source=resize(photo,w,h),a=gradient(source),b=gradient(drawing)
  const rows=[],paper=blank(920,44+boxes.length*206,[14,20,26])
  text(paper,'FOTO',20,16,2,[107,221,220]);text(paper,'CENA 3D',474,16,2,[242,198,116])
  for(const {name,rect} of boxes){
    const r=rect.map((x,i)=>Math.round(x*(i%2?h:w))),rw=r[2]-r[0],rh=r[3]-r[1]
    const y=44+rows.length*206
    if(rw<8||rh<8){text(paper,name.slice(0,35)+'  /  AREA < 8 PX',20,y,2);rows.push({name,reliable:false,reason:'small region'});continue}
    const reg=register(a,b,w,h,r)
    rows.push({name,rect:r,...reg})
    const label=reg.reliable?'DX '+reg.dx+'  DY '+reg.dy+' PX':'SEM DESLOCAMENTO CONFIAVEL'
    text(paper,name.slice(0,35)+'   /   '+label,20,y,2)
    const scale=Math.min(434/rw,175/rh),dw=Math.max(1,Math.round(rw*scale)),dh=Math.max(1,Math.round(rh*scale))
    for(const [i,p] of [source,drawing].entries())paste(paper,resize(crop(p,r),dw,dh),20+454*i+Math.floor((434-dw)/2),y+18+Math.floor((175-dh)/2))
  }
  return {paper,rows}
}
module.exports={gradient,register,details}
