'use strict'
const {grid}=require('./perspective.cjs')
const {bounds}=require('./program.cjs')
const {labs}=require('./photo.cjs')
const {blank,paste,resize,text}=require('./image.cjs')
const {prepare,draw,lensCam}=require('./render.cjs')
const cyan=[69,217,228],gold=[255,199,83],rose=[255,95,110],white=[233,240,245]
function line(p,a,b,color,opacity=.7){
  if(!a||!b)return
  const dx=b[0]-a[0],dy=b[1]-a[1]
  let lo=0,hi=1
  for(const [x,d,n] of [[a[0],dx,p.w],[a[1],dy,p.h]]){
    if(d===0){if(x<0||x>=n)return;continue}
    const u=-x/d,v=(n-1-x)/d
    lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v))
  }
  if(lo>hi)return
  const count=Math.max(1,Math.ceil((hi-lo)*Math.max(Math.abs(dx),Math.abs(dy))))
  for(let i=0;i<=count;i++){
    const t=lo+(hi-lo)*i/count,x=Math.round(a[0]+t*dx),y=Math.round(a[1]+t*dy),k=(y*p.w+x)*3
    for(let c=0;c<3;c++)p.rgb[k+c]+=opacity*(color[c]-p.rgb[k+c])
  }
}
function overlay(p,g,scene){
  const {w,h}=p,step=Math.max(.25,scene.photo.eye),half=step*2
  const segment=(a,b)=>line(p,g.project(a),g.project(b),cyan,.48)
  for(let i=-6;i<=6;i++){
    for(const y of [0,half*2])segment([i*step,y,-step],[i*step,y,-step*32])
    for(const x of [-half*3,half*3])segment([x,(i+2)*step,-step],[x,(i+2)*step,-step*32])
  }
  for(let i=2;i<=30;i+=2){
    const z=-step*i
    for(const y of [0,half*2])segment([-half*3,y,z],[half*3,y,z])
    for(const x of [-half*3,half*3])segment([x,0,z],[x,half*2,z])
  }
  const v=g.vanishing([0,0,-1]),a=scene.photo.roll*Math.PI/180
  if(v){
    const d=[Math.cos(a)*w*2,-Math.sin(a)*w*2]
    line(p,[v[0]-d[0],v[1]-d[1]],[v[0]+d[0],v[1]+d[1]],gold)
    for(const s of [-1,1])line(p,[v[0]-7,v[1]-7*s],[v[0]+7,v[1]+7*s],gold,1)
  }
  for(let i=1;i<3;i++){
    line(p,[w*i/3,0],[w*i/3,h],white,.45)
    line(p,[0,h*i/3],[w,h*i/3],white,.45)
  }
}
function volumes(scene,g,p){
  const groups=new Map(),out=[]
  for(const part of scene.parts){
    const k=scene.groups[part.g]?.split('/')[0]
    if(!k||part.a)continue
    if(!groups.has(k))groups.set(k,[])
    groups.get(k).push(part)
  }
  for(const [name,parts] of groups){
    const {lo,hi}=bounds(parts),corners=Array.from({length:8},(_,i)=>g.project(lo.map((x,j)=>i&(1<<j)?hi[j]:x)))
    out.push({name,lo,hi,corners})
    if(out.length>40)continue
    for(let i=0;i<8;i++)for(const bit of [1,2,4])if(!(i&bit))line(p,corners[i],corners[i|bit],gold,.6)
  }
  return out
}
function report(scene,photo,w=736){
  const h=Math.round(w*photo.h/photo.w)
  if(h<48||h>1800)throw Error('Grid expects an ordinary landscape or portrait photo')
  const g=grid(scene.photo,w,h),source=resize(photo,w,h),render={w,h,rgb:draw(prepare(scene),lensCam(scene.photo),w,h).rgb}
  const A=labs(source),B=labs(render),heat=blank(w,h),ref={w,h,rgb:source.rgb.slice()},vol={w,h,rgb:render.rgb.slice()}
  overlay(ref,g,scene)
  const groups=volumes(scene,g,vol)
  for(const pin of scene.pins??[]){
    for(const [p,key] of [[ref,'target'],[vol,'actual']]){
      const [x,y]=pin[key].map((u,i)=>u*(i?h:w))
      const c=pin.delta>pin.tolerance?rose:cyan
      line(p,[x-6,y],[x+6,y],c,1);line(p,[x,y-6],[x,y+6],c,1)
    }
  }
  const rows=Math.max(2,Math.round(12*h/w)),cells=Array.from({length:rows*12},(_,i)=>({x:i%12,y:Math.floor(i/12),n:0,error:0,bias:0,detail:0}))
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*3,c=cells[Math.floor(y*rows/h)*12+Math.floor(x*12/w)]
    const e=B[i]-A[i],d=Math.hypot(e,B[i+1]-A[i+1],B[i+2]-A[i+2])
    const strength=L=>Math.hypot(x?L[i]-L[i-3]:0,y?L[i]-L[i-3*w]:0)
    c.n++;c.error+=d;c.bias+=e;c.detail+=strength(B)-strength(A)
    const t=Math.min(1,d/45),warm=e>0
    heat.rgb.set([15+t*(warm?235:38),20+t*(warm?100:161),31+t*(warm?20:221)],i)
  }
  for(const c of cells){
    for(const k of ['error','detail','bias'])c[k]/=c.n
    const x=c.x*w/12,y=c.y*h/rows
    line(heat,[x,y],[x+w/12,y],white,.2);line(heat,[x,y],[x,y+h/rows],white,.2)
    text(heat,String(Math.round(c.error)),Math.floor(x)+4,Math.floor(y)+4,1,white)
  }
  const sheet=blank(w*2+24,h*2+80,[13,20,29])
  ;[ref,vol,render,heat].forEach((p,i)=>{
    const x=8+i%2*(w+8),y=8+Math.floor(i/2)*(h+36)
    text(sheet,['01  PERSPECTIVA E TERCOS','02  VOLUMES E MARCOS','03  CENA 3D','04  ERRO LAB   AZUL ESCURO   LARANJA CLARO'][i],x,y+5,2,white)
    paste(sheet,p,x,y+26)
  })
  return {sheet,render,data:{w,h,vanishing:g.vanishing([0,0,-1]),pins:scene.pins??[],groups,rows,columns:12,cells:cells.sort((a,b)=>b.error-a.error)}}
}
// Before the recipe: raw pixel coordinates, thirds, and one to three fan origins.
function guides(photo,points){
  const w=Math.min(photo.w,1500,Math.round(1600*photo.w/photo.h)),h=Math.round(photo.h*w/photo.w)
  if(w<16||h<16)throw Error('Reference too narrow for guides')
  const p=resize(photo,w,h),step=Math.max(10,Math.ceil(photo.w/1200)*50)
  for(let i=step;i<photo.w;i+=step){
    const x=Math.round(i*w/photo.w)
    line(p,[x,0],[x,h],white,.23);text(p,i,x+1,4,1)
  }
  for(let i=step;i<photo.h;i+=step){
    const y=Math.round(i*h/photo.h)
    line(p,[0,y],[w,y],white,.23);text(p,i,3,y+2,1)
  }
  for(let i=1;i<3;i++)for(const [a,b] of [[[0,i*h/3],[w,i*h/3]],[[i*w/3,0],[i*w/3,h]]])line(p,a,b,gold,.72)
  if(!points.length||points.length>3)throw Error('Expected one to three vanishing points')
  points.forEach(([x,y],j)=>{
    const a=[x*w/photo.w,y*h/photo.h],color=[cyan,rose,gold][j]
    if(!a.every(q=>Number.isFinite(q)&&Math.abs(q)<1e6))throw Error('Invalid vanishing point')
    const taken=new Set()
    for(let i=0;i<16;i++)for(const b of [[w*i/16,0],[w,h*i/16],[w*(1-i/16),h],[0,h*(1-i/16)]]){
      const dx=b[0]-a[0],dy=b[1]-a[1],angle=Math.round(Math.atan2(dy,dx)*500)
      if(taken.has(angle))continue
      taken.add(angle)
      line(p,a,b,color,.49)
    }
    line(p,[a[0]-8,a[1]],[a[0]+8,a[1]],color,1)
    line(p,[a[0],a[1]-8],[a[0],a[1]+8],color,1)
  })
  return p
}
module.exports={report,guides}
