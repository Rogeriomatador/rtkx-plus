'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process')
const {journal}=require('./task-journal.cjs'),{createDemo}=require('./demo.cjs'),{loadPolicy,createSession}=require('./session.cjs'),{tools:defs}=require('./demo-server.cjs')
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-journal-')),root=path.join(dir,'project'),db=path.join(dir,'tasks.sqlite')
  fs.mkdirSync(root);fs.writeFileSync(path.join(root,'a.js'),'hello');fs.writeFileSync(path.join(root,'b.js'),'world')
  const connections=[];t.after(()=>{for(const j of connections)j.close();fs.rmSync(dir,{recursive:true,force:true})})
  const open=()=>{const j=journal(db,root);connections.push(j);return j}
  const j=open();j.checkpoint('work',0,{goal:'Fix test',decisions:['Keep old interface'],next:['Run tests'],files:['a.js','b.js']})
  return {dir,root,db,j,open}
}
const meta=(n=1)=>({request:n.toString(16).padStart(32,'0'),step:1,total:2,option:'preview',action:'show',digest:'a'.repeat(64)})
test('checkpoint revalidates bytes after restart, detects missing files and stale revisions',t=>{
  const {j,root,open}=fixture(t);assert.deepEqual(j.recovery('work').files.map(f=>f.state),['unchanged','unchanged'])
  fs.writeFileSync(path.join(root,'a.js'),'changed');fs.unlinkSync(path.join(root,'b.js'))
  const k=open(),r=k.recovery('work');assert.deepEqual(r.files.map(f=>f.state),['changed','unavailable']);assert.equal(r.revision,1);assert.deepEqual(r.decisions,['Keep old interface'])
  assert.throws(()=>k.checkpoint('work',0,{goal:'other'}),/revision/);assert.equal(k.checkpoint('work',1,{goal:'next',files:['a.js']}).revision,2)
  assert.equal(j.recovery('work').files[0].state,'unchanged')
})
test('journal outside root, cannot open another project or evidence secrets',t=>{
  const {j,dir,root,db}=fixture(t);fs.writeFileSync(path.join(root,'.env'),'SECRET')
  assert.throws(()=>j.checkpoint('work',1,{goal:'test',files:['.env']}),/Blocked/)
  assert.throws(()=>j.checkpoint('work',1,{goal:'test',files:['../tasks.sqlite']}))
  assert.throws(()=>journal(path.join(root,'journal.sqlite'),root),/outside/)
  const other=path.join(dir,'other');fs.mkdirSync(other);assert.throws(()=>journal(db,other),/different project/)
  assert.throws(()=>j.checkpoint('work',1,{goal:'x',approvals:['yes']}),/Invalid/)
  assert.throws(()=>j.checkpoint('work',1,{goal:'x'.repeat(1025)}),/oversized/)
})
test('durable started row survives actual child process abrupt exit; second writer blocked',t=>{
  const {j,db,root,open}=fixture(t)
  const child=spawnSync(process.execPath,['-e',`const j=require(${JSON.stringify(require.resolve('./task-journal.cjs'))}).journal(process.argv[1],process.argv[2]);j.before('work',${JSON.stringify(meta())});require('node:fs').writeFileSync(require('node:path').join(process.argv[2],'simulated-effect'),'effect happened');process.exit(77)`,db,root])
  assert.equal(child.status,77,child.stderr.toString());assert.equal(fs.readFileSync(path.join(root,'simulated-effect'),'utf8'),'effect happened');const k=open(),r=k.recovery('work');assert.equal(r.effects[0].state,'started');assert.equal(r.unresolvedInJournal,1)
  assert.throws(()=>j.before('work',meta(2)),/Unresolved/);assert.throws(()=>k.before('work',meta(3)),/Unresolved/)
  assert.throws(()=>k.reconcile('work',r.effects[0].id,'retry'),/Invalid/);k.reconcile('work',r.effects[0].id,'effect-observed')
  assert.equal(k.recovery('work').unresolvedInJournal,0);const e=j.before('work',meta(2));j.finish(e,'done');assert.equal(k.recovery('work').effects[1].state,'done')
})
test('atomic reservation across connections; successful ID cannot be reused',t=>{
  const {j,open}=fixture(t);const k=open(),e=j.before('work',meta());assert.throws(()=>k.before('work',meta(2)),/Unresolved/)
  j.finish(e,'done');assert.throws(()=>k.before('work',meta()),/UNIQUE/);assert.throws(()=>k.finish(e,'done'),/changed/)
  const r=k.recovery('work');assert.equal(r.effects.length,1);assert.equal(r.effects[0].receipt,undefined);assert.equal(r.effects[0].arguments,undefined)
})
test('bounded recovery pages preserve every effect; no raw payload stored',t=>{
  const {j,db}=fixture(t);for(let i=1;i<=70;i++)j.finish(j.before('work',meta(i)),'done')
  const all=[];let offset=0;do{const r=j.recovery('work',offset);assert.ok(r.effects.length<=32);all.push(...r.effects);offset=r.nextOffset}while(offset!==undefined)
  assert.equal(new Set(all.map(e=>e.id)).size,70);assert.equal(all.length,70);assert.ok(!fs.readFileSync(db).includes(Buffer.from('a'.repeat(64))))
})
function sessionFixture(t,respond){
  const f=fixture(t),file=createDemo(path.join(f.dir,'demo'),{hybrid:true,profiles:true}),options=loadPolicy(file),calls=[]
  const make=(j,recoveryOption)=>createSession(options,{journal:j,recoveryOption,taskId:'work',open:async(_,op)=>op({callTool:async r=>{calls.push(r);return respond?respond(r,calls.length):{content:[]}}},async()=>({tools:defs}))})
  const s=make(f.j);s.setScope(0,undefined,'work');return {...f,s,make,calls}
}
const write=x=>({option:'preview',action:'show',arguments:{text:x}}),read={option:'status',action:'check'}
const approve=(s,p)=>s.decide(p.id,s.review().find(x=>x.id===p.id).digest,true)
test('journal records writes before dispatch, no reads or raw arguments; restart loses authorization',async t=>{
  let f;f=sessionFixture(t,()=>{if(f.calls.length===2)assert.equal(f.j.recovery('work').effects[0].state,'started');return {content:[]}})
  const {s,j,make,calls,open,db}=f,p=s.preparePlan([read,write('PRIVATE_PAYLOAD_7xq'),write('b')]);approve(s,p)
  assert.equal((await s.run(p.id)).state,'done');const r=j.recovery('work');assert.deepEqual(r.effects.map(e=>[e.step,e.total,e.state]),[[2,3,'done'],[3,3,'done']]);assert.equal(calls.length,3)
  assert.ok(!fs.readFileSync(db).includes(Buffer.from('PRIVATE_PAYLOAD_7xq')))
  const restarted=make(open());assert.throws(()=>restarted.prepare('preview','show',{text:'b'}),/scope/);await assert.rejects(restarted.run(p.id),/Unknown/);assert.equal(calls.length,3)
})
test('ambiguous outcome blocks new writes across restart but permits fixed reads',async t=>{
  const {s,j,make,open,calls}=sessionFixture(t,(_,n)=>{if(n===1)throw Error('network lost');return {content:[]}})
  const p=s.preparePlan([write('a'),write('b')]);approve(s,p);assert.equal((await s.run(p.id)).state,'stopped');assert.equal(j.recovery('work').effects[0].state,'uncertain');assert.equal(calls.length,1)
  const r=make(open());r.setScope(0,undefined,'work');const q=r.prepare('preview','show',{text:'a'});approve(r,q);assert.equal((await r.run(q.id)).state,'journal-blocked');assert.equal(calls.length,1)
  assert.equal((await r.run(r.prepare('status','check').id)).state,'done');assert.equal(calls.length,2)
})
test('tool error and oversized result are uncertain even if side effects occurred',async t=>{
  for(const result of [{isError:true,content:[]},{content:[{type:'text',text:'x'.repeat(70000)}]}]){
    const {s,j,calls}=sessionFixture(t,()=>result),p=s.preparePlan([write('a'),write('b')]);approve(s,p);assert.equal((await s.run(p.id)).state,'stopped');assert.equal(j.recovery('work').effects[0].state,'uncertain');assert.equal(calls.length,1)
  }
})
test('journal write failure is fail-closed before upstream launch',async t=>{
  const {s,j,calls}=sessionFixture(t);j.before=()=>{throw Error('disk full')};const p=s.prepare('preview','show',{text:'a'});approve(s,p);assert.equal((await s.run(p.id)).state,'journal-blocked');assert.equal(calls.length,0)
})
test('failure recording result after tool call leaves unresolved durable start',async t=>{
  const {s,j,calls,open}=sessionFixture(t);j.finish=()=>{throw Error('disk failure after effect')}
  const p=s.prepare('preview','show',{text:'a'});approve(s,p);assert.equal((await s.run(p.id)).state,'outcome-unknown');assert.equal(calls.length,1)
  const k=open();assert.equal(k.recovery('work').effects[0].state,'started');assert.equal(k.tasks()[0].unresolved,1);assert.throws(()=>k.before('work',meta(44)),/Unresolved/)
})
test('local CLI checkpoint, list and recovery; explicit reconciliation flag required',t=>{
  const {dir,db,root,j}=fixture(t),{main}=require('./task-cli.cjs'),file=path.join(dir,'input.json')
  fs.writeFileSync(file,JSON.stringify({goal:'Another task',files:['a.js']}));assert.equal(main([db,root,'checkpoint','other','0',file]).revision,1)
  const e=j.before('other',meta());assert.deepEqual(main([db,root,'list']).map(x=>[x.id,x.unresolved]),[['other',1],['work',0]])
  assert.equal(main([db,root,'recover','other']).unresolvedInJournal,1)
  assert.throws(()=>main([db,root,'reconcile','other',e,'effect-observed']),/stopped/)
  assert.equal(main([db,root,'reconcile','other',e,'effect-observed','--hosts-stopped']).reconciled,true)
})
test('recovery MCP is opt-in and bound to selected reviewed scope and task',async t=>{
  const {j,make,s}=sessionFixture(t),{dispatch,toolsFor}=require('./host.cjs');assert.ok(!toolsFor(s).some(x=>x.name==='gateway_recover'))
  assert.throws(()=>make(j,'missing'),/reviewed option/)
  const r=make(j,'preview');assert.equal(toolsFor(r).length,6)
  await assert.rejects(dispatch(r,'gateway_recover'),/scope/);r.setScope(0,undefined,'read');await assert.rejects(dispatch(r,'gateway_recover'),/scope/)
  r.setScope(1,undefined,'work');assert.equal((await dispatch(r,'gateway_recover')).id,'work')
  await assert.rejects(dispatch(r,'gateway_recover',{id:'other'}),/Invalid/);await assert.rejects(dispatch(r,'gateway_recover',{offset:-1}),/Invalid/)
  r.setScope(2,[]);await assert.rejects(dispatch(r,'gateway_recover'),/scope/)
})
test('journal retains binary evidence support and rejects growth during hashing',t=>{
 const {j,root}=fixture(t),file=path.join(root,'binary.dat');fs.writeFileSync(file,Buffer.from([0,255,42]))
 j.checkpoint('binary',0,{goal:'binary evidence',files:['binary.dat']});assert.equal(j.recovery('binary').files[0].state,'unchanged')
 const orig=fs.readSync;let once=false;fs.readSync=function(...args){const n=orig.apply(this,args);if(!once){once=true;fs.appendFileSync(file,'x')}return n}
 try{assert.equal(j.recovery('binary').files[0].state,'unavailable')}finally{fs.readSync=orig}
 assert.equal(j.recovery('binary').files[0].state,'changed')
})
