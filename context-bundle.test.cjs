'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {workspace}=require('./workspace.cjs'),{createContextBundle,collect,restoreBundle,mergeBundlePages}=require('./context-bundle.cjs')
const bytes=Buffer.byteLength
function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-bundle-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const write=(file,text)=>fs.writeFileSync(path.join(root,file),text)
  const long='const mensagem = "revisão de segurança 🚀"; // preserve exact code\r\n'.repeat(10)
  write('contract.txt','\uFEFF'+long+'final');write('impl.txt',long+'fim\r\n');write('tests.txt',long+'assertion\n');write('unused.txt','UNRELATED_DATA');write('.env','PRIVATE_SECRET')
  const nodes=[{id:'contract',file:'contract.txt',start:1,end:11,requires:[]},{id:'impl',file:'impl.txt',start:1,end:11,requires:['contract']},{id:'tests',file:'tests.txt',start:1,end:11,requires:['contract','impl']},{id:'unused',file:'unused.txt',start:1,end:1,requires:[]}]
  const save=()=>write('plan.json',JSON.stringify({version:1,nodes}))
  save();return {root,ws:workspace(root),write,nodes,save,base:{file:'plan.json',query:'tests'}}
}
const server=()=>createContextBundle({count:bytes})
const parse=JSON.parse
function ask(s,f,opts={}){return parse(s.render(f.ws,{...f.base,...opts},()=>40))}
function retain(p,old){return {...p,nodes:restoreBundle(p,old)}}
test('declared dependency closure is exact, ordered, deduplicated and excludes unrelated data',t=>{
  const f=fixture(t),page=ask(server(),f)
  assert.equal(page.receipt,undefined);assert.equal(page.complete,true)
  assert.deepEqual(page.nodes.map(n=>n.id),['contract','impl','tests'])
  for(const row of page.nodes)assert.equal(row.text,fs.readFileSync(path.join(f.root,row.file),'utf8'))
  assert.doesNotMatch(JSON.stringify(page),/UNRELATED_DATA|PRIVATE_SECRET/)
  assert.deepEqual(restoreBundle(page),page.nodes)
  assert.deepEqual(ask(server(),f,{query:['impl','tests']}).nodes,page.nodes)
  const {run}=require('./rtkx.cjs');assert.deepEqual(parse(run(['context-bundle',f.root,'plan.json','tests'])).nodes,page.nodes)
})
test('cold receipt is opt-in; warm delta restores exact content and detects corrupted retained data',t=>{
  const f=fixture(t),s=server(),cold=ask(s,f,{since:'new'}),warm=ask(s,f,{since:cold.receipt})
  assert.ok(cold.receipt);assert.equal(warm.base,cold.receipt);assert.equal(warm.nodes.length,0)
  assert.deepEqual(restoreBundle(warm,cold),cold.nodes)
  assert.throws(()=>restoreBundle(warm),/Retained/)
  const corrupt=structuredClone(cold);corrupt.nodes[0].text+='corrupt';assert.throws(()=>restoreBundle(warm,corrupt),/changed/)
  assert.throws(()=>restoreBundle({...warm,unchanged:['contract','impl','tests','tests']},cold),/coverage/)
  const third=ask(s,f,{since:warm.receipt});assert.deepEqual(restoreBundle(third,retain(warm,cold)),cold.nodes)
  assert.deepEqual(s.stats(),{calls:3,full:1,delta:2,partial:0,misses:0,reusedNodes:6,returnedNodes:3})
})
test('same-length edit and outside-range edit invalidate only affected nodes; membership changes reconstruct exactly',t=>{
  const f=fixture(t),s=server(),cold=ask(s,f,{since:'new'})
  f.write('impl.txt',fs.readFileSync(path.join(f.root,'impl.txt'),'utf8').replace('fim','FIM'))
  const delta=ask(s,f,{since:cold.receipt});assert.deepEqual(delta.nodes.map(n=>n.id),['impl'])
  assert.deepEqual(restoreBundle(delta,cold),ask(s,f).nodes)
  const old=retain(delta,cold);f.write('contract.txt',fs.readFileSync(path.join(f.root,'contract.txt'),'utf8')+'\nextra')
  const extra=ask(s,f,{since:old.receipt});assert.deepEqual(extra.nodes.map(n=>n.id),['contract']);assert.deepEqual(restoreBundle(extra,old),ask(s,f).nodes)
  f.nodes[2].requires=['impl','unused'];f.save()
  const revised=ask(s,f,{since:extra.receipt});assert.deepEqual(restoreBundle(revised,retain(extra,old)),ask(s,f).nodes)
  assert.ok(revised.order.includes('unused'))
})
test('partial pages are whole-node bounded; stale revision and skipped pages are rejected',t=>{
  const f=fixture(t),s=server(),first=ask(s,f,{budgetTokens:1500,since:'new'});assert.equal(first.receipt,undefined);assert.equal(first.complete,false);assert.equal(first.nextOffset,1)
  const pages=[first]
  while(pages.at(-1).nextOffset!==undefined){const p=pages.at(-1);pages.push(ask(s,f,{budgetTokens:1500,offset:p.nextOffset,prior:p.revision}))}
  assert.equal(pages.length,3);assert.deepEqual(mergeBundlePages(pages),ask(s,f).nodes)
  assert.throws(()=>mergeBundlePages([first,pages[2]]),/pagination|inconsistent/)
  assert.throws(()=>mergeBundlePages([first]),/incomplete/i)
  assert.throws(()=>ask(s,f,{offset:1}),/prior/)
  f.write('unused.txt','changed but not selected');assert.equal(ask(s,f,{offset:1,prior:first.revision,budgetTokens:1500}).revision,first.revision)
  f.write('tests.txt',fs.readFileSync(path.join(f.root,'tests.txt'),'utf8')+'changed')
  assert.throws(()=>ask(s,f,{offset:1,prior:first.revision,budgetTokens:1500}),/revision changed/)
  assert.throws(()=>ask(s,f,{budgetTokens:64}),/Required node/)
})
test('cycles are visible, unknown dependencies rejected, and ranges never silently shortened',t=>{
  const f=fixture(t),s=server();f.nodes[0].requires=['tests'];f.save()
  const p=ask(s,f);assert.equal(p.nodes.length,3);assert.deepEqual(p.cycles,[['contract','tests']])
  f.nodes[0].requires=['unknown'];f.save();assert.throws(()=>ask(s,f),/Unknown declared/)
  f.nodes[0].requires=[];f.nodes[0].end=12;f.save();assert.throws(()=>ask(s,f),/Invalid range/)
})
test('root isolation, blocked secret, invalid UTF-8, malformed manifests and receipt scope',t=>{
  const f=fixture(t),s=server(),cold=ask(s,f,{since:'new'});assert.equal(ask(server(),f,{since:cold.receipt}).base,undefined)
  assert.equal(ask(s,f,{query:'impl',since:cold.receipt}).base,undefined)
  f.nodes[0].file='.env';f.save();assert.throws(()=>ask(s,f),/Blocked/)
  f.nodes[0].file='../escape';f.save();assert.throws(()=>ask(s,f),/canonical/)
  f.nodes[0].file='contract.txt';f.save();f.write('contract.txt',Buffer.from([0xff]));assert.throws(()=>ask(s,f),/UTF-8/)
  f.nodes.push(f.nodes[0]);f.save();assert.throws(()=>ask(s,f),/duplicate/)
  const g=fixture(t);assert.equal(ask(s,g,{since:cold.receipt}).base,undefined)
})
test('no delta when reuse overhead exceeds full response; receipt eviction is safe',t=>{
  const f=fixture(t),s=server(),cold=ask(s,f,{since:'new'});const expensive=parse(s.render(f.ws,{...f.base,since:cold.receipt},()=>1e6));assert.equal(expensive.base,undefined)
  for(let i=0;i<17;i++)ask(s,f,{since:'new'})
  const miss=ask(s,f,{since:cold.receipt});assert.equal(miss.base,undefined);assert.deepEqual(miss.nodes,ask(s,f).nodes)
})
test('bundle caps large payloads and rejects symlink aliases (where supported)',t=>{
  const f=fixture(t),s=server();f.write('contract.txt','a'.repeat(70000));f.nodes[0].end=1;f.save();assert.throws(()=>ask(s,f),/Required node/)
  try{fs.symlinkSync('impl.txt',path.join(f.root,'alias.txt'))}catch(e){if(['EPERM','EACCES','ENOSYS'].includes(e.code))return;throw e}
  f.nodes[0].file='alias.txt';f.save();assert.throws(()=>ask(s,f),/symbolic/)
})
test('meter observes each selected full source once, including manifest, without sending unrelated content',t=>{
  const f=fixture(t),s=server(),observed=[]
  f.nodes[2].file='contract.txt';f.save()
  const p=parse(s.render(f.ws,f.base,undefined,{observeSource:(raw,n)=>observed.push([raw,n])}))
  assert.equal(p.total,3);assert.equal(observed.length,3)
  assert.equal(observed.reduce((n,x)=>n+x[1],0),['plan.json','contract.txt','impl.txt'].reduce((n,file)=>n+fs.statSync(path.join(f.root,file)).size,0))
  assert.doesNotMatch(JSON.stringify(observed),/UNRELATED_DATA|PRIVATE_SECRET/)
})
test('48 seeded graphs match independent reachability even with cycles and repeated dependencies',t=>{
  const f=fixture(t),s=server();let seed=47219
  const rand=n=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n
  for(let sample=0;sample<48;sample++){
    const nodes=Array.from({length:12},(_,i)=>({id:'n'+i,file:'impl.txt',start:1,end:1,requires:[]}))
    for(const n of nodes)n.requires=[...new Set(Array.from({length:rand(5)},()=>nodes[rand(nodes.length)].id))]
    f.write('plan.json',JSON.stringify({version:1,nodes}));const targets=['n'+rand(nodes.length)]
    const expected=new Set(targets),queue=[...targets]
    for(let i=0;i<queue.length;i++)for(const dep of nodes.find(n=>n.id===queue[i]).requires)if(!expected.has(dep)){expected.add(dep);queue.push(dep)}
    const page=ask(s,f,{query:targets})
    assert.deepEqual(new Set(page.nodes.map(n=>n.id)),expected)
    assert.equal(page.nodes.length,expected.size)
    for(const row of page.nodes)assert.deepEqual(row.requires,nodes.find(n=>n.id===row.id).requires)
  }
})
