'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {workspace}=require('../workspace.cjs'),{run}=require('./local-plan.cjs')
test('bounded literal plan preserves exact matching rows and rejects unsafe paths',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-plan-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 fs.writeFileSync(path.join(root,'a.lua'),'local x=1\r\nfunction foo()\r\nend\r\n')
 const ws=workspace(root),r=run(ws,{files:['a.lua'],terms:['foo','function']})
 assert.deepEqual(r.matches,[{file:'a.lua',line:2,text:'function foo()\r\n'}]);assert.match(r.files[0].digest,/^[a-f0-9]{64}$/)
 assert.throws(()=>run(ws,{files:['../secret'],terms:['x']}));assert.throws(()=>run(ws,{files:['a.lua'],terms:['']}))
 fs.writeFileSync(path.join(root,'.env'),'secret');assert.throws(()=>run(ws,{files:['.env'],terms:['secret']}))
})
test('digest omission requires an explicit boolean',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-plan-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));fs.writeFileSync(path.join(root,'a'),'x')
 const ws=workspace(root);assert.deepEqual(run(ws,{files:['a'],terms:['x'],includeDigests:false}).files,[{file:'a'}]);assert.throws(()=>run(ws,{files:['a'],terms:['x'],includeDigests:0}))
})
test('grouped results preserve lines and expose changes on a fresh read',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-plan-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 fs.writeFileSync(path.join(root,'a'),'x\r\ny\nx');fs.writeFileSync(path.join(root,'b'),'x')
 const ws=workspace(root),p={files:['a','b'],terms:['x'],format:'grouped'},a=run(ws,p)
 assert.deepEqual(a.groups,[['a',[[1,'x\r\n'],[3,'x']]],['b',[[1,'x']]]])
 fs.writeFileSync(path.join(root,'a'),'z\n');const b=run(ws,p)
 assert.notEqual(a.files[0].digest,b.files[0].digest);assert.deepEqual(b.groups,[['b',[[1,'x']]]])
 assert.throws(()=>run(ws,{...p,format:'unexpected'}))
})
test('exceeding the result cap fails without returning partial results',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-plan-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 fs.writeFileSync(path.join(root,'a'),'x\n'.repeat(201))
 assert.throws(()=>run(workspace(root),{files:['a'],terms:['x']}),/Too many matches/)
})
test('automatic format chooses the smaller serialized response',t=>{
 const {tokenCount}=require('../token-counter.cjs'),root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-plan-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 for(const data of ['nomatch\n','x\n'.repeat(100)]){
  fs.writeFileSync(path.join(root,'a'),data);const ws=workspace(root),base={files:['a'],terms:['x'],includeDigests:false}
  const rows=run(ws,base),grouped=run(ws,{...base,format:'grouped'}),auto=run(ws,{...base,format:'auto'})
  assert.equal(tokenCount(JSON.stringify(auto)),Math.min(tokenCount(JSON.stringify(rows)),tokenCount(JSON.stringify(grouped))))
 }
})
