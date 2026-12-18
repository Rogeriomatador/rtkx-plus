'use strict'
const {fixtures,simulate}=require('./simulator-v2.cjs')
const {stressFixtures}=require('./adaptive-strategy-bench.cjs')
const strategies=[['direct','direct'],['receipt-fifo','receipt'],['receipt-scope','receipt','scope-fifo'],['receipt-protected','receipt','protected'],['adaptive-fifo','adaptive-v2'],['adaptive-protected','adaptive-v2','protected']]
function cacheFixtures(){
 const tasks=[]
 for(const [partition,seed] of [['cache-a',127],['cache-b',941]]){
  let state=seed;const rnd=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state%n}
  const names=Array.from({length:20},(_,i)=>`src/${partition}/module-${i}.js`)
  const source=Object.fromEntries(names.map((f,i)=>[f,Array.from({length:100},(_,j)=>`const item_${i}_${j} = ${j}; // ${'dados revisão 🚀 '.repeat(i%4+1)}\n`).join('')]))
  const read=(i,event)=>({ranges:[[names[i],1,32]],...(event?{event}:{})})
  const scan=Array.from({length:16},(_,i)=>read(i+4))
  const cases={
   'hot-scan-hot':[read(0),read(1),read(0),read(1),...scan,read(0),read(1),read(0,'edit'),read(1,'corrupt')],
   'unseen-cycle':Array.from({length:36},(_,i)=>read(i%9)),
   'phase-switch':[...Array.from({length:12},(_,i)=>read(i%4)),...Array.from({length:16},(_,i)=>read(8+i%4)),...Array.from({length:12},(_,i)=>read(i%4))],
   'mixed-scan':Array.from({length:40},(_,i)=>read(i%5===0?0:1+rnd(19),i===24?'loss':undefined)),
   'single-use':Array.from({length:20},(_,i)=>read(i)),
   'nine-hot':Array.from({length:36},(_,i)=>read(i<18?Math.floor(i/2):i%9))
  }
  for(const [name,steps] of Object.entries(cases))tasks.push({id:partition+'-'+name,partition,source,steps})
 }
 return tasks
}
function run({tokens=false}={}){
 const count=tokens?require('../token-counter.cjs').tokenCount:s=>Buffer.byteLength(s);count('Tokenizer preflight')
 const tasks=[...fixtures(),...stressFixtures(),...cacheFixtures()]
 const observations=tasks.flatMap(t=>strategies.map(([label,mode,retentionPolicy])=>({...simulate(t,mode,count,{retentionPolicy}),strategy:label})))
 const sum=(a,k)=>a.reduce((n,r)=>n+r[k],0)
 function summarize(rs){return strategies.map(([strategy])=>{const a=rs.filter(r=>r.strategy===strategy),base=new Map(rs.filter(r=>r.strategy==='receipt-fifo').map(r=>[r.task,r.total])),direct=new Map(rs.filter(r=>r.strategy==='direct').map(r=>[r.task,r.total])),extra=a.map(r=>r.total-base.get(r.task)),d=a.map(r=>r.total-direct.get(r.task));return {strategy,total:sum(a,'total'),verified:sum(a,'verified'),calls:sum(a,'calls'),retries:sum(a,'retries'),worseThanFifo:extra.filter(x=>x>0).length,worstExtraFifo:Math.max(0,...extra),worseThanDirect:d.filter(x=>x>0).length,worstExtraDirect:Math.max(0,...d)}})}
 return {unit:tokens?'o200k_base tokens':'UTF-8 bytes, not tokens',scope:'Synthetic exact-source replay; fixed eight-entry caps on client and server, not equal heap or client context bytes. Counts logical requests/responses/instructions/retries; excludes model reasoning/output, retained conversation, transport, CPU and real task quality. Research policies are not production defaults. New traces are synthetic, not statistical holdouts.',node:process.version,taskCount:tasks.length,summary:summarize(observations),partitions:[...new Set(tasks.map(t=>t.partition))].map(partition=>({partition,strategies:summarize(observations.filter(r=>r.partition===partition))})),observations}
}
if(require.main===module)console.log(JSON.stringify(run({tokens:process.argv.includes('--tokens')}),null,2))
module.exports={run,cacheFixtures}
