'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {createDemo}=require('./demo.cjs'),{loadPolicy,createSession}=require('./session.cjs'),{startApproval}=require('./approval.cjs'),{dispatch,tools}=require('./host.cjs')
const {tools:defs}=require('./demo-server.cjs')
function setup(t,change){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-scope-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const file=createDemo(path.join(dir,'demo'),{profiles:true})
  if(change){const policy=JSON.parse(fs.readFileSync(file));change(policy);fs.writeFileSync(file,JSON.stringify(policy))}
  let launches=0,calls=0,time=0
  const options=loadPolicy(file),s=createSession(options,{now:()=>time,open:async(_,op)=>{launches++;return op({callTool:async()=>{calls++;return {content:[{type:'text',text:'verified'}]} }},async()=>({tools:defs}))}})
  return {s,options,advance:()=>{time+=300001},get launches(){return launches},get calls(){return calls}}
}
test('scope starts locked; discovery is lazy; no model action can grant scope',async t=>{
  const x=setup(t),s=x.s
  assert.equal(s.menu().scope.profiles.length,2);assert.equal(s.menu().options.length,2)
  assert.equal(s.menu().options[0].fixedRead,undefined)
  assert.throws(()=>s.inspect('status'),/scope/);assert.throws(()=>s.prepare('status','check'),/scope/)
  await assert.rejects(dispatch(s,'gateway_menu',{profile:'work'}),/Invalid/)
  await assert.rejects(dispatch(s,'gateway_set_scope',{profile:'work'}),/Invalid/)
  assert.equal(tools.length,4);assert.equal(x.launches,0)
})
test('read profile only permits its options, no inspection or preparation of excluded option',async t=>{
  const x=setup(t),s=x.s;s.setScope(0,undefined,'read')
  assert.deepEqual(s.menu().options.map(o=>o.id),['status']);assert.equal(s.menu().options[0].fixedRead,'check')
  assert.throws(()=>s.inspect('preview'),/scope/);assert.throws(()=>s.prepare('preview','show',{}),/scope/)
  const p=s.prepare('status','check');assert.equal((await s.run(p.id)).state,'done');assert.equal(x.calls,1)
})
test('work profile still requires exact approval; scope change revokes pending and ready',async t=>{
  const x=setup(t),s=x.s;s.setScope(0,undefined,'work')
  const a=s.prepare('preview','show',{text:'hello'}),b=s.prepare('status','check'),c=s.prepare('preview','show',{text:'bye'})
  assert.equal((await s.run(a.id)).state,'pending');s.decide(c.id,s.review().find(r=>r.id===c.id).digest,true)
  const snapshot=s.scope();snapshot.selected.length=0;assert.equal(s.scope().selected.length,2)
  s.setScope(1,['status']);assert.throws(()=>s.setScope(1,['preview']),/changed/)
  for(const p of [a,b,c])assert.equal((await s.run(p.id)).state,'revoked')
  assert.equal(s.review().length,0);assert.equal(x.calls,0)
  s.setScope(2,[]);assert.throws(()=>s.prepare('status','check'),/scope/)
})
test('strict profile config and scope validation reject unknown ids, duplicates and injected fields',t=>{
  for(const change of [p=>p.profiles[0].options.push('missing'),p=>p.profiles[0].options.push('status'),p=>p.profiles.push(p.profiles[0]),p=>p.profiles[0].mode='auto-read',p=>p.profiles=[],p=>p.profiles[0].options=[]])assert.throws(()=>setup(t,change),/profile/)
  const {s}=setup(t);for(const args of [[0,['missing']],[0,['status','status']],[0,undefined,'missing'],[0,[],'read'],[1,['status']]])assert.throws(()=>s.setScope(...args))
  assert.equal(s.scope().revision,0)
})
test('operator page applies profiles and custom scope, rejects cross origin and stale form',async t=>{
  const {s}=setup(t,p=>p.profiles[0].title='<b>Read</b>'),ui=await startApproval(s);t.after(ui.close)
  const html=await (await fetch(ui.url)).text();assert.match(html,/Escopo da sessão/);assert.match(html,/&lt;b&gt;Read&lt;\/b&gt;/);assert.doesNotMatch(html,/<b>Read/)
  const post=(fields,origin=new URL(ui.url).origin)=>fetch(ui.url,{method:'POST',headers:{origin,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields),redirect:'manual'})
  assert.equal((await post({revision:'0',profile:'read'},'https://evil.invalid')).status,403)
  assert.equal((await post({revision:'0',profile:'read'})).status,303);assert.deepEqual(s.scope().selected,['status'])
  assert.equal((await post({revision:'0',profile:'work'})).status,409)
  assert.equal((await post([['revision','1'],['option','preview'],['scope','apply']])).status,303);assert.deepEqual(s.scope().selected,['preview'])
  assert.equal((await post({revision:'2',scope:'apply'})).status,303);assert.deepEqual(s.scope().selected,[])
})
test('scope cannot switch during upstream execution, completed action is not replayed',async t=>{
  const {options}=setup(t);let release,calls=0
  const s=createSession(options,{open:async(_,op)=>op({callTool:async()=>{calls++;await new Promise(r=>release=r);return {content:[]}}},async()=>({tools:defs}))})
  s.setScope(0,undefined,'read');const p=s.prepare('status','check'),run=s.run(p.id)
  assert.throws(()=>s.setScope(1,[]),/progress/)
  while(!release)await new Promise(r=>setImmediate(r));release();assert.equal((await run).state,'done')
  s.setScope(1,[]);assert.equal((await s.run(p.id)).state,'done');assert.equal(calls,1)
})
// Fixed seed exercises scope transitions, including revocation and stale approvals.
test('seeded 160-step scope campaign never executes revoked or unauthorized requests',async t=>{
  const x=setup(t),s=x.s;let seed=0x6c0ffee;const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n}
  let expected=0
  for(let i=0;i<160;i++){
    const mode=rand(3),scope=mode===0?[]:mode===1?['status']:['status','preview']
    s.setScope(s.scope().revision,scope)
    if(!mode){assert.throws(()=>s.prepare('status','check'),/scope/);continue}
    if(i%8===0)x.advance()
    const p=s.prepare('status','check')
    if(rand(7)<3){s.setScope(s.scope().revision,[]);assert.equal((await s.run(p.id)).state,'revoked')}
    else{assert.equal((await s.run(p.id)).state,'done');expected++}
  }
  assert.equal(x.calls,expected)
})
