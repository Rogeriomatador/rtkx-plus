'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const {Context}=require('./context.cjs')
const {delta,audit}=require('./insights.cjs')
const {memory}=require('./memory.cjs')
function tmp(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-next-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  return dir
}
test('preferences survive restart and line movement, but not a source or content change',t=>{
  const root=tmp(t), m=memory('local',root)
  const ctx=new Context(m),d=ctx.put('task original\ntask private-data\n','a')
  ctx.feedback(d.id,2,'task',1)
  m.close()
  const restored=memory('local',root),c=new Context(restored)
  const best=(s,k)=>c.search(c.put(s,k).id,'task',1)
  const shifted='hello\ntask original\ntask private-data\n'
  assert.match(best(shifted,'a'),/3 task private-data/)
  assert.match(best(shifted,'b'),/2 task original/)
  assert.match(best(shifted.replace('private-data','new'),'a'),/2 task original/)
  restored.clear()
  assert.match(best(shifted,'a'),/2 task original/)
  restored.close()
  for(const f of fs.readdirSync(root))assert.equal(fs.readFileSync(path.join(root,f)).includes('private-data'),false)
})
test('diff can reconstruct CRLF, insertions, deletions and last line without newline',()=>{
  const c=new Context(), a=c.put('first\r\nsecond\r\nthird\r\nlast','f')
  const b=c.put('first\r\nnew\r\nthird\r\nadded\r\n','f')
  const changes=JSON.parse(delta(a,b).split('\n')[1])
  const rows=a.rows.slice()
  for(const [op,pos,n] of changes.filter(x=>x[0]==='-').reverse()) rows.splice(pos-1,n)
  for(const [op,pos,lines] of changes.filter(x=>x[0]==='+'))rows.splice(pos-1,0,...lines)
  assert.equal(rows.join(''),b.raw)
  assert.match(delta(b,b),/unchanged/)
  assert.throws(()=>delta(b,c.put('other','g')))
  assert.match(delta(a,c.put('z\n'.repeat(3000),'f')),/refresh/)
})
test('merged anchors preserve exact text and missing literals',()=>{
  const c=new Context(),d=c.put('alpha\r\nbeta\r\nç\r\nfour\nfive','f')
  const output=c.search(d.id,['five','alpha','beta','missing'],1,0,2)
  assert.ok(output.endsWith('anchors=[5,1,2,null]\n[1:3]\nalpha\r\nbeta\r\nç\r\n\n[5:5]\nfive'))
  assert.throws(()=>c.search(d.id,['a'],1,0,999))
  assert.match(c.search(c.put('Note: truncated\n[{"fullPath":"foo","className":"Model"}]','tree').id,'foo',1,0,1),/truncated/)
})
test('partial reports preserve scope, unknown evaluated values and totals',()=>{
  const d=new Context().put(JSON.stringify({objects_omitted:5,objects_shown:[
    {name:'A',type:'MESH',mesh:{faces:10,triangles:12},uv_layers:0},
    {name:'B',type:'MESH',mesh:{faces:2},evaluated:{faces:40,triangles:70}}]}),'a')
  const output=audit(d,1)
  assert.match(output,/omitted=5/)
  const stats=JSON.parse(output.split('\n')[1])
  assert.equal(stats.baseFaces,12)
  assert.equal(stats.evaluatedObjects,1)
  assert.equal(stats.topByFaces[1][1],'B')
  assert.equal(stats.triangles,82)
})
test('guide entries have a source, a check and a distinct searchable key',()=>{
  const cards=require('./guides.json')
  assert.equal(new Set(cards.map(c=>c.id)).size,cards.length)
  for(const card of cards){
    assert.ok(card.check && card.question.endsWith('?') && card.method)
    assert.ok(['create.roblox.com','docs.blender.org','nodejs.org','developer.mozilla.org','docs.python.org'].includes(new URL(card.source).hostname))
    assert.ok(require('./guide.cjs').guide(card.id,1).startsWith(card.id+'\n'))
  }
})
test('compact stdio client verifies connection, exact recall, refresh, stats and prompt',async t=>{
  const f=path.join(tmp(t),'demo.txt')
  fs.writeFileSync(f,'A\nB\nC')
  const cfg=JSON.parse(require('./rtkx.cjs').run(['config','--file',f,'--tools','compact','--meter','o200k_base']))
  const client=new Client({name:'rtkx-test',version:'1'})
  t.after(()=>client.close())
  await client.connect(new StdioClientTransport(cfg.mcpServers.rtkx))
  const call=async(op,props={})=>{
    const res=await client.callTool({name:'rtkx',arguments:{op,...props}})
    assert.ok(!res.isError,res.content[0].text)
    return res.content[0].text
  }
  assert.equal(JSON.parse(await call('connect')).studio,'not configured')
  assert.equal((await client.listPrompts()).prompts[0].name,'connect-rtkx')
  assert.match((await client.getPrompt({name:'connect-rtkx'})).messages[0].content.text,/conexão/i)
  const view=await call('capture',{file:'f1',query:'B',take:2})
  assert.ok(view.endsWith('\nB\nC'))
  const id=view.split(' ')[0]
  fs.writeFileSync(f,'A\nD\nC')
  assert.match(await call('capture',{file:'f1',since:id}),/D/)
  assert.equal(await call('recall',{id,format:'raw'}),'A\nB\nC')
  const usage=JSON.parse(await call('connect',{usage:true})).priorUsage
  assert.equal(usage.captures,2)
  assert.ok(usage.replyTokens>usage.sourceTokens)
  assert.ok((await client.callTool({name:'rtkx',arguments:{op:'studio',source:'execute_luau'}})).isError)
})
