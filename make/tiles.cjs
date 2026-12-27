'use strict'
const {labs}=require('./photo.cjs')
const {gradient}=require('./detail.cjs')
const {resize,blank,crop,paste,text}=require('./image.cjs')

// Two-pass chamfer distance to visible contours. Compute across the
// entire image so an edge crossing a tile boundary remains nearby.
function distances(L,w,h,limit){
  const d=new Float32Array(w*h).fill(limit)
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=y*w+x,k=i*3
    if((L[k+3]-L[k-3])**2+(L[k+w*3]-L[k-w*3])**2>=100)d[i]=0
  }
  for(const s of [1,-1]){
    for(let i=s===1?0:d.length-1;i>=0&&i<d.length;i+=s){
      if(!d[i])continue
      const x=i%w,j=i-s*w
      if(x-s>=0&&x-s<w)d[i]=Math.min(d[i],d[i-s]+1)
      if(j<0||j>=d.length)continue
      d[i]=Math.min(d[i],d[j]+1,x?d[j-1]+Math.SQRT2:limit,x<w-1?d[j+1]+Math.SQRT2:limit)
    }
  }
  return d
}
function contours(A,B,w,h,rows,cols=12){
  const limit=Math.max(4,Math.round(w/50)),a=distances(A,w,h,limit),b=distances(B,w,h,limit)
  const cells=Array.from({length:rows*cols},()=>({reference:0,render:0,missing:0,extra:0}))
  let sum=0,n=0
  for(let i=0;i<a.length;i++){
    if(a[i]&&b[i])continue
    const c=cells[Math.floor(Math.floor(i/w)*rows/h)*cols+Math.floor(i%w*cols/w)]
    if(!a[i]){c.reference++;c.missing+=b[i];sum+=b[i];n++}
    if(!b[i]){c.render++;c.extra+=a[i];sum+=a[i];n++}
  }
  for(const c of cells){
    c.missing=c.reference?c.missing/c.reference:null
    c.extra=c.render?c.extra/c.render:null
  }
  return {limit,mean:sum/Math.max(1,n),cells}
}

// A fixed grid across search resolutions. Aggregate light, chroma and
// signed derivative residuals in one pass, then score the worst decile.
function tiles(A,B,w,h,rows,cols=12){
  const cells=Array.from({length:rows*cols},(_,i)=>({x:i%cols,y:Math.floor(i/cols),n:0,error:0,bias:0,edge:0}))
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=3*(y*w+x),t=cells[Math.floor(y*rows/h)*cols+Math.floor(x*cols/w)]
    const v=B[i]-A[i]
    const edge=((x?Math.abs(v-B[i-3]+A[i-3]):0)+(y?Math.abs(v-B[i-3*w]+A[i-3*w]):0))*.5
    t.n++;t.bias+=v;t.edge+=edge
    t.error+=Math.abs(v)+.55*Math.hypot(A[i+1]-B[i+1],A[i+2]-B[i+2])+.9*edge
  }
  for(const c of cells){c.error/=c.n;c.edge/=c.n;c.bias/=c.n}
  const order=cells.map(c=>c.error).sort((a,b)=>b-a),count=Math.ceil(order.length*.1)
  return {rows,cols,cells,tail:order.slice(0,count).reduce((a,b)=>a+b)/count}
}
function regressions(a,b){
  return a.cells.filter((c,i)=>c.error>b.cells[i].error*1.12+1.25)
}

// Search a similarity transform around each patch center. The correction
// maps a rendered point to the reference. Sample the inverse with bilinear
// interpolation. Keep the sampling support constant across all hypotheses.
function matcher(photo,view){
  const {w,h}=view,src=resize(photo,w,h)
  const levels=[2,1].map(step=>{
    const W=Math.ceil(w/step),H=Math.ceil(h/step)
    return {W,H,a:gradient(resize(src,W,H)),b:gradient(resize(view,W,H))}
  })
  return rect=>{
    const [x,y,u,v]=rect,cx=(x+u-1)/2,cy=(y+v-1)/2
    const radius=Math.min(24,Math.floor(Math.min(u-x,v-y)*.26))
    if(radius<4)return {reliable:false,reason:'small patch'}
    let seeds=[],zero
    for(const {W,H,a,b} of levels){
      const sx=W/w,sy=H/h,X=(cx+.5)*sx-.5,Y=(cy+.5)*sy-.5
      const points=[],stride=Math.max(1,Math.ceil(Math.sqrt((u-x)*(v-y)*sx*sy/900)))
      let aa=0,xx=0,yy=0,xy=0
      for(let j=Math.ceil(y*sy);j<v*sy;j+=stride)for(let i=Math.ceil(x*sx);i<u*sx;i+=stride){
        if(i<=0||j<=0||i>=W-1||j>=H-1)continue
        const l=i-X,t=j-Y
        const inside=(center,d,r,size)=>center+Math.min((d-r)/.8,(d-r)/1.2)>=1&&
          center+Math.max((d+r)/.8,(d+r)/1.2)<=size-2
        if(!inside(X,l,radius*sx,W)||!inside(Y,t,radius*sy,H))continue
        const k=2*(j*W+i),p=a[k],q=a[k+1]
        aa+=p*p+q*q;xx+=p*p;yy+=q*q;xy+=p*q
        points.push([l,t,p,q])
      }
      if(points.length<36||aa<4||xx*yy-xy*xy<.008*aa*aa)return {reliable:false,reason:'weak or directional edges'}
      const scores=[]
      function test(dx,dy,scale){
        if(Math.max(Math.abs(dx),Math.abs(dy))>radius||scale<.8||scale>1.2)return
        let ab=0,bb=0
        for(let i=0;i<points.length;i++){
          const p=points[i],r=X+(p[0]-dx*sx)/scale,s=Y+(p[1]-dy*sy)/scale
          const m=Math.floor(r),n=Math.floor(s),f=r-m,g=s-n,k=(n*W+m)*2,o=k+W*2
          const a0=(1-f)*(1-g),a1=f*(1-g),a2=(1-f)*g,a3=f*g
          const U=b[k]*a0+b[k+2]*a1+b[o]*a2+b[o+2]*a3
          const V=b[k+1]*a0+b[k+3]*a1+b[o+1]*a2+b[o+3]*a3
          ab+=p[2]*U+p[3]*V;bb+=U*U+V*V
        }
        const score=bb>2?Math.min(1,ab/Math.sqrt(aa*bb)):0
        scores.push({dx,dy,scale,score})
        if(!dx&&!dy&&scale===1)zero=score
      }
      test(0,0,1)
      if(!seeds.length){
        for(let i=-radius;i<=radius;i+=2)for(let j=-radius;j<=radius;j+=2)
          for(const s of [.84,.92,1,1.08,1.16])test(i,j,s)
      }else{
        for(const seed of seeds)for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)
          for(const s of [-.06,-.03,0,.03,.06])test(seed.dx+i,seed.dy+j,seed.scale+s)
        const best=scores.reduce((a,b)=>a.score>=b.score?a:b)
        for(const i of [-.5,0,.5])for(const j of [-.5,0,.5])for(const s of [-.02,-.01,0,.01,.02])
          test(best.dx+i,best.dy+j,Math.round((best.scale+s)*100)/100)
      }
      seeds=[]
      for(const q of scores.sort((a,b)=>b.score-a.score)){
        if(seeds.every(p=>Math.hypot(p.dx-q.dx,p.dy-q.dy)>=4||Math.abs(p.scale-q.scale)>.105))seeds.push(q)
        if(seeds.length===4)break
      }
    }
    const [best,next]=seeds,margin=best.score-(next?.score??0)
    const reliable=best.score>.4&&margin>.055&&Math.max(Math.abs(best.dx),Math.abs(best.dy))<radius&&best.scale>.8&&best.scale<1.2
    return {reliable,zero,margin,score:best.score,...(reliable?{...best,scale:+best.scale.toFixed(3)}:{reason:'ambiguous or near limit'})}
  }
}

function inspect(photo,view,data){
  const {w,h,columns,rows,cells}=data,fit=matcher(photo,view)
  const source=resize(photo,w,h),cw=w/columns,ch=h/rows
  const edges=contours(labs(source),labs(view),w,h,rows,columns)
  data.contours={limit:edges.limit,mean:edges.mean}
  for(const c of cells){
    c.contours=edges.cells[c.y*columns+c.x]
    const x=(c.x+.5)*cw,y=(c.y+.5)*ch
    c.rect=[Math.round(x-cw*.8),Math.round(y-ch*.8),Math.round(x+cw*.8),Math.round(y+ch*.8)]
      .map((a,i)=>Math.max(0,Math.min(a,i%2?h:w)))
    c.match=fit(c.rect)
  }
  const paper=blank(900,54+8*161,[14,20,26])
  text(paper,'FOTO',14,18,3,[107,221,220]);text(paper,'CENA 3D',246,18,3,[242,198,116])
  text(paper,'MAIORES ERROS LOCAIS',494,18,3)
  for(const [i,c] of cells.slice(0,8).entries()){
    const y=54+i*161,q=c.match
    for(const [j,img] of [source,view].entries()){
      const cut=crop(img,c.rect),s=Math.min(218/cut.w,148/cut.h)
      paste(paper,resize(cut,Math.round(cut.w*s),Math.round(cut.h*s)),14+j*232,y)
    }
    text(paper,'COL '+(c.x+1)+'  LIN '+(c.y+1)+'   LAB '+c.error.toFixed(2),494,y+16,3)
    text(paper,'LUZ '+c.bias.toFixed(2)+'    DETALHE '+c.detail.toFixed(2),494,y+56,2)
    const px=v=>v===null?'-':v.toFixed(1)
    text(paper,'BORDAS EM PX   FOTO '+px(c.contours.missing)+'   3D '+px(c.contours.extra),494,y+121,2)
    text(paper,q.reliable?'DX '+q.dx+'  DY '+q.dy+'  ESCALA '+q.scale:'ENCAIXE INCERTO',494,y+90,2,q.reliable?[107,221,220]:[242,198,116])
  }
  return paper
}
module.exports={contours,inspect,tiles,regressions,matcher}
