'use strict'
const {prepare,draw,lensCam}=require('./render.cjs')
const {resize}=require('./image.cjs')
const {labs}=require('./photo.cjs')
const {tiles,regressions,contours}=require('./tiles.cjs')
const {advise}=require('./advise.cjs')

// Explicit ranges keep repeated bays, mullions and shadows tied to the same dimensions.
function controls(code,scene){
  const list=[]
  const re=/^[ \t]*const\s+[$\w]+\s*=\s*knob\(\s*(['"])([\w-]+)\1\s*,\s*(-?(?:\d+\.?\d*|\.\d+))\s*,/gmd
  for(const m of code.matchAll(re)){
    const k=scene.knobs?.[m[2]]
    if(!k||k.value!==Number(m[3])||k.value<k.lo||k.value>k.hi||list.some(a=>a.name===m[2]))throw Error('Invalid or duplicate knob: '+m[2])
    list.push({...k,name:m[2],span:m.indices[3]})
  }
  if(!list.length)throw Error('Declare controls like const height = knob("height", 12, 8, 16)')
  return list
}
function regions(code){
  const boxes=[{name:'frame',rect:[0,0,1,1]}]
  for(const m of code.matchAll(/^ *\/\/ *focus +(.+)$/gm)){
    const [name,...args]=m[1].trim().split(/\s+/),r=args.map(Number)
    if(r.length!==4||!r.every(x=>x>=0&&x<=1)||r[0]>=r[2]||r[1]>=r[3]||boxes.length>=13||boxes.some(b=>b.name===name))throw Error('Expected up to 12 unique focus regions: // focus name left top right bottom')
    boxes.push({name,rect:r})
  }
  return boxes
}
// Match light and chroma separately. Signed gradients penalize missing and extra edges.
// Local contrast responds to texture even when individual blades are out of phase.
function measure(A,B,w,h,boxes){
  const areas=boxes.map(({name,rect:[x,y,u,v]})=>{
    let light=0,color=0,edges=0,texture=0,glow=0,n=0,aa=0,bb=0,sa=0,sb=0
    for(let j=Math.floor(y*h);j<Math.ceil(v*h);j++)for(let i=Math.floor(x*w);i<Math.ceil(u*w);i++){
      const p=3*(j*w+i),a=A[p],b=B[p]
      sa+=a;sb+=b;aa+=a*a;bb+=b*b
      light+=Math.abs(a-b)
      color+=Math.hypot(A[p+1]-B[p+1],A[p+2]-B[p+2])
      glow+=Math.abs(Math.max(0,a-60)-Math.max(0,b-60))
      for(const d of [i?3:0,j?3*w:0]){
        const da=a-A[p-d],db=b-B[p-d]
        edges+=Math.abs(da-db)/2
        texture+=Math.abs(Math.abs(da)-Math.abs(db))/2
      }
      n++
    }
    const error=(light+.55*color+.7*edges+.35*texture+.8*glow)/n
    const deviation=(x,xx)=>Math.sqrt(Math.max(0,xx/n-(x/n)**2))
    const range=Math.abs(deviation(sa,aa)-deviation(sb,bb))
    return {name,error,range,light:light/n,color:color/n,edges:edges/n,texture:texture/n,glow:glow/n}
  })
  return {error:(areas[0].error+areas.reduce((s,r)=>s+r.error,0)/areas.length)/2,areas}
}
// Aim for the marked projection even if a larger dark area would hide a displaced detail.
function position(sc,initial){
  const pins=sc.pins??[],original=initial.pins??[]
  if(pins.length!==original.length)return Infinity
  let total=0
  for(let i=0;i<pins.length;i++){
    const p=pins[i],q=original[i]
    if(p.name!==q.name||p.tolerance!==q.tolerance||p.target.some((x,j)=>x!==q.target[j]))return Infinity
    if(p.delta>Math.max(q.delta,p.tolerance)+1e-6)return Infinity
    total+=p.delta/p.tolerance
  }
  return total/Math.max(1,pins.length)
}
// Measure structure at two scales. Compare local contrast independent of
// the mean. The normalized covariance penalizes reversed light and shadow.
function structure(A,B,w,h){
  let total=0
  for(const step of [Math.max(3,Math.round(w/70)),Math.max(6,Math.round(w/20))]){
    let sum=0
    for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){
      let n=0,a=0,b=0,aa=0,bb=0,ab=0
      for(let j=y;j<Math.min(y+step,h);j++)for(let i=x;i<Math.min(x+step,w);i++){
        const k=3*(j*w+i),u=A[k],v=B[k]
        n++;a+=u;b+=v;aa+=u*u;bb+=v*v;ab+=u*v
      }
      const va=Math.max(0,aa/n-(a/n)**2),vb=Math.max(0,bb/n-(b/n)**2),cov=ab/n-a*b/(n*n)
      sum+=n*(Math.abs(Math.sqrt(va)-Math.sqrt(vb))+3*Math.max(0,1-(2*cov+9)/(va+vb+9)))
    }
    total+=sum/(w*h)
  }
  return total/2
}
function improves(result,final,before){
  return result.objective<final.objective&&result.error<=final.error&&
    (before.contourError===undefined||result.contourError<=before.contourError+.005)&&
    (!before.grid||(!regressions(result.grid,before.grid).length&&result.grid.tail<=before.grid.tail*1.015+.05))&&
    (!before.details||result.details.every((r,i)=>r.error<=before.details[i].error*1.02+.05))&&
    result.structure<=before.structure*1.025+.01&&
    result.areas.every((r,i)=>r.error<=before.areas[i].error*1.03+.08)
}
function refine(code,scene,photo,build,seconds=20){
  const list=controls(code,scene),boxes=regions(code),base=advise(scene).cost
  // Score marked details on both search frames. Retain the original
  // full-frame error for comparisons between recipes with different crops.
  const zooms=/^[ \t]*\/\/ *zoom +/m.test(code)?require('./zoom.cjs').windows(code,null,photo.w,photo.h)
    .map(({name,rect})=>({name,rect:rect.map((x,i)=>x/(i%2?photo.h:photo.w))})):[]
  const metric=(w,fast)=>{
    const h=Math.round(w*photo.h/photo.w)
    if(h<8||h>1200)throw Error('Unsupported reference aspect ratio')
    const target=labs(resize(photo,w,h))
    return sc=>{
      const d=draw(prepare(sc,{shadow:fast?768:2048}),lensCam(sc.photo),w,h,{ss:fast?1:2})
      const picture={rgb:d.rgb,w,h},values=labs(picture),result=measure(target,values,w,h,boxes)
      result.structure=structure(target,values,w,h)
      result.position=position(sc,scene)
      result.range=result.areas.reduce((sum,x)=>sum+x.range,0)/result.areas.length
      result.objective=result.error+result.position*2+.48*result.structure+.5*result.range
      result.grid=tiles(target,values,w,h,Math.min(h,Math.max(2,Math.round(12*photo.h/photo.w))))
      const edges=contours(target,values,w,h,result.grid.rows)
      result.contourError=edges.mean/edges.limit
      result.objective+=.16*result.grid.tail+2*result.contourError
      if(zooms.length){
        result.details=measure(target,values,w,h,zooms).areas
        const scores=result.details.map(r=>r.error+.35*r.range)
        result.objective+=.18*scores.reduce((a,b)=>a+b,0)/scores.length+.07*Math.max(...scores)
      }
      return fast?result:{result,picture}
    }
  }
  const check=metric(560,false),quick=metric(256,true),initial=check(scene),before=initial.result
  let picture=initial.picture
  let best=quick(scene),current=code,final=before,selected=code,cost=base,tries=0,rejected=0
  const firstQuick=best,preview=best.objective,history=[],end=Date.now()+seconds*1000
  const values=list.map(k=>k.value)
  function write(){
    let s=code
    for(let i=list.length-1;i>=0;i--){
      const [a,b]=list[i].span
      if(values[i]!==list[i].value)s=s.slice(0,a)+values[i]+s.slice(b)
    }
    return s
  }
  for(let round=0;round<6&&Date.now()<end;round++){
    const start=current,checkpoint=values.slice(),last=best,steps=[]
    for(let i=0;i<list.length&&Date.now()<end;i++){
      const {lo,hi}=list[i],old=values[i]
      let pick=old
      for(const sign of [-1,1]){
        if(Date.now()>=end)break
        const x=Number((old+sign*(hi-lo)*.2*2**-round).toFixed(6))
        if(x<lo||x>hi||x===old)continue
        values[i]=x
        const candidate=write()
        tries++
        let sc
        try{sc=build(candidate)}catch{rejected++;continue}
        if(!Number.isFinite(position(sc,scene))){rejected++;continue}
        const c=advise(sc).cost
        if(!sc.photo||['pieces','triangles','draws'].some(k=>c[k]>base[k])){rejected++;continue}
        const test=quick(sc)
        if(regressions(test.grid,firstQuick.grid).length||test.details?.some((a,j)=>a.error>firstQuick.details[j].error*1.025+.08)||test.areas.some((a,j)=>a.error>firstQuick.areas[j].error*1.025+.05)){rejected++;continue}
        if(test.objective<best.objective-1e-5&&test.error<=best.error+.001){best=test;current=candidate;pick=x}
      }
      values[i]=pick
      if(pick!==old)steps.push({code:current,values:values.slice(),preview:best,knob:list[i].name})
    }
    if(start===current){history.push({round:round+1,preview:best.objective,accepted:false,reason:'no lower preview objective'});continue}
    // A late change can spoil an earlier fit. Recheck a shorter prefix
    // at full quality before discarding the whole sweep.
    let kept=false
    const attempts=[[steps.length,1],[steps.length,.5]]
    for(let n=Math.floor(steps.length/2);n>0;n=Math.floor(n/2))attempts.push([n,1])
    for(const [n,factor] of attempts){
      if((factor<1||n<steps.length)&&Date.now()>=end)break
      let step=steps[n-1],sc
      if(factor<1){
        step.values.forEach((v,i)=>{values[i]=checkpoint[i]+(v-checkpoint[i])*factor})
        const code=write()
        tries++
        try{sc=build(code)}catch{rejected++;continue}
        const c=advise(sc).cost
        if(!sc.photo||!Number.isFinite(position(sc,scene))||['pieces','triangles','draws'].some(k=>c[k]>base[k])){rejected++;continue}
        step={values:values.slice(),code,preview:quick(sc)}
      }else sc=build(step.code)
      const validation=check(sc),result=validation.result
      const accepted=improves(result,final,before)
      const worse=regressions(result.grid,before.grid).map(c=>[c.x,c.y])
      history.push({round:round+1,factor,objective:result.objective,contourError:result.contourError,controls:steps.slice(0,n).map(x=>x.knob),preview:step.preview.objective,
        error:result.error,structure:result.structure,position:result.position,tail:result.grid.tail,worse,accepted})
      if(accepted){
        selected=current=step.code;best=step.preview;step.values.forEach((x,i)=>{values[i]=x})
        picture=validation.picture;final=result;cost=advise(sc).cost;kept=true;break
      }
    }
    if(!kept){
      // A noisy preview must not move the origin of the next search.
      current=start;best=last;checkpoint.forEach((x,i)=>{values[i]=x})
    }
  }
  return {code:selected,picture,original:initial.picture,report:{before,final,preview,history,tries,rejected,base,cost}}
}
module.exports={structure,improves,position,measure,regions,controls,refine}
