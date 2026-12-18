'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
for(const compact of [false,true])test('optional symbol MCP '+(compact?'compact':'standard')+' is gated and exact',{skip:!process.env.RTKX_CONTEXT_PARSER&&'Optional parser not configured'},async t=>{
  let Client,StdioClientTransport;try{({Client}=require('@modelcontextprotocol/sdk/client/index.js'));({StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js'))}catch(e){if(e.code==='MODULE_NOT_FOUND')return t.skip('MCP SDK unavailable');throw e}
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-symbol-mcp-')),clients=[]
  t.after(async()=>{for(const c of clients)await c.close();fs.rmSync(root,{recursive:true,force:true})})
  fs.writeFileSync(path.join(root,'a.js'),"export function a(){ return 42; }\n");fs.writeFileSync(path.join(root,'b.js'),'export const b = 1;\r\n')
  async function open(exp,parser){const c=new Client({name:'symbol-test',version:'1'});clients.push(c);await c.connect(new StdioClientTransport({command:process.execPath,args:[require.resolve('./rtkx.cjs'),'mcp','--root',root,...(exp?['--experimental','next-context']:[]),...(compact?['--tools','compact']:[])],env:{...process.env,RTKX_CONTEXT_PARSER:parser}}));return c}
  const normal=await open(false,process.env.RTKX_CONTEXT_PARSER),disabled=await open(true,''),enabled=await open(true,process.env.RTKX_CONTEXT_PARSER)
  const args={view:'symbol-context',file:'a.js',query:'a'};const call=(c,a)=>c.callTool({name:compact?'rtkx':'capture',arguments:compact?{op:'capture',...a}:a})
  for(const c of [normal,disabled]){assert.doesNotMatch(JSON.stringify(await c.listTools()),/symbol-context/);assert.ok((await call(c,args)).isError)}
  assert.match(JSON.stringify(await enabled.listTools()),/symbol-context/)
  const r=await call(enabled,args);assert.ok(!r.isError,r.content[0].text);assert.equal(JSON.parse(r.content[0].text).contents[0][2],'export function a(){ return 42; }\n')
  assert.ok((await call(enabled,{...args,since:'new'})).isError)
  assert.ok((await call(enabled,{...args,prior:'0'.repeat(64)})).isError)
  assert.equal(JSON.parse((await call(enabled,{...args,view:'symbol-plan'})).content[0].text).mode,'plan')
  assert.ok((await call(enabled,{...args,budgetTokens:64})).isError)
})
