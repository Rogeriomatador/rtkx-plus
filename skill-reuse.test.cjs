'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {createSkillReuse}=require('./skill-reuse.cjs'),{workspace}=require('./workspace.cjs'),{findSkills}=require('./skill-index.cjs')
function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-reuse-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  function write(name,description,body='instructions'){
    const dir=path.join(root,'skills',name);fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'SKILL.md'),`---\nname: ${name}\ndescription: ${description}\n---\n${body}\n`)
  }
  for(let i=0;i<5;i++)write('check-'+i,'Check project evidence and code quality; verify exact sources before edits.')
  return {ws:workspace(root),write,root}
}
const make=()=>createSkillReuse({count:Buffer.byteLength})
test('session receipts recover exact pages; changed same-length headers are not reused',t=>{
  const {ws,write}=fixture(t),r=make(),args={query:'check',limit:5}
  const first=JSON.parse(r.query(ws,args)),{receipt,...page}=first
  assert.deepEqual(page,findSkills(ws,args))
  assert.deepEqual(JSON.parse(r.query(ws,{...args,since:receipt})),{receipt,unchanged:true})
  // Only metadata is cached; body still must be read independently.
  write('check-0','Check project evidence and code quality; verify exact sources before edits.','new body')
  assert.equal(JSON.parse(r.query(ws,{...args,since:receipt})).unchanged,true)
  write('check-0','Check project evidence and code quality; verify exact sources before editZ.')
  const updated=JSON.parse(r.query(ws,{...args,since:receipt}))
  assert.equal(updated.unchanged,undefined);assert.notEqual(updated.receipt,receipt)
  assert.deepEqual(updated.hits,findSkills(ws,args).hits)
  assert.equal(r.stats().misses,1)
})
test('receipts cannot cross sessions, roots, queries, offsets or budgets',t=>{
  const {ws}=fixture(t),other=fixture(t).ws,r=make(),args={query:'check',limit:2},p=JSON.parse(r.query(ws,args))
  for(const [client,root,opts] of [[make(),ws,args],[r,other,args],[r,ws,{...args,query:'quality'}],[r,ws,{...args,offset:2}],[r,ws,{...args,budgetTokens:1000}]]){
    const reply=JSON.parse(client.query(root,{...opts,since:p.receipt}))
    assert.equal(reply.unchanged,undefined);assert.notEqual(reply.receipt,p.receipt)
  }
  assert.throws(()=>r.query(ws,{...args,since:'malformed'}),/receipt/)
})
test('budget includes receipt, keeps exact prefix and pagination, and fails without dropping sole hit',t=>{
  const {ws}=fixture(t),r=make(),all=findSkills(ws,{query:'check'}),args={query:'check',budgetTokens:550}
  let offset=0,rows=[]
  do{
    const text=r.query(ws,{...args,offset}),page=JSON.parse(text)
    assert.ok(Buffer.byteLength(text)<=args.budgetTokens)
    rows.push(...page.hits);offset=page.nextOffset
  }while(offset!==undefined)
  assert.deepEqual(rows,all.hits)
  assert.throws(()=>r.query(ws,{query:'check',budgetTokens:64}),/exceeds/)
})
test('request cost prevents unprofitable reuse; a lost local page can be retrieved without receipt',t=>{
  const {ws}=fixture(t),r=make(),args={query:'check',limit:1},first=JSON.parse(r.query(ws,args))
  const expensive=JSON.parse(r.query(ws,{...args,since:first.receipt},()=>100000))
  assert.deepEqual(expensive,first)
  assert.deepEqual(JSON.parse(r.query(ws,args)),first)
  assert.equal(r.stats().reused,0)
})
