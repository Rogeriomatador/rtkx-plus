'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),{validateStrategies}=require('./strategy-audit.cjs'),{auditTrace}=require('./trace-audit.cjs')
const row=(task,strategy,n,phase='cold')=>({task,category:'read',phase,strategy,verified:true,pass:true,tokens:{instructions:10,definitions:15,input:25,requests:20,responses:n,output:20}})
function pairs(prefix,n=30,strategies=['candidate']){return Array.from({length:n},(_,i)=>[row(prefix+i,'baseline',100),...strategies.map(s=>row(prefix+i,s,80))]).flat()}
const gate=(discovery,holdout)=>validateStrategies({encoding:'o200k_base',discovery,holdout})
test('holdout gate requires disjoint task IDs and preselection; positive evidence is manual only',()=>{
  const d=pairs('d'),h=pairs('h'),g=gate(d,h)
  assert.equal(g.comparisons[0].decision,'eligible-for-manual-trial');assert.equal(g.comparisons[0].p95Extra,-20)
  assert.throws(()=>gate(d,d),/overlap/)
  assert.equal(gate(pairs('d',3),h).selected,0)
  assert.equal(gate(d,pairs('h',29)).comparisons[0].decision,'retain-baseline')
  assert.equal(gate(d,pairs('h',30,['unselected'])).comparisons[0].decision,'retain-baseline')
})
test('holdout family adjustment includes absent candidates and tail cost can block promotion',()=>{
  const d=pairs('d',30,['a','b','c']),h=pairs('h',30,['a','b'])
  // Two losses out of 30: direction and total still favorable, but positive p95.
  h[1].tokens.responses=105;h[4].tokens.responses=105
  h[2].pass=false
  const g=gate(d,h);assert.equal(g.threshold,0.05/3)
  assert.ok(g.comparisons.find(c=>c.candidate==='a').reasons.includes('positive p95 extra cost'))
  assert.ok(g.comparisons.find(c=>c.candidate==='b').reasons.includes('quality failures'))
  assert.ok(g.comparisons.find(c=>c.candidate==='c').reasons.includes('holdout comparison missing'))
})
const h=n=>n.repeat(64)
const event=(over={})=>({task:'task',scope:'root',epoch:'ctx1',operation:'file-ranges',request:h('a'),revision:h('b'),result:h('c'),retained:false,verified:true,status:'ok',requestTokens:20,responseTokens:200,...over})
const trace=events=>auditTrace({encoding:'o200k_base',events})
test('redundancy diagnostic respects retained context, revision, result, scope, errors and resets',()=>{
  const a=trace([event(),event({retained:true}),event(),event({retained:true,revision:h('d')}),event({retained:true,revision:h('d'),result:h('e')}),event({epoch:'ctx2',retained:true}),event({scope:'other',retained:true}),event({status:'error',revision:null,result:null}),event({retained:true})])
  assert.equal(a.totals.calls,9);assert.equal(a.totals.failed,1);assert.equal(a.totals.retainedRepeats,1);assert.equal(a.totals.unretainedRepeats,1);assert.equal(a.totals.changedReads,2)
  assert.equal(a.totals.potentialUpperBoundTokens,220);assert.deepEqual(a.candidates,[{event:2,previous:1,operation:'file-ranges',potentialUpperBoundTokens:220}])
  assert.doesNotMatch(JSON.stringify(a),/ctx1|root|aaaaaaa/)
})
test('trace rejects unverified, raw, external or non-token observations and caps detailed candidates',()=>{
  for(const bad of [event({operation:'external-mcp'}),event({verified:false}),event({raw:'private'}),event({requestTokens:-1}),event({result:'plaintext'}),event({status:'error'})])assert.throws(()=>trace([bad]),/Invalid/)
  assert.throws(()=>auditTrace({encoding:'bytes',events:[event()]}),/o200k_base/)
  const a=trace([event(),...Array.from({length:120},()=>event({retained:true}))]);assert.equal(a.candidates.length,100);assert.equal(a.omittedCandidates,20)
})
