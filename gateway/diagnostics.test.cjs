'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {createDiagnostics}=require('./diagnostics.cjs'),{gatewayReply,toolsFor}=require('./host.cjs'),{startApproval}=require('./approval.cjs')
const fake=()=>({menu:()=>({options:[{description:'PRIVATE_RESULT'}]}),inspect:(_o)=>({description:'PRIVATE_RESULT'}),review:()=>[],run:async()=>({state:'outcome-unknown',note:'PRIVATE_ERROR'})})
const post=(ui,fields,origin=new URL(ui.url).origin)=>fetch(ui.url,{method:'POST',headers:{origin,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields),redirect:'manual'})
test('disabled and metrics mode return exact same success and failure and keep catalog',async()=>{
  const s=fake(),d=createDiagnostics(),defs=structuredClone(toolsFor(s))
  for(const [name,args] of [['gateway_menu',{}],['gateway_inspect',{option:'PRIVATE_REQUEST'}],['gateway_run',{id:'x'}],['PRIVATE_TOOL',{}],['gateway_menu',{unknown:'SECRET'}]]){
    const plain=await gatewayReply(s,name,args),observed=await gatewayReply(s,name,args,d);assert.deepEqual(observed,plain)
  }
  assert.deepEqual(toolsFor(s),defs)
  const r=d.snapshot();assert.equal(r.metrics.other.errors,1);assert.equal(r.metrics.gateway_menu.errors,1);assert.equal(r.metrics.gateway_run.states['outcome-unknown'],1);assert.equal(r.detail.active,false)
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE|SECRET/)
})
test('exact logical byte accounting and independent token coverage',async()=>{
  const d=createDiagnostics({count:s=>s.length}),s=fake(),args={option:'café 🚀'}
  const reply=await gatewayReply(s,'gateway_inspect',args,d),m=d.snapshot().metrics.gateway_inspect
  const request=JSON.stringify({name:'gateway_inspect',arguments:args}),response=JSON.stringify(reply)
  assert.equal(m.requestBytes,Buffer.byteLength(request));assert.equal(m.responseBytes,Buffer.byteLength(response));assert.equal(m.requestTokens,request.length);assert.equal(m.responseTokens,response.length);assert.equal(m.measuredTokens,1)
  // A deliberately failing stub must never convert missing counts into measured zeros.
  const bad=createDiagnostics({count:()=>{throw Error('unavailable')}});await gatewayReply(s,'gateway_menu',{},bad)
  assert.equal(bad.snapshot().metrics.gateway_menu.measuredTokens,0);assert.equal(bad.snapshot().metrics.gateway_menu.measuredBytes,1)
})
test('opt-in window distinguishes identical and changed replies without retaining payloads',async()=>{
  let clock=0,value='PRIVATE_A';const d=createDiagnostics({now:()=>clock}),s={...fake(),inspect:()=>({value})};d.start(0)
  const args={option:'PRIVATE_B'}
  await gatewayReply(s,'gateway_inspect',args,d);await gatewayReply(s,'gateway_inspect',args,d);value='PRIVATE_C';await gatewayReply(s,'gateway_inspect',args,d)
  assert.equal(d.snapshot().detail.identical,1);assert.equal(d.snapshot().detail.changed,1);assert.equal(d.snapshot().detail.groups.gateway_inspect.identical,1);assert.ok(d.snapshot().detail.groups.gateway_inspect.identicalBytes>0);assert.doesNotMatch(JSON.stringify(d.snapshot()),/PRIVATE/);assert.ok(!('detail' in d.exportMetrics()))
  clock=300000;assert.deepEqual(d.snapshot().detail,{active:false});assert.equal(d.snapshot().metrics.gateway_inspect.calls,3);assert.throws(()=>d.start(1));d.start(2);assert.equal(d.snapshot().detail.tracked,0);d.close()
})
test('inflight result from prior window cannot enter new window; mutations not fingerprinted',async()=>{
  const d=createDiagnostics();d.start(0);let release
  const s={...fake(),menu:()=>new Promise(r=>release=r)};const pending=gatewayReply(s,'gateway_menu',{},d)
  d.end(1);d.start(2);release({private:'SECRET'});await pending
  for(let i=0;i<3;i++)await gatewayReply(s,'gateway_run',{id:'secret'},d)
  assert.equal(d.snapshot().detail.tracked,0);assert.equal(d.snapshot().metrics.gateway_run.calls,3);d.close()
})
test('bounded detailed history evicts oldest; errors excluded',async()=>{
  const d=createDiagnostics(),s=fake();d.start(0)
  for(let i=0;i<180;i++)await gatewayReply(s,'gateway_inspect',{option:'opt'+i},d)
  await gatewayReply(s,'gateway_inspect',{option:3},d)
  const r=d.snapshot();assert.equal(r.detail.tracked,128);assert.equal(r.detail.evicted,52);assert.equal(r.metrics.gateway_inspect.errors,1);d.close()
})
test('oversized payload accounted as unmeasured; no response truncated',async()=>{
  const d=createDiagnostics(),s={...fake(),menu:()=>({value:'x'.repeat(140000)})},r=await gatewayReply(s,'gateway_menu',{},d)
  assert.ok(r.content[0].text.length>140000);assert.equal(d.snapshot().metrics.gateway_menu.measuredBytes,0);assert.equal(d.snapshot().metrics.gateway_menu.calls,1)
})
test('observer failure cannot mask a result or cause duplicate calls',async()=>{
  let calls=0;const s={...fake(),run:()=>{calls++;return {state:'done'}}},d={begin:()=>({}),finish:()=>{throw Error('broken')}}
  assert.deepEqual(await gatewayReply(s,'gateway_run',{id:'x'},d),{content:[{type:'text',text:'{"state":"done"}'}]});assert.equal(calls,1)
})
test('private operator page controls diagnostics, exports fixed metrics only',async t=>{
  const d=createDiagnostics(),s=fake(),ui=await startApproval(s,d);t.after(async()=>{d.close();await ui.close()})
  assert.match(await (await fetch(ui.url)).text(),/Somente métricas/)
  assert.equal((await post(ui,{diagRevision:'0',diagnostics:'start'},'https://evil.invalid')).status,403)
  assert.equal((await post(ui,{diagRevision:'0',diagnostics:'start',extra:'x'})).status,400)
  assert.equal((await post(ui,{diagRevision:'0',diagnostics:'start'})).status,303)
  assert.equal((await post(ui,{diagRevision:'0',diagnostics:'stop'})).status,409)
  await gatewayReply(s,'gateway_inspect',{option:'PRIVATE_PAYLOAD'},d)
  const exported=await (await fetch(ui.url+'/metrics')).json();assert.equal(exported.metrics.gateway_inspect.calls,1);assert.ok(!('detail' in exported));assert.doesNotMatch(JSON.stringify(exported),/PRIVATE/)
  assert.equal((await fetch(new URL('/metrics',ui.url))).status,404)
  assert.equal((await post(ui,{diagRevision:'1',diagnostics:'stop'})).status,303);assert.equal(d.snapshot().detail.active,false)
})
test('diagnostics cannot be activated through gateway requests or absent operator feature',async t=>{
  const s=fake(),ui=await startApproval(s);t.after(ui.close)
  assert.doesNotMatch(await (await fetch(ui.url)).text(),/Diagnóstico local/);assert.equal((await fetch(ui.url+'/metrics')).status,404)
  assert.equal((await post(ui,{diagRevision:'0',diagnostics:'start'})).status,400);assert.equal((await gatewayReply(s,'gateway_diagnostics',{})).isError,true)
})
test('real timer clears window even with no further observations',async()=>{
  const d=createDiagnostics({windowMs:10});d.start(0);await new Promise(r=>setTimeout(r,30));assert.equal(d.snapshot().detail.active,false);assert.equal(d.snapshot().revision,2)
})
test('actual session still enforces approval, fixed reads and no repeat effects with observer',async()=>{
  const {createSession}=require('./session.cjs'),def={name:'write',inputSchema:{type:'object',properties:{}}};let calls=0
  const options=new Map([['project',{id:'project',title:'Project',description:'Synthetic project',actions:new Map([['edit',{id:'edit',server:'demo',tool:'write',description:'Edit',mode:'ask',expected:def,launch:['--',process.execPath]}]])}]])
  const s=createSession(options,{open:async(_,op)=>op({callTool:async()=>{calls++;return {content:[{type:'text',text:'private'}]}}},async()=>({tools:[def]}))})
  const d=createDiagnostics();d.start(0)
  const ask=async(n,a)=>JSON.parse((await gatewayReply(s,n,a,d)).content[0].text)
  const p=await ask('gateway_prepare',{option:'project',action:'edit',arguments:{}});assert.equal(p.state,'pending')
  assert.equal((await ask('gateway_run',{id:p.id})).state,'pending');assert.equal(calls,0)
  s.decide(p.id,s.review()[0].digest,true)
  assert.equal((await ask('gateway_run',{id:p.id})).state,'done');assert.equal((await ask('gateway_run',{id:p.id})).state,'done');assert.equal(calls,1)
  assert.equal(d.snapshot().detail.tracked,0);assert.equal(d.snapshot().metrics.gateway_run.states.done,2);d.close()
})

test('expiry before dispatch has a separate metric, never counted as done',async()=>{
  const s={...fake(),run:async()=>({state:'expired-before-dispatch',note:'PRIVATE_NOTICE'})},d=createDiagnostics()
  await gatewayReply(s,'gateway_run',{id:'x'},d)
  const m=d.exportMetrics().metrics.gateway_run;assert.equal(m.states['expired-before-dispatch'],1);assert.equal(m.states.done,undefined);assert.doesNotMatch(JSON.stringify(m),/PRIVATE_NOTICE/)
})
