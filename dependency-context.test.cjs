'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {workspace}=require('./workspace.cjs'),{scan,render,collect,loadParser}=require('./dependency-context.cjs')
const parser=process.env.RTKX_CONTEXT_PARSER?loadParser():null
const testParser=(name,fn)=>test(name,{skip:!parser&&'Set RTKX_CONTEXT_PARSER to a trusted absolute TypeScript module path'},fn)
function fixture(t,files){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-deps-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  for(const [file,text] of Object.entries(files)){const dest=path.join(root,file);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,text)}
  return workspace(root)
}
const opts=()=>({ts:parser,count:s=>Buffer.byteLength(s)})
test('dependency parser cannot be selected with a relative module path',()=>assert.throws(()=>loadParser('./evil'),/absolute trusted/))
testParser('AST ignores comments, strings and regex; detects multiline imports, type imports and dynamic calls',()=>{
  const s=scan(parser,`// require('./fake')\nconst a = "require('./fake')";\nconst b = /require\\('fake'\\)/;\nimport {x}\n from './x';\nexport * from './y';\ntype Z=import('./z').Z;\nimport('./later');\nrequire(name);\nrequire.resolve('./loc');`, 'x.ts')
  assert.deepEqual(s.edges.map(e=>[e.kind,e.spec]),[['import','./x'],['export','./y'],['type-import','./z'],['dynamic-import','./later'],['require-candidate',null],['require-resolve','./loc']]);assert.equal(s.parseErrors,0)
})
testParser('cycle and diamond recover each source exactly once, excluding unrelated files',t=>{
  const files={'main.cjs':"require('./a'); require('./b');\n",'a.js':"require('./shared');\r\n",'b.ts':"import './shared';",'shared.ts':"import './main.cjs';\n// café 🚀\n",'other.js':'UNRELATED'}
  const ws=fixture(t,files),p=JSON.parse(render(ws,{view:'context-compile',query:'main.cjs'},opts()))
  assert.equal(p.mode,'full');assert.deepEqual(p.files.map(x=>x.file),['main.cjs','a.js','b.ts','shared.ts']);for(const f of p.files)assert.equal(f.text,files[f.file]);assert.equal(p.edges.length,5)
  assert.deepEqual(p.issues,[]);assert.ok(p.warning.includes('not a complete'))
})
testParser('ambiguous, external, dynamic, traversal, non-code and blocked imports remain unresolved',t=>{
  const ws=fixture(t,{'main.js':"require('./x'); require('foo'); require(v); require('../out.js'); require('./config.json'); require('./node_modules/a.js');",'x.js':'1','x.ts':'2','config.json':'PRIVATE','node_modules/a.js':'PRIVATE'})
  const p=collect(ws,['main.js'],opts());assert.equal(p.nodes.length,1);assert.deepEqual(p.edges.map(e=>e[4]),['ambiguous','external-or-alias','dynamic-or-unsupported','outside-or-blocked','unresolved','outside-or-blocked'])
})
testParser('symlink target is not read even when it points to an allowed file',t=>{
  const ws=fixture(t,{'main.js':"require('./alias.js')",'actual.js':'PRIVATE'});try{fs.symlinkSync(path.join(ws.root,'actual.js'),path.join(ws.root,'alias.js'))}catch(e){if(['EPERM','EACCES','ENOSYS'].includes(e.code))return t.skip('symlinks unavailable');throw e}
  const p=collect(ws,['main.js'],opts());assert.equal(p.nodes.length,1);assert.equal(p.edges[0][4],'restricted-candidate')
})
testParser('budget fallback contains every candidate and edge, and never returns partial source as full',t=>{
  const ws=fixture(t,{'a.js':"require('./b');\n"+'// filler\n'.repeat(1000),'b.js':'// b\n'}),arg={query:'a.js',view:'context-compile'}
  const full=JSON.parse(render(ws,arg,opts()));const fallback=JSON.parse(render(ws,{...arg,budgetTokens:1500},opts()));assert.equal(full.mode,'full');assert.equal(fallback.mode,'plan');assert.deepEqual(fallback.edges,full.edges);assert.deepEqual(fallback.files,full.files.map(({text,...meta})=>meta));assert.throws(()=>render(ws,{...arg,budgetTokens:64},opts()),/exceeds budget/)
})
testParser('file and syntax caps are visible and never imply completeness',t=>{
  const files={'main.js':Array.from({length:30},(_,i)=>`require('./f${i}.js');`).join('\n')};for(let i=0;i<30;i++)files['f'+i+'.js']='const = ;'
  const p=collect(fixture(t,files),['main.js'],opts());assert.equal(p.nodes.length,24);assert.equal(p.edges.filter(e=>e[4]==='file-limit').length,7);assert.ok(p.issues.some(e=>e[1].startsWith('syntax-errors:')))
})
testParser('source hash is recomputed after same-size edit and no stale source reused',t=>{
  const ws=fixture(t,{'a.js':'require("./b")','b.js':'// AAA'}),arg={query:'a.js',view:'context-compile'};const a=JSON.parse(render(ws,arg,opts()));fs.writeFileSync(path.join(ws.root,'b.js'),'// BBB');const b=JSON.parse(render(ws,arg,opts()));assert.notEqual(a.files[1].sha256,b.files[1].sha256);assert.equal(b.files[1].text,'// BBB')
})
testParser('entry validation, missing sources and UTF-8 errors fail closed',t=>{
  const ws=fixture(t,{'main.js':'require("./bad")','bad.js':Buffer.from([255,254])});for(const query of ['../x.js','.env','x.json',['main.js','main.js'],'missing.js'])assert.throws(()=>render(ws,{query},opts()));const p=collect(ws,['main.js'],opts());assert.equal(p.edges[0][4],'not-read');assert.deepEqual(p.issues,[['bad.js','unreadable-or-source-budget']])
})
testParser('CLI plan and compile match local render',t=>{
  const ws=fixture(t,{'main.js':'// text\n'});const {run}=require('./rtkx.cjs');for(const cmd of ['dependency-plan','context-compile'])assert.deepEqual(JSON.parse(run([cmd,ws.root,'main.js'])),JSON.parse(render(ws,{query:'main.js',view:cmd},opts())))
})
