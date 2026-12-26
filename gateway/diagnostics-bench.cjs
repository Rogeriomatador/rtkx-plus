'use strict'
// Compare identical logical calls and replies, not model performance or savings.
const assert=require('node:assert/strict'),{performance}=require('node:perf_hooks'),{createHash}=require('node:crypto')
const {createDiagnostics}=require('./diagnostics.cjs'),{gatewayReply,toolsFor,instructionsFor}=require('./host.cjs')
const tokenMode=process.argv.includes('--tokens'),count=tokenMode?require('../token-counter.cjs').tokenCount:undefined
if(count)count('')
const n=300,rounds=7,median=xs=>[...xs].sort((a,b)=>a-b)[Math.floor(xs.length/2)]
async function run(scenario,mode){
  const d=mode==='off'?undefined:createDiagnostics({count});if(mode==='detail')d.start(0)
  let i=0
  const payload='linha de código com dados fictícios 🚀\n'.repeat(scenario==='large'?200:2)
  const s={menu:()=>({options:[{description:payload}]}),inspect:()=>({description:payload,revision:scenario==='changing'?i:0}),run:()=>({state:'outcome-unknown',note:'Synthetic failure'})}
  const digest=createHash('sha256');let bytes=0,tokens=0
  const cpu=process.cpuUsage(),at=performance.now()
  for(i=0;i<n;i++){
    const name=i%10===0?'gateway_run':i%2===0?'gateway_menu':'gateway_inspect'
    const args=name==='gateway_run'?{id:'synthetic'}:name==='gateway_menu'?{}:{option:'example'+(scenario==='unique'?i:i%4)}
    const reply=await gatewayReply(s,name,args,d)
    // Hash and measure both sides for all modes, including the reference.
    const req=JSON.stringify({name,arguments:args}),res=JSON.stringify(reply)
    digest.update(req).update('\0').update(res).update('\0');bytes+=Buffer.byteLength(req)+Buffer.byteLength(res)
    if(count)tokens+=count(req)+count(res)
  }
  const elapsed=performance.now()-at,c=process.cpuUsage(cpu),report=d?.snapshot(),detail=report?.detail
  if(report){assert.equal(Object.values(report.metrics).reduce((s,r)=>s+r.calls,0),n);assert.equal(Object.values(report.metrics).reduce((s,r)=>s+r.requestBytes+r.responseBytes,0),bytes)}
  if(count&&report)assert.equal(Object.values(report.metrics).reduce((s,r)=>s+r.requestTokens+r.responseTokens,0),tokens)
  d?.close()
  return {scenario,mode,bytes,...(count?{tokens}:{}),hash:digest.digest('hex'),elapsedMs:elapsed,cpuMs:(c.user+c.system)/1000,...(detail?.active?{detail}:{})}
}
async function main(){
  const rows=[]
  for(const scenario of ['small','large','changing','unique']){
    // Rotate order to reduce simple warm-up bias. Discard warm-up observations.
    const modes=['off','metrics','detail'];for(const mode of modes)await run(scenario,mode)
    const samples=[]
    for(let r=0;r<rounds;r++)for(let j=0;j<3;j++)samples.push(await run(scenario,modes[(r+j)%3]))
    assert.equal(new Set(samples.map(x=>x.hash)).size,1);assert.equal(new Set(samples.map(x=>x.bytes)).size,1)
    for(const mode of modes){const group=samples.filter(x=>x.mode===mode);rows.push({scenario,mode,calls:n,bytes:group[0].bytes,...(count?{tokens:group[0].tokens}:{}),medianMs:median(group.map(x=>x.elapsedMs)),medianCpuMs:median(group.map(x=>x.cpuMs)),samples:group.map(({elapsedMs,cpuMs})=>({elapsedMs,cpuMs})),...(group[0].detail?{detail:group[0].detail}:{})})}
  }
  const s={};console.log(JSON.stringify({source:'synthetic-in-process',node:process.version,platform:process.platform,rounds,unit:count?'bytes and logical o200k_base tokens':'UTF-8 bytes only',catalogBytes:Buffer.byteLength(JSON.stringify(toolsFor(s))),instructionBytes:Buffer.byteLength(instructionsFor(s)),scope:'Mock session, gatewayReply real, identical serialized request/reply hashes checked. Timing includes common hashing and byte accounting; optional token mode counts on both sides of comparison. Excludes network, SDK, real model, approval UI and upstream tools. No savings claimed.',rows},null,2))
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
