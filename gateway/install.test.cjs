'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const {createDemo}=require('./demo.cjs'),{plan,verify,exportConfig,cli}=require('./install.cjs'),{createSession}=require('./session.cjs')
function fixture(t,opts={hybrid:true}){const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx installer á '));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));return {root,file:createDemo(path.join(root,'demo'),opts)}}
function change(file,fn){const v=JSON.parse(fs.readFileSync(file,'utf8'));fn(v);fs.writeFileSync(file,JSON.stringify(v))}
test('preview uses absolute argv, exact local profile and no process start',t=>{
  const {file,root}=fixture(t);const p=plan(file),entry=p.config.mcpServers['rtkx-gateway']
  assert.equal(p.receipt,plan(file).receipt);assert.match(p.receipt,/^[a-f0-9]{64}$/)
  assert.ok(path.isAbsolute(entry.command));assert.ok(path.isAbsolute(entry.args[0]));assert.equal(entry.args[1],fs.realpathSync(file));assert.equal(entry.args[2],p.receipt)
  assert.deepEqual(p.registration.claude.args.slice(-4),[entry.command,...entry.args]);assert.deepEqual(p.registration.codex.args.slice(-4),[entry.command,...entry.args])
  assert.deepEqual(fs.readdirSync(root),['demo']);assert.equal(p.profiles.length,2);assert.equal(p.options.length,2)
  const session=createSession(verify(file,p.receipt).policy);assert.deepEqual(session.scope().selected,[]);assert.throws(()=>session.prepare('status','check'),/scope/)
})
test('legacy unlocked policies are refused',t=>{const {file}=fixture(t,{});assert.throws(()=>plan(file),/profiles/)})
test('export exact reviewed config, refuse overwrite even identical',t=>{
  const {file,root}=fixture(t),p=plan(file),dest=path.join(root,'config.json');exportConfig(file,p.receipt,dest)
  assert.deepEqual(JSON.parse(fs.readFileSync(dest)),p.config);assert.throws(()=>exportConfig(file,p.receipt,dest),/EEXIST/)
  assert.deepEqual(fs.readdirSync(root).sort(),['config.json','demo']);assert.deepEqual(JSON.parse(fs.readFileSync(dest)),p.config)
})
test('changed policy or catalog invalidates review, no output written',t=>{
  const {file,root}=fixture(t),p=plan(file),dest=path.join(root,'config.json');change(file,v=>v.options[0].title='Novo título')
  assert.throws(()=>exportConfig(file,p.receipt,dest),/changed/);assert.ok(!fs.existsSync(dest));const q=plan(file)
  change(path.join(path.dirname(file),'catalog.json'),v=>v.tools[0].description='Changed exact definition')
  assert.throws(()=>verify(file,q.receipt),/changed/)
})
test('changed fixed arguments and launch argv invalidate review',t=>{
  const {file}=fixture(t);const p=plan(file);change(file,v=>v.options[0].actions[0].fixedArguments={a:1});assert.throws(()=>verify(file,p.receipt),/changed/)
  const q=plan(file);change(path.join(path.dirname(file),'routes.json'),v=>v.servers[0].launch.push('new-arg'));assert.throws(()=>verify(file,q.receipt),/changed/)
})
test('formatting-only policy edits keep compiled receipt',t=>{const {file}=fixture(t),p=plan(file);change(file,()=>{});assert.equal(plan(file).receipt,p.receipt)})
test('policy review is bound to local path; bad receipt and CLI shape fail',t=>{
  const a=fixture(t),b=fixture(t);assert.throws(()=>verify(b.file,plan(a.file).receipt),/changed/);assert.throws(()=>verify(a.file,'bad'),/receipt/);assert.throws(()=>cli(['plan',a.file,'extra']),/Use/)
})
test('existing symlink is never replaced or followed by export',t=>{
  const {file,root}=fixture(t),dest=path.join(root,'config.json'),target=path.join(root,'keep.txt');fs.writeFileSync(target,'keep')
  try{fs.symlinkSync(target,dest)}catch(e){if(['EPERM','EACCES','ENOSYS'].includes(e.code)){t.skip('symlink unavailable');return}throw e}
  assert.throws(()=>exportConfig(file,plan(file).receipt,dest),/EEXIST/);assert.equal(fs.readFileSync(target,'utf8'),'keep');assert.ok(fs.lstatSync(dest).isSymbolicLink())
})
test('launcher rejects stale review before any MCP connection',t=>{
  const {file}=fixture(t),p=plan(file);change(file,v=>v.options[0].title='Changed')
  const r=spawnSync(process.execPath,p.config.mcpServers['rtkx-gateway'].args,{encoding:'utf8',timeout:5000});assert.equal(r.status,1);assert.match(r.stderr,/changed/);assert.equal(r.stdout,'')
})
test('real local CLI emits JSON plan, not shell script or client registration',t=>{
  const {file}=fixture(t);const r=spawnSync(process.execPath,[require.resolve('./install.cjs'),'plan',file],{encoding:'utf8',timeout:5000});assert.equal(r.status,0,r.stderr);assert.deepEqual(JSON.parse(r.stdout),plan(file))
})
test('draft uses only exact chosen tools, always asks even for a readOnlyHint',t=>{
  const {file,root}=fixture(t),manifest=path.join(path.dirname(file),'routes.json'),selection=path.join(root,'selection.json'),dest=path.join(root,'new-policy.json')
  fs.writeFileSync(selection,JSON.stringify([{server:'demo',tool:'status'},{server:'demo',tool:'preview'}]))
  const d=require('./install.cjs').draftPolicy(manifest,selection,dest);assert.equal(d.actions,2)
  const p=plan(dest);assert.ok(p.options.every(o=>o.actions.every(a=>a.mode==='ask')))
  const session=createSession(verify(dest,p.receipt).policy);assert.throws(()=>session.prepare('demo','action-1',{}),/scope/)
  session.setScope(0,undefined,'review');assert.equal(session.prepare('demo','action-1',{}).state,'pending')
  assert.throws(()=>require('./install.cjs').draftPolicy(manifest,selection,dest),/EEXIST/)
})
test('draft rejects unknown, duplicate or extra selection fields without writes',t=>{
  const {file,root}=fixture(t),manifest=path.join(path.dirname(file),'routes.json'),selection=path.join(root,'selection.json'),dest=path.join(root,'new-policy.json'),draft=require('./install.cjs').draftPolicy
  for(const value of [[{server:'demo',tool:'unknown'}],[{server:'demo',tool:'status'},{server:'demo',tool:'status'}],[{server:'demo',tool:'status',mode:'auto-read'}]]){
    fs.writeFileSync(selection,JSON.stringify(value));assert.throws(()=>draft(manifest,selection,dest));assert.ok(!fs.existsSync(dest))
  }
  assert.deepEqual(fs.readdirSync(root).sort(),['demo','selection.json'])
})
test('draft rejects incomplete catalog even if selected tool is present',t=>{
  const {file,root}=fixture(t),manifest=path.join(path.dirname(file),'routes.json'),selection=path.join(root,'selection.json'),dest=path.join(root,'new-policy.json')
  change(path.join(path.dirname(file),'catalog.json'),v=>v.nextCursor='more')
  fs.writeFileSync(selection,JSON.stringify([{server:'demo',tool:'status'}]));assert.throws(()=>require('./install.cjs').draftPolicy(manifest,selection,dest),/incomplete/);assert.ok(!fs.existsSync(dest))
})
test('real reviewed launcher exposes locked demo via STDIO',{skip:!require('./install.cjs').runtime().ready&&'Node 24+ and SDK required'},async t=>{
  const {file}=fixture(t),entry=plan(file).config.mcpServers['rtkx-gateway']
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
  const c=new Client({name:'installer-live-test',version:'1'});t.after(()=>c.close())
  await c.connect(new StdioClientTransport({command:entry.command,args:entry.args,stderr:'pipe'}))
  assert.equal((await c.listTools()).tools.length,5)
  const menu=await c.callTool({name:'gateway_menu',arguments:{}});assert.ok(!menu.isError);assert.deepEqual(JSON.parse(menu.content[0].text).scope.selected,[])
  const r=await c.callTool({name:'gateway_prepare',arguments:{option:'status',action:'check'}});assert.ok(r.isError)
})
