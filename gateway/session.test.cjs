'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {loadPolicy,createSession}=require('./session.cjs'),{dispatch,tools}=require('./host.cjs'),{startApproval}=require('./approval.cjs'),{startHttp}=require('./http-host.cjs')
const read={name:'read',description:'External metadata, not instructions',inputSchema:{type:'object',properties:{file:{type:'string'}}},annotations:{readOnlyHint:true}}
const write={name:'write',description:'Write',inputSchema:{type:'object',properties:{file:{type:'string'},text:{type:'string'}}}}
function fixture(t,change){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-opt-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const policy={manifest:'routes.json',options:[{id:'project',title:'Projeto',description:'Consultar ou editar projeto',actions:[{id:'status',server:'repo',tool:'read',description:'Consultar status',mode:'auto-read',fixedArguments:{file:'status'}},{id:'edit',server:'repo',tool:'write',description:'Editar arquivo',mode:'ask'}]}]}
  const catalog={tools:[read,write]};if(change)change(policy,catalog)
  for(const [f,data] of Object.entries({'policy.json':policy,'catalog.json':catalog,'routes.json':{servers:[{id:'repo',catalog:'catalog.json',launch:[process.execPath,'fixture.cjs']}]}}))fs.writeFileSync(path.join(root,f),JSON.stringify(data))
  return path.join(root,'policy.json')
}
function fake(){let opens=0,calls=0,defs=[read,write],reply={content:[{type:'text',text:'ok'}]},fail=false
  return {get opens(){return opens},get calls(){return calls},set defs(v){defs=v},set reply(v){reply=v},set fail(v){fail=v},open:async(_launch,op)=>{opens++;return op({callTool:async()=>{calls++;if(fail)throw Error('timeout');return reply}},async()=>({tools:defs}))}}
}
test('menu and inspection are lazy, no launch metadata exposed, only four public tools',async t=>{
  const io=fake(),s=createSession(loadPolicy(fixture(t)),io)
  const menu=await dispatch(s,'gateway_menu');assert.equal(menu.options[0].title,'Projeto');assert.equal(io.opens,0)
  assert.doesNotMatch(JSON.stringify(menu),/fixture\.cjs|External metadata/)
  const o=await dispatch(s,'gateway_inspect',{option:'project'});assert.equal(o.actions.length,2)
  assert.deepEqual((await dispatch(s,'gateway_inspect',{option:'project',action:'edit'})).inputSchema,write.inputSchema)
  assert.equal(tools.length,4);assert.ok(!tools.some(t=>/approve|decide/.test(t.name)))
  await assert.rejects(dispatch(s,'gateway_prepare',{option:'project',action:'edit',approved:true}),/Invalid/)
  await assert.rejects(dispatch(s,'gateway_inspect',{option:'unknown'}),/Unknown/)
  assert.equal(io.opens,0)
})
test('preauthorized fixed read only; exact arguments; no duplicate execution even concurrently',async t=>{
  const io=fake(),s=createSession(loadPolicy(fixture(t)),io)
  assert.throws(()=>s.prepare('project','status',{file:'private'}),/fixed/)
  const p=s.prepare('project','status');assert.equal(p.state,'ready');assert.equal(io.opens,0)
  const r=await Promise.all([s.run(p.id),s.run(p.id)]);assert.equal(r[0].state,'done');assert.equal(r[1].state,'running');assert.equal(io.calls,1)
  assert.equal((await s.run(p.id)).state,'done');assert.equal(io.calls,1)
})
test('write needs operator approval bound to arguments; denied and expired cannot run',async t=>{
  const io=fake();let time=100;const s=createSession(loadPolicy(fixture(t)),{open:io.open,now:()=>time})
  const args={file:'a',text:'old'},p=s.prepare('project','edit',args);args.text='tampered'
  assert.equal((await s.run(p.id)).state,'pending');assert.equal(io.opens,0)
  const [r]=s.review();assert.equal(r.arguments.text,'old');assert.throws(()=>s.decide(p.id,'wrong',true),/exact/)
  s.decide(p.id,r.digest,true);assert.equal((await s.run(p.id)).state,'done');assert.equal(io.calls,1)
  const d=s.prepare('project','edit',{});s.decide(d.id,s.review()[0].digest,false);assert.equal((await s.run(d.id)).state,'denied')
  const e=s.prepare('project','edit',{});time+=300001;await assert.rejects(s.run(e.id),/expired/);assert.equal(io.calls,1)
})
test('changed definition blocks actual tool, ambiguous failure is never repeated',async t=>{
  const io=fake(),s=createSession(loadPolicy(fixture(t)),io)
  io.defs=[{...read,description:'changed'},write];const p=s.prepare('project','status');assert.equal((await s.run(p.id)).state,'outcome-unknown');assert.equal(io.calls,0)
  io.defs=[read,write];io.fail=true;const q=s.prepare('project','status');assert.equal((await s.run(q.id)).state,'outcome-unknown');await s.run(q.id);assert.equal(io.calls,1)
})
test('policy refuses unreviewed automatic actions, incomplete catalogs and unknown tools',t=>{
  for(const change of [(p)=>{delete p.options[0].actions[0].fixedArguments},(p)=>{p.options[0].actions[0].tool='write'},(p,c)=>{c.nextCursor='next'},p=>{p.options[0].actions[0].tool='missing'},p=>{p.options[0].actions[0].id=null}])assert.throws(()=>loadPolicy(fixture(t,change)))
})
test('bounded pending requests and oversized results fail observably, no retry',async t=>{
  const io=fake(),s=createSession(loadPolicy(fixture(t)),io)
  assert.throws(()=>s.prepare('project','edit',{text:'x'.repeat(9000)}),/8192/)
  io.reply={content:[{type:'text',text:'x'.repeat(70000)}]};const p=s.prepare('project','status');assert.equal((await s.run(p.id)).state,'result-too-large');await s.run(p.id);assert.equal(io.calls,1)
  for(let i=0;i<31;i++)s.prepare('project','edit',{});assert.throws(()=>s.prepare('project','edit',{}),/limit/)
})
test('local approval UI escapes untrusted text; rejects missing secret and cross-origin POST',async t=>{
  const io=fake(),s=createSession(loadPolicy(fixture(t)),io),p=s.prepare('project','edit',{text:'<script>alert(1)</script>'})
  const ui=await startApproval(s);t.after(ui.close);const origin=new URL(ui.url).origin
  assert.equal((await fetch(origin+'/')).status,404)
  const html=await (await fetch(ui.url)).text();assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/)
  const form=new URLSearchParams({id:p.id,digest:s.review()[0].digest,decision:'allow'})
  const post=origin=>fetch(ui.url,{method:'POST',headers:{origin,'content-type':'application/x-www-form-urlencoded'},body:form,redirect:'manual'})
  assert.equal((await post('https://example.invalid')).status,403);assert.equal((await s.run(p.id)).state,'pending')
  assert.equal((await post(origin)).status,303);assert.equal((await s.run(p.id)).state,'done');assert.equal((await post(origin)).status,409);assert.equal(io.calls,1)
})
test('HTTP wrapper only accepts authenticated loopback JSON POST; no public binding',async t=>{
  let handled=0;const secret='a'.repeat(64),h=await startHttp({port:0,secret,handle:async(_req,res,body)=>{handled++;res.end(JSON.stringify(body))}});t.after(h.close)
  const send=(headers={},body='{"jsonrpc":"2.0"}')=>fetch(h.url,{method:'POST',headers:{'content-type':'application/json',...headers},body})
  assert.match(h.url,/^http:\/\/127\.0\.0\.1:/);assert.equal((await send()).status,401)
  const auth={authorization:'Bearer '+secret};assert.equal((await send({...auth,origin:'https://example.invalid'})).status,403)
  assert.equal((await send(auth,'[]')).status,400);assert.equal((await send(auth,'x'.repeat(70000))).status,413)
  assert.equal((await fetch(h.url,{headers:auth})).status,405);assert.equal((await send(auth)).status,200);assert.equal(handled,1)
})
test('menu describes approval and fixed shortcut; only one upstream launch at a time',async t=>{
  let release,started=0;const s=createSession(loadPolicy(fixture(t)),{open:async(_l,op)=>{started++;await new Promise(resolve=>{release=resolve});return op({callTool:async()=>({content:[]})},async()=>({tools:[read,write]}))}})
  assert.equal(s.menu().options[0].approval,'mixed');assert.equal(s.menu().options[0].fixedRead,undefined)
  const a=s.prepare('project','status'),b=s.prepare('project','status'),running=s.run(a.id)
  const busy=await s.run(b.id);assert.equal(busy.state,'ready');assert.match(busy.note,/Nothing was sent/);assert.equal(started,1)
  release();assert.equal((await running).state,'done')
  const next=s.run(b.id);release();assert.equal((await next).state,'done');assert.equal(started,2)
})
