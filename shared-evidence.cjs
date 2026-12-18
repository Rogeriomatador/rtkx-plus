'use strict'
// Local, explicit handoff between machine clients. No background process, DB,
// automatic sharing, or inherited approvals. Never infer that a model retained
// the packet just because its client has a copy.
const {createHash}=require('node:crypto')
const {collect,restoreRangeBatch}=require('./range-batch.cjs')
const {inspect}=require('./context-firewall.cjs')
const hash=s=>createHash('sha256').update(s).digest('hex')
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
const CAP=65536
const scope=ws=>hash(JSON.stringify(['local-evidence-v1',ws.root]))
const exactKeys=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k))
const {slicePhysicalLines}=require('./physical-lines.cjs')
const size=o=>Buffer.byteLength(JSON.stringify(o))
function bounded(o){if(size(o)>CAP)throw Error('Handoff exceeds 64 KiB; split the explicit query');return o}
function safe(o){if(inspect(o).reason)throw Error('Handoff withheld by Context Firewall; inspect locally');return o}
function verifyFull(p){
  if(!exactKeys(p,['version','scope','revision','files'])||p.version!==1||!hex(p.scope)||!hex(p.revision))throw Error('Invalid full handoff')
  bounded(p)
  // The existing decoder checks exact physical lines, range bounds, and revision.
  restoreRangeBatch({version:1,revision:p.revision,files:p.files})
  safe(p);return p
}
function full(ws,query){
  // Only the explicit new query determines filesystem reads; a packet is data.
  const c=collect(ws,query,()=>{},false)
  return verifyFull({version:1,scope:scope(ws),revision:c.revision,files:c.files})
}
function piece(previous,file,digest,a,b){
  const fi=previous.files.findIndex(row=>row[0]===file&&row[1]===digest)
  if(fi<0)return null
  const ri=previous.files[fi][2].findIndex(([start,end])=>start<=a&&end>=b)
  if(ri<0)return null
  const [start,,text]=previous.files[fi][2][ri]
  return {ref:[fi,ri],text:slicePhysicalLines(text,a-start+1,b-start+1)}
}
function recover(ws,query,previous,{count=sizeText,overhead=0}={}){
  const current=full(ws,query)
  if(previous===undefined)return current
  if(!Number.isSafeInteger(overhead)||overhead<0)throw Error('Invalid handoff overhead')
  let old
  try{old=verifyFull(previous)}catch{return current}
  if(old.scope!==current.scope)return current
  let reused=0
  const files=current.files.map(([file,digest,ranges])=>[file,digest,ranges.map(([a,b,text])=>{
    const candidate=piece(old,file,digest,a,b)
    if(candidate&&candidate.text===text){reused++;return [a,b,{ref:candidate.ref}]}
    return [a,b,text]
  })])
  if(!reused)return current
  const delta={version:1,scope:current.scope,revision:current.revision,base:old.revision,files}
  const cost=o=>{const n=count(JSON.stringify(o));if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid handoff cost');return n}
  return size(delta)<=CAP&&cost(delta)+overhead<cost(current)?delta:current
}
function sizeText(s){return Buffer.byteLength(s)}
function restore(packet,previous){
  if(!packet||typeof packet!=='object')throw Error('Invalid handoff')
  if(!Object.hasOwn(packet,'base'))return verifyFull(packet)
  if(!exactKeys(packet,['version','scope','revision','base','files'])||packet.version!==1||!hex(packet.scope)||!hex(packet.revision)||!hex(packet.base))throw Error('Invalid delta handoff')
  bounded(packet)
  const old=verifyFull(previous)
  if(old.scope!==packet.scope||old.revision!==packet.base)throw Error('Missing matching full handoff; recover without prior')
  if(!Array.isArray(packet.files)||packet.files.length>8)throw Error('Invalid delta files')
  const files=packet.files.map(row=>{
    if(!Array.isArray(row)||row.length!==3||!Array.isArray(row[2])||row[2].length>64)throw Error('Invalid delta row')
    const [file,digest,ranges]=row
    return [file,digest,ranges.map(r=>{
      if(!Array.isArray(r)||r.length!==3)throw Error('Invalid delta range')
      const [a,b,v]=r
      if(typeof v==='string')return r
      if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||b<a||!exactKeys(v,['ref'])||!Array.isArray(v.ref)||v.ref.length!==2||!v.ref.every(Number.isInteger))throw Error('Invalid delta reference')
      const [fi,ri]=v.ref,source=old.files[fi],range=source?.[2]?.[ri]
      if(!range||source[0]!==file||source[1]!==digest||a<range[0]||b>range[1])throw Error('Invalid delta reference')
      return [a,b,slicePhysicalLines(range[2],a-range[0]+1,b-range[0]+1)]
    })]
  })
  // Local reconstruction only; this is not proof of current source truth.
  return verifyFull({version:1,scope:packet.scope,revision:packet.revision,files})
}
module.exports={full,recover,restore}
