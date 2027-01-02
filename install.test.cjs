'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const {install,setJson,setToml,stableNode}=require('./install.cjs')
const entry={command:'C:\\Program Files\\nodejs\\node.exe',args:['a b.cjs','mcp']}
const temp=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx install é '));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}
test('JSON registration replaces only rtkx and keeps the rest of the file',()=>{
  const before={theme:'x',mcpServers:{other:{command:'o'},rtkx:{type:'stdio',command:'old',args:['--root','/old'],env:{A:'1'}}}}
  const after=JSON.parse(setJson(JSON.stringify(before),entry,{type:'stdio'}))
  assert.deepEqual(after,{theme:'x',mcpServers:{other:{command:'o'},rtkx:{type:'stdio',...entry,env:{A:'1'}}}})
  assert.deepEqual(JSON.parse(setJson(JSON.stringify(after),null)),{theme:'x',mcpServers:{other:{command:'o'}}})
  assert.throws(()=>setJson('{// comment\n}',entry),/inválido/)
  assert.throws(()=>setJson('{"mcpServers":[]}',entry),/inesperado/)
})
test('TOML registration keeps comments, other servers, extra keys and line endings',()=>{
  const line='command = "C:\\\\Program Files\\\\nodejs\\\\node.exe"\nargs = ["a b.cjs", "mcp"]'
  const rest='\n# keep\n[mcp_servers.other]\nargs = ["[x"]\ncommand = "o"\n'
  const old='model = "m"\n\n[mcp_servers.rtkx]\ncommand = \'old\'\nargs = [\n  "a", # ]\n  "[mcp]",\n]\nstartup_timeout_sec = 20\n\n[mcp_servers.rtkx.env]\nA = "1"\n'+rest
  const next=setToml(old,entry)
  assert.equal(next,'model = "m"\n\n[mcp_servers.rtkx]\n'+line+'\nstartup_timeout_sec = 20\n\n[mcp_servers.rtkx.env]\nA = "1"\n'+rest)
  assert.equal(setToml(next,entry),next)
  assert.equal(setToml(next,null),'model = "m"\n\n'+rest.slice(1))
  assert.equal(setToml('',entry),'[mcp_servers.rtkx]\n'+line+'\n')
  assert.equal(setToml('a = 1\r\n',entry),'a = 1\r\n\r\n[mcp_servers.rtkx]\r\n'+line.replace('\n','\r\n')+'\r\n')
  assert.throws(()=>setToml('mcp_servers = {}\n',entry),/não suportado/)
})
test('install finds clients, backs up, is repeatable and leaves unreadable files alone',t=>{
  const home=temp(t),log=[],options={home,log:x=>log.push(x)}
  assert.throws(()=>install([],options),/Nenhum cliente/)
  fs.mkdirSync(path.join(home,'.codex'));fs.writeFileSync(path.join(home,'.claude.json'),'{"projects":{}}')
  fs.mkdirSync(path.join(home,'.cursor'));fs.writeFileSync(path.join(home,'.cursor','mcp.json'),'{ // mine\n}')
  const flags=['--root','auto','--memory','local']
  install(['--dry-run',...flags],options)
  assert.equal(fs.readFileSync(path.join(home,'.claude.json'),'utf8'),'{"projects":{}}')
  const env={CODEX_HOME:process.env.CODEX_HOME,CLAUDE_CONFIG_DIR:process.env.CLAUDE_CONFIG_DIR}
  assert.ok(!env.CODEX_HOME&&!env.CLAUDE_CONFIG_DIR,'custom client folders would escape the test home')
  const r=install(flags,options)
  assert.deepEqual([r.done,r.failed],[['claude','codex'],['cursor']])
  assert.equal(fs.readFileSync(path.join(home,'.cursor','mcp.json'),'utf8'),'{ // mine\n}')
  const saved=JSON.parse(fs.readFileSync(path.join(home,'.claude.json'),'utf8'))
  assert.deepEqual(saved.projects,{});assert.equal(saved.mcpServers.rtkx.command,stableNode());assert.equal(saved.mcpServers.rtkx.args.at(saved.mcpServers.rtkx.args.lastIndexOf("--tools")+1),"lean")
  assert.match(fs.readFileSync(path.join(home,'.codex','config.toml'),'utf8'),/"--root", "auto"/)
  assert.ok(fs.existsSync(path.join(home,'.claude','skills','rtkx','SKILL.md')))
  assert.equal(fs.readdirSync(path.join(home,'.rtkx','backups','cadastros')).length,1)
  install(flags,options)
  assert.equal(fs.readdirSync(path.join(home,'.rtkx','backups','cadastros')).length,1)
  install([],{...options,remove:true})
  assert.equal(JSON.parse(fs.readFileSync(path.join(home,'.claude.json'),'utf8')).mcpServers.rtkx,undefined)
})
test('setup and install work without client programs on PATH',t=>{
  const home=temp(t),node=path.dirname(process.execPath)
  // A folder with only Node: neither claude nor codex can be found.
  const env={...process.env,HOME:home,USERPROFILE:home,APPDATA:home,PATH:'',Path:''}
  for(const args of [['setup','claude','--root','auto','--memory','t'],['install','codex','--memory','t','--root','auto']]){
    const r=spawnSync(path.join(node,path.basename(process.execPath)),[path.join(__dirname,'rtkx.cjs'),...args],{env,cwd:home,encoding:'utf8',timeout:60000})
    assert.equal(r.status,0,r.stderr+r.stdout);assert.match(r.stdout,/respondeu/)
  }
  assert.ok(JSON.parse(fs.readFileSync(path.join(home,'.claude.json'),'utf8')).mcpServers.rtkx)
})

test('new registrations default to lean and permit explicit compact compatibility',t=>{
  const home=temp(t),o={home,log:()=>{}},file=path.join(home,'.claude.json')
  for(const mode of ['lean','compact']){
    const r=install(['claude','--root',home,...(mode==='compact'?['--tools','compact']:[])],o)
    assert.equal(r.failed.length,0)
    const a=JSON.parse(fs.readFileSync(file,'utf8')).mcpServers.rtkx.args
    assert.equal(a[a.lastIndexOf('--tools')+1],mode)
    const hooks=JSON.parse(fs.readFileSync(path.join(home,'.claude','settings.json'),'utf8')).hooks
    assert.ok(hooks.PostToolUse.flatMap(x=>x.hooks).some(x=>x.args?.includes(mode)&&x.args.includes('rtkx-aviso')))
  }
})


test('light install skips helper definitions and heavy hook events but keeps user hooks', t=>{
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-light-'));t.after(()=>fs.rmSync(home,{recursive:true,force:true}))
 fs.mkdirSync(path.join(home,'.claude'))
 const file=path.join(home,'.claude','settings.json')
 const user={type:'command',command:'my-hook'}
 fs.writeFileSync(file,JSON.stringify({hooks:{UserPromptSubmit:[{hooks:[user]}]}}))
 const result=install(['claude','--no-helpers'],{home,log:()=>{}})
 assert.deepEqual(result.failed,[]);assert.equal(fs.existsSync(path.join(home,'.claude','agents')),false)
 const hooks=JSON.parse(fs.readFileSync(file,'utf8')).hooks
 assert.deepEqual(hooks.UserPromptSubmit,[{hooks:[user]}]);assert.ok(hooks.PostToolUse);assert.ok(!hooks.SubagentStart)
})
