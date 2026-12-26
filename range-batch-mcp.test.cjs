'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {restoreRangeBatch}=require('./range-batch.cjs')
for(const compact of [false,true])test('real MCP range batch '+(compact?'compact':'standard')+' is opt-in, exact and bounded',async t=>{
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js'),{tokenCount}=require('./token-counter.cjs')
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-range-mcp-')),clients=[]
  t.after(async()=>{for(const c of clients)await c.close();fs.rmSync(root,{recursive:true,force:true})})
  const rows=Array.from({length:40},(_,i)=>`// exact contract ${i}: validation limits and application behavior revisão\r\n`)
  fs.writeFileSync(path.join(root,'a.txt'),rows.join(''));fs.writeFileSync(path.join(root,'b.txt'),rows.join(''))
  async function open(exp){const c=new Client({name:'range-batch-test',version:'1'});clients.push(c);await c.connect(new StdioClientTransport({command:process.execPath,args:[require.resolve('./rtkx.cjs'),'mcp','--root',root,...(exp?['--experimental','next-context']:[]),...(compact?['--tools','compact']:[])]}));return c}
  const normal=await open(false),exp=await open(true)
  const args={view:'range-batch',query:['a.txt:1:40','b.txt:1:40']}
  const call=(c,a)=>c.callTool({name:compact?'rtkx':'capture',arguments:compact?{op:'capture',...a}:a})
  assert.doesNotMatch(JSON.stringify(await normal.listTools()),/range-batch/);assert.match(JSON.stringify(await exp.listTools()),/range-batch/)
  assert.ok((await call(normal,args)).isError)
  async function ask(a){const res=await call(exp,a);assert.ok(!res.isError,res.content[0].text);return JSON.parse(res.content[0].text)}
  const cold=restoreRangeBatch(await ask({...args,since:'new'})),warm=await ask({...args,since:cold.receipt})
  assert.equal(warm.base,cold.receipt);assert.deepEqual(restoreRangeBatch(warm,cold).files,cold.files)
  const changed=[...rows];changed[1]='new contract\r\n';changed[37]='other change\r\n';fs.writeFileSync(path.join(root,'a.txt'),changed.join(''))
  const delta=await ask({...args,since:warm.receipt}),restored=restoreRangeBatch(delta,restoreRangeBatch(warm,cold))
  assert.equal(delta.base,warm.receipt);assert.deepEqual(restored.files,(await ask(args)).files)
  const cap=tokenCount(JSON.stringify(await ask(args)))
  assert.ok(tokenCount(JSON.stringify(await ask({...args,budgetTokens:cap})))<=cap)
  assert.ok((await call(exp,{...args,budgetTokens:64})).isError)
  assert.ok((await call(exp,{...args,file:'a.txt'})).isError)
  const connect=await exp.callTool({name:compact?'rtkx':'connect',arguments:compact?{op:'connect',usage:true}:{usage:true}})
  assert.ok(!connect.isError);assert.ok(JSON.parse(connect.content[0].text).usage.rangeBatch.delta>=2)
})
