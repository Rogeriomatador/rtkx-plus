'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {encode,expand}=require('./response-codec.cjs')
const {tokenCount}=require('./context-governor.cjs')
const wrap=text=>JSON.stringify({content:[{type:'text',text}]})
test('exact line runs preserve errors, CRLF, blank lines, Unicode and final line',()=>{
  const raw=wrap('Error: same failure\r\n'.repeat(100)+'\r\n日本語\n'.repeat(50)+'last')
  const packed=encode(raw)
  assert.equal(JSON.parse(packed).encoding,'line-runs')
  assert.equal(expand(packed),raw)
  assert.ok(tokenCount(packed)<tokenCount(raw))
})
test('uniform JSON records preserve exact inner text, null and unusual property names',()=>{
  const rows=Array.from({length:100},(_,i)=>JSON.parse('{"__proto__":null,"long_property_name":'+i+',"status":"ok"}'))
  const raw=wrap(JSON.stringify(rows))
  const packed=encode(raw)
  assert.equal(JSON.parse(packed).encoding,'table')
  assert.equal(expand(packed),raw)
  assert.ok(tokenCount(packed)<tokenCount(raw))
})
test('passes through errors, structured metadata, images, noncanonical data and small responses',()=>{
  for(const result of [
    {content:[{type:'text',text:'x'.repeat(1000)}],isError:true},
    {content:[{type:'text',text:'x'.repeat(1000)}],structuredContent:{a:1}},
    {content:[{type:'image',data:'aaa',mimeType:'image/png'}]},
    {content:[{type:'text',text:'ok',annotations:{audience:['user']}}]},
    {content:[{type:'text',text:'ok'}]}
  ]){
    const raw=JSON.stringify(result)
    assert.equal(encode(raw),raw)
  }
  const raw=wrap('hello\n'.repeat(100))
  assert.equal(encode(JSON.stringify(JSON.parse(raw),null,2)),JSON.stringify(JSON.parse(raw),null,2))
  const unsafe=wrap('[{"id":9007199254740993},{"id":9007199254740993}]')
  assert.equal(encode(unsafe),unsafe)
})
test('refuses malformed and oversized expansions',()=>{
  const pack=r=>JSON.stringify({format:'rtkx-result-v1',encoding:'line-runs',runs:r})
  for(const r of [[[9999999,'x']],[[1.2,'x']],[[3,42]],[[4096,'x'.repeat(1000)]]])
    assert.throws(()=>expand(pack(r)),/Invalid or oversized/)
  assert.throws(()=>expand(JSON.stringify({format:'rtkx-result-v1',encoding:'table',keys:['a','a'],rows:[[1,2]]})),/invalid/)
  assert.throws(()=>expand(' '.repeat(131073)),/128 KiB/)
})
test('CLI round trip and MCP snapshot recovery',async t=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-result-'))
  const {run}=require('./rtkx.cjs')
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
  const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
  const client=new Client({name:'response-test',version:'1'})
  t.after(async()=>{await client.close();fs.rmSync(root,{recursive:true,force:true})})
  const raw=wrap('same error\r\n'.repeat(120))
  fs.writeFileSync(path.join(root,'result.json'),raw)
  const packed=run(['result-compact',path.join(root,'result.json')]).trimEnd()
  fs.writeFileSync(path.join(root,'packed.json'),packed)
  assert.equal(run(['result-expand',path.join(root,'packed.json')]).trimEnd(),raw)
  const cfg=JSON.parse(run(['config','--root',root,'--tools','compact']))
  await client.connect(new StdioClientTransport(cfg.mcpServers.rtkx))
  const call=async args=>client.callTool({name:'rtkx',arguments:args})
  const response=await call({op:'capture',file:'result.json',view:'result'})
  assert.ok(!response.isError,response.content[0].text)
  const page=JSON.parse(response.content[0].text)
  assert.equal(expand(JSON.stringify(page.result)),raw)
  const original=await call({op:'recall',id:page.id,format:'raw'})
  assert.equal(original.content[0].text,raw)
})
