'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {unpackTools}=require('./tool-catalog.cjs'),{tokenCount}=require('./token-counter.cjs')
for(const compact of [false,true])test('real MCP next-context '+(compact?'compact':'standard')+' preserves catalog and invalidates skill receipts',async t=>{
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-next-mcp-')),c=new Client({name:'next-context-test',version:'1'})
  t.after(async()=>{await c.close();fs.rmSync(root,{recursive:true,force:true})})
  const tools=[0,1,0,1,2,0].map((n,i)=>({name:'search_'+i,description:'collection',inputSchema:{type:'object',properties:{query:{type:'string',description:('Exact local content category '+n+' ').repeat(12)}},required:['query']},annotations:{readOnlyHint:true}}))
  fs.writeFileSync(path.join(root,'catalog.json'),JSON.stringify({tools}))
  for(let i=0;i<5;i++){
    const d=path.join(root,'skills','check-'+i);fs.mkdirSync(d,{recursive:true});fs.writeFileSync(path.join(d,'SKILL.md'),`---\nname: check-${i}\ndescription: Check project evidence and code quality; verify exact sources before edits.\n---\nBody\n`)
  }
  await c.connect(new StdioClientTransport({command:process.execPath,args:[require.resolve('./rtkx.cjs'),'mcp','--root',root,'--experimental','next-context',...(compact?['--tools','compact']:[])]}))
  async function ask(op,args){const result=await c.callTool({name:compact?'rtkx':op,arguments:compact?{op,...args}:args});assert.ok(!result.isError,result.content[0].text);return result.content[0].text}
  const packed=await ask('capture',{file:'catalog.json',view:'tools-v2',query:'collection',budgetTokens:4096})
  assert.ok(tokenCount(packed)<=4096);assert.deepEqual(unpackTools(JSON.parse(packed)),tools)
  const args={view:'skills-verified',query:'check',limit:5},first=JSON.parse(await ask('capture',args))
  const marker=JSON.parse(await ask('capture',{...args,since:first.receipt}));assert.equal(marker.unchanged,true)
  const file=path.join(root,'skills','check-0','SKILL.md');fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('edits','editZ'))
  const changed=JSON.parse(await ask('capture',{...args,since:first.receipt}));assert.notEqual(changed.receipt,first.receipt);assert.equal(changed.unchanged,undefined)
})
