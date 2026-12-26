'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {workspace}=require('./workspace.cjs'),{findSkills}=require('./skill-index.cjs')
const {writeFixture,cases}=require('./scripts/skill-adaptive-fixture.cjs')
function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-adaptive-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  writeFixture(root)
  return workspace(root)
}
test('adaptive first-page width: exact, lexical ambiguity, ties, sparse, empty and explicit overrides',t=>{
  const ws=fixture(t),auto=(query,extra={})=>findSkills(ws,{query,...extra},true)
  assert.equal(auto('token-audit').hits.length,1)
  assert.equal(auto('revisao codigo').hits.length,2)
  assert.equal(auto('deploy').hits.length,5)
  assert.equal(auto('review').hits.length,3) // duplicate exact names are not silently disambiguated
  assert.equal(auto('autenticacao').hits.length,1)
  assert.equal(auto('').hits.length,5)
  assert.equal(auto('astronomia espectral').hits.length,0)
  assert.equal(auto('deploy',{limit:5}).hits.length,5)
  assert.deepEqual(auto('deploy',{limit:5}),findSkills(ws,{query:'deploy'}))
  for(const limit of [null,0,11,'auto'])assert.throws(()=>auto('deploy',{limit}),/limit/)
})
test('every adaptive page is a stable ranked prefix; all fixtures preserve exact target reachability',t=>{
  const ws=fixture(t)
  for(const {id,query,target} of cases){
    const collect=adaptive=>{
      const hits=[];let offset=0,page
      do{
        page=findSkills(ws,{query,offset,...(adaptive?{}:{limit:10})},adaptive)
        hits.push(...page.hits)
        if(page.nextOffset!==undefined)assert.equal(page.nextOffset,hits.length,id)
        offset=page.nextOffset
      }while(offset!==undefined)
      assert.equal(hits.length,page.matched,id)
      return hits
    }
    const hits=collect(true)
    assert.deepEqual(hits,collect(false),id)
    if(target)assert.ok(hits.some(x=>x.file===target),id)
    else assert.deepEqual(hits,[],id)
    assert.ok(hits.every(x=>!Object.hasOwn(x,'score')&&!x.description.includes('Unique marker:')),id)
  }
})
test('adaptive discovery refreshes after edits, ignores hidden bodies and refuses symlinked skills',t=>{
  const ws=fixture(t),query='autenticacao'
  const file=path.join(ws.root,'skills/seguranca/SKILL.md')
  assert.equal(findSkills(ws,{query},true).hits.length,1)
  fs.writeFileSync(file,'---\nname: segurança\ndescription: permissões\n---\nautenticacao\n')
  assert.equal(findSkills(ws,{query},true).matched,0)
  // Windows symlink creation can require privileges; other assertions still run.
  try{fs.symlinkSync(path.dirname(file),path.join(ws.root,'skills/linked'),'junction')}
  catch(e){if(['EPERM','EACCES','ENOSYS'].includes(e.code))return;throw e}
  const page=findSkills(ws,{query:'permissoes'},true)
  assert.equal(page.matched,1)
  assert.ok(page.skipped>=1)
})
test('CLI auto is opt-in and does not alter numeric limit behavior',t=>{
  const ws=fixture(t),{run}=require('./rtkx.cjs')
  const call=(...args)=>JSON.parse(run(['skills-find',ws.root,'deploy',...args]))
  assert.equal(call().hits.length,5)
  assert.equal(call('auto').hits.length,5)
  assert.equal(call('2').hits.length,2)
  assert.equal(call('auto','3').hits.length,2)
  assert.equal(JSON.parse(run(['skills-find',ws.root,'token-audit','auto'])).hits.length,1)
})
test('warm reuse of a selected skill requires identical fresh view and source',t=>{
  const ws=fixture(t),{Context}=require('./context.cjs'),{checkView}=require('./view-reuse.cjs')
  const file=findSkills(ws,{query:'token-audit'},true).hits[0].file
  const full=ws.resolve(file),raw=fs.readFileSync(full,'utf8'),ctx=new Context()
  const query='1:'+raw.match(/[^\n]*\n|[^\n]+$/g).length,args={file,view:'ranges',query}
  const doc=ctx.put(raw,file,'file:'+full),text=ctx.ranges(doc.id,query)
  assert.equal(checkView(doc,null,args,text),false)
  assert.deepEqual(JSON.parse(text).ranges[0][2],raw)
  const again=ctx.put(fs.readFileSync(full,'utf8'),file,'file:'+full)
  assert.equal(checkView(again,doc,{...args,since:doc.id},ctx.ranges(again.id,query)),true)
  fs.writeFileSync(full,raw.replace('Confirm prerequisites','Change prerequisites'))
  const updated=ctx.put(fs.readFileSync(full,'utf8'),file,'file:'+full)
  assert.equal(checkView(updated,doc,{...args,since:doc.id},ctx.ranges(updated.id,query)),false)
  assert.notEqual(updated.id,doc.id)
  const another=ctx.put(raw,file,'other-source')
  assert.equal(checkView(another,doc,args,ctx.ranges(another.id,query)),false)
})
