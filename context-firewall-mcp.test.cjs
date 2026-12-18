'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
for(const compact of [false,true])test('MCP firewall opt-in, exact range, guarded raw recall '+(compact?'compact':'standard'),async t=>{
 let Client,StdioClientTransport;try{({Client}=require('@modelcontextprotocol/sdk/client/index.js'));({StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js'))}catch(e){if(e.code==='MODULE_NOT_FOUND')return t.skip('MCP SDK unavailable');throw e}
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-fw-')),clients=[]
 t.after(async()=>{for(const c of clients)await c.close();fs.rmSync(root,{recursive:true,force:true})})
 const fake='ghp_'+'Z'.repeat(36),safe='const good = 42;\n',raw=safe+'const secret = "'+fake+'";\n'
 fs.writeFileSync(path.join(root,'a.js'),raw)
 async function open(flag){const c=new Client({name:'firewall-test',version:'1'});clients.push(c);await c.connect(new StdioClientTransport({command:process.execPath,args:[require.resolve('./rtkx.cjs'),'mcp','--root',root,...(compact?['--tools','compact']:[])],env:{...process.env,RTKX_CONTEXT_FIREWALL:flag}}));return c}
 const off=await open('0'),on=await open('1')
 const call=(c,op,args)=>c.callTool({name:compact?'rtkx':op,arguments:compact?{op,...args}:args})
 assert.deepEqual(await off.listTools(),await on.listTools())
 const clean={file:'a.js',view:'ranges',query:'1'}
 const a=await call(off,'capture',clean),b=await call(on,'capture',clean)
 assert.ok(!a.isError&&!b.isError);assert.equal(a.content[0].text,b.content[0].text)
 const query={file:'a.js',view:'ranges',query:'1:2'}
 assert.match((await call(off,'capture',query)).content[0].text,new RegExp(fake))
 const result=await call(on,'capture',query);assert.equal(result.isError,true);assert.doesNotMatch(result.content[0].text,new RegExp(fake))
 const recall=await call(on,'recall',{id:JSON.parse(b.content[0].text).id,format:'raw'});assert.equal(recall.isError,true);assert.doesNotMatch(recall.content[0].text,new RegExp(fake))
 const stats=JSON.parse((await call(on,'connect',{usage:true})).content[0].text).usage
 assert.equal(stats.firewall.blocked,2);assert.ok(stats.firewallBlockedSourceBytes>0)
})
