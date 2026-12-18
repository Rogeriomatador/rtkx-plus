'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {sessionUsage,start}=require('./dashboard.cjs')
test('temporary dashboard exposes only allowlisted numerical experimental aggregates',async t=>{
  const state={calls:4,requestTokens:100,replyTokens:300,sourceTokens:500,skillReuse:{checks:2,reused:1,full:2,misses:1,savedPayloadUnits:20,receipt:'secret',query:'private'},toolGroups:{pages:3,dictionaryPages:2,definitions:14,raw:'private'}}
  const expected={skills:{checks:2,reused:1,full:2,misses:1,savedPayloadUnits:20},catalogs:{pages:3,dictionaryPages:2,definitions:14}}
  assert.deepEqual(sessionUsage(state).experimental,expected)
  assert.equal(sessionUsage({calls:1}).experimental,undefined)
  const {server,url}=await start([],undefined,()=>state)
  t.after(()=>server.close())
  const data=await (await fetch(url+'usage')).json()
  assert.deepEqual(data.experimental,expected)
  assert.doesNotMatch(JSON.stringify(data),/secret|private/)
  state.skillReuse.reused++
  assert.equal((await (await fetch(url+'usage')).json()).experimental.skills.reused,2)
})

test('bundle counters reach dashboard without source text or receipt',()=>{
  const x=sessionUsage({contextBundle:{calls:3,full:1,delta:1,partial:1,misses:0,reusedNodes:5,returnedNodes:4,receipt:'secret',file:'private'}})
  assert.deepEqual(x.experimental.bundles,{calls:3,full:1,delta:1,partial:1,misses:0,reusedNodes:5,returnedNodes:4})
  assert.doesNotMatch(JSON.stringify(x),/secret|private/)
})
