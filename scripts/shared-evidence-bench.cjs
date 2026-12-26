'use strict'
// Reproducible local packet traffic, NOT model billing. Count the request and
// response; when receiver lacks the base include transferring it from producer.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {workspace}=require('../workspace.cjs'),{full,recover,restore}=require('../shared-evidence.cjs')
const {createRangeBatch,restoreRangeBatch}=require('../range-batch.cjs')
const tokens=process.argv.includes('--tokens'),count=tokens?require('../token-counter.cjs').tokenCount:Buffer.byteLength
const enc=o=>count(JSON.stringify(o))
const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-share-bench-'))
try{
 const ws=workspace(root),rows=Array.from({length:180},(_,i)=>`// ${i} parâmetros de teste e condições ${'contexto '.repeat(10)}\r\n`).join('')
 const put=(f,s)=>fs.writeFileSync(path.join(root,f),s)
 put('a.js',rows);put('b.js',rows.replaceAll('parâmetros','configurações'));put('s.js','a\n')
 const scenarios=[['small',['s.js:1'],['s.js:1']],['same-large',['a.js:1:100'],['a.js:1:100']],['subset',['a.js:1:100'],['a.js:25:65']],['mixed',['a.js:1:100'],['a.js:25:65','b.js:1:40']],['uncovered',['a.js:1:20'],['a.js:15:40']],['disjoint',['a.js:1:20'],['b.js:1:40']],['changed',['a.js:1:100'],['a.js:25:65']],['reordered',['a.js:1:100','b.js:1:100'],['b.js:30:50','a.js:1:20']]]
 const results=[]
 for(const [name,initial,query] of scenarios){
  put('a.js',rows);const prior=full(ws,initial)
  if(name==='changed')put('a.js',rows.replace('179 parâmetros','179 altered'))
  const current=full(ws,query),batch=createRangeBatch({count}),direct=JSON.parse(batch.render(ws,{query}))
  assert.deepEqual(restoreRangeBatch(direct).files,current.files)
  const request={op:'recover',query},reuseRequest={...request,prior:'local-packet.json'},overhead=enc(reuseRequest)-enc(request)
  const delta=recover(ws,query,prior,{count,overhead:Math.max(0,overhead)})
  assert.deepEqual(restore(delta,prior),current)
  const freshCost=enc(request)+enc(current),reuseCost=enc(reuseRequest)+enc(delta)
  results.push({scenario:name,rangeBatchFresh:enc({op:'capture',view:'range-batch',query})+enc(direct),fresh:freshCost,retained:reuseCost,transferBase:reuseCost+enc(prior),baseSize:enc(prior),usedDelta:Object.hasOwn(delta,'base'),lost:enc(request)+enc(recover(ws,query)),verified:true})
 }
 console.log(JSON.stringify({unit:tokens?'o200k_base tokens':'UTF-8 bytes',scope:'local machine packet traffic, one query; base transfer counted separately; no model instructions, filesystem IO, transport framing, model context or prior producer acquisition charged',results},null,2))
}finally{fs.rmSync(root,{recursive:true,force:true})}
