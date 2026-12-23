'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {Context}=require('./context.cjs')
const {auto,unpack}=require('./auto.cjs')
const {memory}=require('./memory.cjs')
const {digest}=require('./outline.cjs')
const doc=(raw,label='f.log')=>new Context().put(raw,label)
test('digest never merges, clips or pages away detected diagnostics',()=>{
  const alerts=Array.from({length:80},(_,i)=>'  WARNING Frame '+i+' dropped '+'.'.repeat(260)+'tail'+i)
  alerts.push('Erro 22','Erro 23','  at foo:123:89','51→Exception 51','51→Exception 51')
  const d=doc('normal\n'.repeat(10000)+alerts.join('\r\n'))
  for(const offset of [0,3,400]){
    const out=digest(d,{offset,limit:1})
    for(const a of alerts)assert(out.includes(a))
    assert.equal(out.split('51→Exception 51').length,3)
  }
})
test('Studio hierarchy, prefix, dotted names, unicode and upstream warning round trip',async()=>{
  const rows=Array.from({length:200},(_,i)=>({fullPath:'Folder.A.Ü'+i,name:'Ü'+i,parentName:'A',className:'Model'}))
  rows[16]={fullPath:'F.odd.dot',name:'odd.dot',className:'Part',parentName:'F'}
  const d=doc('Note: truncated\n'+JSON.stringify(rows))
  let all=[],offset=0
  do{
    const page=JSON.parse(await auto(d,{limit:67,offset}))
    assert.equal(page.warning,'Note: truncated')
    all.push(...unpack(page))
    offset=page.next
  }while(offset!==undefined)
  assert.deepEqual(all,rows)
})
test('Blender records preserve missing vs null, nesting, literal keys, ordering and header',async()=>{
  const objects_shown=Array.from({length:120},(_,i)=>({name:'Mesh'+String(i).padStart(3,'0'),materials:['a','b'],mesh:{faces:6},['__proto__']:0}))
  objects_shown[90].mesh=null
  delete objects_shown[91].mesh
  const d=doc(JSON.stringify({objects_shown,objects_omitted:3}))
  const page=JSON.parse(await auto(d,{}))
  assert(page.columns.name.runs)
  assert.deepEqual(page.header,{objects_omitted:3})
  assert.deepEqual(unpack(page),objects_shown)
  assert.equal(JSON.parse(await auto(d,{fields:['mesh.faces']})).selected,120)
  await assert.rejects(auto(doc('{"objects_shown":[{"x":9007199254740993}]}'),{}),/precision/)
})
test('exact Luau lookup persists only positions and invalidates on edits, scope or reset',async t=>{
  const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'rtkx-cache-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const raw='local function secretSymbol()\r\n return 42\r\nend\n'
  const opts={query:'secretSymbol'}
  let m=memory('cache',root)
  assert((await auto(doc(raw,'a.luau'),opts,m)).endsWith(raw))
  m.close()
  m=memory('cache',root)
  try{
    const fresh=doc(raw,'a.luau')
    assert((await auto(fresh,opts,m)).endsWith(raw))
    assert.equal(fresh.relations,undefined)
    assert.equal(m.span(doc(raw,'b.luau'),opts.query),undefined)
    assert.equal(m.span(doc('\n'+raw,'a.luau'),opts.query),undefined)
    // Two short definitions come back together, each with its rows. Neither is chosen silently.
    const both=await auto(doc(raw+raw,'a.luau'),opts,m)
    assert.match(both,/ rows 1-3\r?\n/);assert.match(both,/^secretSymbol rows 4-6$/m)
    assert.equal(m.span(doc(raw+raw,'a.luau'),opts.query),undefined)
    m.clear()
    assert.equal(m.span(fresh,opts.query),undefined)
  }finally{m.close()}
  for(const f of fs.readdirSync(root))assert(!fs.readFileSync(path.join(root,f)).includes('secretSymbol'))
})
test('auto chooses digest, original and outline by source',async()=>{
  assert.match(await auto(doc('info 34\n'.repeat(300)),{}),/digest/)
  assert.match(await auto(doc('short','code.js'),{}),/ raw\nshort/)
  assert.match(await auto(doc('function x(){\n'+'  f()\n'.repeat(500)+'}','code.js'),{}),/outline/)
})
