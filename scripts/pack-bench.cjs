'use strict'
// Distinct synthetic lookups, no response cache. Compare output text only.
const assert=require('node:assert/strict')
const {packTools,toolSchema}=require('../tool-catalog.cjs')
const {tokenCount}=require('../token-counter.cjs')
for(const size of [1,10,100]){
  const tools=Array.from({length:size},(_,i)=>({name:'lookup_'+i,description:'Search collection '+i,
    inputSchema:{type:'object',properties:{query:{type:'string'}},required:['query']}}))
  const raw=JSON.stringify({tools})+'\n'
  let baseline=0,packed=0,schema=0
  for(const expected of tools){
    const text=packTools(raw,expected.name,160)
    assert.deepEqual(JSON.parse(text).tools,[expected])
    assert.ok(tokenCount(text)<=160)
    schema+=tokenCount(JSON.stringify(toolSchema(raw,expected.name))+'\n')
    baseline+=tokenCount(raw)
    packed+=tokenCount(text)
  }
  console.log({size,queries:size,baseline,schema,packed,difference:baseline-packed})
}
