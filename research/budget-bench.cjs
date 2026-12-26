'use strict'
const {plan}=require('../evidence-budget.cjs')
const assert=require('node:assert/strict')
const enc=require('js-tiktoken').getEncoding('o200k_base'),count=s=>enc.encode(s,[],[]).length
const history=['tools: search, read, recover','request: verify exported signatures','error: stale receipt','retry: full rows','memory: check version']
const reserve=128,options={budget:100000,history,reserve}
const median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)]
const out=[]
for(const n of [1,2,8,16]){
 const rows=Array.from({length:16},(_,i)=>({id:'sample/'+i,text:('export const versão'+(i%n)+' = "🚀";\r\n').repeat(12)}))
 for(const mode of ['plain','references']){
  const opts={...options,allowReferences:mode==='references'}
  const p=plan(rows,opts),d=JSON.parse(p.wire)
  assert.deepEqual(d.rows.map(([id,t])=>[id,typeof t==='number'?d.texts[t]:t]),rows.map(r=>[r.id,r.text]))
  assert.equal(p.total,count(p.wire)+reserve+history.reduce((a,s)=>a+count(s),0))
  const ms=[],cpu=[]
  for(let j=0;j<21;j++){
   const t=performance.now(),start=process.cpuUsage()
   const result=plan(rows,opts)
   const elapsed=performance.now()-t,used=process.cpuUsage(start)
   assert.equal(result.wire,p.wire)
   if(j){ms.push(elapsed);cpu.push((used.user+used.system)/1000)}
  }
  out.push({distinct:n,mode,wire:p.tokens,history:p.spent,reserve,budgetUsed:p.total,ms:median(ms),cpuMs:median(cpu),raw:{ms,cpu}})
 }
}
console.log(JSON.stringify(out,null,2))
