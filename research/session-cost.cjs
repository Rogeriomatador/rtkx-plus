'use strict'
// Codex CLI JSONL. Only completed turns carry provider usage. Never add
// cached input, reasoning, local MCP estimates or reserved capacity twice.
const fs=require('node:fs'),path=require('node:path')
function integer(n){
 if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid usage')
 return n
}
function measure(events,expected,status){
 const r={turns:0,input:0,cached:0,output:0,reasoning:0,tools:0,errors:0}
 let active=false,answer,failed=false
 const calls=new Set()
 for(const e of events){
  if(e.type==='turn.started'){
   if(active)throw Error('Overlapping turns')
   active=true;answer=undefined
  }else if(e.type==='turn.completed'){
   if(!active)throw Error('Unmatched turn')
   const u=e.usage
   const input=integer(u.input_tokens),cached=integer(u.cached_input_tokens)
   const output=integer(u.output_tokens),reasoning=integer(u.reasoning_output_tokens)
   if(cached>input||reasoning>output)throw Error('Overlapping subsets invalid')
   r.input+=input;r.cached+=cached;r.output+=output;r.reasoning+=reasoning
   r.turns++;active=false
  }else if(e.type==='item.completed'){
   if(!active)throw Error('Orphan event')
   const i=e.item
   if(i.type==='agent_message')answer=i.text
   if(['mcp_tool_call','command_execution'].includes(i.type)){
    const key=JSON.stringify([r.turns,i.id])
    if(calls.has(key))throw Error('Duplicate tool event')
    calls.add(key);r.tools++
    if(i.error||i.status==='failed'||i.result?.isError||i.exit_code)r.errors++
   }
  }else if(e.type==='turn.failed'||e.type==='error'){failed=true;r.errors++}
 }
 r.complete=!active&&!failed&&status===0&&r.turns>0
 r.known=integer(r.input+r.output)
 r.total=r.complete?r.known:null
 r.correct=false
 if(r.complete&&typeof answer==='string'){
  try{r.correct=JSON.stringify(JSON.parse(answer))===JSON.stringify(expected)}catch{}
 }
 return r
}
function report(dirs){
 const rows=[]
 for(const dir of dirs)for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.jsonl')).sort()){
  const base=path.join(dir,name.slice(0,-6))
  const meta=JSON.parse(fs.readFileSync(base+'.meta.json','utf8'))
  const events=fs.readFileSync(base+'.jsonl','utf8').split(/\r?\n/).filter(Boolean).map(s=>JSON.parse(s))
  const m=measure(events,meta.expected,meta.status)
  const local=fs.existsSync(base+'.local.json')?JSON.parse(fs.readFileSync(base+'.local.json','utf8')):null
  rows.push({task:local?'prepared':meta.task,mode:meta.mode,ms:Math.round(meta.ms),prompt:meta.localPrompt,localCalls:local?.calls.length||0,...m})
 }
 const known=integer(rows.reduce((n,r)=>n+r.known,0))
 return {rows,known,total:rows.length&&rows.every(r=>r.complete)?known:null,correct:rows.filter(r=>r.correct).length}
}
if(require.main===module)console.log(JSON.stringify(report(process.argv.slice(2)),null,2))
module.exports={measure,report}
