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
test('automatic record detection uses file type, safe values and whole reply cost',async()=>{
  const rows=Array.from({length:300},(_,i)=>({id:1000+i,job:'task-'+String(17+i).padStart(4,'0')+' done',state:i===217?'error':'ok'}))
  for(const ext of ['json','jsonl','ndjson','JSONL']){
    const raw=ext==='json'?JSON.stringify(rows):rows.map(x=>JSON.stringify(x)).join('\n')
    const d=new Context().put(raw,'jobs.'+ext)
    const text=await auto(d,{})
    assert.deepEqual(unpack(JSON.parse(text)),rows)
    assert.ok(tokenCount(text)<tokenCount(raw))
    const filtered=JSON.parse(await auto(d,{fields:['state'],query:'error'}))
    assert.deepEqual(filtered.rows,[['218',1,'error']])
    const page=JSON.parse(await auto(d,{offset:218,limit:2}))
    assert.deepEqual(unpack(page),rows.slice(218,220))
    assert.equal(page.next,220)
  }
  for(const raw of ['[{"status":"done"}]',JSON.stringify(Array(140).fill(1)),'[{"a":1,"a":2}]']){
    const d=doc(raw)
    assert.ok((await auto(d,{})).endsWith(' raw\n'+raw))
  }
  const d=doc(JSON.stringify(rows))
  assert.equal(await auto(d,{},null,()=>1),d.id+' raw\n'+d.raw)
})
test('records budgets cover complete rows with next offsets and reject impossible replies',async()=>{
  const rows=Array.from({length:120},(_,i)=>({id:i,k:'entry_'+(i*i%317),src:i%7?0:undefined}))
  const d=doc(JSON.stringify(rows))
  const found=[]
  let offset=0
  do{
    const text=await records(d,{offset,budgetTokens:138})
    assert.ok(tokenCount(text)<=138)
    const page=JSON.parse(text)
    assert.equal(page.offset,found.length)
    assert.ok(page.n>0)
    found.push(...unpack(page))
    offset=page.next
  }while(offset!==undefined)
  assert.deepEqual(found,JSON.parse(d.raw))
  for(const budgetTokens of [null,63,32769,'120',91.1])
    await assert.rejects(records(d,{budgetTokens}),/budgetTokens/)
  await assert.rejects(records(d,{budgetTokens:120,fields:['id']}),/without fields/)
  await assert.rejects(records(doc(JSON.stringify([{body:'long '.repeat(90)}])),{budgetTokens:64}),/budgetTokens/)
})
test('scene auto and projections reject ambiguous raw keys and preserve empty names',async()=>{
  const rows=Array.from({length:30},(_,i)=>({name:'',fullPath:'Workspace.folder'+i+'.',parentName:'folder'+i}))
  const d=doc(JSON.stringify(rows))
  assert.deepEqual(unpack(JSON.parse(await auto(d,{}))),rows)
  for(const raw of ['[{"fullPath":"x","a":0,"a":1}]','{"objects_shown":[{"a":0.10000000000000001}]}','{"objects_shown":[null]}']){
    await assert.rejects(auto(doc(raw),{}),/Duplicate|precision|objects/)
    await assert.rejects(auto(doc(raw),{fields:['a']}),/Duplicate|precision|objects/)
    await assert.rejects(require('./evidence.cjs').evidence(doc(raw),{view:'select',fields:['a']}),/Duplicate|precision|objects/)
  }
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
  const limited=await call({op:'search',view:'records',id:full.id,budgetTokens:160})
  assert.ok(tokenCount(limited)<=160)
  const selected=JSON.parse(limited)
  assert.deepEqual(unpack(selected),data.slice(0,selected.n))
  assert.deepEqual(unpack(cli('--budget','160')),data.slice(0,selected.n))
  for(const args of [{op:'capture',file:'data.jsonl',view:'ranges',query:'1',budgetTokens:160},
    {op:'search',view:'records',id:full.id,budgetTokens:160,fields:['id']},
    {op:'search',view:'records',id:full.id,budgetTokens:1}]){
    assert.ok((await client.callTool({name:'rtkx',arguments:args})).isError)
  }
  const projection=JSON.parse(await call({op:'search',id:full.id,view:'records',fields:['meta.qty']}))
  assert.deepEqual(projection.rows,cli('--fields','meta.qty').rows)
  assert.deepEqual(projection.rows,[['1-227',227,3]])
  assert.equal(await call({op:'recall',id:full.id,format:'raw'}),source)
})
test('nested objects, coordinates and sparse nulls survive packing',async()=>{
  const rows=Array.from({length:160},(_,i)=>({mesh:{faces:i*6,triangles:i*12},xyz:[i,i*2,0],optional:{value:i}}))
  rows[0].optional=null
  delete rows[1].optional
  const page=JSON.parse(await records(doc(JSON.stringify(rows))))
  assert.ok(page.columns.mesh.nested)
  assert.ok(page.columns.xyz.items)
  assert.deepEqual(unpack(page),rows)
})
