'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
for(const compact of [false,true])test('opt-in context router MCP '+(compact?'compact':'standard'),async t=>{
 let Client,StdioClientTransport;try{({Client}=require('@modelcontextprotocol/sdk/client/index.js'));({StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js'))}catch(e){if(e.code==='MODULE_NOT_FOUND')return t.skip('MCP SDK unavailable');throw e}
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-router-mcp-')),clients=[]
 t.after(async()=>{for(const c of clients)await c.close();fs.rmSync(root,{recursive:true,force:true})})
 const source='export function a(){\n'+' // some required information\n'.repeat(80)+' return 1;\n}\n';fs.writeFileSync(path.join(root,'a.js'),source)
 async function open(exp,enabled,parser=''){const c=new Client({name:'router-test',version:'1'});clients.push(c);await c.connect(new StdioClientTransport({command:process.execPath,args:[require.resolve('./rtkx.cjs'),'mcp','--root',root,...(exp?['--experimental','next-context']:[]),...(compact?['--tools','compact']:[])],env:{...process.env,RTKX_CONTEXT_ROUTER:enabled,RTKX_CONTEXT_PARSER:parser}}));return c}
 const normal=await open(false,'1'),disabled=await open(true,'0'),enabled=await open(true,'1')
 const call=(c,args)=>c.callTool({name:compact?'rtkx':'capture',arguments:compact?{op:'capture',...args}:args})
 const q={view:'context-auto',query:['a.js:1:83'],since:'new'}
 for(const c of [normal,disabled]){assert.doesNotMatch(JSON.stringify(await c.listTools()),/context-auto/);assert.ok((await call(c,q)).isError)}
 assert.match(JSON.stringify(await enabled.listTools()),/context-auto/)
 const first=await call(enabled,q);assert.ok(!first.isError,first.content[0].text);const p=JSON.parse(first.content[0].text);assert.equal(p.files[0][2][0][2],source)
 const delta=await call(enabled,{...q,view:'range-batch',since:p.receipt});assert.ok(!delta.isError,delta.content[0].text);assert.equal(require('./range-batch.cjs').restoreRangeBatch(JSON.parse(delta.content[0].text),p).files[0][2][0][2],source)
 assert.ok((await call(enabled,{view:'context-auto',file:'a.js',query:['a']})).isError)
 assert.ok((await call(enabled,{...q,offset:1})).isError)
 if(process.env.RTKX_CONTEXT_PARSER){
  const parser=await open(true,'1',process.env.RTKX_CONTEXT_PARSER),args={view:'context-auto',file:'a.js',query:['a'],since:'new'}
  const full=await call(parser,args);assert.ok(!full.isError,full.content[0].text);const page=JSON.parse(full.content[0].text);assert.equal(page.contents[0][2],source);assert.ok(page.receipt)
  const warm=await call(parser,{...args,since:page.receipt});assert.ok(!warm.isError,warm.content[0].text);assert.equal(JSON.parse(warm.content[0].text).unchanged,true)
  const map=await call(parser,{view:'context-auto',query:['a.js']});assert.ok(!map.isError,map.content[0].text);assert.equal(JSON.parse(map.content[0].text).mode,'plan')
 }
})
