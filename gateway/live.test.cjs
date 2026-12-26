'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
let available=true;try{require.resolve('@modelcontextprotocol/sdk/client/index.js')}catch{available=false}
const {createDemo}=require('./demo.cjs')
test('real STDIO gateway discovers menu and calls only selected fixed demo read',{skip:!available&&'MCP SDK not installed'},async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-gw-live-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const policy=createDemo(path.join(root,'demo'))
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
  const c=new Client({name:'gateway-test',version:'1'});t.after(()=>c.close())
  await c.connect(new StdioClientTransport({command:process.execPath,args:[require.resolve('./host.cjs'),policy],stderr:'pipe'}))
  const ask=async(name,args={})=>{const r=await c.callTool({name,arguments:args});assert.ok(!r.isError,r.content[0].text);return JSON.parse(r.content[0].text)}
  assert.equal((await c.listTools()).tools.length,4)
  assert.equal((await ask('gateway_menu')).options.length,2)
  const p=await ask('gateway_prepare',{option:'status',action:'check'});assert.equal(p.state,'ready')
  const result=await ask('gateway_run',{id:p.id});assert.equal(result.state,'done');assert.match(result.result.content[0].text,/fictícios/)
  const pending=await ask('gateway_prepare',{option:'preview',action:'show',arguments:{text:'sample'}})
  assert.equal((await ask('gateway_run',{id:pending.id})).state,'pending')
})
