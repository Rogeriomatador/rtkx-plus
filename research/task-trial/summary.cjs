'use strict'
// Totals from the logged shell. `extra` is the optional command list present only in the rtkx arm.
const fs=require('node:fs'),path=require('node:path'),{tokenCount}=require('../../token-counter.cjs'),{grade}=require('./fixture.cjs'),prompts=require('./prompts.cjs')
function summary(logs,answers,runs){
  const extra=tokenCount(prompts('','x','r'))-tokenCount(prompts('','n','r')),rows=[]
  for(const f of fs.readdirSync(logs).filter(f=>/^[a-z]+-[nx]\d\.jsonl$/.test(f)).sort()){
    const id=f.slice(0,-6),[task,arm]=id.split('-'),calls=fs.readFileSync(path.join(logs,f),'utf8').trim().split('\n').map(s=>JSON.parse(s))
    const request=calls.reduce((n,c)=>n+c.request,0),reply=calls.reduce((n,c)=>n+c.reply,0)
    rows.push({id,task,arm:arm[0]==='x'?'rtkx':'native',calls:calls.length,rtkxCalls:calls.filter(c=>/(?:^|\s|\/)rtkx /.test(c.command)).length,request,reply,extra:arm[0]==='x'?extra:0,total:request+reply+(arm[0]==='x'?extra:0),correct:grade(path.join(runs,id),task,answers[id]??'')})
  }
  const mean=(a,k)=>Math.round(a.reduce((n,r)=>n+r[k],0)/a.length)
  const table=[...new Set(rows.map(r=>r.task))].map(task=>Object.fromEntries([['task',task],...['native','rtkx'].map(arm=>{const a=rows.filter(r=>r.task===task&&r.arm===arm);return [arm,a.length?{runs:a.length,correct:a.filter(r=>r.correct).length,tokens:mean(a,'total'),range:[Math.min(...a.map(r=>r.total)),Math.max(...a.map(r=>r.total))],calls:a.reduce((n,r)=>n+r.calls,0)/a.length}:null]})]))
  return {extra,rows,table}
}
module.exports={summary}
if(require.main===module){const [logs,answers,runs]=process.argv.slice(2);console.log(JSON.stringify(summary(logs,JSON.parse(fs.readFileSync(answers)),runs),null,1))}
