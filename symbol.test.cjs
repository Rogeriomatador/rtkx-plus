'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {definitions,inFile,inProject}=require('./symbol.cjs'),{mask}=require('./syntax.cjs'),{workspace}=require('./workspace.cjs'),{Context}=require('./context.cjs')
const doc=(raw,label)=>new Context().put(raw,label)
const rows=async(raw,label,q)=>(await definitions(doc(raw,label),q)).hits.map(h=>[h.row,h.end])
test('braces inside strings, templates, comments and regex never move the end',async()=>{
  const js="const x='}'\nfunction a(s){\n  const t=`}${ {b:'}'}.b }\n}`\n  // }\n  return /[}/]\\}/.test(s) /* } */\n}\nfunction b(){return 1}\n"
  assert.deepEqual(await rows(js,'a.js','a'),[[2,7]])
  assert.deepEqual(await rows(js,'a.js','b'),[[8,8]])
  assert.deepEqual(await rows('impl<\'a> F<\'a> {\n  pub fn get(&\'a self) -> bool {\n    let q = r#"}"}"#; \'}\' == q\n  }\n}\n','a.rs','get'),[[2,4]])
  assert.deepEqual(await rows('package x\nfunc (p *P) Move(d int) error {\n s := `}`\n return nil\n}\n','a.go','Move'),[[2,5]])
  assert.deepEqual(await rows('class A {\n  public static async Task<int> Run(string p = "}") {\n    var v = @"C:\\";\n    return 1;\n  }\n}\n','A.cs','Run'),[[2,5]])
})
test('Python ends follow indentation, decorators, wrapped arguments and docstrings',async()=>{
  const py='@cache\n@wraps(x)\ndef f(\n  a,\n):\n  """Doc\nnot indented\n"""\n  return a\n\n# note\ndef g():\n  """only\n  doc\n  """\nLIMIT = [\n  1,\n]\n'
  assert.deepEqual(await rows(py,'a.py','f'),[[1,9]])
  assert.deepEqual(await rows(py,'a.py','g'),[[12,15]])
})
test('TypeScript return types, overloads, generics and constants stay whole',async()=>{
  const ts='function p(a:string):number\nfunction p(a:number):number\nfunction p(a:any): {x:number} | {\n  y:number } {\n  return a\n}\nexport type U<\n  T,\n> = T extends {\n  a:1\n}\n  ? T\n  : never;\nclass C {\n  go(\n    a={b:1}, c=f(2)\n  ) {\n    this.go(a)\n  }\n}\nexport const LIMITS = {\n  a: 1,\n}\n'
  assert.deepEqual(await rows(ts,'a.ts','p'),[[1,6]])
  assert.deepEqual(await rows(ts,'a.ts','U'),[[7,13]])
  assert.deepEqual(await rows(ts,'a.ts','C.go'),[[15,19]])
  assert.deepEqual(await rows(ts,'a.ts','LIMITS'),[[21,23]])
})
test('calls, strings and comments are not definitions',async()=>{
  const js="app.get('x',function run(){\n})\nlisten(a,function(){\n})\n// function ghost(){}\nconst s=`\nfunction ghost(){\n}`\n"
  assert.deepEqual(await rows(js,'a.js','ghost'),[])
  assert.deepEqual(await rows(js,'a.js','listen'),[])
})
test('masking keeps one row per source row',()=>{
  for(const [lang,text] of [['js','a`\n\\\n${`\n`}\n`\n/* \n */ x\n'],['py','"""\n\n"""\nx\n'],['rs','/* /* \n */ \n*/ x\n'],['js','`never closed\n\n'],['go','"open\nx']])
    assert.equal(mask(text,lang).length,text.split('\n').length,lang)
})
test('several names, missing names and ambiguity are explicit',async()=>{
  const long='  // '+'x'.repeat(400)+'\n',js='function a(){\n'+long+'}\nfunction b(){}\nclass K {\n  a(){\n'+long.repeat(4)+'  }\n}\n',d=doc(js,'a.js')
  const both=await inFile(d,['b','nope'])
  assert.match(both,/^[0-9a-f]{16} rows 4-4\nfunction b\(\)\{\}\nnope: no definition found/)
  await assert.rejects(inFile(d,'nope'),/no definition found/)
  // The top-level name is exact; the method needs its class.
  assert.match(await inFile(d,'a'),/ rows 1-3\n/)
  assert.match(await inFile(d,'K.a'),/ rows 6-11\n/)
  const twice=doc('class A {\n  z(){\n'+long.repeat(3)+'  }\n}\nclass B {\n  z(){\n'+long+'  }\n}\n','b.js')
  await assert.rejects(inFile(twice,'z'),/z: 2 definitions\. 2-6 A\.z, 9-11 B\.z/)
  await assert.rejects(inFile(d,['a','b','c','d','e','f','g','h','i']),/up to 8/)
})
test('a very long definition returns a map instead of its text',async()=>{
  const d=doc('function big(){\n  function small(){\n  }\n'+('  // '+'y'.repeat(90)+'\n').repeat(200)+'}\n','a.js')
  const text=await inFile(d,'big')
  assert.match(text,/rows 1-204 too long/);assert.match(text,/^2-3 function small/m);assert.ok(text.length<400)
})
test('project lookup needs no file, skips blocked folders and prefers code over tests',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-symbol-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const put=(f,s)=>{fs.mkdirSync(path.dirname(path.join(root,f)),{recursive:true});fs.writeFileSync(path.join(root,f),s)}
  put('src/a.js','export function pay(){\n  return 1\n}\n');put('src/a.test.js','const pay=()=>{\n}\n')
  put('node_modules/x/i.js','function pay(){}\n');put('.env','function secretFn(){}\n');put('lua/m.luau','local M={}\nfunction M.step(a)\n  return a\nend\nreturn M\n')
  const ctx=new Context(),ws=workspace(root),find=q=>inProject(ws,q,(raw,rel)=>ctx.put(raw,rel))
  const text=await find('pay')
  assert.match(text,/^[0-9a-f]{16} src\/a\.js rows 1-3\nexport function pay/);assert.match(text,/Also: src\/a\.test\.js:1-2/);assert.doesNotMatch(text,/node_modules/)
  assert.equal(ctx.show(text.slice(0,16),2,2).includes('return 1'),true)
  assert.match(await find('step'),/lua\/m\.luau rows 2-4/)
  await assert.rejects(find('secretFn'),/no definition found/)
})
test('digest does not flag lines that report zero errors and keeps every real one',async()=>{
  const {digest}=require('./outline.cjs'),names=['Audio','Shop','Chat','World','Cards']
  const raw=Array.from({length:900},(_,i)=>i===500?'ERROR Bag: key too long (62)':i%50===0?'INFO '+names[i%5]+': finished, 0 errors, no warnings, failures: 0':i===703?'INFO done: 0 errors, but timeout in Shop':'INFO '+names[i%5]+i+'x: chunk ready').join('\n')+'\n'
  const text=digest(doc(raw,'build.log'))
  assert.match(text,/flagged=2 at 501,704 /)
  assert.match(text,/^501 ! ERROR Bag: key too long \(62\)$/m);assert.match(text,/^704 ! INFO done/m)
  assert.ok(text.split('\n').length<=9)
  assert.match(digest(doc('errors: 01 found\n'.repeat(3)+'0.5 errors per run\n10 errors\n','a.log')),/flagged at 1,2,3,4,5\n/)
})
