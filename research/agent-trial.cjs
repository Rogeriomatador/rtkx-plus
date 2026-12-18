'use strict'
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process')
const {measure}=require('./session-cost.cjs')
const {plan}=require('../evidence-budget.cjs')
const {tokenCount}=require('../token-counter.cjs')
function fixture(task,mode){
 const log=task!=='limits'
 const rows=Array.from({length:18},(_,i)=>{
  const id='S'+(100+i),k=log?(i===7||i===14?1:i===3?2:0):i
  const text=log?JSON.stringify({region:'br',phase:'commit',attempt:2,code:['OK','E71','E71'][k],rolledBack:k===1,previous:{attempt:1,code:'E71'},audit:'Previous attempts are trace history only. Final commit controls rollback and billing.'}):
   JSON.stringify({unit:i+20,previous:'warn',version:i,limit:19+(i%4),load:i+5})
  return {id,text}
 })
 const q=log?'Return IDs with final code E71 AND rolledBack true. Ignore previous attempts.':'Return IDs with load strictly greater than limit. Equality does not qualify.'
 const wire=mode==='direct'?JSON.stringify(rows):plan(rows,{budget:10000,allowReferences:mode==='refs'}).wire
 const prompt='Answer from supplied data only. No tools. Return just a JSON array of matching IDs in input order. '+q+'\n'+wire
 return {prompt:task==='mcp'?('Use only the local evidence MCP rtkx tool with op capture and file f1 to read the dataset. If truncated recover raw via recall. Return just a JSON array of matching IDs in input order. '+q):task==='tool'?('Read evidence.json once using Get-Content -Raw -LiteralPath evidence.json. No other tools. Return just a JSON array of matching IDs in input order. '+q):prompt,wire,expected:log?['S107','S114']:['S116','S117']}
}
function run(task,mode,dir,prepared){
 const {prompt,expected,wire}=fixture(task,mode)
 if(prepared!==undefined&&prepared!==wire)throw Error('Mismatched evidence')
 const prefix=path.join(dir,task+'-'+mode)
 if(['.jsonl','.meta.json','.stderr'].some(ext=>fs.existsSync(prefix+ext)))throw Error('Use a fresh directory')
 const cwd=fs.mkdtempSync(path.join(dir,'trial-'))
 if(task==='tool'||task==='mcp')fs.writeFileSync(path.join(cwd,'evidence.json'),wire)
 const config=[]
 if(task==='mcp'){
  const args=[path.resolve(__dirname,'../rtkx.cjs'),'mcp','--file',path.join(cwd,'evidence.json'),'--tools','compact']
  config.push('-c','mcp_servers.evidence.command='+JSON.stringify(process.execPath),'-c','mcp_servers.evidence.args='+JSON.stringify(args))
 }
 const start=performance.now()
 const p=spawnSync('codex',['exec','--ignore-user-config','--ephemeral','--skip-git-repo-check','--sandbox','read-only','--json',...config,'-'],{cwd,input:prepared===undefined?prompt:prompt.slice(0,-wire.length)+prepared,encoding:'utf8',timeout:90000,windowsHide:true})
 const ms=performance.now()-start
 fs.writeFileSync(prefix+'.jsonl',p.stdout||'')
 fs.writeFileSync(prefix+'.stderr',p.stderr||String(p.error||''))
 fs.writeFileSync(prefix+'.meta.json',JSON.stringify({task,mode,expected,ms,status:p.status,localPrompt:tokenCount(prompt)}))
 if(p.status!==0)throw Error('Agent did not complete: '+prefix)
 // Stop the batch after a failed tool or unverifiable response. Never retry here.
 const events=p.stdout.split(/\r?\n/).filter(Boolean).map(s=>JSON.parse(s))
 const result=measure(events,expected,p.status)
 if(!result.correct||result.errors)throw Error('Review unsuccessful trial before further runs: '+prefix)
 return result
}
if(require.main===module){
 const [dir,...cases]=process.argv.slice(2)
 for(const c of cases){if(!/^(incident|limits|tool|mcp)-(direct|plain|refs)$/.test(c))throw Error('Invalid case')
 run(...c.split('-'),path.resolve(dir))}
}
module.exports={fixture,run}
