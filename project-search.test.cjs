'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const {workspace}=require('./workspace.cjs')
const {projectFind}=require('./project-search.cjs')
function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-find-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const write=(name,data)=>{const f=path.join(root,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,data)}
  return {root,write,ws:workspace(root)}
}
test('cross-file literal matches carry exact one-based lines and relative paths',t=>{
  const {write,ws}=fixture(t)
  write('a.js','one\r\nhello world\r\nHELLO world')
  write('sub/b.lua','hello world\n')
  const r=projectFind(ws,'hello world')
  assert.deepEqual(r.hits.map(x=>[x.file,x.line]),[['a.js',2],['sub/b.lua',1]])
  assert.equal(r.complete,true)
})
test('never visits blocked secret paths or symlinks',t=>{
  const {write,ws,root}=fixture(t)
  for(const file of ['.env','.env.local','a.pem','node_modules/foo.js','.git/config','visible.js'])write(file,'needle')
  if(process.platform!=='win32')fs.symlinkSync(path.join(root,'.env'),path.join(root,'alias.js'))
  assert.deepEqual(projectFind(ws,'needle').hits.map(x=>x.file),['visible.js'])
})
test('reports caps and skipped binary, oversized and invalid UTF-8 files',t=>{
  const {write,ws}=fixture(t)
  write('a.txt','needle\nneedle\n')
  write('binary',Buffer.from([0,1,2]))
  write('invalid',Buffer.from([255]))
  write('oversized',Buffer.alloc(4*1024*1024+1))
  const r=projectFind(ws,'needle',1)
  assert.equal(r.complete,false);assert.equal(r.reason,'hit limit');assert.equal(r.hits.length,1)
  const all=projectFind(ws,'needle')
  assert.equal(all.complete,false);assert.equal(all.skipped,3)
})
test('preview includes literal in long rows; validates inputs',t=>{
  const {write,ws}=fixture(t)
  write('a','x'.repeat(2000)+'needle'+'y'.repeat(2000))
  const r=projectFind(ws,'needle')
  assert.ok(r.hits[0].preview.includes('needle'))
  assert.ok(r.hits[0].preview.length<=242)
  for(const q of ['', ' ', 'a\nb', 'x'.repeat(201), ['a']])assert.throws(()=>projectFind(ws,q))
  for(const n of [0,101,1.5])assert.throws(()=>projectFind(ws,'needle',n))
})
test('CLI entry uses the same bounded search',t=>{
  const {write,root}=fixture(t)
  write('a','needle')
  const {run}=require('./rtkx.cjs')
  assert.equal(JSON.parse(run(['project-find',root,'needle','1'])).hits[0].file,'a')
})
