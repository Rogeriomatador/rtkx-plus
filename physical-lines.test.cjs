'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {splitPhysicalLines,countPhysicalLines,physicalSpans,slicePhysicalLines}=require('./physical-lines.cjs')
const oracle=s=>s.match(/[^\n]*\n|[^\n]+$/g)||[]
test('physical line contract preserves LF, CRLF, BOM, Unicode and no final newline',()=>{
 for(const s of ['', '\n','\n\n','a\n','a','\ufeffa\r\nb\r\nc','a\rb\u2028c\u2029d','🚀\n\n終']){
  const rows=oracle(s);assert.deepEqual(splitPhysicalLines(s),rows);assert.equal(countPhysicalLines(s),rows.length)
  for(let a=1;a<=rows.length;a++)for(let b=a;b<=rows.length;b++){
   assert.equal(slicePhysicalLines(s,a,b),rows.slice(a-1,b).join(''))
   assert.equal(s.slice(...physicalSpans(s,[[a,b]])[0]),rows.slice(a-1,b).join(''))
  }
 }
})
test('deterministic generated Unicode windows match independent original splitter',()=>{
 const parts=['\n','\r','\r\n','a','🚀','\u2028','\ufeff','\u2029','é',''];let seed=182
 const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n}
 for(let i=0;i<300;i++){
  const s=Array.from({length:rand(250)},()=>parts[rand(parts.length)]).join(''),rows=oracle(s)
  assert.equal(countPhysicalLines(s),rows.length)
  if(!rows.length)continue
  const a=rand(rows.length)+1,b=a+rand(rows.length-a+1),expected=rows.slice(a-1,b).join('')
  assert.equal(slicePhysicalLines(s,a,b),expected);assert.equal(s.slice(...physicalSpans(s,[[a,b]])[0]),expected)
 }
})
test('limits still inspect unselected tail; bounded counts stop after cap',()=>{
 const text='a\n'.repeat(100001)
 assert.equal(countPhysicalLines(text,100000),100001)
 assert.equal(countPhysicalLines(text,10),11)
 assert.throws(()=>physicalSpans(text,[[1,1]]),/line limit/)
 assert.deepEqual(physicalSpans('a\nb\nc',[[1,1],[3,3]]),[[0,2],[4,5]])
 assert.deepEqual(physicalSpans('a\n',[[2,2]]),[])
})
test('slice refuses invalid or missing rows, including phantom trailing row',()=>{
 for(const [a,b] of [[0,1],[1,0],[1,3],[2,2],[1.5,2],[1,Infinity]])assert.throws(()=>slicePhysicalLines('x\n',a,b))
 assert.throws(()=>slicePhysicalLines('',1,1))
})
test('source reader is shared without loading manifest engine; historical export remains compatible',()=>{
 const {spawnSync}=require('node:child_process')
 const p=spawnSync(process.execPath,['-e',`const assert=require('node:assert/strict');const reader=require('./source-reader.cjs');require('./range-batch.cjs');require('./virtual-context.cjs');require('./dependency-context.cjs');assert.equal(require.cache[require.resolve('./context-bundle.cjs')],undefined);assert.equal(require('./context-bundle.cjs').readText,reader.readText)`],{cwd:__dirname,encoding:'utf8'})
 assert.equal(p.status,0,p.stderr)
})
test('shared source reader retains byte, UTF-8 and workspace restrictions',t=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{createHash}=require('node:crypto')
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-reader-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const {workspace}=require('./workspace.cjs'),{readText}=require('./source-reader.cjs'),ws=workspace(root)
 const data=Buffer.from('\ufeffa🚀\r\nb');fs.writeFileSync(path.join(root,'a'),data)
 assert.deepEqual(readText(ws,'a',data.length),{text:data.toString('utf8'),bytes:data.length,digest:createHash('sha256').update(data).digest('hex')})
 assert.throws(()=>readText(ws,'a',data.length-1),/budget/)
 fs.writeFileSync(path.join(root,'bad'),Buffer.from([0xff]));assert.throws(()=>readText(ws,'bad',10),/UTF-8/)
 fs.writeFileSync(path.join(root,'.env'),'secret');assert.throws(()=>readText(ws,'.env',10),/Blocked/)
 assert.throws(()=>readText(ws,'../outside',10),/canonical/)
 if(process.platform!=='win32'){fs.symlinkSync(path.join(root,'a'),path.join(root,'alias'));assert.throws(()=>readText(ws,'alias',100),/aliases/)}
})
