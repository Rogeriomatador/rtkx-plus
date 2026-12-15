const {run,digest,preview}=require('./rtkx.cjs')
const assert=require('node:assert/strict')
const {test}=require('node:test')
const fs=require('node:fs')
const path=require('node:path')
const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'rtkx-'))
const f=path.join(tmp,'teste ç space.luau')
const data=Buffer.from('\ufeffa\r\n\r\nlocal function teste()\r\n'+'🎮'.repeat(3000)+'fim\nend')
fs.writeFileSync(f,data)
process.on('exit',()=>{fs.unlinkSync(f);fs.rmdirSync(tmp)})
test('raw bytes and ranges',()=>{
  assert.deepEqual(run(['full',f]),data)
  assert.equal(run(['show',f,'1:3,5',digest(data)]),'\ufeffa\r\n\r\nlocal function teste()\r\nend')
})
test('reject stale reads and invalid ranges',()=>{
  for(const args of [['show',f,'1:6'],['show',f,'2:1'],['show',f,'1','abc'],['read',f,'-1'],['bad',f]]) assert.throws(()=>run(args))
})
test('byte limits and unicode',()=>{
  for(let n=256;n<=1500;n+=7) {
    const p=preview(data,undefined,n)
    assert.ok(Buffer.byteLength(p)<=n)
    assert.doesNotMatch(p,/�/)
    assert.match(p,/3:local function teste/)
  }
})
test('literal matching and context',()=>{
  assert.match(run(['find',f,'FIM']),/4\*.*fim/)
  assert.match(run(['find',f,'.*']),/hits=0/)
})
test('short and empty',()=>{
  for(const b of [Buffer.alloc(0),Buffer.from('a\r\n')]) assert.deepEqual(preview(b,undefined,256),b)
})
test('windows listing, wildcard and counts',()=>{
  assert.match(run(['ls',tmp]),/teste ç/)
  assert.match(run(['wc',path.join(tmp,'*.luau')]),/^4 6 /)
  assert.match(run(['map',f]),/function teste/)
})
