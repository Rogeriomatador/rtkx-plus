'use strict'
// Paired processes, identical synthetic sources. Measures successful read overhead,
// not races, token savings, network or complete agent tasks.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {performance}=require('node:perf_hooks'),{spawnSync}=require('node:child_process'),{createHash}=require('node:crypto')
function worker(repo,size){
 const {workspace}=require(path.join(repo,'workspace.cjs')),{readText}=require(path.join(repo,'source-reader.cjs'))
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-read-')),text='ação 🚀\r\n'.repeat(size),bytes=Buffer.byteLength(text),digest=createHash('sha256').update(text).digest('hex');fs.writeFileSync(path.join(root,'a'),text)
 try{const ws=workspace(root),read=()=>assert.deepEqual(readText(ws,'a',4194304),{text,bytes,digest});for(let i=0;i<5;i++)read();const t=performance.now();for(let i=0;i<100;i++)read();return {ms:performance.now()-t,peakRssKiB:process.resourceUsage().maxRSS,bytes,digest}}finally{fs.rmSync(root,{recursive:true,force:true})}
}
if(process.argv[2]==='--worker')console.log(JSON.stringify(worker(process.argv[3],Number(process.argv[4]))))
else{
 const baseline=process.argv[2];if(!baseline||process.argv.length!==3)throw Error('Usage: node scripts/read-stability-bench.cjs BASELINE_DIRECTORY')
 const current=path.resolve(__dirname,'..'),rows=[]
 for(const size of [20,90000])for(let i=0;i<5;i++){
  const pair={size,round:i};for(const mode of i%2?['current','baseline']:['baseline','current']){
   const p=spawnSync(process.execPath,[__filename,'--worker',path.resolve(mode==='baseline'?baseline:current),String(size)],{encoding:'utf8',timeout:60000});if(p.status!==0)throw Error(p.stderr||String(p.error));pair[mode]=JSON.parse(p.stdout)
  }assert.equal(pair.baseline.digest,pair.current.digest);assert.equal(pair.baseline.bytes,pair.current.bytes);rows.push(pair)
 }
 const median=xs=>xs.sort((a,b)=>a-b)[Math.floor(xs.length/2)]
 const summary=[20,90000].map(size=>({size, ...Object.fromEntries(['baseline','current'].map(m=>[m,{ms:median(rows.filter(r=>r.size===size).map(r=>r[m].ms)),peakRssKiB:median(rows.filter(r=>r.size===size).map(r=>r[m].peakRssKiB))}]))}))
 console.log(JSON.stringify({node:process.version,platform:process.platform,operations:2000,summary,rows},null,2))
}
