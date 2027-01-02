'use strict'
// Provenance for a local reconstruction. No paths, images, or text of the recipe
// are copied into this small record. Hashes bind the decoded RGB and exported bytes.
const {createHash}=require('node:crypto')
const sha=b=>createHash('sha256').update(b).digest('hex')
const round=n=>Math.round(n*1e6)/1e6
function image(p){return {width:p.w,height:p.h,rgbSha256:sha(p.rgb)}}
function compareRGB(a,b){
  if(a.w!==b.w||a.h!==b.h)return {comparable:false}
  let sum=0,different=0,max=0
  for(let i=0;i<a.rgb.length;i++){const d=Math.abs(a.rgb[i]-b.rgb[i]);sum+=d;if(d)different++;if(d>max)max=d}
  return {comparable:true,meanAbsoluteChannelError:round(sum/a.rgb.length),differentChannels:different,maxChannelError:max}
}
function record(j,reference,files,metrics){
  return {schema:'rtkx-make-record-v1',action:j.action,version:j.version,recipeSha256:sha(j.code),
    options:{phone:!!j.phone,big:!!j.big,viewer:!!j.viewer},reference:image(reference),
    scope:'reference camera only; no geometric fidelity, hidden surface or Roblox runtime claim',
    metrics,artifacts:files.map(f=>{const b=Buffer.from(f.data,'base64');return {name:f.name,bytes:b.length,sha256:sha(b)}})}
}
function gridMetrics(data){const c=data.cells;return {columns:data.columns,rows:data.rows,groups:data.groups.length,
  cells:c.length,reliableCells:c.filter(x=>x.match.reliable).length,meanCellError:c.length?round(c.reduce((n,x)=>n+x.error,0)/c.length):null,
  worstCellError:c.length?round(Math.max(...c.map(x=>x.error))):null,meanContourPixels:data.contours?.mean??null}}
module.exports={record,gridMetrics,compareRGB}
