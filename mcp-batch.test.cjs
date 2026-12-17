'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {batch}=require('./mcp-batch.cjs')
const {callVerified}=require('./mcp-gateway.cjs')
const {expand}=require('./response-codec.cjs')
const tool={name:'fixture',description:'Fixture',inputSchema:{type:'object',properties:{}}}
const reply={content:[{type:'text',text:'same line\n'.repeat(100)}]}
function fixture(t,plan=[{name:'fixture',arguments:{n:1}},{name:'fixture',arguments:{n:2}}]){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-batch-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const cat=path.join(root,'tools.json'),file=path.join(root,'plan.json')
  fs.writeFileSync(cat,JSON.stringify({tools:[tool]}))
  fs.writeFileSync(file,JSON.stringify(plan))
  return {root,cat,file,argv:[cat,file,'--execute','--',process.execPath]}
}
test('one launch, ordered explicit calls, fresh schema checks and reversible replies',async t=>{
  const {argv}=fixture(t),records=[],requests=[]
  let opens=0,lists=0
  const open=async(_,op)=>{opens++;return op({callTool:async r=>{requests.push(r.arguments.n);return reply}},async()=>{lists++;return {tools:[tool]}})}
  const summary=await batch(argv,{open,compact:true,emit:r=>records.push(r)})
  assert.equal(opens,1);assert.equal(lists,2)
  assert.deepEqual(requests,[1,2])
  assert.equal(summary.status,'complete')
  assert.equal(records.length,3)
  for(const r of records.slice(0,2)){
    assert.equal(r.representation,'compact')
    assert.equal(expand(JSON.stringify(r.result)),JSON.stringify(reply))
  }
})
test('tool error stops later actions, preserves reply and partial progress',async t=>{
  const {argv}=fixture(t),records=[]
  let calls=0
  const error={...reply,isError:true}
  const open=async(_,op)=>op({callTool:async()=>{calls++;return error}},async()=>({tools:[tool]}))
  const summary=await batch(argv,{open,compact:true,emit:r=>records.push(r)})
  assert.equal(calls,1)
  assert.equal(summary.status,'stopped')
  assert.deepEqual(records[0].result,error)
  assert.equal(records[0].representation,'original')
})
test('schema drift after first result preserves emitted reply and refuses next call',async t=>{
  const {argv}=fixture(t),records=[]
  let calls=0,lists=0
  const open=async(_,op)=>op({callTool:async()=>{calls++;return reply}},async()=>({tools:[++lists===1?tool:{...tool,description:'changed'}]}))
  await assert.rejects(batch(argv,{open,emit:r=>records.push(r)}),/step 2; 1 prior replies/)
  assert.equal(calls,1)
  assert.equal(records.length,1)
})
test('invalid plan and missing execution flag fail before process launch',async t=>{
  const {argv,file}=fixture(t)
  let opens=0
  const open=async()=>{opens++;throw Error('unexpected')}
  await assert.rejects(batch([argv[0],argv[1],'--',process.execPath],{open}),/--execute/)
  for(const plan of [[],Array(9).fill({name:'fixture',arguments:{}}),[{name:'unknown',arguments:{}}],[{name:'fixture',arguments:[]}],[{name:'fixture',arguments:{},extra:true}]]){
    fs.writeFileSync(file,JSON.stringify(plan))
    await assert.rejects(batch(argv,{open}))
  }
  assert.equal(opens,0)
})
test('abort during schema listing never sends a tool call',async()=>{
  const controller=new AbortController()
  let calls=0
  await assert.rejects(callVerified({callTool:async()=>{calls++;return reply}},async()=>{
    controller.abort(Error('deadline'))
    return {tools:[tool]}
  },tool,tool.name,{},controller.signal),/deadline/)
  assert.equal(calls,0)
})
test('real CLI batch reuses one stdio server and streams ordered NDJSON',async t=>{
  const {cat,file}=fixture(t)
  const launch=['--',process.execPath,require.resolve('./rtkx.cjs'),'mcp','--tools','compact']
  const {discover}=require('./mcp-discovery.cjs')
  fs.writeFileSync(cat,JSON.stringify(await discover(launch)))
  fs.writeFileSync(file,JSON.stringify([{name:'rtkx',arguments:{op:'connect'}},{name:'rtkx',arguments:{op:'connect',usage:true}}]))
  const {execFileSync}=require('node:child_process')
  const raw=execFileSync(process.execPath,[require.resolve('./rtkx.cjs'),'mcp-batch',cat,file,'--execute',...launch],{encoding:'utf8',timeout:40000})
  const records=raw.trim().split(/\r?\n/).map(JSON.parse)
  assert.deepEqual(records.map(r=>r.type),['result','result','summary'])
  assert.equal(JSON.parse(records[0].result.content[0].text).mcp,'ok')
  assert.equal(JSON.parse(records[1].result.content[0].text).usage.calls,1)
  assert.equal(records[2].status,'complete')
})
