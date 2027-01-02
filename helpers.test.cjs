'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process')
const H=require('./helpers.cjs'),I=require('./install.cjs')
const temp=t=>{const d=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-help-')));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}
// The transcript of a helper, as the client writes it: calls and what came back.
function wrote(dir,steps){
  const f=path.join(dir,'agent-a1.jsonl');let i=0
  fs.writeFileSync(f,steps.flatMap(([name,input,text])=>{const id='t'+i++;return [{type:'assistant',message:{role:'assistant',content:[{type:'tool_use',id,name,input}]}},{type:'user',message:{role:'user',content:[{type:'tool_result',tool_use_id:id,content:[{type:'text',text}]}]}}]}).map(x=>JSON.stringify(x)).join('\n')+'\n');return f
}
const numbered=(text,from=1)=>text.split('\n').map((l,i)=>(i+from)+'→'+l).join('\n')
const shop=`local Prices = {
	Sword = { cost = 450, level = 3 },
	SwordOfIce = { cost = 540, level = 13 },
	Shield = { cost = 300, level = 2 },
}
function Shop.Buy(player, item)
	local price = Prices[item]
	return Wallet.Take(player, price.cost)
end`
const READ='mcp__Roblox_Studio__script_read'
test('a right answer leaves at once',t=>{
  const f=wrote(temp(t),[[READ,{target_file:'game.ServerScriptService.Shop'},numbered(shop)]])
  assert.equal(H.judge('ANSWER: Sword costs 450.\ngame.ServerScriptService.Shop:2 | Sword = { cost = 450, level = 3 },\nSAME NAME: none\nNOT READ: none',f),null)
})
test('the value of the neighbour row in a table goes back',t=>{
  const f=wrote(temp(t),[[READ,{target_file:'game.ServerScriptService.Shop'},numbered(shop)]])
  // The value of SwordOfIce told as the one of Sword: the invented row does not exist.
  assert.match(H.judge('ANSWER: Sword costs 540.\ngame.ServerScriptService.Shop:2 | Sword = { cost = 540, level = 3 },\nSAME NAME: none',f),/in nothing you read/)
  // The right row copied, and another number in the sentence.
  assert.match(H.judge('ANSWER: Sword costs 540.\ngame.ServerScriptService.Shop:2 | Sword = { cost = 450, level = 3 },',f),/no copied row shows: 540/)
  // The right text on the wrong row.
  assert.match(H.judge('ANSWER: Sword costs 450.\ngame.ServerScriptService.Shop:12 | Sword = { cost = 450, level = 3 },',f),/This text is at 2/)
})
test('a script with almost the same name must be told',t=>{
  const f=wrote(temp(t),[['mcp__Roblox_Studio__script_grep',{query:'function Shop.Buy'},'Path: game.ServerScriptService.Shop | Line: 6 | function Shop.Buy(player, item)\nPath: game.ServerStorage.ShopOld | Line: 4 | function Shop.Buy(player, item)']])
  const one='ANSWER: Buying happens in Shop.Buy.\ngame.ServerStorage.ShopOld:4 | function Shop.Buy(player, item)\n'
  assert.match(H.judge(one+'SAME NAME: none',f),/game\.ServerScriptService\.Shop/)
  assert.equal(H.judge(one+'SAME NAME: game.ServerScriptService.Shop has it too; I do not know which one runs',f),null)
})
test('names inside code and common file names do not send an answer back',t=>{
  const d=temp(t),f=wrote(d,[['Glob',{pattern:'**/index.js'},'src/index.js\nlib/index.js\nsrc/shop/Shop.js'],['Read',{file_path:'src/index.js'},numbered('const a = app.Shop\nold.Shop = a')]])
  assert.equal(H.judge('ANSWER: The game loads app.Shop.\nsrc/index.js:1 | const a = app.Shop',f,{cwd:d}),null)
})
test('a row that came from another script is noticed',t=>{
  const f=wrote(temp(t),[[READ,{target_file:'game.ServerStorage.ShopOld'},numbered(shop)],[READ,{target_file:'game.ServerScriptService.Shop'},numbered('return {}')]])
  assert.match(H.judge('ANSWER: Sword costs 450.\ngame.ServerScriptService.Shop:2 | Sword = { cost = 450, level = 3 },\nSAME NAME: game.ServerStorage.ShopOld',f),/came from game\.ServerStorage\.ShopOld/)
})
test('files are compared with the disk, in a long file too',t=>{
  const d=temp(t),big=Array.from({length:9000},(_,i)=>'const value_'+i+' = '+i*7).join('\n');fs.writeFileSync(path.join(d,'big.js'),big)
  const f=wrote(d,[['Grep',{pattern:'value_4321'},'big.js:4322:const value_4321 = 30247']])
  assert.equal(H.judge('ANSWER: value_4321 is 30247.\nbig.js:4322 | const value_4321 = 30247',f,{cwd:d}),null)
  assert.match(H.judge('ANSWER: value_4321 is 30247.\nbig.js:4321 | const value_4321 = 30247',f,{cwd:d}),/at 4322/)
  assert.match(H.judge('ANSWER: value_4321 is 30240.\nbig.js:4322 | const value_4321 = 30240',f,{cwd:d}),/The row there is: const value_4321 = 30247/)
})
test('rows of RTKX without numbers, and its searches, are understood',t=>{
  const d=temp(t),f=wrote(d,[['mcp__rtkx__rtkx',{op:'studio',query:'Shop.Buy'},'fa376d51ab500133 rows 6-9\n'+shop.split('\n').slice(5).join('\n')],['mcp__rtkx__rtkx',{op:'project_find',query:'cost'},JSON.stringify({groups:[['src/prices.js',[[14,'cost: 300,']]]]})]])
  assert.equal(H.judge('ANSWER: It takes price.cost.\nShop:8 | return Wallet.Take(player, price.cost)\nsrc/prices.js:14 | cost: 300,',f,{cwd:d}),null)
  assert.match(H.judge('ANSWER: It takes price.cost.\nShop:7 | return Wallet.Take(player, price.cost)',f,{cwd:d}),/at 8/)
})
test('an answer without rows goes back once, "not found" does not',t=>{
  const f=wrote(temp(t),[['Grep',{pattern:'x'},'No matches found']])
  assert.match(H.judge('ANSWER: it is in the shop.',f),/No row was copied/)
  assert.equal(H.judge('ANSWER: not found.\nNOT READ: searched x in all files',f),null)
})
test('both ways of delivering: at the end, and by the hand-back tool; never more than twice',t=>{
  const home=temp(t),d=path.join(home,'s1','subagents');fs.mkdirSync(d,{recursive:true})
  const f=wrote(d,[[READ,{target_file:'Shop'},numbered(shop)]]),bad='ANSWER: Sword costs 999.\nShop:2 | Sword = { cost = 999 }'
  const end={hook_event_name:'SubagentStop',agent_type:'rtkx-read',agent_id:'a1',session_id:'s1',agent_transcript_path:f,last_assistant_message:bad}
  assert.equal(H.stop(end,{home}).decision,'block');assert.match(H.stop(end,{home}).reason,/UNCHECKED/);assert.equal(H.stop(end,{home}),null)
  const hand={hook_event_name:'PreToolUse',tool_name:'SubagentHandback',tool_input:{message:bad},agent_type:'rtkx-read',agent_id:'a1',session_id:'s2',transcript_path:path.join(home,'s1.jsonl')}
  assert.equal(H.stop(hand,{home}).hookSpecificOutput.permissionDecision,'deny')
  assert.equal(H.stop({...hand,agent_type:'general-purpose'},{home}),null)
  assert.equal(H.stop({...hand,tool_input:{message:'ANSWER: 450.\nShop:2 | Sword = { cost = 450, level = 3 },'},session_id:'s3'},{home}),null)
})
test('the closing line after a hand-back is not taken for the answer',t=>{
  const home=temp(t),f=wrote(home,[[READ,{target_file:'Shop'},numbered(shop)],['SubagentHandback',{message:'ANSWER: 450.'},'delivered']])
  assert.equal(H.stop({hook_event_name:'SubagentStop',agent_type:'rtkx-read',agent_id:'a1',session_id:'s9',agent_transcript_path:f,last_assistant_message:'Done.'},{home}),null)
})
const used=n=>JSON.stringify({type:'assistant',message:{id:'m',model:'claude-opus-5-6',usage:{input_tokens:3,cache_read_input_tokens:n,cache_creation_input_tokens:0},content:[]}})
test('the reminder comes only in a heavy conversation, with the helpers installed',t=>{
  const home=temp(t),f=path.join(home,'c.jsonl'),ask={hook_event_name:'UserPromptSubmit',transcript_path:f,prompt:'arrume a porta'}
  fs.writeFileSync(f,used(240000)+'\n');assert.equal(H.nudge(ask,{home}),null)
  fs.mkdirSync(path.join(home,'.claude','agents'),{recursive:true});for(const n of H.NAMES)fs.writeFileSync(path.join(home,'.claude','agents',n+'.md'),H.text(n))
  const said=H.nudge(ask,{home});assert.match(said,/240 thousand.*over 10 steps/);assert.ok(said.length<420)
  assert.equal(H.nudge({...ask,prompt:'/compact'},{home}),null);assert.equal(H.nudge({...ask,agent_id:'x'},{home}),null)
  fs.writeFileSync(f,used(60000)+'\n');assert.equal(H.nudge(ask,{home}),null)
  fs.writeFileSync(f,used(360000)+'\n'+JSON.stringify({type:'system',subtype:'compact_boundary'})+'\n');assert.equal(H.nudge(ask,{home}),null)
})
test('installed, refreshed and removed; what the person changed stays',t=>{
  const home=temp(t),dir=path.join(home,'.claude','agents'),work=path.join(dir,'rtkx-work.md'),log=()=>{};fs.mkdirSync(path.join(home,'.claude'),{recursive:true})
  I.install(['claude','--helpers'],{home,log});for(const n of H.NAMES)assert.ok(fs.existsSync(path.join(dir,n+'.md')))
  const s=JSON.parse(fs.readFileSync(path.join(home,'.claude','settings.json'),'utf8')).hooks;assert.ok(s.UserPromptSubmit&&s.SubagentStop&&s.PreToolUse);assert.equal(s.UserPromptSubmit[0].matcher,undefined)
  I.helpersCommand(['--work','sonnet'],{home,log});assert.match(fs.readFileSync(work,'utf8'),/^model: sonnet$/m)
  I.install(['claude','--helpers'],{home,log});assert.match(fs.readFileSync(work,'utf8'),/^model: sonnet$/m)
  I.install(['claude'],{home,log,remove:true});assert.ok(fs.existsSync(work));assert.ok(!fs.existsSync(path.join(dir,'rtkx-read.md')))
  fs.rmSync(work);I.install(['claude','--helpers'],{home,log});I.helpersCommand(['off'],{home,log});assert.ok(!fs.existsSync(work))
  I.install(['claude','--helpers'],{home,log});assert.ok(!fs.existsSync(work));I.helpersCommand(['on'],{home,log});assert.ok(fs.existsSync(work))
  assert.throws(()=>I.helpersCommand(['--work','x y'],{home,log}))
  const bare=temp(t);fs.mkdirSync(path.join(bare,'.claude'));I.install(['claude','--no-hook'],{home:bare,log});assert.ok(!fs.existsSync(path.join(bare,'.claude','agents')))
  I.install(['claude'],{home,log,remove:true});assert.ok(!fs.existsSync(dir));assert.equal(JSON.parse(fs.readFileSync(path.join(home,'.claude','settings.json'),'utf8')).hooks,undefined)
})
test('a new conversation starts from the end of the last one of the folder',t=>{
  const D=require('./handoff.cjs'),T=require('./transcript.cjs'),home=temp(t),root=path.join(home,'game'),dir=path.join(home,'.claude','projects',T.slug(root));fs.mkdirSync(dir,{recursive:true})
  const w=(n,list)=>fs.writeFileSync(path.join(dir,n+'.jsonl'),list.map(x=>JSON.stringify({cwd:root,...x})).join('\n')+'\n'),say=x=>({type:'assistant',message:{role:'assistant',content:[].concat(x)}})
  w('old',[{type:'user',message:{role:'user',content:'<system-reminder>secret rule</system-reminder>Conserte a porta'}},say({type:'tool_use',id:'1',name:'Edit',input:{file_path:path.join(root,'src','door.js')}}),{type:'user',toolUseResult:{},message:{role:'user',content:[{type:'tool_result',tool_use_id:'1',content:'x'.repeat(3000)}]}},say({type:'tool_use',id:'2',name:'mcp__Roblox_Studio__multi_edit',input:{target_file:'game.Workspace.Door'}}),say({type:'text',text:'A porta abre. '+'Conferi cada lado. '.repeat(60)+'Falta o som.'})])
  w('now',[{type:'user',message:{role:'user',content:'oi'}}])
  const r=D.last({home,root,skip:path.join(dir,'now.jsonl')}),n=D.note(r)
  assert.match(n,/Asked: Conserte a porta/);assert.match(n,/Changed: game\.Workspace\.Door, src\/door\.js/);assert.match(n,/Falta o som\.$/);assert.doesNotMatch(n,/secret rule|xxx/);assert.ok(n.length<1000)
  assert.equal(D.last({home,root:path.join(home,'other')}),null);assert.match(D.command([],{home,root}),/Conserte a porta/)
})
test('the hook program answers each event in the form of the client',t=>{
  const home=temp(t),d=path.join(home,'s1','subagents');fs.mkdirSync(d,{recursive:true});const f=wrote(d,[[READ,{target_file:'Shop'},numbered(shop)]])
  const run=x=>spawnSync(process.execPath,[path.join(__dirname,'hook.cjs'),'compact','rtkx-aviso'],{input:JSON.stringify(x),encoding:'utf8',env:{...process.env,HOME:home,USERPROFILE:home}}).stdout
  assert.equal(JSON.parse(run({hook_event_name:'SubagentStop',agent_type:'rtkx-read',agent_id:'a1',session_id:'q',agent_transcript_path:f,last_assistant_message:'ANSWER: 7.\nShop:2 | nothing'})).decision,'block')
  assert.equal(run({hook_event_name:'SubagentStop',agent_type:'Explore',agent_id:'a1',session_id:'q',agent_transcript_path:f,last_assistant_message:'x'}),'')
})
