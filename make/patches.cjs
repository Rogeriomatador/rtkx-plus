'use strict'
// Block completion in distance order. A donor and its overlap must both
// come from measured pixels, never from an earlier estimate.
function complete({w,h,rgb},mask,queue,known){
  const step=10,pad=2,width=step+2*pad,cols=Math.ceil(w/step)
  const row=new Uint16Array(w+1),ok=new Uint8Array(w*h),donors=[]
  for(let y=0;y<h;y++){
    let prev=0
    for(let x=0;x<w;x++){
      const up=row[x+1]
      const n=row[x+1]=mask[y*w+x]===1?Math.min(row[x],prev,up)+1:0
      prev=up
      if(n>=width){
        const d=(y-width+pad+1)*w+x-width+pad+1
        ok[d]=1
        if(!(x%3||y%3))donors.push(d)
      }
    }
  }
  if(!donors.length)return 0
  const offsets=new Int32Array(cols*Math.ceil(h/step)).fill(-1)
  let seed=71,count=0
  for(let k=known;k<queue.length;k++){
    const i=queue[k],x=Math.floor(i%w/step)*step,y=Math.floor(i/w/step)*step
    const id=y/step*cols+x/step
    if(offsets[id]>=0)continue
    const samples=[]
    for(let b=-pad;b<step+pad;b++)for(let a=-pad;a<step+pad;a++){
      if(x+a<0||x+a>=w||y+b<0||y+b>=h||(a+b)%2)continue
      const t=(y+b)*w+x+a
      if(mask[t]!==2)samples.push(b*w+a)
    }
    const origin=y*w+x
    let best=Infinity,win=0
    function tryBlock(d){
      if(!ok[d])return
      let error=.003*((d%w-x)**2+(Math.floor(d/w)-y)**2)
      for(let j=0;j<samples.length;j++){
        const a=3*(origin+samples[j]),b=3*(d+samples[j])
        error+=((rgb[a]-rgb[b])**2+2*(rgb[a+1]-rgb[b+1])**2+(rgb[a+2]-rgb[b+2])**2)/4
        if(error>=best)return
      }
      if(error<best){best=error;win=d}
    }
    for(const [j,delta] of [[id-1,step],[id+1,-step],[id-cols,w*step],[id+cols,-w*step]]){
      if(offsets[j]>=0)tryBlock(offsets[j]+delta)
    }
    for(let j=0;j<20;j++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      tryBlock(donors[seed%donors.length])
    }
    for(let r=16;r>=1;r>>=1){
      const base=win
      for(const d of [-r,r,-r*w,r*w])tryBlock(base+d)
    }
    offsets[id]=win
    for(let b=0;b<step&&y+b<h;b++)for(let a=0;a<step&&x+a<w;a++){
      const p=origin+b*w+a
      if(mask[p]!==2)continue
      mask[p]=3;count++
      for(let c=0;c<3;c++)rgb[p*3+c]=rgb[(win+b*w+a)*3+c]
    }
  }
  return count
}
module.exports={complete}
