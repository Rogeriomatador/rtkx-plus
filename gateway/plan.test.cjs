'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {createDemo}=require('./demo.cjs'),{loadPolicy,createSession}=require('./session.cjs'),{startApproval}=require('./approval.cjs'),{dispatch,toolsFor}=require('./host.cjs')
const {tools:defs}=require('./demo-server.cjs')
const read={option:'status',action:'check'},write=text=>({option:'preview',action:'show',arguments:{text}})
function fixture(t,{hybrid=true,change,respond,listing}={}){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-plan-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const file=createDemo(path.join(root,'demo'),{hybrid,profiles:true})
  const p=JSON.parse(fs.readFileSync(file));p.options[1].actions.push({...p.options[1].actions[0],id:'sensitive',mode:'ask'})
  change?.(p);fs.writeFileSync(file,JSON.stringify(p))
  let time=0;const calls=[],options=loadPolicy(file)
  const s=createSession(options,{now:()=>time,open:async(_,op)=>op({callTool:async r=>{calls.push(r);return respond?respond(r,calls.length):{content:[{type:'text',text:JSON.stringify(r)}]}}},async()=>({tools:listing?listing(calls.length):defs}))})
  return {s,calls,advance:()=>{time+=300001}}
}
const approve=(s,p)=>s.decide(p.id,s.review().find(r=>r.id===p.id).digest,true)
test('hybrid is opt-in; invalid config and unauthorized dispatch rejected',async t=>{
  const {s}=fixture(t,{hybrid:false});assert.equal(toolsFor(s).length,4)
  await assert.rejects(dispatch(s,'gateway_plan',{steps:[read,write('x')]}),/Invalid/)
  assert.throws(()=>fixture(t,{change:p=>delete p.profiles}),/Hybrid/)
  assert.throws(()=>fixture(t,{change:p=>p.hybrid=false}),/Hybrid/)
  const x=fixture(t);assert.equal(toolsFor(x.s).length,5);assert.throws(()=>x.s.preparePlan([read,write('x')]),/scope/)
  x.s.setScope(0,undefined,'read');assert.throws(()=>x.s.preparePlan([read,write('x')]),/scope/);assert.equal(x.calls.length,0)
})
test('exact ordered plan requires local approval; arguments copied; completed plan cannot run twice',async t=>{
  const {s,calls}=fixture(t);s.setScope(0,undefined,'work')
  const steps=[read,write('a'),write('b')],p=await dispatch(s,'gateway_plan',{steps});steps[1].arguments.text='tampered'
  assert.equal((await s.run(p.id)).state,'pending');assert.equal(calls.length,0)
  const r=s.review()[0];assert.equal(r.steps[1].arguments.text,'a');r.steps[1].arguments.text='tampered again'
  assert.throws(()=>s.decide(p.id,'fake',true),/approval/);approve(s,p)
  const out=await s.run(p.id);assert.equal(out.state,'done');assert.deepEqual(calls.map(c=>c.arguments),[{}, {text:'a'},{text:'b'}]);assert.equal(out.outputs.length,3)
  assert.equal((await s.run(p.id)).state,'done');assert.equal(calls.length,3)
})
test('sensitive, injected, duplicate and oversized steps rejected; individual approval stays separate',async t=>{
  const {s,calls}=fixture(t);s.setScope(0,undefined,'work')
  for(const steps of [[read],[read,read],[read,{...write('x'),action:'sensitive'}],[read,{...write('x'),mode:'plan'}],[read,{...read,arguments:{x:1}}],[read,write('x'.repeat(9000))],Array.from({length:9},(_,i)=>write(String(i))),Array.from({length:6},(_,i)=>write(i+'x'.repeat(7000))),[read,{...write('x'),arguments:[]}],[{...write('x'),arguments:{a:1,b:2}},{...write('x'),arguments:{b:2,a:1}}]])assert.throws(()=>s.preparePlan(steps))
  assert.equal(s.review().length,0)
  const p=s.prepare('preview','sensitive',{text:'x'});assert.equal((await s.run(p.id)).state,'pending');assert.equal(calls.length,0);approve(s,p);assert.equal((await s.run(p.id)).state,'done')
})
test('deny and scope changes invalidate pending or ready plans',async t=>{
  const {s,calls}=fixture(t);s.setScope(0,undefined,'work')
  const a=s.preparePlan([read,write('a')]),b=s.preparePlan([read,write('b')]),c=s.preparePlan([read,write('c')]);s.decide(a.id,s.review().find(r=>r.id===a.id).digest,false);approve(s,b)
  s.setScope(1,['status']);for(const [p,state] of [[a,'denied'],[b,'revoked'],[c,'revoked']])assert.equal((await s.run(p.id)).state,state)
  assert.equal(calls.length,0);assert.equal(s.review().length,0)
})
test('error, ambiguous outcome and changed catalog stop remaining steps',async t=>{
  for(const type of ['error','throw','catalog','malformed','large']){
    const {s,calls}=fixture(t,{listing:n=>type==='catalog'&&n===1?defs.map(d=>({...d,description:'changed'})):defs,respond:(_,n)=>{if(n===2){if(type==='throw')throw Error('lost');if(type==='error')return {isError:true,content:[]};if(type==='malformed')return {};if(type==='large')return {content:[{type:'text',text:'x'.repeat(70000)}]}}return {content:[]}}});s.setScope(0,undefined,'work')
    const p=s.preparePlan([read,write('a'),write('b')]);approve(s,p);const result=await s.run(p.id);assert.equal(result.state,'stopped');assert.deepEqual(result.steps.map(s=>s.state),['done',({error:'tool-error',throw:'outcome-unknown',catalog:'outcome-unknown',malformed:'outcome-unknown',large:'result-too-large'})[type],'not-started']);assert.equal(calls.length,type==='catalog'?1:2);await s.run(p.id);assert.equal(calls.length,type==='catalog'?1:2)
  }
})
test('expired plan before start is refused; expiration mid-plan stops next step',async t=>{
  let advance;const x=fixture(t,{respond:()=>{advance();return {content:[]}}});advance=x.advance;const {s,calls}=x;s.setScope(0,undefined,'work')
  const p=s.preparePlan([read,write('x')]);approve(s,p);const r=await s.run(p.id);assert.equal(r.state,'expired-partial');assert.equal(calls.length,1);assert.equal(r.steps[1].state,'not-started')
  const q=s.preparePlan([read,write('y')]);approve(s,q);advance();await assert.rejects(s.run(q.id),/expired/);assert.equal(calls.length,1)
})
test('shared lock prevents concurrent plan, standalone action and scope change',async t=>{
  let release;const gate=new Promise(r=>release=r);const {s,calls}=fixture(t,{respond:async()=>{await gate;return {content:[]}}});s.setScope(0,undefined,'work')
  const p=s.preparePlan([read,write('a')]);approve(s,p);const single=s.prepare('status','check'),running=s.run(p.id)
  assert.equal((await s.run(p.id)).state,'running');assert.match((await s.run(single.id)).note,/Another/);assert.throws(()=>s.setScope(1,[]),/progress/);release();assert.equal((await running).state,'done');assert.equal(calls.length,2)
})
test('aggregate result budget stops rather than silently discarding remaining work',async t=>{
  const {s,calls}=fixture(t,{respond:()=>({content:[{type:'text',text:'x'.repeat(32000)}]})});s.setScope(0,undefined,'work');const p=s.preparePlan([read,write('a'),write('b')]);approve(s,p)
  const r=await s.run(p.id);assert.equal(r.state,'result-budget-stopped');assert.deepEqual(r.steps.map(x=>x.state),['done','done','not-started']);assert.equal(r.outputs.length,1);assert.equal(calls.length,2);assert.ok(Buffer.byteLength(JSON.stringify(r))<65536)
})
test('operator page displays each step safely and binds exact approval to local POST',async t=>{
  const {s,calls}=fixture(t);s.setScope(0,undefined,'work');const p=s.preparePlan([read,write('<script>bad</script>')]);const ui=await startApproval(s);t.after(ui.close)
  const html=await (await fetch(ui.url)).text();assert.match(html,/Plano — 2 etapas/);assert.match(html,/Etapa 2/);assert.match(html,/&lt;script&gt;bad/);assert.doesNotMatch(html,/<script>bad/)
  const form={id:p.id,digest:s.review()[0].digest,decision:'allow'},post=(origin,fields=form)=>fetch(ui.url,{method:'POST',headers:{origin,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields),redirect:'manual'})
  assert.equal((await post('https://evil.invalid')).status,403);assert.equal((await post(new URL(ui.url).origin,{...form,digest:'wrong'})).status,409);assert.equal(calls.length,0)
  assert.equal((await post(new URL(ui.url).origin)).status,303);assert.equal((await s.run(p.id)).state,'done');assert.equal(calls.length,2)
})
test('seeded simulator: denial, expiry, replay and revocation never send unauthorized steps',async t=>{
  let seed=701;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%5}
  const {s,calls,advance}=fixture(t);s.setScope(0,undefined,'work')
  for(let i=0;i<200;i++){
    const p=s.preparePlan([read,write('case'+i)]),before=calls.length,action=rand()
    if(action===0){approve(s,p);assert.equal((await s.run(p.id)).state,'done');await s.run(p.id);assert.equal(calls.length,before+2)}
    else if(action===1){s.decide(p.id,s.review()[0].digest,false);assert.equal((await s.run(p.id)).state,'denied')}
    else if(action===2){approve(s,p);s.setScope(s.scope().revision,undefined,'work');assert.equal((await s.run(p.id)).state,'revoked')}
    else if(action===3){advance();await assert.rejects(s.run(p.id),/expired/)}
    else assert.equal((await s.run(p.id)).state,'pending')
    if(action!==0)assert.equal(calls.length,before);advance()
  }
})
test('operator stop through private HTTP prevents further steps but does not cancel current call',async t=>{
  let release;const gate=new Promise(r=>release=r);const {s,calls}=fixture(t,{respond:async()=>{await gate;return {content:[]}}});s.setScope(0,undefined,'work')
  const p=s.preparePlan([read,write('a'),write('b')]);approve(s,p);const ui=await startApproval(s);t.after(ui.close);const running=s.run(p.id)
  try{
    assert.match(await (await fetch(ui.url)).text(),/Parar após etapa atual/);const current=s.runningPlans()[0];const origin=new URL(ui.url).origin
    const post=(digest)=>fetch(ui.url,{method:'POST',headers:{origin,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({id:p.id,digest,decision:'stop'}),redirect:'manual'})
    assert.equal((await post('wrong')).status,409);assert.equal((await post(current.digest)).status,303);assert.equal(s.runningPlans()[0].stopRequested,true)
    await assert.rejects(dispatch(s,'gateway_stop',{id:p.id}),/Invalid/)
  }finally{release()}
  const r=await running;assert.equal(r.state,'operator-stopped');assert.deepEqual(r.steps.map(s=>s.state),['done','not-started','not-started']);assert.equal(calls.length,1)
})

// Simulate the async gaps in a real STDIO handshake and tools/list without SDK.
function dispatchFixture(t,{journal}={}){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-dispatch-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const file=createDemo(path.join(dir,'demo'),{hybrid:true,profiles:true})
  let time=0,atConnection,atList,opens=0,calls=0
  const s=createSession(loadPolicy(file),{now:()=>time,...(journal?{journal,taskId:'task'}:{}),open:async(_,op)=>{
    opens++;await atConnection?.();return op({callTool:async()=>{calls++;return {content:[]}}},async()=>{await atList?.();return {tools:defs}})
  }})
  s.setScope(0,undefined,'work')
  return {s,advance:()=>{time+=300000},onConnect:f=>{atConnection=f},onList:f=>{atList=f},get opens(){return opens},get calls(){return calls}}
}
test('approval expiring during connection or catalog discovery never dispatches the tool',async t=>{
  for(const stage of ['onConnect','onList']){
    const f=dispatchFixture(t),p=f.s.prepare('preview','show',{text:'x'});approve(f.s,p);f[stage](f.advance)
    const r=await f.s.run(p.id);assert.equal(r.state,'expired-before-dispatch');assert.match(r.note,/no tool request sent/);assert.equal(f.opens,1);assert.equal(f.calls,0)
    await assert.rejects(f.s.run(p.id),/expired/);assert.equal(f.calls,0)
  }
})
test('fixed read also expires at the final dispatch boundary',async t=>{
  const f=dispatchFixture(t),p=f.s.prepare('status','check');assert.equal(p.state,'ready');f.onList(f.advance)
  assert.equal((await f.s.run(p.id)).state,'expired-before-dispatch');assert.equal(f.calls,0)
})
test('plan expiry during discovery stops the current and remaining unsent steps',async t=>{
  const f=dispatchFixture(t),p=f.s.preparePlan([read,write('a'),write('b')]);approve(f.s,p)
  f.onList(()=>{if(f.calls===1)f.advance()})
  const r=await f.s.run(p.id);assert.equal(r.state,'expired-partial');assert.deepEqual(r.steps.map(s=>s.state),['done','expired-before-dispatch','not-started']);assert.equal(f.calls,1)
})
test('operator stop received during discovery blocks unsent plan step',async t=>{
  const f=dispatchFixture(t),p=f.s.preparePlan([read,write('a')]);approve(f.s,p)
  let release,entered;const gate=new Promise(r=>release=r),ready=new Promise(r=>entered=r)
  f.onList(async()=>{entered();await gate});const run=f.s.run(p.id);await ready
  try{const current=f.s.runningPlans()[0];f.s.stopPlan(p.id,current.digest)}finally{release()}
  const r=await run;assert.equal(r.state,'operator-stopped');assert.deepEqual(r.steps.map(s=>s.state),['operator-stopped','not-started']);assert.equal(f.calls,0);assert.equal((await f.s.run(p.id)).state,'operator-stopped')
})
test('aborted dispatch after journal reservation remains conservatively unresolved',async t=>{
  const states=[],journal={assertTask(){},before(){states.push('started');return 1},finish(id,state){assert.equal(id,1);states.push(state)}}
  const f=dispatchFixture(t,{journal}),p=f.s.prepare('preview','show',{text:'x'});approve(f.s,p);f.onList(f.advance)
  const r=await f.s.run(p.id);assert.equal(r.state,'expired-before-dispatch');assert.match(r.note,/Journal reservation remains unresolved/);assert.deepEqual(states,['started','uncertain']);assert.equal(f.calls,0)
})
