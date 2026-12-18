'use strict'
// Compare two real checkouts in isolated processes. No SDK or remote model.
// Use --tokens only with actual o200k_base dependency installed in both trees.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {performance}=require('node:perf_hooks'),{spawnSync}=require('node:child_process'),{createHash}=require('node:crypto')
const scenarios=['small','large-sparse','large-tail','wide-warm','wide-changed','multi-warm','predictive']
const rounds=5,n=24
function worker(repo,scenario,unit){
  const {workspace}=require(path.join(repo,'workspace.cjs')),{createRangeBatch,restoreRangeBatch,plan}=require(path.join(repo,'range-batch.cjs'))
  const count=unit==='tokens'?require(path.join(repo,'token-counter.cjs')).tokenCount:Buffer.byteLength
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-runtime-'))
  const size=scenario==='small'?40:scenario==='large-sparse'||scenario==='large-tail'?90000:12000
  const rows=Array.from({length:size},(_,i)=>`const x${i} = "é🚀";\r\n`)
  const write=(file)=>fs.writeFileSync(path.join(root,file),rows.join(''))
  try{
    write('a.js');if(scenario==='multi-warm')write('b.js')
    const ws=workspace(root),warm=['wide-warm','wide-changed','multi-warm'].includes(scenario)
    const make=()=>{let id=0;return createRangeBatch({count,receiptFactory:()=> (++id).toString(16).padStart(32,'0'),...(scenario==='predictive'?{predictor:require(path.join(repo,'predictive-index.cjs')).createPredictiveIndex({mode:'reactive'})}:{})})}
    let server=make(),base
    const makeQuery=i=>scenario==='large-tail'?[`a.js:${size-100}:${size-80}`]:scenario==='large-sparse'?[`a.js:${i*39+1}:${i*39+20}`]:scenario==='multi-warm'?['a.js:1:500','b.js:100:600']:warm?['a.js:1:1200']:['a.js:1:20']
    function call(i,metrics){
      if(scenario==='wide-changed'&&i%4===0){rows[2]=`// changed ${i}\n`;write('a.js')}
      const query=makeQuery(i),args={query,...(warm?{since:base?.receipt??'new'}:{})},request=JSON.stringify({name:'rtkx',arguments:{op:'capture',view:'range-batch',...args}})
      const ordinary=JSON.stringify({name:'rtkx',arguments:{op:'capture',view:'range-batch',query}})
      const t=performance.now(),cpu=process.cpuUsage()
      const reply=server.render(ws,args,()=>count(request)-count(ordinary)),page=JSON.parse(reply)
      base=restoreRangeBatch(page,page.base?base:undefined)
      const elapsed=performance.now()-t,d=process.cpuUsage(cpu)
      for(const [file,rs] of plan(query)){
        const actual=base.files.find(f=>f[0]===file)
        for(const [j,[a,b]] of rs.entries())assert.deepEqual(actual[2][j],[a,b,rows.slice(a-1,b).join('')])
      }
      if(metrics){metrics.elapsedMs+=elapsed;metrics.cpuMs+=(d.user+d.system)/1000;metrics.requestUnits+=count(request);metrics.responseUnits+=count(reply);metrics.transcript.update(request).update('\0').update(reply).update('\0')}
    }
    for(let i=0;i<5;i++)call(i)
    server=make();base=undefined;global.gc?.()
    const before=process.memoryUsage(),metrics={elapsedMs:0,cpuMs:0,requestUnits:0,responseUnits:0,transcript:createHash('sha256')}
    for(let i=0;i<n;i++)call(i,metrics)
    global.gc?.();const after=process.memoryUsage()
    return {...metrics,transcript:metrics.transcript.digest('hex'),heapBefore:before.heapUsed,heapAfter:after.heapUsed,peakRssKiB:process.resourceUsage().maxRSS,stats:server.stats()}
  }finally{fs.rmSync(root,{recursive:true,force:true})}
}
if(process.argv[2]==='--worker')console.log(JSON.stringify(worker(...process.argv.slice(3))))
else{
  const idx=process.argv.indexOf('--baseline');if(idx<0||!process.argv[idx+1])throw Error('Usage: node scripts/runtime-perf-bench.cjs --baseline /path/to/stage19 [--tokens]')
  const baseline=path.resolve(process.argv[idx+1]),current=path.resolve(__dirname,'..'),unit=process.argv.includes('--tokens')?'tokens':'bytes',observations=[]
  const median=xs=>[...xs].sort((a,b)=>a-b)[Math.floor(xs.length/2)]
  const exec=(repo,scenario)=>{const x=spawnSync(process.execPath,['--expose-gc',__filename,'--worker',repo,scenario,unit],{encoding:'utf8',timeout:60000});if(x.status!==0)throw Error(x.stderr||String(x.error));return JSON.parse(x.stdout)}
  for(const scenario of scenarios){
    for(let round=0;round<rounds;round++){
      const order=round%2?['current','baseline']:['baseline','current'],pair={}
      for(const mode of order)pair[mode]=exec(mode==='baseline'?baseline:current,scenario)
      assert.equal(pair.current.transcript,pair.baseline.transcript);assert.equal(pair.current.requestUnits,pair.baseline.requestUnits);assert.equal(pair.current.responseUnits,pair.baseline.responseUnits)
      observations.push({scenario,round,...pair})
    }
  }
  // Startup includes process creation and CLI load, not an MCP handshake.
  const startup=[]
  for(let i=0;i<9;i++)for(const mode of i%2?['current','baseline']:['baseline','current']){
    const t=performance.now(),r=spawnSync(process.execPath,[path.join(mode==='baseline'?baseline:current,'rtkx.cjs'),'--version'],{encoding:'utf8',timeout:10000});assert.equal(r.status,0);startup.push({mode,ms:performance.now()-t,version:r.stdout.trim()})
  }
  const summary=scenarios.map(s=>({scenario:s,...Object.fromEntries(['baseline','current'].map(m=>[m,Object.fromEntries(['elapsedMs','cpuMs','heapBefore','heapAfter','peakRssKiB','requestUnits','responseUnits'].map(k=>[k,median(observations.filter(x=>x.scenario===s).map(x=>x[m][k]))]))]))}))
  console.log(JSON.stringify({unit:unit==='tokens'?'o200k_base (logical request/response only)':'UTF-8 bytes, not tokens',node:process.version,platform:process.platform,rounds,callsPerRound:n,measuredCalls:scenarios.length*rounds*n*2,scope:'Fresh child per scenario/round/mode; 5 excluded warmups; handler+decoder time, not fixture writes or oracle; maxRSS includes entire process and fixtures; heap after forced GC includes fixtures and session; startup separate; no model or network. Wire transcripts and exact content asserted.',summary,startupMedian:Object.fromEntries(['baseline','current'].map(m=>[m,median(startup.filter(x=>x.mode===m).map(x=>x.ms))])),startup,observations},null,2))
}
