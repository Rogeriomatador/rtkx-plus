'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {compare}=require('./codex-compare.cjs')
const {makeMeter}=require('./codex-cost.cjs')
const {failed}=require('./codex-observation.cjs')
const check=require('./codex-check.cjs')
test('installed command exercises isolated MCP and advisory hook with synthetic data',async()=>{
 const result=JSON.parse(await check.command(['--json']))
 assert.equal(result.version,require('./package.json').version)
 for(const key of ['ok','localMcp','searchBudget','recallBudget','exactReconstruction','hookSubprocess'])assert.equal(result[key],true)
 assert.equal(result.liveCodexDispatch,false)
 assert.equal(result.modelCalls,0)
 await assert.rejects(()=>check.command(['--project','x']),/codex-check/)
})
test('incomplete event prevents a comparison even if later totals are present',()=>{
 const event=n=>({type:'event_msg',payload:{type:'token_count',info:{total_token_usage:{input_tokens:n,cached_input_tokens:0,output_tokens:5}}}})
 const turn=bad=>{
  const m=makeMeter()
  m.push(event(10))
  m.push({type:'event_msg',payload:{type:'task_started',turn_id:'id'}})
  m.push({type:'turn_context',payload:{turn_id:'id',model:'m',effort:'low'}})
  if(bad)m.line(bad)
  m.push(event(60))
  m.push({type:'event_msg',payload:{type:'task_complete',turn_id:'id'}})
  return m.result().lastTurn
 }
 const normal=turn()
 assert.deepEqual(compare(normal,normal).reasons,[])
 for(const bad of ['{"type":"event_msg",',JSON.stringify(event(-5))]){
  const result=compare(normal,turn(bad))
  assert.equal(result.differences,null)
  assert(result.reasons.includes('incomplete_or_invalid_usage'))
 }
 assert(compare(normal,{...normal,closed:false}).reasons.includes('turn_not_finished'))
 assert(compare(normal,{...normal,effort:'high'}).reasons.includes('different_or_unknown_settings'))
})
test('deep nested response never overflows observational error detection',()=>{
 const data=JSON.parse('['.repeat(9000)+'0'+']'.repeat(9000))
 assert(failed(data))
 assert(!failed(Array.from({length:100},()=>({ok:true}))))
})
