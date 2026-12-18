'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),{auditStrategies:audit,signP}=require('./strategy-audit.cjs')
const auditStrategies=observations=>audit({encoding:'o200k_base',observations})
const row=(i,strategy,n,pass=true,phase='cold')=>({task:'t'+i,category:'ambiguous',phase,strategy,verified:true,pass,tokens:{instructions:10,definitions:10,input:20,requests:10,responses:n,output:20}})
const pairs=(n=30)=>Array.from({length:n},(_,i)=>[row(i,'baseline',100),row(i,'candidate',80)]).flat()
test('shadow audit uses paired total cost and does not promote a small sample',()=>{
  const a=auditStrategies(pairs(5)).comparisons[0]
  assert.equal(a.before,850);assert.equal(a.after,750);assert.equal(a.decision,'retain-baseline')
  const b=auditStrategies(pairs()).comparisons[0]
  assert.equal(b.wins,30);assert.equal(b.decision,'candidate-for-independent-validation')
  assert.ok(Math.abs(signP(3,0)-0.125)<1e-12)
  assert.ok(Math.abs(signP(5,1)-7/64)<1e-12)
})
test('a single quality regression blocks promotion; recovery costs count in requests and responses',()=>{
  const rows=pairs();rows[1].pass=false;rows[1].tokens.requests+=5000
  const a=auditStrategies(rows).comparisons[0]
  assert.equal(a.qualityRegressions,1);assert.equal(a.decision,'retain-baseline');assert.ok(a.after>a.before)
})
test('warm and cold are separate; missing pair cannot silently disappear',()=>{
  const rows=pairs();rows.push(row(0,'baseline',100,true,'warm'))
  rows.push(row(1,'candidate',10,true,'warm'))
  const warm=auditStrategies(rows).comparisons.find(x=>x.phase==='warm')
  assert.equal(warm.unpaired,2);assert.equal(warm.paired,0);assert.equal(warm.decision,'retain-baseline')
})
test('raw content, unverified evidence, unsafe or duplicate counts are rejected',()=>{
  for(const bad of [{...row(1,'candidate',5),prompt:'secret'},{...row(1,'candidate',5),verified:false},row(1,'candidate',-1),row(1,'candidate',Infinity)])
    assert.throws(()=>auditStrategies([bad]),/Invalid/)
  assert.throws(()=>auditStrategies([row(1,'baseline',10),row(1,'baseline',10)]),/Duplicate/)
  assert.throws(()=>audit({encoding:'bytes',observations:pairs()}),/o200k_base/)
})
test('config only enables experimental MCP when explicitly requested',()=>{
  const {run}=require('./rtkx.cjs')
  const normal=JSON.parse(run(['config','--root',__dirname])).mcpServers.rtkx.args
  assert.ok(!normal.includes('--experimental'))
  const experimental=JSON.parse(run(['config','--root',__dirname,'--experimental','next-context'])).mcpServers.rtkx.args
  assert.deepEqual(experimental.slice(-2),['--experimental','next-context'])
  assert.throws(()=>run(['config','--experimental','unknown']))
})
