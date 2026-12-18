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
