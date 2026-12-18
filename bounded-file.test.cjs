'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {readBoundedBytes}=require('./bounded-file.cjs')
function fixture(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-bounded-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return path.join(dir,'file')}
test('binary snapshot preserves bytes, empty files and exact cap',t=>{
 const f=fixture(t),b=Buffer.from([0,255,239,187,191,10]);fs.writeFileSync(f,b)
 assert.deepEqual(readBoundedBytes(f,b.length),b);assert.throws(()=>readBoundedBytes(f,b.length-1),/oversized/)
 for(const max of [NaN,Infinity,-1,4194305])assert.throws(()=>readBoundedBytes(f,max),/oversized/)
 fs.writeFileSync(f,'');assert.equal(readBoundedBytes(f,0).length,0)
 assert.throws(()=>readBoundedBytes(path.dirname(f),100),/oversized/)
})
function duringRead(fn,run){const orig=fs.readSync;let done=false;fs.readSync=function(...args){const n=orig.apply(this,args);if(!done){done=true;fn()}return n};try{return run()}finally{fs.readSync=orig}}
test('bounded snapshot rejects growth during read',t=>{
 const f=fixture(t);fs.writeFileSync(f,'abc');assert.throws(()=>duringRead(()=>fs.appendFileSync(f,'x'),()=>readBoundedBytes(f,3)),/changed/)
})
test('bounded snapshot rejects same-size rewrite even with restored mtime',t=>{
 const f=fixture(t);fs.writeFileSync(f,'abc');fs.utimesSync(f,new Date(1000),new Date(1000));
 // Force a distinct ctime where possible; the content rewrite cannot be accepted
 // merely because the byte length and old mtime were restored.
 const initial=fs.statSync(f);Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,20)
 assert.throws(()=>duringRead(()=>{fs.writeFileSync(f,'xyz');fs.utimesSync(f,initial.atime,initial.mtime)},()=>readBoundedBytes(f,3)),/changed/)
})
test('bounded snapshot rejects replacement of pathname during read', {skip:process.platform==='win32'&&'Windows may refuse renaming an open file'},t=>{
 const f=fixture(t);fs.writeFileSync(f,'abc');assert.throws(()=>duringRead(()=>{fs.renameSync(f,f+'.old');fs.writeFileSync(f,'abc')},()=>readBoundedBytes(f,3)),/changed/)
})
test('bounded snapshot refuses FIFO without opening it',{skip:process.platform==='win32'&&'POSIX FIFO only'},t=>{
 const f=fixture(t),p=require('node:child_process').spawnSync('mkfifo',[f]);assert.equal(p.status,0);assert.throws(()=>readBoundedBytes(f,100),/oversized/)
})
test('policy reader retains BOM and rejects invalid UTF-8',t=>{
 const f=fixture(t),{readBounded}=require('./mcp-gateway.cjs');fs.writeFileSync(f,'\ufeff{}');assert.equal(readBounded(f,10),'\ufeff{}');fs.writeFileSync(f,Buffer.from([255]));assert.throws(()=>readBounded(f,10))
})
test('canonical mode refuses symbolic aliases but local config can use one',{skip:process.platform==='win32'&&'Symlink creation may require privilege'},t=>{
 const f=fixture(t),alias=f+'.link';fs.writeFileSync(f,'abc');fs.symlinkSync(f,alias)
 assert.throws(()=>readBoundedBytes(alias,3,{canonical:true}),/changed/)
 assert.equal(readBoundedBytes(alias,3).toString(),'abc')
})
