'use strict'
// Diagnostic only. Runs the same local benchmark scripts in byte mode and tests
// the structural contracts. Never substitutes for token-mode release evidence.
const {spawnSync}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict')
const {plan}=require('./validation-matrix.cjs'),{validate}=require('./benchmark-evidence.cjs')
const root=path.resolve(__dirname,'..'),results=[]
const tokenOnly=new Set(['counter','core','skill-mcp','pack-mcp'])
const bytesDefault=new Set(['dependency','symbol','router','firewall','shared-evidence','virtual'])
for(const job of plan({},false).filter(j=>j.id.startsWith('tokens-'))){
 const id=job.id.slice(7)
 if(tokenOnly.has(id)){results.push({id,status:'blocked',reason:'real tokenizer or SDK required'});continue}
 const args=(job.args??[]).filter(x=>!['--tokens','--local-tokens'].includes(x))
 if(!bytesDefault.has(id))args.push('--local-bytes')
 try{
  const child=spawnSync(process.execPath,[job.file,...args],{cwd:root,encoding:'utf8',timeout:120000,maxBuffer:32*1024*1024})
  if(child.error||child.status!==0)throw Error('Benchmark failed: '+(child.error?.message??child.stderr.slice(0,300)))
  const d=JSON.parse(child.stdout);validate(id,d,{bytes:true})
  assert.throws(()=>validate(id,d),'Byte report must never pass the release contract')
  let rejected=0
  for(const mutation of [x=>{x.unit='o200k_base';x.mode='offline-direct-o200k_base'},x=>{for(const k in x)if(Array.isArray(x[k]))x[k]=[{}]},x=>{for(const k in x)if(Array.isArray(x[k]))x[k].pop()}]){
   const copy=structuredClone(d);mutation(copy);assert.throws(()=>validate(id,copy,{bytes:true}));rejected++
  }
  results.push({id,status:'passed',unit:'bytes',mutationsRejected:rejected,releaseReject:true})
 }catch(e){results.push({id,status:'failed',reason:e.message})}
}
console.log(JSON.stringify({unit:'bytes, not tokens',scope:'fresh local benchmark execution and contract mutation checks; no model or release approval',results},null,2))
if(results.some(r=>r.status==='failed'))process.exitCode=1
