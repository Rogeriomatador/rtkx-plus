'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {restoreBundle}=require('./context-bundle.cjs')
for(const compact of [false,true])test('real MCP context bundle '+(compact?'compact':'standard')+' is opt-in, restores exact rows and isolates stale revisions',async t=>{
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js'),{tokenCount}=require('./token-counter.cjs')
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-bundle-mcp-')),clients=[]
  t.after(async()=>{for(const c of clients)await c.close();fs.rmSync(root,{recursive:true,force:true})})
  const nodes=[]
  for(let i=0;i<3;i++){
    const file='f'+i+'.txt';fs.writeFileSync(path.join(root,file),('Exact validation constraints and values. Revisão.\r\n').repeat(25));nodes.push({id:'n'+i,file,start:1,end:25,requires:i?['n'+(i-1)]:[]})
  }
  fs.writeFileSync(path.join(root,'plan.json'),JSON.stringify({version:1,nodes}))
  async function open(exp){const c=new Client({name:'bundle-test',version:'1'});clients.push(c);await c.connect(new StdioClientTransport({command:process.execPath,args:[require.resolve('./rtkx.cjs'),'mcp','--root',root,...(exp?['--experimental','next-context']:[]),...(compact?['--tools','compact']:[])]}));return c}
  const normal=await open(false),experimental=await open(true)
  const toolName=compact?'rtkx':'capture',args={file:'plan.json',view:'context-bundle',query:'n2'},call=(c,a)=>c.callTool({name:toolName,arguments:compact?{op:'capture',...a}:a})
  const ordinaryList=await normal.listTools(),experimentalList=await experimental.listTools()
  assert.doesNotMatch(JSON.stringify(ordinaryList),/context-bundle/);assert.match(JSON.stringify(experimentalList),/context-bundle/)
  assert.ok((await call(normal,args)).isError)
  async function ask(a){const res=await call(experimental,a);assert.ok(!res.isError,res.content[0].text);return JSON.parse(res.content[0].text)}
  const cold=await ask({...args,since:'new'}),warm=await ask({...args,since:cold.receipt});assert.equal(warm.base,cold.receipt);assert.deepEqual(restoreBundle(warm,cold),cold.nodes)
  fs.writeFileSync(path.join(root,'f1.txt'),fs.readFileSync(path.join(root,'f1.txt'),'utf8').replace('values','VALUEZ'))
  const changed=await ask({...args,since:warm.receipt});assert.deepEqual(changed.nodes.map(n=>n.id),['n1']);assert.deepEqual(restoreBundle(changed,{...warm,nodes:restoreBundle(warm,cold)}),(await ask(args)).nodes)
  // Choose a tight cap from the actual tokenizer; it must admit the first node but not all.
  const all=await ask(args),cap=Math.ceil(tokenCount(JSON.stringify(all))/2)
  const first=await ask({...args,budgetTokens:cap});assert.equal(first.complete,false);assert.ok(tokenCount(JSON.stringify(first))<=cap)
  fs.appendFileSync(path.join(root,'f1.txt'),'changed outside selected range')
  assert.ok((await call(experimental,{...args,budgetTokens:cap,offset:first.nextOffset,prior:first.revision})).isError)
  const connect=await experimental.callTool({name:compact?'rtkx':'connect',arguments:compact?{op:'connect',usage:true}:{usage:true}})
  assert.ok(!connect.isError);assert.ok(JSON.parse(connect.content[0].text).usage.contextBundle.delta>=2)
})
