'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process')
const H=require('./helpers.cjs')
const temp=t=>{const d=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-try-')));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}
const S='mcp__Roblox_Studio__',OLD='ContentId: rbxassetid://1 failed due to: Asset type does not match\nContentId: rbxassetid://1 failed due to: Asset type does not match\n[plugin] /ready failed for instance:a1: ConnectFail'
const NEW='ServerScriptService.Shop:12: attempt to index nil with \'cost\''
function wrote(dir,steps){
  const f=path.join(dir,'agent-a1.jsonl');let i=0
  fs.writeFileSync(f,steps.flatMap(([name,input,text,bad])=>{const id='t'+i++;return [{type:'assistant',message:{role:'assistant',content:[{type:'tool_use',id,name:S+name,input}]}},{type:'user',message:{role:'user',content:[{type:'tool_result',tool_use_id:id,...(bad&&{is_error:true}),content:[{type:'text',text}]}]}}]}).map(x=>JSON.stringify(x)).join('\n')+'\n');return f
}
const run=(after,{read=true,end=true}={})=>[...read?[['get_console_output',{},OLD]]:[],['start_stop_play',{is_start:true},'Game Started'],['user_mouse_input',{},'Success'],...after===null?[]:[['get_console_output',{},OLD+'\n'+after]],...end?[['start_stop_play',{is_start:false},'Game Stopped']]:[]]
const PASS='RESULT: PASSED\nSTEP 1: ok | clicked Buy | the coins went from 500 to 50\nERRORS: none\nOLD: 2 kinds\nSTOPPED: yes'
test('a clean run passes, and old noise of the console does not count',t=>{
  assert.equal(H.tried(PASS,wrote(temp(t),run('Player joined'))).said,null)
})
test('an error is never hidden: the exact row goes back',t=>{
  const f=wrote(temp(t),run('12:01:07.221  '+NEW+'\n12:01:08.100  '+NEW)),r=H.tried(PASS,f)
  assert.deepEqual(r.hidden,['12:01:07.221 '+NEW]);assert.match(r.said,/attempt to index nil with 'cost'/);assert.match(r.said,/not PASSED/)
  assert.equal(H.tried('RESULT: BROKEN\nSTEP 1: broken | clicked Buy | nothing changed\nERRORS: '+NEW+' (x2)\nSTOPPED: yes',f).said,null)
  assert.match(H.tried('RESULT: BROKEN\nSTEP 1: broken | clicked Buy | nothing\nERRORS: some script error about cost',f).said,/ServerScriptService\.Shop:12/)
})
test('a pass without a run, without a second look, with a broken step or with the game still on goes back',t=>{
  const d=temp(t)
  assert.match(H.tried(PASS,wrote(d,[['get_console_output',{},'']])).said,/never started/)
  assert.match(H.tried(PASS,wrote(d,run(null))).said,/not read after/)
  assert.match(H.tried(PASS.replace('ok |','broken |'),wrote(d,run(''))).said,/step is broken/)
  assert.match(H.tried(PASS,wrote(d,run('',{end:false}))).said,/still running/)
  assert.match(H.tried('It works.',wrote(d,run(''))).said,/RESULT is missing/)
})
test('without the console from before, every error row must be told',t=>{
  assert.equal(H.tried(PASS,wrote(temp(t),run('',{read:false}))).hidden.length,2)
})
test('a script of the test that failed during the run counts as an error',t=>{
  const steps=run('');steps.splice(3,0,['execute_luau',{datamodel_type:'Server',code:'x'},'Shop is not a valid member of ServerScriptService',true])
  assert.match(H.tried(PASS,wrote(temp(t),steps)).said,/Shop is not a valid member/)
})
test('the tester only looks in Edit, and is free while the game runs',()=>{
  const go=(code,datamodel_type='Edit',agent_type='rtkx-test')=>H.guarded({agent_type,tool_input:{code,datamodel_type}})
  for(const c of ['workspace.Door.Transparency = 1','local p = Instance.new("Part") p.Parent = workspace','script.Shop.Source = ""','workspace.Old:Destroy()','require(game.ServerStorage.M).run()'])assert.equal(go(c)?.hookSpecificOutput.permissionDecision,'deny',c)
  for(const c of ['return #workspace:GetChildren()','local n = 0 for _, p in workspace:GetDescendants() do if p:IsA("Part") and p.Transparency == 1 then n = n + 1 end end return n','local t = {} t[#t+1] = workspace.Door.Name return t[1] -- x.y = 2','return { ok = workspace:FindFirstChild("a.b = c") ~= nil }'])assert.equal(go(c),null,c)
  assert.equal(go('workspace.Door.Transparency = 1','Server'),null);assert.equal(go('workspace.Door.Transparency = 1','Edit','rtkx-work'),null)
})
test('what stays hidden after two rounds reaches the conversation by itself, once',t=>{
  const home=temp(t),d=path.join(home,'x');fs.mkdirSync(d);const f=wrote(d,run(NEW)),end={hook_event_name:'SubagentStop',agent_type:'rtkx-test',agent_id:'a1',session_id:'s',agent_transcript_path:f,last_assistant_message:PASS}
  const hook=x=>spawnSync(process.execPath,[path.join(__dirname,'hook.cjs'),'compact','rtkx-aviso'],{input:JSON.stringify({session_id:'s',cwd:home,...x}),encoding:'utf8',env:{...process.env,HOME:home,USERPROFILE:home}}).stdout
  assert.equal(JSON.parse(hook(end)).decision,'block');assert.equal(JSON.parse(hook(end)).decision,'block');assert.equal(hook(end),'')
  const next={hook_event_name:'PostToolUse',tool_name:'Bash',tool_input:{command:'ls'},tool_response:{stdout:'a'}},got=JSON.parse(hook(next)).hookSpecificOutput
  assert.equal(got.hookEventName,'PostToolUse');assert.match(got.additionalContext,/rtkx-test left out these rows[\s\S]*attempt to index nil/);assert.equal(hook(next),'')
})
test('a picture of the tester stays in a file with a name',t=>{
  const home=temp(t),r=spawnSync(process.execPath,[path.join(__dirname,'hook.cjs'),'compact','rtkx-aviso'],{input:JSON.stringify({session_id:'s',agent_id:'a',agent_type:'rtkx-test',cwd:home,hook_event_name:'PostToolUse',tool_name:S+'screen_capture',tool_input:{},tool_response:[{type:'image',source:{type:'base64',media_type:'image/png',data:Buffer.from('picture').toString('base64')}}]}),encoding:'utf8',env:{...process.env,HOME:home,USERPROFILE:home}}).stdout
  const out=JSON.parse(r).hookSpecificOutput.updatedToolOutput;assert.equal(out[0].type,'image');assert.equal(fs.readFileSync(/kept this picture in (.+)$/.exec(out[1].text)[1],'utf8'),'picture')
})
