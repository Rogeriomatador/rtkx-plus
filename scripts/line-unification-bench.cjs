'use strict'
// Paired local processes, exact source oracle. No simulated tokenizer.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {performance}=require('node:perf_hooks'),{spawnSync}=require('node:child_process'),{createHash}=require('node:crypto')
const scenarios=['catalog-small','catalog-large','handoff-subrange','batch-restore'],rounds=5,calls=40
function worker(repo,scenario,unit){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-lines-'))
 const load=f=>require(path.join(repo,f)),count=unit==='tokens'?load('token-counter.cjs').tokenCount:Buffer.byteLength
 const rows=Array.from({length:scenario==='catalog-small'?40:scenario==='catalog-large'?90000:4000},(_,i)=>`é${i}🚀\r\n`)
 try{
  fs.writeFileSync(path.join(root,'a.js'),rows.join(''));const ws=load('workspace.cjs').workspace(root)
  const virtual=load('virtual-context.cjs').createVirtualContext(),shared=load('shared-evidence.cjs'),range=load('range-batch.cjs')
  const base=scenario==='handoff-subrange'?shared.full(ws,['a.js:1:3500']):null
  const page=scenario==='batch-restore'?JSON.parse(range.createRangeBatch({count}).render(ws,{query:['a.js:1:3500']})):null
  function call(i){
   if(scenario.startsWith('catalog')){
    const q=['a.js'],c=virtual.open(ws,q)
    assert.equal(c.files[0][2],rows.length);return [JSON.stringify(q),JSON.stringify(c),JSON.stringify(c.files)]
   }
   if(scenario==='handoff-subrange'){
    const a=2500+i%30,b=a+80,q=[`a.js:${a}:${b}`],d=shared.recover(ws,q,base,{count}),out=shared.restore(d,base)
    assert.equal(out.files[0][2][0][2],rows.slice(a-1,b).join(''))
    // Local retained base supplied to API, not sent on wire. Count query and reply only.
    return [JSON.stringify(q),JSON.stringify(d),JSON.stringify(out.files)]
   }
   const out=range.restoreRangeBatch(page);assert.equal(out.files[0][2][0][2],rows.slice(0,3500).join(''))
   return ['',JSON.stringify(page),JSON.stringify(out.files)]
  }
  for(let i=0;i<5;i++)call(i)
  global.gc?.();let elapsedMs=0,cpuMs=0,requestUnits=0,responseUnits=0;const transcript=createHash('sha256')
  for(let i=0;i<calls;i++){
   const start=performance.now(),cpu=process.cpuUsage(),[req,res,canonical]=call(i),d=process.cpuUsage(cpu)
   elapsedMs+=performance.now()-start;cpuMs+=(d.user+d.system)/1000
   requestUnits+=count(req);responseUnits+=count(res);transcript.update(canonical).update('\0')
  }
  return {elapsedMs,cpuMs,requestUnits,responseUnits,peakRssKiB:process.resourceUsage().maxRSS,canonical:transcript.digest('hex')}
 }finally{fs.rmSync(root,{recursive:true,force:true})}
}
if(process.argv[2]==='--worker')console.log(JSON.stringify(worker(...process.argv.slice(3))))
else{
 const i=process.argv.indexOf('--baseline');if(i<0||!process.argv[i+1])throw Error('Use --baseline PATH [--tokens]')
 const baseline=path.resolve(process.argv[i+1]),current=path.resolve(__dirname,'..'),unit=process.argv.includes('--tokens')?'tokens':'bytes',observations=[]
 const run=(repo,s)=>{const p=spawnSync(process.execPath,['--expose-gc',__filename,'--worker',repo,s,unit],{encoding:'utf8',timeout:60000});if(p.status!==0)throw Error(p.stderr||String(p.error));return JSON.parse(p.stdout)}
 for(const scenario of scenarios)for(let round=0;round<rounds;round++){
  const pair={};for(const mode of round%2?['current','baseline']:['baseline','current'])pair[mode]=run(mode==='current'?current:baseline,scenario)
  assert.equal(pair.baseline.canonical,pair.current.canonical);assert.equal(pair.baseline.requestUnits,pair.current.requestUnits)
  // Random catalog IDs and temp-root scope hashes have equal byte lengths but
  // can tokenize differently; never demand equal token counts for those IDs.
  if(unit==='bytes')assert.equal(pair.baseline.responseUnits,pair.current.responseUnits)
  observations.push({scenario,round,...pair})
 }
 const median=xs=>xs.sort((a,b)=>a-b)[Math.floor(xs.length/2)]
 const summary=scenarios.map(s=>({scenario:s,...Object.fromEntries(['baseline','current'].map(m=>[m,Object.fromEntries(['elapsedMs','cpuMs','peakRssKiB','requestUnits','responseUnits'].map(k=>[k,median(observations.filter(o=>o.scenario===s).map(o=>o[m][k]))]))]))}))
 console.log(JSON.stringify({node:process.version,platform:process.platform,unit,rounds,calls,measuredCalls:scenarios.length*rounds*calls*2,scope:'Local handler/decoder + assertions and serialization, 5 excluded warmups. Peak RSS includes fixtures. No model/network. Handoff base already local; batch-restore measures decoding only. Canonical output equality asserted. Not a task token benchmark.',summary,observations},null,2))
}
