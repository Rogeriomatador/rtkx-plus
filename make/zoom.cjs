'use strict'
const {prepare,draw,lensCam}=require('./render.cjs')
const {blank,crop,paste,text,resize}=require('./image.cjs')
const {labs}=require('./photo.cjs')


// Off-axis subfrustum. Keep the eye and direction, shift the optical center.
// Coordinates refer to pixel boundaries in the source, not pixel centers.
function windowCamera(cam,w,h,[l,t,r,b]){
  const fov=360/Math.PI*Math.atan((b-t)/h*Math.tan(cam.fov*Math.PI/360))
  return {...cam,fov,cx:(w*.5-l)/(r-l),cy:(h*.5-t)/(b-t)}
}
function windows(code,box,w,h){
  const list=box?[{name:'crop',rect:box}]:[]
  if(!box)for(const m of code.matchAll(/^[ \t]*\/\/ *zoom +(.+)$/gm)){
    const [name,...args]=m[1].trim().split(/\s+/)
    if(!/^[\w-]{1,36}$/.test(name)||list.some(v=>v.name.toLowerCase()===name.toLowerCase()))throw Error('Unique zoom names: letters, digits, _ or -')
    list.push({name,rect:args.map(Number)})
  }
  if(!list.length||list.length>12)throw Error('Use --box x0,y0,x1,y1 or 1..12 lines // zoom name x0 y0 x1 y1')
  for(const {rect} of list){
    const [x,y,u,v]=rect
    if(rect.length!==4||!rect.every(Number.isInteger)||x<0||y<0||u>w||v>h||u-x<8||v-y<8)throw Error('Zoom box must be inside the photo and at least 8 x 8')
  }
  return list
}
function zoom(scene,photo,code,box,big,emit){
  const {measure,structure}=require('./refine.cjs')
  const list=windows(code,box,photo.w,photo.h),P=prepare(scene),camera=lensCam(scene.photo)
  const report=[]
  for(const {name,rect} of list){
    const ref=crop(photo,rect)
    const scale=Math.min(big?8:5,(big?1240:820)/Math.max(ref.w,ref.h))
    const w=Math.round(ref.w*scale),h=Math.round(ref.h*scale)
    if(w<8||h<8)throw Error('Zoom box too narrow')
    const cam=windowCamera(camera,photo.w,photo.h,rect)
    const render={w,h,rgb:draw(P,cam,w,h,{ss:1}).rgb}
    const paper=blank(w*2+36,h+52,[13,21,29])
    text(paper,'FOTO',12,12,2,[98,216,203]);text(paper,'3D',w+24,12,2,[247,189,104])
    paste(paper,resize(ref,w,h),12,34);paste(paper,render,w+24,34)
    emit(name,paper)
    // Compare at native resolution and at progressively coarser scales.
    const levels=[]
    for(const divisor of [1,2,4]){
      const width=Math.min(w,Math.round(ref.w/divisor)),height=Math.min(h,Math.round(ref.h/divisor))
      if(Math.min(width,height)<8)break
      const A=labs(resize(ref,width,height)),B=labs(resize(render,width,height))
      const m=measure(A,B,width,height,[{name,rect:[0,0,1,1]}])
      levels.push({width,height,structure:structure(A,B,width,height),...m.areas[0]})
    }
    report.push({name,rect,w,h,levels})
  }
  return report
}
module.exports={windowCamera,windows,zoom}
