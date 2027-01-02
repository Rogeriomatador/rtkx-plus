'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const {react,native,shellRead,totals,MIN}=require('./hook.cjs'),{setHook,install,hookCommand,stableNode}=require('./install.cjs')
const {tokenCount}=require('./token-counter.cjs'),session=require('./session.cjs')
const temp=t=>{const d=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'rtkx sessão ')));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}
async function open(t,args){
  const c=new Client({name:'t',version:'1'})
  await c.connect(new StdioClientTransport({command:process.execPath,args:[path.join(__dirname,'rtkx.cjs'),'mcp',...args],env:{...process.env,RTKX_NO_UPDATE_CHECK:'1'}}))
  t.after(()=>c.close())
  return c
}
test('the tool loads with the session and every surface says to keep using it',async t=>{
  const root=temp(t);fs.writeFileSync(path.join(root,'a.js'),'function a(){return 1}\n')
  for(const mode of ['compact','lean']){
    const c=await open(t,['--root',root,'--tools',mode]),[tool]=(await c.listTools()).tools
    assert.equal(tool._meta['anthropic/alwaysLoad'],true,mode)
    assert.match(tool.description,/before Read, grep/,mode+': a subagent receives only this')
    // Codex reads the first 512 characters on their own.
    assert.match(c.getInstructions().slice(0,512),/In every later message too, use rtkx before Read/)
    assert.ok(tokenCount(c.getInstructions())<=80,mode)
    const status=JSON.parse((await c.callTool({name:'rtkx',arguments:mode==='lean'?{op:'connect',args:{usage:true}}:{op:'connect',usage:true}})).content[0].text)
    assert.equal(status.session,session.next[mode])
    assert.match(status.session,/stays on for the rest of this conversation/)
    // Nothing was measured yet, so there are no counters at zero to read.
    assert.deepEqual(Object.keys(status.usage),['calls'])
    const startup=JSON.parse((await c.callTool({name:'rtkx',arguments:{op:'connect'}})).content[0].text)
    assert.equal(startup.mcp,'ok')
    for(const key of ['usage','clip','dashboard'])assert.equal(startup[key],undefined,mode+': '+key)
  }
  const full=await open(t,['--root',root])
  assert.ok((await full.listTools()).tools.every(x=>!x._meta),'ten separate tools stay behind the tool search')
})
test('a page over the maximum returns the maximum, not an error',async t=>{
  const root=temp(t)
  fs.writeFileSync(path.join(root,'t.json'),JSON.stringify(Array.from({length:150},(_,i)=>({className:'Part',fullPath:'Workspace.P'+i,extra:{x:i}}))))
  fs.writeFileSync(path.join(root,'l.txt'),Array.from({length:150},(_,i)=>'alpha '+i).join('\n'))
  const c=await open(t,['--root',root,'--tools','compact']),call=async a=>{const r=await c.callTool({name:'rtkx',arguments:a});assert.ok(!r.isError,r.content[0].text);return r.content[0].text}
  const rows=JSON.parse(await call({op:'capture',file:'t.json',view:'select',fields:['fullPath'],limit:500}))
  assert.equal(rows.rows.length,100);assert.equal(rows.next,100)
  assert.equal(JSON.parse(await call({op:'project_find',query:'alpha',limit:5000})).hits.length,100)
  // Without fields: the names that most rows have, never nested values.
  assert.deepEqual(JSON.parse(await call({op:'capture',file:'t.json',view:'select',limit:1})).columns,['row','className','fullPath'])
  assert.deepEqual(JSON.parse(await call({op:'capture',file:'t.json',view:'group'})).rows,[['1-150',150,'Part']])
  assert.match(await call({op:'guide'}),/^Query one of: vfx-emitter/)
  assert.ok((await c.callTool({name:'rtkx',arguments:{op:'project_find',query:'alpha',limit:0}})).isError)
})
test('the reminder sees whole native reads of project files and nothing else',()=>{
  const big='x'.repeat(MIN),read=(input,response)=>native({tool_name:'Read',tool_input:input,tool_response:response})
  assert.deepEqual(read({file_path:'/p/a.js'},{type:'text',file:{content:big}}),{name:'/p/a.js',chars:MIN})
  for(const extra of [{offset:3},{limit:9},{pages:'1'}])assert.equal(read({file_path:'/p/a.js',...extra},{file:{content:big}}),null)
  assert.equal(read({file_path:'/p/a.png'},{type:'image',file:{base64:big}}),null)
  for(const [command,name] of [['cat src/a.js','src/a.js'],['cd "my app" && cat a.py','a.py'],['sed -n 1,900p b.lua','b.lua'],['Get-Content "C:\\x y\\a.luau"','C:\\x y\\a.luau'],['type a.log','a.log'],['head -n 500 a.ts','a.ts']])assert.equal(shellRead(command),name,command)
  for(const command of ['cat a.js | head','cat a.js > b.js','cat a.js b.js','npm test','grep x a.js','cat $(ls *.js)','cat a.js; rm a.js','node a.js','cat notes',''])assert.equal(shellRead(command),null,command)
  assert.equal(native({}),null);assert.equal(native({tool_name:'Bash',tool_input:{},tool_response:null}),null)
})
test('the reminder backs off, keeps only totals and ignores files outside the project',t=>{
  const home=temp(t),cwd=path.join(home,'projeto secreto'),now=Date.parse('2026-12-25T12:00:00Z')
  const read=(name,o={})=>react({session_id:'s1',cwd,tool_name:'Read',tool_input:{file_path:name},tool_response:{file:{content:'y'.repeat(34000)}},...o},{home,now})
  delete process.env.CLAUDE_PROJECT_DIR
  const said=Array.from({length:9},()=>read(path.join(cwd,'src','motor.js')))
  assert.deepEqual(said.map(Boolean),[true,true,false,true,false,false,false,true,false])
  assert.match(said[0],/about 10,000 tokens/);assert.match(said[0],/"file":"src\/motor\.js"/)
  assert.ok(tokenCount(said[0])<=110,String(tokenCount(said[0])))
  assert.ok(read(path.join(cwd,'b.js'),{agent_id:'a1'}),'a subagent has not read the earlier reminders')
  assert.equal(read(path.join(home,'fora.js')),null)
  // After a cd the name is still relative to the folder where the server started.
  const deep=react({session_id:'s2',cwd:path.join(cwd,'src'),tool_name:'Bash',tool_input:{command:'cat motor.js'},tool_response:{stdout:'y'.repeat(6144)}},{home,now:now-40*86400000,project:cwd})
  assert.match(deep,/"file":"src\/motor\.js"/)
  assert.deepEqual(totals({home,now,days:7}),{reads:10,tokens:100000})
  assert.deepEqual(totals({home,now:now+30*86400000,days:7}),{reads:0,tokens:0})
  assert.doesNotMatch(fs.readFileSync(path.join(home,'.rtkx','native-reads.json'),'utf8'),/motor|secreto/)
  fs.writeFileSync(path.join(home,'.rtkx','native-reads.json'),'{broken');assert.ok(read(path.join(cwd,'c.js')))
})
test('a broken hook input ends in silence and success',t=>{
  const home=temp(t),env={...process.env,HOME:home,USERPROFILE:home}
  const run=(input,extra={})=>spawnSync(process.execPath,[path.join(__dirname,'hook.cjs'),'compact','rtkx-aviso'],{input,env:{...env,...extra},encoding:'utf8',timeout:20000})
  for(const input of ['','not json','null','[]','{"tool_name":"Read"}']){const r=run(input);assert.deepEqual([r.status,r.stdout,r.stderr],[0,'',''],input)}
  const event=JSON.stringify({session_id:'x',cwd:home,tool_name:'Bash',tool_input:{command:'cat a.js'},tool_response:{stdout:'z'.repeat(9000)}})
  assert.match(JSON.parse(run(event).stdout).hookSpecificOutput.additionalContext,/RTKX Plus/)
  assert.equal(run(event,{RTKX_NO_HOOK:'1'}).stdout,'')
})
test('hook settings keep everything else, repeat without copies and leave no trace',()=>{
  const mine={theme:'dark',hooks:{Stop:[{hooks:[{type:'command',command:'a'}]}],PostToolUse:[{matcher:'Edit',hooks:[{type:'command',command:'lint'}]}]}}
  const hook={command:'C:\\Program Files\\nodejs\\node.exe',args:['C:\\x y\\hook.cjs','compact','rtkx-aviso']},before=JSON.stringify(mine,null,2)+'\n'
  const on=setHook(before,hook),data=JSON.parse(on)
  assert.equal(data.hooks.PostToolUse.length,2);assert.deepEqual(data.hooks.PostToolUse[1].hooks[0],{type:'command',...hook,timeout:10});assert.equal(data.hooks.SessionStart[0].matcher,'compact|clear')
  assert.equal(setHook(on,hook),on);assert.equal(setHook(on,null),before)
  assert.equal(JSON.parse(setHook(on,{...hook,args:['/new/hook.cjs','lean','rtkx-aviso']})).hooks.PostToolUse.length,2,'a new path replaces the old one')
  assert.equal(setHook(setHook('',hook),null),'{}\n');assert.equal(setHook(before,null),before)
  for(const bad of ['{// x\n}','{"hooks":[]}','{"hooks":{"PostToolUse":{}}}'])assert.throws(()=>setHook(bad,hook))
})
test('install turns the reminder on, --no-hook and uninstall take it back, a strange file is left alone',t=>{
  assert.ok(!process.env.CLAUDE_CONFIG_DIR,'custom client folders would escape the test home')
  const home=temp(t),log=[],o={home,log:x=>log.push(x)},settings=path.join(home,'.claude','settings.json'),flags=['claude','--root','auto','--memory','t']
  const on=()=>fs.existsSync(settings)&&fs.readFileSync(settings,'utf8').includes('rtkx-aviso')
  install([...flags,'--dry-run'],o);assert.ok(!on()&&log.some(x=>/\[simulação\].*economia/.test(x)))
  install(flags,o);assert.ok(on());assert.ok(log.at(-1).includes(settings),'the changed file is named')
  assert.equal(JSON.parse(fs.readFileSync(settings,'utf8')).hooks.PostToolUse[0].hooks[0].command,stableNode())
  hookCommand(['off'],o);assert.ok(!on());hookCommand(['on'],o);assert.ok(on())
  install([...flags,'--no-hook'],o);assert.ok(!on())
  install(flags,o);install(['claude'],{...o,remove:true});assert.ok(!on())
  assert.ok(!fs.existsSync(path.join(home,'.claude','skills','rtkx')),'the untouched skill leaves too')
  install(flags,o);const skill=path.join(home,'.claude','skills','rtkx','SKILL.md');fs.appendFileSync(skill,'mine')
  install(flags,o);assert.match(fs.readFileSync(skill,'utf8'),/mine$/,'custom skill remains active')
  const saved=path.join(home,'.rtkx','backups','cadastros');assert.ok(fs.readdirSync(saved).some(f=>/SKILL\.md$/.test(f)&&/mine$/.test(fs.readFileSync(path.join(saved,f),'utf8'))),'a changed skill is kept in the backups')
  fs.appendFileSync(skill,'mine');fs.writeFileSync(settings,'{// mine\n}')
  const r=install(flags.slice(0,1),{...o,remove:true});assert.deepEqual(r.failed,[])
  assert.equal(fs.readFileSync(settings,'utf8'),'{// mine\n}');assert.ok(fs.existsSync(path.join(home,'.claude','skills','rtkx','SKILL.md')))
  assert.throws(()=>hookCommand(['maybe'],o),/on\|off/)
})
