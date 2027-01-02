'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process')
const B=require('./brief.cjs'),H=require('./helpers.cjs'),{tokenCount}=require('./token-counter.cjs'),{launcher}=require('./scripts/fake-studio.cjs')
const temp=t=>{const d=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-brief-')));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}
test('only names of code count, never the words of an ordinary request',()=>{
  for(const p of ['Dê uma olhada geral no jogo','Tire essas coisas pesando o jogo porém se tiver algo usando não remova','Como eu faço para iniciar, coloque um ícone na área de trabalho','Build a beautiful tower. Make it like the picture, with GitHub and JavaScript'])assert.deepEqual(B.names(p),[],p)
  assert.deepEqual(B.names('Change `buy` in game.ServerScriptService.Shop and keep Config.SPEED; call growthDelay() from Garden:Plant').sort(),['Config.SPEED','Garden.Plant','Shop','buy','growthDelay'].sort())
  assert.ok(B.names(Array.from({length:50},(_,i)=>'nameOf'+i+'Thing').join(' ')).length<=8)
})
test('the exact code of the names goes with the brief, inside its limit',async t=>{
  const root=temp(t);fs.mkdirSync(path.join(root,'src'))
  fs.writeFileSync(path.join(root,'src','garden.js'),'const a = 1\nfunction growthDelay(kind) {\n  return kind === "rose" ? 42.5 : 17.25\n}\nmodule.exports = { growthDelay }\n')
  fs.writeFileSync(path.join(root,'src','day.js'),"const { growthDelay } = require('./garden')\nmodule.exports = () => growthDelay('rose')\n")
  fs.writeFileSync(path.join(root,'src','long.js'),'function hugeThing() {\n'+Array.from({length:900},(_,i)=>'  work('+i+', "step number '+i+'")').join('\n')+'\n}\n')
  const s=await B.look({names:['growthDelay','hugeThing','missingName']},{root,studio:null})
  assert.match(s,/garden\.js rows 2-4\nfunction growthDelay\(kind\) \{\n  return kind === "rose" \? 42\.5 : 17\.25\n\}/);assert.match(s,/src\/day\.js: 1, 2/)
  assert.match(s,/hugeThing \(long: .*long\.js rows 1-902\)/);assert.match(s,/missingName/);assert.ok(tokenCount(s)<B.LIMIT)
  assert.equal(await B.look({names:['missingName']},{root,studio:null}),null)
})
test('scripts of the open Roblox place are found too',async t=>{
  const root=temp(t),s=await B.look({names:['Shop.Buy']},{root,studio:launcher(root,{scripts:{'ServerScriptService.Shop':'local Shop = {}\nfunction Shop.Buy(player, item)\n\treturn item.cost\nend\nreturn Shop'}})})
  assert.match(s,/Shop\.Buy \(open place\)/);assert.match(s,/function Shop\.Buy\(player, item\)\n\treturn item\.cost\nend/)
})
test('the hook keeps names only, answers nothing to the call, and hands the sheet to the worker once',t=>{
  const home=temp(t),root=path.join(home,'p');fs.mkdirSync(root);fs.writeFileSync(path.join(root,'door.js'),'function openDoor() {\n  return true\n}\n')
  const run=x=>spawnSync(process.execPath,[path.join(__dirname,'hook.cjs'),'compact','rtkx-aviso'],{input:JSON.stringify({session_id:'s',cwd:root,...x}),encoding:'utf8',env:{...process.env,HOME:home,USERPROFILE:home,CLAUDE_PROJECT_DIR:''}}).stdout
  assert.equal(run({hook_event_name:'PreToolUse',tool_name:'Agent',tool_input:{subagent_type:'rtkx-work',prompt:'my secret plan: make openDoor() slower'}}),'')
  const kept=fs.readdirSync(path.join(home,'.rtkx','reads')).map(f=>fs.readFileSync(path.join(home,'.rtkx','reads',f),'utf8')).join('');assert.match(kept,/openDoor/);assert.doesNotMatch(kept,/secret/)
  const start={hook_event_name:'SubagentStart',agent_type:'rtkx-work',agent_id:'a'},got=JSON.parse(run(start)).hookSpecificOutput
  assert.equal(got.hookEventName,'SubagentStart');assert.match(got.additionalContext,/return true/);assert.equal(run(start),'')
  run({hook_event_name:'PreToolUse',tool_name:'Agent',tool_input:{subagent_type:'Explore',prompt:'openDoor()'}});assert.equal(run({...start,agent_type:'Explore'}),'')
})
test('much reading in one request is told once, counts RTKX too, and starts again with the next request',t=>{
  const home=temp(t),dir=path.join(home,'.claude','agents'),o={home};fs.mkdirSync(dir,{recursive:true});for(const n of H.NAMES)fs.writeFileSync(path.join(dir,n+'.md'),H.text(n))
  const read=(n,x={})=>H.meter({session_id:'s',tool_name:'mcp__rtkx__rtkx',tool_response:[{type:'text',text:'a'.repeat(n*3)}],...x},o)
  assert.equal(read(12000),null);assert.equal(read(9000),null);assert.equal(read(90000,{agent_id:'x'}),null);const said=read(9000);assert.match(said,/30 thousand/);assert.ok(tokenCount(said)<80);assert.equal(read(40000),null)
  H.newRequest('s',o);assert.equal(read(12000),null);assert.match(read(14000),/26 thousand/)
  H.newRequest('s',o);fs.rmSync(dir,{recursive:true});assert.equal(read(90000),null)
})
