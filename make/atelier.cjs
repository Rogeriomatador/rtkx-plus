'use strict'
const fs=require('node:fs'),path=require('node:path')
function viewer(model,glb,title){
  const {w,h}=model.report,{pos,dir}=model.cam
  // Sample the visible charts, not the hidden sides of large solids.
  const samples=[]
  for(const p of model.parts){
    if(!p.map)continue
    for(let i=0;i<p.pos.length;i+=3*Math.max(1,Math.floor(p.pos.length/1536))){
      const d=dir.reduce((sum,x,j)=>sum+x*(p.pos[i+j]-pos[j]),0)
      if(d>.05)samples.push(d)
    }
  }
  samples.sort((a,b)=>a-b)
  const q=f=>samples[Math.floor(f*samples.length)]||1
  const settings={w,h,title,focus:q(.5),depths:[0,q(.12),q(.5),q(.94)]}
  const html=fs.readFileSync(path.join(__dirname,'atelier.html'),'utf8')
  return Buffer.from(html.replace('MODEL_BASE64',glb.toString('base64'))
    .replace('SETTINGS_JSON',()=>JSON.stringify(settings).replaceAll('<','\\u003c')))
}
module.exports={viewer}
