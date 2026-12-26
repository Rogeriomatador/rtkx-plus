'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {workspace}=require('./workspace.cjs'),{createContextRouter,restoreContextPage,route}=require('./context-router.cjs'),{createRangeBatch,restoreRangeBatch}=require('./range-batch.cjs')
const opts={count:Buffer.byteLength,key:Buffer.alloc(32,7)},parser=!!process.env.RTKX_CONTEXT_PARSER
const testParser=(name,fn)=>test(name,{skip:!parser&&'Optional parser not configured'},fn)
const source='const cfg = 1;\nexport function run(){\n'+'  // contrato de validação café 🚀\r\n'.repeat(30)+'  return cfg;\n}\n'
function fixture(t,text=source){const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-route-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));fs.writeFileSync(path.join(root,'a.ts'),text);return workspace(root)}
const make=extra=>createContextRouter({...opts,parserEnabled:parser,...extra})
const ask=(r,ws,args,extra)=>JSON.parse(r.render(ws,args,()=>40,extra))
const args={file:'a.ts',query:['run']}
test('explicit route discriminates ranges, symbols and dependency maps; invalid combinations fail closed',()=>{
  assert.equal(route({query:['a.ts:1:2']}).view,'range-batch');assert.equal(route(args).view,'symbol-context');assert.equal(route({query:['a.ts']}).view,'dependency-plan')
  for(const x of [{query:['a.ts','a.ts:1']},{file:'a.ts'},{query:'a.ts'},{query:['a.ts'],prior:'x'},{query:['a.ts'],since:'bad'},{...args,limit:1},{...args,query:['run','run']},{...args,query:['*']},{...args,op:'search'},{...args,budgetTokens:63}])assert.throws(()=>route(x))
})
test('known ranges reuse the actual batch session, without a wrapper or parser',t=>{
 const ws=fixture(t),batch=createRangeBatch(opts),r=make({batch,parserEnabled:false}),q={query:['a.ts:1:32'],since:'new'}
 const first=JSON.parse(batch.render(ws,q)),second=ask(r,ws,{...q,since:first.receipt});assert.equal(second.base,first.receipt)
 assert.deepEqual(restoreRangeBatch(second,first).files,first.files);assert.equal(r.stats().range,1)
 assert.throws(()=>ask(r,ws,args),/operator-configured/);assert.throws(()=>ask(r,ws,{query:['a.ts']}),/operator-configured/)
})
test('known ranges preserve existing blocked paths, budgets and exact errors',t=>{
 const ws=fixture(t),r=make({parserEnabled:false});for(const q of [['../a.ts:1'],['a.ts:999'],['.env:1']])assert.throws(()=>ask(r,ws,{query:q}));assert.throws(()=>ask(r,ws,{query:['a.ts:1:32'],budgetTokens:64}),/budget/);assert.equal(r.stats().range,0)
})
testParser('cold symbol delivery equals existing reader; warm receipt yields verified exact page',t=>{
 const ws=fixture(t),r=make();const direct=JSON.parse(require('./symbol-context.cjs').render(ws,{...args,view:'symbol-context'},opts));assert.deepEqual(ask(r,ws,args),direct)
 const first=ask(r,ws,{...args,since:'new'}),warm=ask(r,ws,{...args,since:first.receipt});assert.equal(warm.unchanged,true);assert.deepEqual(restoreContextPage(warm,first),first);const {receipt,revision,...body}=first;assert.deepEqual(body,direct);assert.equal(r.stats().reused,1)
})
testParser('receipt invalidation: edit same size/time, root, query, key, and budget',t=>{
 const ws=fixture(t),r=make(),first=ask(r,ws,{...args,since:'new'}),f=path.join(ws.root,'a.ts'),st=fs.statSync(f);fs.writeFileSync(f,source.replace('cfg = 1','cfg = 2'));fs.utimesSync(f,st.atime,st.mtime)
 const changed=ask(r,ws,{...args,since:first.receipt});assert.notEqual(changed.revision,first.revision);assert.notEqual(changed.unchanged,true)
 const second=fixture(t,source);for(const page of [ask(r,second,{...args,since:first.receipt}),ask(r,ws,{...args,query:['cfg'],since:changed.receipt}),ask(make({key:Buffer.alloc(32,8)}),ws,{...args,since:changed.receipt}),ask(r,ws,{...args,budgetTokens:10000,since:changed.receipt})])assert.notEqual(page.unchanged,true)
 assert.throws(()=>ask(r,ws,{...args,prior:first.sha256}),/changed/)
})
testParser('lost or corrupted context cannot be reconstructed from a marker',t=>{
 const ws=fixture(t),r=make(),first=ask(r,ws,{...args,since:'new'}),marker=ask(r,ws,{...args,since:first.receipt});assert.throws(()=>restoreContextPage(marker),/retry/);assert.throws(()=>restoreContextPage(marker,{...first,contents:[]}),/retry/);assert.throws(()=>restoreContextPage({...marker,extra:true},first),/retry/);assert.deepEqual(restoreContextPage(ask(r,ws,args)).contents,first.contents)
})
testParser('dependency routing returns map only, verifies all metadata and invalidates on dependency edit',t=>{
 const ws=fixture(t,"import {b} from './b';\nexport const a=b;\n");fs.writeFileSync(path.join(ws.root,'b.ts'),'export const b=1;\n');const r=make(),q={query:['a.ts'],since:'new'},p=ask(r,ws,q);assert.equal(p.mode,'plan');assert.ok(p.files.every(f=>!Object.hasOwn(f,'text')));const next=ask(r,ws,{...q,since:p.receipt});assert.equal(next.unchanged,true);assert.deepEqual(restoreContextPage(next,p),p);fs.writeFileSync(path.join(ws.root,'b.ts'),'export const b=2;\n');assert.notEqual(ask(r,ws,{...q,since:p.receipt}).unchanged,true)
})
testParser('receipt overhead and budget may make ordinary page preferable; no silent truncation',t=>{
 const ws=fixture(t),r=make(),plain=r.render(ws,args);const costly=JSON.parse(r.render(ws,{...args,since:'new'},()=>100000));assert.equal(costly.receipt,undefined);assert.equal(JSON.stringify(costly),plain)
 const budget=Buffer.byteLength(plain);const p=ask(r,ws,{...args,since:'new',budgetTokens:budget});assert.equal(p.receipt,undefined);assert.equal(JSON.stringify(p),plain);assert.throws(()=>ask(r,ws,{...args,budgetTokens:64}),/budget/)
})
testParser('ambiguous/missing symbols are never widened; reusing a plan remains a plan',t=>{
 const ws=fixture(t,'function run(a:string):string;\nfunction run(a:any){return a;}\n'),r=make();const p=ask(r,ws,{...args,since:'new'});assert.equal(p.mode,'plan');assert.deepEqual(p.ambiguous,['run']);assert.equal(p.contents,undefined);const m=ask(r,ws,{...args,since:p.receipt});assert.equal(restoreContextPage(m,m.unchanged?p:undefined).mode,'plan');assert.equal(ask(r,ws,{file:'a.ts',query:['absent']}).mode,'plan')
})
testParser('CLI routes explicit modes and does not expose parser-backed full graph',t=>{
 const ws=fixture(t),{run}=require('./rtkx.cjs');assert.equal(JSON.parse(run(['context-auto',ws.root,'symbols','a.ts','run'])).mode,'exact');assert.equal(JSON.parse(run(['context-auto',ws.root,'deps','a.ts'])).mode,'plan');assert.throws(()=>run(['context-auto',ws.root,'deps','a.ts:1']));assert.equal(JSON.parse(run(['context-auto',ws.root,'ranges','a.ts:1'])).files[0][2][0][2],'const cfg = 1;\n')
})
testParser('seeded mixed edits, scopes and lost pages match direct oracle',t=>{
 const ws=fixture(t),r=make(),engine=require('./symbol-context.cjs');let seed=19,previous,version=0
 const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed}
 for(let i=0;i<128;i++){
  const event=rng()%7
  if(event===0||event===3){version++;fs.writeFileSync(path.join(ws.root,'a.ts'),source.replace('cfg = 1','cfg = '+version))}
  if(event===1)previous=undefined
  const q=event===2?{file:'a.ts',query:['cfg']} : args
  const raw=ask(r,ws,{...q,since:previous?.receipt??'new'}),p=restoreContextPage(raw,previous),{receipt,revision,...body}=p
  assert.deepEqual(body,JSON.parse(engine.render(ws,{...q,view:'symbol-context'},opts)))
  previous=p.receipt?p:undefined
 }
})
