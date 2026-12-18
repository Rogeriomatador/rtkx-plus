'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const {createDemo}=require('./demo.cjs'),{plan,verify,runtime}=require('./install.cjs')
const {check,checkContract,expectedFor,cli}=require('./agent-bridge.cjs')
const {gatewayReply}=require('./host.cjs')
function fixture(t,hybrid=true){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-agent-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const file=createDemo(path.join(root,'demo'),{profiles:true,hybrid}),receipt=plan(file).receipt
  const expected=expectedFor(verify(file,receipt).policy)
  const requests=[]
  const peer={info:()=>({name:'rtkx-gateway',version:'test'}),list:()=>({tools:structuredClone(expected.tools)}),menu:r=>{requests.push(r);return gatewayReply(expected.session,r.name,r.arguments)}}
  return {file,receipt,root,expected,peer,requests}
}
test('offline report distinguishes local contract from real transport, no private fields',async t=>{
  const f=fixture(t),r=await check(f.file,f.receipt)
  assert.equal(r.mode,'in-process');assert.equal(r.toolCount,5);assert.equal(r.optionCount,2);assert.equal(r.profileCount,2);assert.equal(r.locked,true);assert.equal(r.agentConnected,false);assert.equal(r.upstreamActionsRequested,0)
  assert.ok(r.measured.menuReply>0);assert.ok(!JSON.stringify(r).includes(f.root));assert.ok(!JSON.stringify(r).includes(f.receipt));assert.equal(plan(f.file).receipt,f.receipt)
})
test('legacy profiled non-hybrid contract has four tools',async t=>{
  const f=fixture(t,false);assert.equal((await check(f.file,f.receipt)).toolCount,4)
})
test('only menu is called, even when peer reorders exact definitions',async t=>{
  const f=fixture(t);f.peer.list=()=>({tools:structuredClone(f.expected.tools).reverse()})
  assert.equal((await checkContract(f.expected,f.peer)).locked,true)
  assert.deepEqual(f.requests,[{name:'gateway_menu',arguments:{}}])
})
test('reject missing extra duplicated or altered tools before menu',async t=>{
  const f=fixture(t),tools=f.expected.tools
  for(const list of [tools.slice(1),[...tools,tools[0]],[...tools,{...tools[0],name:'extra'}],tools.map((x,i)=>i?x:{...x,description:'changed'}),tools.map((x,i)=>i?x:{...x,inputSchema:{...x.inputSchema,additionalProperties:true}})]){
    f.peer.list=()=>({tools:list});await assert.rejects(checkContract(f.expected,f.peer),/contract mismatch/)
  }
  f.peer.list=()=>({tools,nextCursor:'unexpected'});await assert.rejects(checkContract(f.expected,f.peer),/contract mismatch/);assert.equal(f.requests.length,0)
})
test('reject wrong server identity before catalog or menu',async t=>{
  const f=fixture(t);f.peer.info=()=>({name:'other',version:'1'});f.peer.list=()=>assert.fail('list must not run')
  await assert.rejects(checkContract(f.expected,f.peer),/identity/)
})
test('reject unlocked, modified, malformed or oversized menu',async t=>{
  const f=fixture(t),m=f.expected.menu
  for(const data of [{...m,scope:{...m.scope,selected:['status']}},{...m,scope:{...m.scope,revision:1}},{...m,note:'changed'}]){
    f.peer.menu=()=>({content:[{type:'text',text:JSON.stringify(data)}]});await assert.rejects(checkContract(f.expected,f.peer),/locked menu/)
  }
  for(const reply of [{isError:true,content:[]},{content:[{type:'text',text:'not JSON'}]},{content:[{type:'text',text:'x'.repeat(65537)}]},{content:[{type:'image',data:'AA=='}]}]){
    f.peer.menu=()=>reply;await assert.rejects(checkContract(f.expected,f.peer),/Invalid gateway menu/)
  }
})
test('stale receipt and invalid CLI fail without transport',async t=>{
  const f=fixture(t),v=JSON.parse(fs.readFileSync(f.file));v.options[0].title='Changed';fs.writeFileSync(f.file,JSON.stringify(v))
  await assert.rejects(check(f.file,f.receipt,{live:true}),/changed/);await assert.rejects(cli([f.file,f.receipt,'--bad']),/Use/)
})
test('live probe fails explicitly if runtime is unavailable',{skip:runtime().ready},async t=>{
  const f=fixture(t);await assert.rejects(check(f.file,f.receipt,{live:true}),/Node 24/)
})
test('local CLI emits machine-readable report',t=>{
  const f=fixture(t),r=spawnSync(process.execPath,[require.resolve('./agent-bridge.cjs'),f.file,f.receipt],{encoding:'utf8',timeout:5000})
  assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).locked,true)
})
test('actual reviewed launcher handshake over SDK STDIO',{skip:!runtime().ready&&'Node 24+ and SDK required',timeout:40000},async t=>{
  const f=fixture(t),r=await check(f.file,f.receipt,{live:true});assert.equal(r.mode,'reviewed-stdio');assert.equal(r.locked,true);assert.equal(r.agentConnected,false)
})

test('offline check does not start even an explicitly reviewed upstream process',async t=>{
  const f=fixture(t),marker=path.join(f.root,'started'),script=path.join(f.root,'upstream.cjs')
  fs.writeFileSync(script,`require('node:fs').writeFileSync(${JSON.stringify(marker)},'started')`)
  const routes=path.join(path.dirname(f.file),'routes.json'),v=JSON.parse(fs.readFileSync(routes));v.servers[0].launch=[process.execPath,script];fs.writeFileSync(routes,JSON.stringify(v))
  await check(f.file,plan(f.file).receipt);assert.ok(!fs.existsSync(marker))
})
