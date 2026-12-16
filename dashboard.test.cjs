'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {start,snapshot}=require('./dashboard.cjs')
const {memory}=require('./memory.cjs')
function dir(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-usage-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  return root
}
test('dashboard is read only and isolates profiles and routes',async t=>{
  const root=dir(t)
  assert.throws(()=>snapshot('../x',root))
  const {server,url}=await start(['alice'],root)
  t.after(()=>server.close())
  assert.deepEqual((await (await fetch(url+'usage')).json()).rows,[])
  assert.deepEqual(fs.readdirSync(root),[])
  for(const file of ['','app.js','style.css'])assert.equal((await fetch(url+file)).status,200)
  for(const target of [url+'usage?profile=bob',url+'votes-bob.sqlite',new URL('/',url)])assert.equal((await fetch(target)).status,404)
  assert.equal((await fetch(url+'usage',{headers:{origin:'https://invalid.example'}})).status,404)
  assert.equal((await fetch(url+'usage',{method:'POST'})).status,404)
  const m=memory('alice',root),other=memory('bob',root)
  try{
    for(let i=0;i<2;i++)m.record({calls:1,requestTokens:10,replyTokens:30,sourceTokens:9},'capture','ranges')
    m.record({calls:1,requestTokens:4,replyTokens:3},'secret-query','private-mode')
    other.record({calls:1,requestTokens:999,replyTokens:87},'search','auto')
    const data=await (await fetch(url+'usage')).json()
    assert.equal(data.totals.requestTokens,24)
    assert.equal(data.rows.find(x=>x.op==='capture').calls,2)
    assert.doesNotMatch(JSON.stringify(data),/secret|private|bob|999/)
    m.clear()
    assert.deepEqual(snapshot('alice',root).rows,[])
    assert.equal(snapshot('bob',root).totals.requestTokens,999)
  }finally{m.close();other.close()}
})
test('real compact metered MCP writes the same tokens shown by usage, without source content',async t=>{
  const root=dir(t)
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
  const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
  const client=new Client({name:'local-usage',version:'1'})
  const env={...process.env,USERPROFILE:root,HOME:root}
  const file=path.join(root,'private.txt')
  fs.writeFileSync(file,'secret content')
  try{
    await client.connect(new StdioClientTransport({command:process.execPath,env,args:[require.resolve('./rtkx.cjs'),'mcp','--file',file,'--meter','o200k_base','--tools','compact','--memory','test']}))
    const call=async args=>(await client.callTool({name:'rtkx',arguments:args})).content[0].text
    assert.match(await call({op:'capture',file:'f1',view:'ranges',query:'1'}),/secret content/)
    const {usage}=JSON.parse(await call({op:'connect',usage:true}))
    const result=snapshot('test',path.join(root,'.rtkx'))
    const row=result.rows.find(x=>x.op==='capture')
    assert.equal(row.mode,'ranges')
    assert.equal(row.req,usage.requestTokens)
    assert.equal(row.reply,usage.replyTokens)
    assert.equal(row.source,usage.sourceTokens)
    assert.doesNotMatch(JSON.stringify(result),/private|secret/)
  }finally{await client.close()}
})
test('notes persist across dashboard restarts and reject foreign origins and stale writes',async t=>{
  const root=dir(t)
  const open=async name=>{
    const {url,server}=await start([name],root)
    t.after(()=>server.close())
    return url
  }
  const url=await open('alpha')
  const content={revision:0,notes:[{title:'Example',body:'[[Other]] #test'}]}
  const save=(data,origin=new URL(url).origin)=>fetch(url+'vault',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(data)})
  assert.equal((await save(content,'https://example.com')).status,404)
  assert.equal((await save({...content,notes:[{},{}]})).status,400)
  assert.equal((await save(content)).status,200)
  assert.equal((await save(content)).status,409)
  const read=async name=>(await fetch(await open(name)+'vault')).json()
  assert.deepEqual(await read('alpha'),{...content,revision:1})
  assert.deepEqual(await read('beta'),{revision:0,notes:[]})
  assert.doesNotMatch(await (await fetch(url+'usage')).text(),/Example|Other/)
})
