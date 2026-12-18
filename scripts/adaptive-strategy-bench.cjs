'use strict'
const {fixtures,simulate}=require('./simulator-v2.cjs')
const strategies=['direct','receipt','virtual','adaptive','adaptive-v2']
const sum=(rs,k)=>rs.reduce((n,r)=>n+r[k],0)
// New synthetic stress traces, distinct from the stage26 templates. Fixed before
// executing comparisons. Not samples from real users, nor independent statistics.
function stressFixtures(){
 const tasks=[]
 for(const [partition,seed] of [['stress-a',173],['stress-b',8191],['stress-c',421]]){
  let state=seed;const rnd=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state%n}
  const names=Array.from({length:12},(_,i)=>i%2?`f${i}.js`:`src/${partition}/nested/features/operations/implementation/validation/rule-${i}.js`)
  const source=Object.fromEntries(names.map((f,i)=>[f,Array.from({length:120},(_,j)=>`const x_${i}_${j} = ${j}; // ${'unicode revisão 🚀 '.repeat(i%3===0?12:i%3===1?1:4)}\n`).join('')]))
  const read=(i,a,n,event)=>({ranges:[[names[i],a,a+n-1]],...(event?{event}:{})})
  const cases={
   'cold-large':[read(0,1,45)],
   'tiny-wide-lines':Array.from({length:8+rnd(5)},(_,i)=>read(0,4,3,i===5?'loss':undefined)),
   'unique-large':Array.from({length:10+rnd(5)},(_,i)=>read(i%12,1+rnd(30),24+rnd(9))),
   'late-repeat':Array.from({length:20},(_,i)=>i<12?read(i%12,1,28):read(i%2,1,28,i===16?'corrupt':undefined)),
   'alternating-catalog':Array.from({length:18},(_,i)=>read(i%2?2:0,1+i*3,3,i===9?'edit':undefined)),
   'cache-churn':Array.from({length:27},(_,i)=>read((i%9)*1,1,32,i===21?'loss':undefined)),
   'overlap':Array.from({length:13},(_,i)=>read(4,1+i,24,i===6?'edit':undefined)),
   'switch-pattern':Array.from({length:20},(_,i)=>i<5?read(2,1+i*3,2):i<12?read(2,40,40,i===9?'edit':undefined):read(rnd(12),1,2,i===15?'loss':undefined))
  }
  for(const [name,steps] of Object.entries(cases))tasks.push({id:partition+'-'+name,partition,source,steps})
 }
 return tasks
}
function run({tokens=false}={}){
 const count=tokens?require('../token-counter.cjs').tokenCount:s=>Buffer.byteLength(s)
 count('Tokenizer preflight')
 const tasks=[...fixtures(),...stressFixtures()]
 const observations=tasks.flatMap(t=>strategies.map(s=>simulate(t,s,count)))
 const partitions=[...new Set(tasks.map(t=>t.partition))]
 function summarize(rs){
  const direct=new Map(rs.filter(r=>r.strategy==='direct').map(r=>[r.task,r.total]))
  const best=new Map([...direct.keys()].map(t=>[t,Math.min(...rs.filter(r=>r.task===t&&['direct','receipt','virtual'].includes(r.strategy)).map(r=>r.total))]))
  return strategies.map(strategy=>{const a=rs.filter(r=>r.strategy===strategy),extra=a.map(r=>r.total-direct.get(r.task)),regret=a.map(r=>r.total-best.get(r.task));return {strategy,total:sum(a,'total'),verified:sum(a,'verified'),calls:sum(a,'calls'),retries:sum(a,'retries'),regressions:extra.filter(n=>n>0).length,worstExtra:Math.max(0,...extra),totalRegret:regret.reduce((n,r)=>n+r,0),worstRegret:Math.max(0,...regret)}})
 }
 return {unit:tokens?'o200k_base tokens':'UTF-8 bytes, not tokens',scope:'Offline exact-source replay; serialized requests/responses, per-mode and policy instructions, failed calls and retries. Excludes real model/transport/schema/history costs, quality and CPU. Fixed research-only policies; synthetic stress traces, not independent statistical validation. Best fixed strategy per task is hindsight comparator only.',node:process.version,taskCount:tasks.length,summary:summarize(observations),partitions:partitions.map(partition=>({partition,strategies:summarize(observations.filter(r=>r.partition===partition))})),observations}
}
if(require.main===module)console.log(JSON.stringify(run({tokens:process.argv.includes('--tokens')}),null,2))
module.exports={run,stressFixtures}
