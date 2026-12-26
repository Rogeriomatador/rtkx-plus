'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {chooseV2}=require('./scripts/adaptive-strategy-v2.cjs')
const {simulate}=require('./scripts/simulator-v2.cjs')
const {run,stressFixtures}=require('./scripts/adaptive-strategy-bench.cjs')
const count=s=>Buffer.byteLength(s),p='src/very-long-path/internal/operations/validation/handler.js'
const step={ranges:[[p,1,3]]},scope=JSON.stringify(step.ranges),paths=JSON.stringify([p])
test('v2 distinguishes a retained receipt from a merely observed query',()=>{
 assert.equal(chooseV2([],step),'direct')
 assert.equal(chooseV2([],step,{hasReceipt:true}),'receipt')
 assert.equal(chooseV2([{scope,paths,bodyBytes:100}],step),'direct')
 assert.equal(chooseV2([{scope,paths,bodyBytes:600}],step),'receipt')
 assert.equal(chooseV2([],{ranges:[[p,1,24]]}),'receipt')
})
test('virtual choice depends on compatible catalog or recent distinct scopes',()=>{
 assert.equal(chooseV2([],step,{hasCatalog:true}),'virtual')
 assert.equal(chooseV2([],{ranges:[['s.js',1,3]]},{hasCatalog:true}),'direct')
 const h=[4,5,6].map(a=>({scope:JSON.stringify([[p,a,a+1]]),paths,bodyBytes:100}))
 assert.equal(chooseV2(h,step),'virtual')
 assert.equal(chooseV2([...h,{scope,paths,bodyBytes:100}],step),'direct')
})
test('causal policy produces identical prefix decisions and costs without future steps',()=>{
 const t=stressFixtures().find(t=>t.id==='stress-a-switch-pattern')
 const full=simulate(t,'adaptive-v2',count),prefix=simulate({...t,steps:t.steps.slice(0,10)},'adaptive-v2',count)
 assert.deepEqual(prefix.rows,full.rows.slice(0,10))
 assert.equal(full.rows.find(r=>r.event==='loss').mode,'direct')
})
test('stress traces include eviction, loss, wide lines and charged receipts',()=>{
 const tasks=stressFixtures();assert.equal(tasks.length,24)
 const wide=simulate(tasks.find(t=>t.id==='stress-a-tiny-wide-lines'),'adaptive-v2',count)
 assert.equal(wide.rows[0].mode,'direct');assert.equal(wide.rows[1].mode,'receipt')
 assert.equal(wide.rows.find(r=>r.event==='loss').mode,'direct')
 const late=simulate(tasks.find(t=>t.id==='stress-a-late-repeat'),'adaptive-v2',count)
 assert.equal(late.rows.find(r=>r.event==='corrupt').retries,1)
 const churn=simulate(tasks.find(t=>t.id==='stress-a-cache-churn'),'adaptive-v2',count)
 assert.ok(churn.rows.every(r=>r.verified));assert.ok(churn.rows[9].response>2000)
})
test('expanded comparison reconciles costs and reports worst-case regressions honestly',()=>{
 const r=run();assert.equal(r.taskCount,39);assert.equal(r.observations.length,195)
 for(const o of r.observations){assert.ok(o.rows.every(s=>s.verified&&s.total===s.instructions+s.request+s.response));assert.equal(o.total,o.rows.reduce((n,s)=>n+s.total,0))}
 for(const s of r.summary){const a=r.observations.filter(o=>o.strategy===s.strategy);assert.equal(s.verified,550);assert.equal(s.total,a.reduce((n,o)=>n+o.total,0));const extras=a.map(o=>o.total-r.observations.find(b=>b.task===o.task&&b.strategy==='direct').total);assert.equal(s.regressions,extras.filter(x=>x>0).length);assert.equal(s.worstExtra,Math.max(0,...extras))}
 assert.match(r.unit,/not tokens/);assert.ok(r.summary.find(s=>s.strategy==='adaptive-v2').regressions>0)
})
