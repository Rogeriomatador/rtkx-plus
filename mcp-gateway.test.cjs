'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {gateway,callVerified}=require('./mcp-gateway.cjs')
const {expand}=require('./response-codec.cjs')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const tool={name:'read_fixture',description:'Read test fixture',inputSchema:{type:'object',properties:{}}}
const result={content:[{type:'text',text:'fixture line\n'.repeat(100)}]}
test('only an exact reviewed definition can be called; one call and no retry',async()=>{
  let calls=0
  const client={callTool:async r=>{calls++;assert.deepEqual(r,{name:tool.name,arguments:{}});return result}}
  await assert.rejects(callVerified(client,async()=>({tools:[{...tool,description:'changed'}]}),tool,tool.name,{}),/changed/)
  await assert.rejects(callVerified(client,async()=>({tools:[]}),tool,tool.name,{}),/missing/)
  assert.equal(calls,0)
  assert.deepEqual(await callVerified(client,async()=>({tools:[tool]}),tool,tool.name,{}),result)
  assert.equal(calls,1)
  client.callTool=async()=>{calls++;throw Error('timeout')}
  await assert.rejects(callVerified(client,async()=>({tools:[tool]}),tool,tool.name,{}),/timeout/)
  assert.equal(calls,2)
})
test('explicit execution flag required; validates args before opening process',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-gateway-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const cat=path.join(root,'tools.json'),arg=path.join(root,'args.json')
  fs.writeFileSync(cat,JSON.stringify({tools:[tool]}))
  fs.writeFileSync(arg,'[]')
  let opens=0
  const open=async()=>{opens++;throw Error('unexpected launch')}
  await assert.rejects(gateway([cat,tool.name,arg,'--',process.execPath],{open}),/--execute/)
  await assert.rejects(gateway([cat,'unknown',arg,'--execute','--',process.execPath],{open}),/missing/)
  await assert.rejects(gateway([cat,tool.name,arg,'--execute','--',process.execPath],{open}),/JSON object/)
  assert.equal(opens,0)
})
test('raw default, explicit reversible compression, error metadata passed through',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-gateway-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const cat=path.join(root,'tools.json'),arg=path.join(root,'args.json')
  fs.writeFileSync(cat,JSON.stringify({tools:[tool]}));fs.writeFileSync(arg,'{}')
  const argv=[cat,tool.name,arg,'--execute','--',process.execPath]
  let reply=result
  const open=async(_launch,op)=>op({callTool:async()=>reply},async()=>({tools:[tool]}))
  assert.equal(await gateway(argv,{open}),JSON.stringify(result))
  const packed=await gateway(argv,{open,compact:true})
  assert.notEqual(packed,JSON.stringify(result))
  assert.equal(expand(packed),JSON.stringify(result))
  reply={...result,isError:true}
  assert.equal(await gateway(argv,{open,compact:true}),JSON.stringify(reply))
})
test('live CLI calls only the reviewed tool on local RTKX stdio server',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-live-gateway-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const cat=path.join(root,'tools.json'),arg=path.join(root,'args.json')
  const launch=['--',process.execPath,require.resolve('./rtkx.cjs'),'mcp','--tools','compact']
  const {discover}=require('./mcp-discovery.cjs')
  fs.writeFileSync(cat,JSON.stringify(await discover(launch)))
  fs.writeFileSync(arg,JSON.stringify({op:'connect'}))
  const {execFileSync}=require('node:child_process')
  const raw=execFileSync(process.execPath,[require.resolve('./rtkx.cjs'),'mcp-call',cat,'rtkx',arg,'--execute',...launch],{encoding:'utf8',timeout:40000})
  const reply=JSON.parse(raw)
  assert.equal(JSON.parse(reply.content[0].text).mcp,'ok')
})
