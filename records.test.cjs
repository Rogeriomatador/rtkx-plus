'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {Context}=require('./context.cjs')
const {records,parseRecordsJson}=require('./records.cjs')
const {unpack,auto}=require('./auto.cjs')
const {tokenCount}=require('./context-governor.cjs')
const doc=raw=>new Context().put(raw,'data.json')
const data=Array.from({length:227},(_,i)=>({
  id:2300+i*2,mode:i%3?'active':'busy',city:'São Paulo',value:i%5,fullPath:'folder : 🚀 / '+i+' updated',
  ['__proto__']:null,meta:{qty:3},note:[':','x\\"y',null][i%3]
}))
test('record views preserve JSON values, repeated columns, ordinal pages and physical raw lines',async()=>{
  for(const raw of [JSON.stringify(data),JSON.stringify(data,null,2),'\uFEFF'+data.map(x=>JSON.stringify(x)).join('\r\n')+'\r\n']){
    const d=doc(raw),before=[...d.rows],all=[]
    let offset=0
    do{
      const text=await records(d,{offset,limit:70}),page=JSON.parse(text)
      assert.equal(page.offset,all.length)
      assert.equal(page.total,data.length)
      assert.equal(page.id,d.id)
      assert.ok(tokenCount(text)<tokenCount(JSON.stringify(data.slice(offset,offset+page.n))))
      all.push(...unpack(page))
      offset=page.next
    }while(offset!==undefined)
    assert.deepEqual(all,data)
    assert.deepEqual(d.rows,before)
    assert.equal(d.raw,raw)
  }
})
test('ordinary JSON with missing keys, empty records and literal markers is not normalized away',async()=>{
  const rows=[{v:null},{},{v:0},{v:false},{v:{missing:true}},{v:{literal:['x']}},{['__proto__']:{x:0}}]
  const d=doc(JSON.stringify(rows))
  assert.deepEqual(unpack(JSON.parse(await records(d))),rows)
  const opts={fields:['v'],limit:1}
  const first=JSON.parse(await records(d,opts))
  assert.deepEqual(first.rows,[['1',1,null]])
  assert.equal(first.next,1)
  const same=JSON.parse(await records(d,{...opts,prior:first.receipt}))
  assert.ok(same.viewUnchanged)
  rows[4].v={different:true}
  const changed=JSON.parse(await records(doc(JSON.stringify(rows)),{...opts,prior:first.receipt}))
  assert.notEqual(changed.receipt,first.receipt)
  assert.deepEqual(unpack(JSON.parse(await records(doc('[]')))),[])
})
test('record view rejects ambiguous JSON, duplicate names and lossy numbers, including projected data',async()=>{
  for(const raw of ['[{"x":1,"x":2}]','[{"nested":{"x":0,"\\u0078":1}}]',
    '[{"name":"ok","n":9007199254740993}]','[{"n":0.10000000000000001}]',
    '[{"n":1e-900}]','[{"n":-0}]','[{"n":1e400}]','[null]','[11,12]','bad','{}\n\n{}\n','']){
    await assert.rejects(records(doc(raw)))
    await assert.rejects(records(doc(raw),{fields:['name']}))
  }
  assert.deepEqual(parseRecordsJson('{"v":[1.2300e-2,2.0,-1e3,0.500],"s":"x:y"}'),{v:[.0123,2,-1000,.5],s:'x:y'})
  await assert.rejects(records(doc('[{}]'),{query:'x'}),/fields/)
  await assert.rejects(records(doc('[{}]'),{limit:0}),/page/)
})
test('Studio warning, Blender header and path reconstruction survive vector selection',async()=>{
  const rows=Array.from({length:100},(_,i)=>({name:'Box'+i,fullPath:'Workspace.Set.Box'+i,parentName:'Set',width:i*21}))
  const tree=doc('Note: upstream truncated\n'+JSON.stringify(rows))
  const chosen=JSON.parse(await records(tree))
  assert.equal(chosen.warning,'Note: upstream truncated')
  assert.deepEqual(unpack(chosen),rows)
  assert.ok(tokenCount(JSON.stringify(chosen))<=tokenCount(await auto(tree,{},null,tokenCount)))
  const blender=doc('RTKX_BLENDER_REPORT '+JSON.stringify({objects_shown:rows,objects_omitted:10}))
  const scene=JSON.parse(await records(blender))
  assert.deepEqual(scene.header,{objects_omitted:10})
  assert.deepEqual(unpack(scene),rows)
})
test('real CLI and MCP agree on all records and grouped selections, raw remains recoverable',async t=>{
  const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
  const {execFileSync}=require('node:child_process')
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-data-'))
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
  const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
  const client=new Client({name:'record-test',version:'1'})
  t.after(async()=>{await client.close();fs.rmSync(root,{recursive:true,force:true})})
  const source=data.map(x=>JSON.stringify(x)).join('\n')
  const file=path.join(root,'data.jsonl')
  fs.writeFileSync(file,source)
  const cli=(...args)=>JSON.parse(execFileSync(process.execPath,[require.resolve('./rtkx.cjs'),'records',file,...args],{encoding:'utf8'}))
  assert.deepEqual(unpack(cli('17','2')),data.slice(2,19))
  const config=JSON.parse(require('./rtkx.cjs').run(['config','--root',root,'--tools','compact']))
  await client.connect(new StdioClientTransport(config.mcpServers.rtkx))
  const call=async args=>{
    const reply=await client.callTool({name:'rtkx',arguments:args})
    assert.ok(!reply.isError,reply.content[0].text)
    return reply.content[0].text
  }
  const full=JSON.parse(await call({op:'capture',file:'data.jsonl',view:'records'}))
  assert.deepEqual(unpack(full),data)
  const projection=JSON.parse(await call({op:'search',id:full.id,view:'records',fields:['meta.qty']}))
  assert.deepEqual(projection.rows,cli('--fields','meta.qty').rows)
  assert.deepEqual(projection.rows,[['1-227',227,3]])
  assert.equal(await call({op:'recall',id:full.id,format:'raw'}),source)
})
