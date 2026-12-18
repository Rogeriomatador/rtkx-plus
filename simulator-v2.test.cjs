'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {run,fixtures,simulate,choose}=require('./scripts/simulator-v2.cjs')
const count=s=>Buffer.byteLength(s)
const result=run()
test('simulator covers every partition and strategy with exact reconstruction and complete cost ledger',()=>{
 assert.equal(result.observations.length,60)
 assert.equal(new Set(result.observations.map(r=>r.task+'/'+r.strategy)).size,60)
 assert.equal(result.observations.reduce((n,r)=>n+r.verified,0),732)
 for(const r of result.observations){assert.equal(r.rows.length,r.verified);assert.ok(r.rows.every(s=>s.verified&&s.total===s.instructions+s.request+s.response&&s.calls>=1));assert.equal(r.total,r.rows.reduce((n,s)=>n+s.total,0))}
 assert.match(result.unit,/not tokens/)
})
test('receipt recovery charges an extra request and response when retained body is corrupted',()=>{
 const t=fixtures().find(t=>t.id==='discovery-repeat-edit'),r=simulate(t,'receipt',count),s=r.rows.find(s=>s.event==='corrupt')
 assert.equal(s.retries,1);assert.equal(s.calls,2);assert.ok(s.request>0&&s.response>0&&s.verified)
 assert.ok(r.rows.find(s=>s.event==='loss').instructions>0)
})
test('virtual stale source is reopened and both failed and recovery calls are counted',()=>{
 const t=fixtures().find(t=>t.id==='discovery-distributed'),r=simulate(t,'virtual',count),s=r.rows.find(s=>s.event==='edit')
 assert.equal(s.retries,1);assert.equal(s.calls,3);assert.ok(s.verified)
 assert.equal(r.rows.find(s=>s.event==='loss').calls,2)
})
test('adaptive decision depends only on prior queries and current explicit ranges',()=>{
 const p='src/very-long-path/internal/operations/validation/handler.js',s={ranges:[[p,1,30]]},paths=JSON.stringify([p]),scope=JSON.stringify(s.ranges)
 assert.equal(choose([],s),'direct');assert.equal(choose([{scope,paths,lines:30}],s),'receipt')
 const h=[2,3,4].map(a=>({scope:JSON.stringify([[p,a,a+1]]),paths,lines:2}))
 assert.equal(choose(h,s),'virtual');assert.equal(choose(h,{ranges:[['short.js',1,30]]}),'direct')
 const r=result.observations.find(r=>r.task==='discovery-repeat-edit'&&r.strategy==='adaptive');assert.equal(r.rows[0].mode,'direct');assert.equal(r.rows.find(s=>s.event==='loss').mode,'direct')
})
test('summary counts per-task regressions instead of hiding them in aggregates',()=>{
 for(const p of result.summary){const base=result.observations.filter(r=>r.partition===p.partition&&r.strategy==='direct');for(const s of p.strategies){const rs=result.observations.filter(r=>r.partition===p.partition&&r.strategy===s.strategy),d=rs.map(r=>r.total-base.find(b=>b.task===r.task).total);assert.equal(s.regressions,d.filter(n=>n>0).length);assert.equal(s.worstExtra,Math.max(0,...d))}}
 assert.ok(result.summary.some(p=>p.strategies.find(s=>s.strategy==='adaptive').regressions>0))
})
