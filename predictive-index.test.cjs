'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {workspace}=require('./workspace.cjs'),{createRangeBatch,restoreRangeBatch}=require('./range-batch.cjs'),{createPredictiveIndex}=require('./predictive-index.cjs')
function fixture(t,options={}){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-predict-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const text='\uFEFFprimeira 🚀\r\n'+'é\n'.repeat(60)+'última sem LF',write=(file,data)=>fs.writeFileSync(path.join(root,file),data)
  write('a.txt',text);write('b.txt',text)
  const ws=workspace(root),predictor=createPredictiveIndex(options),make=p=>{let id=0;return createRangeBatch({count:Buffer.byteLength,receiptFactory:()=> (++id).toString(16).padStart(32,'0'),predictor:p})}
  const ref=make(),server=make(predictor),a=['a.txt:1:5'],b=['a.txt:30:62']
  function ask(query=a,opts={},w=ws){const seen=[];const args={query,...opts},expected=ref.render(w,args),actual=server.render(w,args,undefined,{observeSource:(raw,n)=>seen.push(n)});assert.equal(actual,expected);return {actual,seen}}
  return {root,ws,write,text,predictor,ref,server,a,b,ask}
}
test('adaptive preparation learns file reuse across alternate ranges and keeps all wire bytes equal',t=>{
  const f=fixture(t);for(let i=0;i<16;i++)f.ask(i%2?f.b:f.a)
  const s=f.predictor.stats();assert.ok(s.correct>=8);assert.ok(s.indexHits>=8);assert.ok(s.built< s.indexHits);assert.equal(s.wrong,0);assert.ok(s.pendingBytes<=512*1024)
  assert.deepEqual(Object.keys(f.server.stats()).sort(),[...Object.keys(f.ref.stats()),'prediction'].sort())
})
test('cold and warm delta receipts reconstruct exact Unicode and missing final newline',t=>{
  const f=fixture(t);let base
  for(let i=0;i<12;i++){const page=JSON.parse(f.ask(f.b,{since:base?.receipt??'new'}).actual);base=restoreRangeBatch(page,page.base?base:undefined)}
  f.write('a.txt',f.text.replace('primeira','SEGUNDA!').replace('é\né\n','x\ny\n'))
  const page=JSON.parse(f.ask(f.b,{since:base.receipt}).actual);base=restoreRangeBatch(page,page.base?base:undefined)
  assert.equal(base.files[0][2][0][2],f.text.replace('primeira','SEGUNDA!').replace('é\né\n','x\ny\n').match(/[^\n]*\n|[^\n]+$/g).slice(29,62).join(''))
  assert.equal(f.predictor.stats().stale,1)
})
test('same length and restored mtime still invalidate by fresh full-file digest',t=>{
  const f=fixture(t,{mode:'reactive'});f.ask();f.ask();const p=path.join(f.root,'a.txt'),st=fs.statSync(p);f.write('a.txt',f.text.replace('primeira','PRIMEIRA'));fs.utimesSync(p,st.atime,st.mtime)
  assert.match(f.ask().actual,/PRIMEIRA/);assert.equal(f.predictor.stats().stale,1)
})
test('wrong predictions are discarded, without extra reads or responses',t=>{
  const f=fixture(t);for(let i=0;i<10;i++)f.ask(i%2?f.b:f.a)
  assert.equal(f.ask(['b.txt:1:1']).seen.length,1);assert.ok(f.predictor.stats().wrong>=1)
})
test('never prefetch a file not explicitly requested, even when predicted',t=>{
  const f=fixture(t),multi=[...f.b,'b.txt:1:1'];for(let i=0;i<8;i++)f.ask(i%2?multi:f.a)
  fs.unlinkSync(path.join(f.root,'b.txt'));assert.equal(f.ask(f.a).seen.length,1)
  assert.throws(()=>f.server.render(f.ws,{query:multi}));assert.equal(f.predictor.stats().pendingBytes,0);assert.equal(f.predictor.stats().states,0)
})
test('TTL, clock rollback and scope changes invalidate prepared indexes',t=>{
  let clock=0;const f=fixture(t,{mode:'reactive',now:()=>clock,ttlMs:10});f.ask();clock=10;f.ask();assert.equal(f.predictor.stats().expired,1);clock=9;f.ask();assert.equal(f.predictor.stats().expired,2)
  const g=fixture(t);f.ask(f.a,{},g.ws);assert.equal(f.predictor.stats().indexHits,0)
})
test('bounded memory and state; oversize indexes skip preparation',t=>{
  const f=fixture(t,{mode:'reactive',maxBytes:16});for(let i=0;i<8;i++)f.ask();assert.equal(f.predictor.stats().pendingBytes,0);assert.equal(f.predictor.stats().built,0)
  const g=fixture(t,{maxStates:3});for(let i=1;i<=15;i++){g.write(`file${i}.txt`,g.text);g.ask([`file${i}.txt:1`])};assert.equal(g.predictor.stats().states,3)
})
test('invalid arguments, blocked paths and budget failures never train a sequence',t=>{
  const f=fixture(t,{mode:'reactive'});f.ask();for(const args of [{query:[]},{query:['.env:1']},{query:f.a,budgetTokens:64},{query:['a.txt:1:99']}]){assert.throws(()=>f.server.render(f.ws,args));assert.equal(f.predictor.stats().pendingBytes,0);assert.equal(f.predictor.stats().states,0)}
})
test('same requested path replaced by symlink is rejected even after a prediction',t=>{
  const f=fixture(t,{mode:'reactive'});f.ask();const p=path.join(f.root,'a.txt');fs.unlinkSync(p);try{fs.symlinkSync('b.txt',p)}catch(e){if(['EPERM','EACCES','ENOSYS'].includes(e.code))return;throw e}
  assert.throws(()=>f.server.render(f.ws,{query:f.a}),/symbolic/);assert.equal(f.predictor.stats().indexHits,0)
})
test('default path does not instantiate or expose a predictor',t=>{
  const f=fixture(t);f.ask();assert.equal(f.ref.stats().prediction,undefined)
})
test('strong reactive reference reuses source index across different ranges without training',t=>{
  const f=fixture(t,{mode:'reactive'});for(let i=0;i<12;i++)f.ask(i%2?f.b:f.a)
  assert.equal(f.predictor.stats().indexHits,11);assert.equal(f.predictor.stats().states,0)
  assert.equal(f.predictor.stats().predictions,0)
})
test('a partially wrong file-set prediction can reuse only freshly verified overlapping sources',t=>{
  const f=fixture(t);for(let i=0;i<8;i++)f.ask(i%2?f.b:f.a)
  const hits=f.predictor.stats().indexHits;f.ask([...f.a,'b.txt:1'])
  assert.equal(f.predictor.stats().indexHits,hits+1);assert.equal(f.predictor.stats().wrong,1)
})
test('dashboard includes only whitelisted aggregate prediction statistics',()=>{
  const {sessionUsage}=require('./dashboard.cjs')
  const data=sessionUsage({rangeBatch:{prediction:{indexHits:7,stale:2,pendingBytes:16,source:'private',digest:'private',wrong:-1}}})
  assert.deepEqual(data.experimental.prediction,{indexHits:7,stale:2,pendingBytes:16})
  assert.doesNotMatch(JSON.stringify(data),/private/)
})
test('insertions and deletions invalidate offsets; subsequent reuse remains exact',t=>{
  const f=fixture(t,{mode:'reactive'});f.ask(f.b);f.ask(f.b)
  f.write('a.txt',f.text.replace('é\né\n','inserted\n'+ 'é\n'.repeat(3)))
  f.ask(f.b);assert.equal(f.predictor.stats().stale,1);f.ask(f.b)
  f.write('a.txt',f.text);f.ask(f.b);assert.equal(f.predictor.stats().stale,2);f.ask(f.b)
})
