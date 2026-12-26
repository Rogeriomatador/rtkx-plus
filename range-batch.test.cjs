'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {workspace}=require('./workspace.cjs'),{createRangeBatch,restoreRangeBatch,plan}=require('./range-batch.cjs')
const bytes=Buffer.byteLength
function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-ranges-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const write=(file,text)=>fs.writeFileSync(path.join(root,file),text)
  const rows=Array.from({length:40},(_,i)=>`const linha${i} = "contrato de validação 🚀"; // stable ${i}\r\n`)
  rows[0]='\uFEFF'+rows[0];rows[39]='fim sem LF'
  write('a.txt',rows.join(''));write('b.txt',rows.join(''));write('.env','secret');write('data.json','[\n {"fullPath":"x"}\n]\n')
  return {root,ws:workspace(root),write,rows,query:['a.txt:1:20,25:40','b.txt:1:40']}
}
const server=()=>createRangeBatch({count:bytes})
const ask=(s,f,options={},overhead=40)=>JSON.parse(s.render(f.ws,{query:f.query,...options},()=>overhead))
test('batch merges overlapping and adjacent intervals; retains literal BOM, CRLF, JSON and final line',t=>{
  const f=fixture(t),s=server(),q=['a.txt:10:20,1:10','a.txt:21:40','data.json:1:3']
  assert.deepEqual(plan(q),[['a.txt',[[1,40]]],['data.json',[[1,3]]]])
  const p=restoreRangeBatch(ask(s,f,{query:q}))
  assert.equal(p.files[0][2][0][2],f.rows.join(''));assert.equal(p.files[1][2][0][2],fs.readFileSync(path.join(f.root,'data.json'),'utf8'))
  assert.deepEqual(JSON.parse(require('./rtkx.cjs').run(['range-batch',f.root,...q])),p)
  const seen=[];s.render(f.ws,{query:q},undefined,{observeSource:(raw,n)=>seen.push(n)});assert.equal(seen.length,2)
})
test('warm unchanged and single-line patch recover exact text with new provenance',t=>{
  const f=fixture(t),s=server(),old=restoreRangeBatch(ask(s,f,{since:'new'}))
  const warm=ask(s,f,{since:old.receipt});assert.equal(warm.base,old.receipt);assert.equal(warm.files[0][2][0][2],null)
  const base=restoreRangeBatch(warm,old),changed=[...f.rows];changed[10]='UPDATED\r\n';f.write('a.txt',changed.join(''))
  const d=ask(s,f,{since:base.receipt});assert.deepEqual(d.files[0][2][0][2],{p:10,s:9,m:'UPDATED\r\n'});assert.notEqual(d.files[0][1],base.files[0][1])
  assert.deepEqual(restoreRangeBatch(d,base).files,ask(s,f).files)
  assert.equal(s.stats().patchedRanges,1)
  assert.throws(()=>restoreRangeBatch(d),/full batch/)
  const corrupt=structuredClone(base);corrupt.files[0][2][0][2]+='!';assert.throws(()=>restoreRangeBatch(d,corrupt),/full batch/)
  const bad=structuredClone(d);bad.files[0][2][0][2].m='WRONG\r\n';assert.throws(()=>restoreRangeBatch(bad,base),/full batch/)
})
test('outside-range edit reuses range while replacing full source hash; no misleading stale revision',t=>{
  const f=fixture(t),s=server(),old=restoreRangeBatch(ask(s,f,{since:'new'}));const changed=[...f.rows];changed[22]='EXCLUDED\r\n';f.write('a.txt',changed.join(''))
  const d=ask(s,f,{since:old.receipt});assert.equal(d.files[0][2][0][2],null);assert.notEqual(d.files[0][1],old.files[0][1]);assert.notEqual(d.revision,old.revision)
  assert.deepEqual(restoreRangeBatch(d,old).files,ask(s,f).files)
})
test('new scope, server restart, eviction, excessive request overhead and missing cache fall back to full',t=>{
  const f=fixture(t),s=server(),old=ask(s,f,{since:'new'})
  assert.equal(ask(server(),f,{since:old.receipt}).base,undefined)
  assert.equal(ask(s,f,{since:old.receipt,query:['a.txt:1:40']}).base,undefined)
  assert.equal(ask(s,f,{since:old.receipt},1e7).base,undefined)
  for(let i=0;i<9;i++)ask(s,f,{since:'new'})
  assert.equal(ask(s,f,{since:old.receipt}).base,undefined)
  const g=fixture(t);assert.equal(ask(s,g,{since:old.receipt}).base,undefined)
})
test('invalid ranges, secrets, symlinks, binary input and undersized budget fail without partial response',t=>{
  const f=fixture(t),s=server()
  for(const q of [[],['a.txt:1:999'],['a.txt:0'],['.env:1'],['../x:1'],['a.txt:1:9000'],['a.txt:1,'],['a.txt:1:2','b.txt:3:2']])assert.throws(()=>ask(s,f,{query:q}))
  assert.throws(()=>ask(s,f,{budgetTokens:64}),/split query/);assert.equal(s.stats().calls,0)
  f.write('bad.txt',Buffer.from([255]));assert.throws(()=>ask(s,f,{query:['bad.txt:1']}),/UTF-8/)
  f.write('large.txt','x'.repeat(70000));assert.throws(()=>ask(s,f,{query:['large.txt:1']}),/split query/)
  try{fs.symlinkSync('a.txt',path.join(f.root,'alias.txt'))}catch(e){if(['EPERM','EACCES','ENOSYS'].includes(e.code))return;throw e}
  assert.throws(()=>ask(s,f,{query:['alias.txt:1']}),/symbolic/)
})
test('96 seeded edit sequences recover exact source, including line replacement and shifted ranges',t=>{
  const f=fixture(t),s=server();let seed=42873,rows=[...f.rows],base=restoreRangeBatch(ask(s,f,{since:'new'}))
  const rand=n=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n
  for(let i=0;i<96;i++){
    if(i%5===0){const at=rand(38);rows.splice(at,1);rows.splice(rand(38),0,`insert ${i}\n`)}
    else for(let j=0;j<1+rand(5);j++)rows[rand(39)]=`changed ${i}.${j} 🧪\r\n`
    f.write('a.txt',rows.join(''))
    const next=ask(s,f,{since:base.receipt??'new'});base=restoreRangeBatch(next,next.base?base:undefined)
    assert.equal(base.files[0][2][0][2],rows.slice(0,20).join(''));assert.equal(base.files[0][2][1][2],rows.slice(24,40).join(''))
    assert.deepEqual(base.files,ask(s,f).files)
  }
})
test('dashboard only exposes aggregate batch counters',()=>{
  const {sessionUsage}=require('./dashboard.cjs'),data=sessionUsage({rangeBatch:{calls:3,full:1,delta:2,misses:0,reusedRanges:2,patchedRanges:1,receipt:'secret'}})
  assert.deepEqual(data.experimental.ranges,{calls:3,full:1,delta:2,misses:0,reusedRanges:2,patchedRanges:1});assert.doesNotMatch(JSON.stringify(data),/secret/)
})
test('sparse changes at distant line positions use disjoint runs, rejecting corrupt and overlapping edits',t=>{
  const f=fixture(t),s=server(),old=restoreRangeBatch(ask(s,f,{since:'new'}));const rows=[...f.rows];rows[1]='first\r\n';rows[18]='last\r\n';f.write('a.txt',rows.join(''))
  const d=ask(s,f,{since:old.receipt});assert.deepEqual(d.files[0][2][0][2],{e:[[1,'first\r\n'],[18,'last\r\n']]})
  assert.deepEqual(restoreRangeBatch(d,old).files,ask(s,f).files)
  const invalid=structuredClone(d);invalid.files[0][2][0][2].e[1][0]=1;assert.throws(()=>restoreRangeBatch(invalid,old),/full batch/)
})
test('insertions and deletions reuse shifted monotonic blocks with exact reconstruction',t=>{
  const f=fixture(t),s=server(),query=['a.txt:1:39'],old=restoreRangeBatch(ask(s,f,{query,since:'new'}))
  const rows=[...f.rows];rows.splice(3,0,'inserted\r\n');rows.splice(28,1);f.write('a.txt',rows.join(''))
  const d=ask(s,f,{query,since:old.receipt}),blocks=d.files[0][2][0][2].b
  assert.ok(Array.isArray(blocks));assert.deepEqual(restoreRangeBatch(d,old).files,ask(s,f,{query}).files)
  const corrupt=structuredClone(d);corrupt.files[0][2][0][2].b.push([0,1]);assert.throws(()=>restoreRangeBatch(corrupt,old),/full batch/)
  const base=restoreRangeBatch(d,old);rows.splice(8,1);rows.splice(35,0,'new\r\n');f.write('a.txt',rows.join(''))
  const next=ask(s,f,{query,since:base.receipt});assert.deepEqual(restoreRangeBatch(next,base).files,ask(s,f,{query}).files)
})
test('repeated-line inputs and capped block candidates remain exact',t=>{
  const f=fixture(t),s=server(),query=['a.txt:1:160'],rows=Array.from({length:160},(_,i)=>`same ${i%3}\n`);f.write('a.txt',rows.join(''))
  const base=restoreRangeBatch(ask(s,f,{query,since:'new'}));for(let i=0;i<160;i+=2)rows[i]=`unique ${i}\n`;f.write('a.txt',rows.join(''))
  const d=ask(s,f,{query,since:base.receipt});assert.deepEqual(restoreRangeBatch(d,d.base?base:undefined).files,ask(s,f,{query}).files)
})

test('selective scan agrees with independent LF splitter for seeded Unicode and physical line windows',t=>{
  const f=fixture(t),s=server();let seed=93218
  const rand=n=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n
  for(let i=0;i<128;i++){
    const parts=Array.from({length:1+rand(180)},()=>['\n','\r\n','é🧪\n','\uFEFFx\n','a\rb\n','end\n'][rand(6)])
    if(i%3===0)parts.push('last\r🚀')
    const text=parts.join('');f.write('a.txt',text)
    const a=1+rand(parts.length),b=a+rand(parts.length-a+1)
    const result=restoreRangeBatch(ask(s,f,{query:[`a.txt:${a}:${b}`]}))
    assert.equal(result.files[0][2][0][2],parts.slice(a-1,b).join(''))
    assert.equal(result.files[0][1],require('node:crypto').createHash('sha256').update(text).digest('hex'))
  }
})
test('selective scan validates the whole physical line limit and handles empty and trailing LF',t=>{
  const f=fixture(t),s=server(),query=['a.txt:1']
  f.write('a.txt','');assert.throws(()=>ask(s,f,{query}),/Invalid physical range/)
  f.write('a.txt','\n'.repeat(100000));assert.equal(ask(s,f,{query}).files[0][2][0][2],'\n')
  assert.equal(ask(s,f,{query:['a.txt:100000']}).files[0][2][0][2],'\n')
  f.write('a.txt','\n'.repeat(100000)+'x');assert.throws(()=>ask(s,f,{query}),/line limit/)
  f.write('a.txt','abc\n');assert.throws(()=>ask(s,f,{query:['a.txt:2']}),/Invalid physical range/)
})
test('same-file fingerprint sharing is conditional on fresh full-file digest and exact query scope',t=>{
  const f=fixture(t),{collect}=require('./range-batch.cjs'),query=['a.txt:1:20','b.txt:1:20']
  const first=collect(f.ws,query),old={scope:first.scope,sources:first.files.map(x=>x[1]),fingerprints:first.fingerprints}
  const next=collect(f.ws,query,undefined,true,undefined,old)
  assert.equal(next.fingerprints[0],old.fingerprints[0]);assert.equal(next.fingerprints[1],old.fingerprints[1])
  const file=path.join(f.root,'a.txt'),st=fs.statSync(file);const changed=[...f.rows];changed[0]=changed[0].replace('const','CONST');f.write('a.txt',changed.join(''));fs.utimesSync(file,st.atime,st.mtime)
  const updated=collect(f.ws,query,undefined,true,undefined,old)
  assert.notEqual(updated.fingerprints[0],old.fingerprints[0]);assert.equal(updated.fingerprints[1],old.fingerprints[1]);assert.notEqual(updated.files[0][1],first.files[0][1]);assert.notEqual(updated.fingerprints[0][0][0],old.fingerprints[0][0][0])
  const other=collect(f.ws,['a.txt:21:40','b.txt:1:20'],undefined,true,undefined,old)
  assert.notEqual(other.fingerprints[1],old.fingerprints[1])
  const noReceipt=collect(f.ws,query,undefined,false,undefined,old);assert.deepEqual(noReceipt.fingerprints,[[],[]])
})
test('warm fingerprint reuse across multiple receipts preserves exact wire results after changes and eviction',t=>{
  const f=fixture(t),s=server();let base=restoreRangeBatch(ask(s,f,{since:'new'}))
  for(let i=0;i<12;i++){
    if(i===9){const rows=[...f.rows];rows[0]='new\n';f.write('a.txt',rows.join(''))}
    const next=ask(s,f,{since:base.receipt});base=restoreRangeBatch(next,next.base?base:undefined)
    assert.deepEqual(base.files,ask(s,f).files)
  }
  assert.equal(s.stats().calls,25)
})
