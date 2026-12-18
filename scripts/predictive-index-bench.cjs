'use strict'
// Synthetic exact reads. Same requests and response bytes in every mode. Measures
// local cost including training, preparation, hashing, recovery and serialization.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {performance}=require('node:perf_hooks'),{createHash}=require('node:crypto'),{workspace}=require('../workspace.cjs')
const {createRangeBatch,restoreRangeBatch}=require('../range-batch.cjs'),{createPredictiveIndex}=require('../predictive-index.cjs')
const count=Buffer.byteLength,scenarios=['small-repeat','large-repeat','large-alternate','unpredictable','source-edits','separate-files','mixed-overlap','warm-delta']
const modes=['off','reactive','adaptive'],rounds=5,n=32,observations=[]
function run(root,scenario,mode){
  const size=scenario==='small-repeat'?50:12000
  const rows=Array.from({length:size},(_,i)=>`const rule_${i} = "validação de contrato 🚀 ${i}";\r\n`)
  const text=rows.join('');for(const f of ['a.txt','b.txt'])fs.writeFileSync(path.join(root,f),text)
  const ws=workspace(root),predictor=mode==='off'?undefined:createPredictiveIndex({mode}),digest=createHash('sha256')
  let id=0,base,seed=4321;const server=createRangeBatch({count,predictor,receiptFactory:()=> (++id).toString(16).padStart(32,'0')})
  const result={mode,scenario,cold:{ms:0,cpuMs:0,requestBytes:0,responseBytes:0,sourceBytes:0,calls:0},warm:{ms:0,cpuMs:0,requestBytes:0,responseBytes:0,sourceBytes:0,calls:0}}
  for(let i=0;i<n;i++){
    if(scenario==='source-edits'&&i%4===0){rows[0]=`changed-${i}\r\n`;fs.writeFileSync(path.join(root,'a.txt'),rows.join(''))}
    const f=scenario==='separate-files'&&i%2?'b.txt':'a.txt'
    const start=scenario==='large-alternate'?i%2?200:30:scenario==='unpredictable'?(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%(size-20)+1:1
    const end=start+19,query=[`${f}:${start}:${end}`,...(scenario==='mixed-overlap'&&i%2?['b.txt:30:49']:[])],args={op:'capture',view:'range-batch',query,...(scenario==='warm-delta'?{since:base?.receipt??'new'}:{})}
    const phase=i===0?result.cold:result.warm,req=JSON.stringify({name:'rtkx',arguments:args}),cpu=process.cpuUsage(),t=performance.now()
    const reply=server.render(ws,args,()=>count(req)-count(JSON.stringify({name:'rtkx',arguments:{op:'capture',view:'range-batch',query}})),{observeSource:(raw,b)=>phase.sourceBytes+=b})
    const page=JSON.parse(reply);base=restoreRangeBatch(page,page.base?base:undefined)
    phase.ms+=performance.now()-t;const d=process.cpuUsage(cpu);phase.cpuMs+=(d.user+d.system)/1000
    const expected=(f==='a.txt'?rows:text.match(/[^\n]*\n|[^\n]+$/g)).slice(start-1,end).join('')
    assert.equal(base.files[0][2][0][2],expected)
    if(query.length===2)assert.equal(base.files[1][2][0][2],text.match(/[^\n]*\n|[^\n]+$/g).slice(29,49).join(''))
    phase.requestBytes+=count(req);phase.responseBytes+=count(reply);phase.calls++;digest.update(req).update('\0').update(reply).update('\0')
  }
  result.transcript=digest.digest('hex');result.stats=predictor?.stats()??null;return result
}
const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-predict-bench-'))
try{
  for(const scenario of scenarios){
    for(const mode of modes)run(root,scenario,mode) // warm-up excluded
    for(let i=0;i<rounds;i++){
      const compared=modes.map((_,j)=>modes[(j+i)%modes.length]).map(mode=>run(root,scenario,mode))
      assert.equal(new Set(compared.map(r=>r.transcript)).size,1)
      for(const phase of ['cold','warm'])assert.equal(new Set(compared.map(r=>r[phase].sourceBytes)).size,1)
      observations.push(...compared.map(r=>({...r,round:i})))
    }
  }
}finally{fs.rmSync(root,{recursive:true,force:true})}
console.log(JSON.stringify({unit:'utf8-bytes, not tokens',node:process.version,scope:'Local handler, no SDK/network/model; CPU and elapsed cover render and restoration, not fixture writes or oracle; byte count used for delta selection. Cold=first request, warm=remaining requests. Identical transcripts and exact content asserted; no new prompt or tool schema.',rounds,requestsPerRound:n,observations},null,2))
