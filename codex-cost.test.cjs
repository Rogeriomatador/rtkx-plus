'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const C=require('./codex-cost.cjs'),B=require('./codex-budget.cjs')
const DATE='2026-12-30T10:', quotaReset=1893456000
const ts=s=>DATE+s+'Z'
function token(at,input,cached,output,used,lastInput,reset=quotaReset,reasoning=0){
 return {timestamp:ts(at),type:'event_msg',payload:{type:'token_count',info:{total_token_usage:{
 input_tokens:input,cached_input_tokens:cached,output_tokens:output,reasoning_output_tokens:reasoning,total_tokens:input+output},
 last_token_usage:{input_tokens:lastInput,cached_input_tokens:0,output_tokens:0,total_tokens:lastInput},model_context_window:258400},
 rate_limits:{primary:{used_percent:used,window_minutes:300,resets_at:reset},secondary:{used_percent:15,window_minutes:10080,resets_at:reset+600000}}}}
}
const start=(at,id)=>({timestamp:ts(at),type:'event_msg',payload:{type:'task_started',turn_id:id}})
const context=(at,id)=>({timestamp:ts(at),type:'turn_context',payload:{turn_id:id,model:'gpt-6.2-astra',effort:'medium'}})
const end=(at,id)=>({timestamp:ts(at),type:'event_msg',payload:{type:'task_complete',turn_id:id}})
const call=(name,input='')=>({timestamp:ts('12:18.000'),type:'response_item',payload:{type:'custom_tool_call',name,input}})
function fixture(){
 const a=[start('03:42.000','earlier'),context('03:42.100','earlier'),
 token('03:59.000',125768196,123888363,178668,0,269957),
 token('12:05.165',126040800,124158317,179029,5,0),end('12:05.200','earlier'),
 start('12:06.000','fatal-kick'),context('12:06.010','fatal-kick'),
 token('12:16.446',126078631,124172141,179180,5,37831),
 token('12:16.446',126078631,124172141,179180,5,37831)]
 for(let i=0;i<55;i++)a.push(call('exec',i<12?'tools.mcp__rtkx__rtkx({secret:"NEVER_PRINT_ME"})':'tools.exec_command({secret:"NEVER_PRINT_ME"})'))
 a.push(call('spawn_agent'),call('spawn_agent'),call('spawn_agent'),
 {timestamp:ts('12:20.000'),type:'response_item',payload:{type:'message',role:'user',content:[{text:'NEVER_PRINT_ME'}]}},
 token('19:19.076',130657580,128699140,189027,95,86000),end('19:19.080','fatal-kick'))
 return a
}
function analyze(rows){const m=C.makeMeter();for(const row of rows)m.line(JSON.stringify(row));return m.result()}
function temp(t){const d=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-codex-fixture-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}
function writeFixture(t,rows=fixture()){
 const home=temp(t),file=path.join(home,'sessions','2026','12','30','rollout-test-fatal-kick.jsonl')
 fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,rows.map(r=>JSON.stringify(r)).join('\n')+'\n')
 return {home,file}
}
test('reproduces the sanitized Fatal Kick deltas rather than lifetime totals or duplicate events',()=>{
 const r=analyze(fixture()),t=r.lastTurn
 assert.equal(t.id,'fatal-kick');assert.equal(t.model,'gpt-6.2-astra');assert.equal(t.effort,'medium')
 assert.equal(t.usage.input,4616780);assert.equal(t.usage.cached,4540823);assert.equal(t.usage.uncached,75957)
 assert.equal(t.usage.output,9998);assert.equal(t.usage.total,4626778)
 assert.equal(t.firstInput,37831);assert.equal(t.peakInput,86000);assert.equal(t.primaryPoints,90)
 assert.equal(t.rounds,2);assert.equal(t.tokenRecords,3);assert.equal(t.execCalls,55);assert.equal(t.subagents,3);assert.equal(t.rtkxCalls,12)
 assert.equal(t.completeAccounting,true);assert.ok(!JSON.stringify(r).includes('NEVER_PRINT_ME'))
})
test('counter reset is a gap, not negative usage, and reset window is not compared',()=>{
 const r=analyze([token('00:01.000',1000,500,100,90,1000),start('00:02.000','x'),token('00:03.000',50,0,5,1,50,quotaReset+300),token('00:04.000',80,10,7,3,80,quotaReset+300)])
 assert.equal(r.lastTurn.counterGaps,1);assert.equal(r.lastTurn.usage.input,30)
 assert.equal(r.lastTurn.primaryPoints,2);assert.equal(r.lastTurn.quotaBaseline,'first_snapshot_in_window')
 assert.equal(r.lastTurn.completeAccounting,false)
})
test('missing or invalid snapshots and malformed lines are handled without inventing usage',()=>{
 const m=C.makeMeter();m.line('{"type":"event_msg"');m.push(start('00:00.000','x'));m.push(token('00:01.000',9,10,1,0,9))
 assert.equal(m.result().invalidLines,1);assert.equal(m.result().lastTurn.completeAccounting,false)
 assert.equal(C.delta({input:1,cached:0,output:0,reasoning:0},null),null)
})
test('streamed analysis and session discovery stay scoped; CLI returns only counts',async t=>{
 const {home,file}=writeFixture(t);const r=await C.read(file)
 assert.equal(r.lastTurn.primaryPoints,90)
 assert.equal(C.choose(['--session','fatal-kick'],{home}).file,file)
 assert.throws(()=>C.choose(['--session','../oops'],{home}))
 const cli=spawnSync(process.execPath,[path.join(__dirname,'rtkx.cjs'),'codex-cost','--file',file,'--json'],{encoding:'utf8'})
 assert.equal(cli.status,0,cli.stderr);assert.equal(JSON.parse(cli.stdout).lastTurn.usage.input,4616780)
 assert.ok(!cli.stdout.includes('NEVER_PRINT_ME'))
})
test('budget uses live window only; fallback does not treat missing baseline as zero',()=>{
 const base=C.tokenEvent(token('12:05.000',100,30,1,5,50)),curr=C.tokenEvent(token('19:19.000',600100,500030,2,95,86000))
 let r=B.signals({base,current:curr},B.DEFAULT,quotaReset-1)
 assert.deepEqual(r.signals.map(x=>x.code),['quota_turn','input_turn','context','quota_low'])
 r=B.signals({base,current:curr},B.DEFAULT,quotaReset+1)
 assert.equal(r.remaining,null);assert.equal(r.points,null);assert.deepEqual(r.signals.map(x=>x.code),['input_turn','context'])
 r=B.signals({base:null,current:curr},B.DEFAULT,quotaReset-1);assert.equal(r.input,null);assert.equal(r.points,null)
})
test('opt-in hook never changes tool results, warns once per turn per threshold',t=>{
 const {home,file}=writeFixture(t,[token('12:05.000',100,30,1,5,30000)])
 const stateDir=path.join(home,'state'),input={session_id:'fatal',turn_id:'one',transcript_path:file,hook_event_name:'UserPromptSubmit'}
 assert.deepEqual(B.hook(input,B.DEFAULT,{home,stateDir,now:quotaReset-1}),{})
 fs.appendFileSync(file,JSON.stringify(token('19:19.000',600100,500030,2,95,86000))+'\n')
 input.hook_event_name='PostToolUse';const result=B.hook(input,B.DEFAULT,{home,stateDir,now:quotaReset-1})
 assert.ok(result.systemMessage.includes('90 pp'));assert.ok(result.hookSpecificOutput.additionalContext.length<500)
 assert.ok(!('continue' in result));assert.ok(!('decision' in result));assert.deepEqual(B.hook(input,B.DEFAULT,{home,stateDir,now:quotaReset-1}),{})
 assert.deepEqual(B.hook({...input,transcript_path:path.join(home,'outside.jsonl')},B.DEFAULT,{home,stateDir}),{})
})
test('bounded tail fail-open on oversized result, then finds a new token event',t=>{
 const {file}=writeFixture(t,[token('12:05.000',100,30,1,5,30000)])
 fs.appendFileSync(file,JSON.stringify({type:'response_item',payload:{type:'custom_tool_call_output',output:'x'.repeat(32000)}})+'\n')
 assert.equal(B.recent(file,1000),null)
 fs.appendFileSync(file,JSON.stringify(token('12:08.000',200,60,2,10,40000))+'\n')
 assert.equal(B.recent(file,1000).input,40000)
})
test('hook config only prints standard event handlers; it never modifies Codex config',t=>{
 const {home,file}=writeFixture(t)
 const cli=spawnSync(process.execPath,[path.join(__dirname,'rtkx.cjs'),'codex-budget','--hook-config','--warn-points','10'],{encoding:'utf8',env:{...process.env,CODEX_HOME:home}})
 assert.equal(cli.status,0,cli.stderr);const c=JSON.parse(cli.stdout)
 assert.ok(c.hooks.PostToolUse[0].hooks[0].command.includes('--warn-points 10'));assert.ok(c.hooks.UserPromptSubmit)
 assert.equal(fs.existsSync(path.join(home,'hooks.json')),false)
 const report=spawnSync(process.execPath,[path.join(__dirname,'rtkx.cjs'),'codex-budget','--file',file,'--json'],{encoding:'utf8'})
 assert.equal(report.status,0,report.stderr);assert.equal(JSON.parse(report.stdout).advisory,true)
})
test('profile preview is opt-in and only emits documented settings',()=>{
 const output=B.profilePreview('balanced'),strict=B.profilePreview('strict')
 assert.match(output,/model_auto_compact_token_limit = 60000/)
 assert.match(output,/max_concurrent_threads_per_session = 1/)
 assert.match(strict,/enabled = false/)
 assert.throws(()=>B.parseArgs(['--profile-preview','invalid']))
})
test('hook rebases quota after a window reset while preserving tracked token delta',t=>{
 const {home,file}=writeFixture(t,[token('12:05.000',100,30,1,5,20000,quotaReset)])
 const stateDir=path.join(home,'state'),p={session_id:'session',turn_id:'turn',transcript_path:file,hook_event_name:'UserPromptSubmit'}
 assert.deepEqual(B.hook(p,B.DEFAULT,{home,stateDir,now:quotaReset-1}),{})
 p.hook_event_name='PostToolUse'
 fs.appendFileSync(file,JSON.stringify(token('12:06.000',200,60,2,2,20000,quotaReset+900))+'\n')
 assert.deepEqual(B.hook(p,B.DEFAULT,{home,stateDir,now:quotaReset+1}),{})
 fs.appendFileSync(file,JSON.stringify(token('12:10.000',300,90,3,25,20000,quotaReset+900))+'\n')
 assert.match(B.hook(p,B.DEFAULT,{home,stateDir,now:quotaReset+2}).systemMessage,/23 pp/)
})
test('replay reports the first crossing, not an invented prediction of quota savings',async t=>{
 const data=[token('12:05.000',100,30,1,5,30000),start('12:06.000','one'),
 token('12:10.000',250100,200030,2,12,40000),
 token('12:15.000',500100,450030,3,20,46000),
 token('12:20.000',900100,850030,4,90,86000),end('12:21.000','one')]
 const {file}=writeFixture(t,data)
 const report=JSON.parse(await B.command(['--file',file,'--json']))
 assert.equal(report.replayFirstWarnings.quota_turn.used,20)
 assert.equal(report.replayFirstWarnings.quota_turn.at,ts('12:15.000'))
 assert.equal(report.replayFirstWarnings.context.used,20)
 assert.equal(report.replayFirstWarnings.quota_low.used,90)
})
const A=require('./codex-audit.cjs')
test('audit distinguishes read, web search, tests, edits, visual and agent operations',()=>{
 assert.equal(A.classify('exec','await tools.exec_command({cmd:"rg foo ."})').category,'leitura')
 assert.equal(A.classify('exec','await tools.mcp__codex_apps__search_service_web_run({})').category,'pesquisa')
 assert.equal(A.classify('exec','await tools.exec_command({cmd:"npm test"})').category,'teste')
 assert.equal(A.classify('exec','await tools.apply_patch("patch")').category,'alteracao')
 assert.equal(A.classify('exec','await tools.view_image({})').category,'visual')
 assert.equal(A.classify('spawn_agent','').category,'agentes')
 assert.equal(A.classify('exec','await tools.view_image({});await tools.apply_patch("patch")').category,'misto')
})
function output(id,out){return {timestamp:ts('12:20.000'),type:'response_item',payload:{type:'custom_tool_call_output',call_id:id,output:out}}}
function request(id,name,input){let r=call(name,input);r.payload.call_id=id;return r}
test('audit joins output to its tool, counts duplicate exact reads, and does not double-attribute usage',()=>{
 const m=A.makeAudit({count:s=>s.length})
 const rows=[token('12:05.000',100,30,1,5,30000),start('12:06.000','one'),
 request('a','exec','await tools.exec_command({cmd:"rg SECRET ."})'),output('a','same private result'),
 token('12:10.000',250100,200030,2,12,40000),
 request('b','exec','await tools.exec_command({cmd:"rg SECRET ."})'),output('b','same private result'),
 request('c','exec','await tools.mcp__codex_apps__search_service_web_run({q:"private"})'),output('c','search text'),
 token('12:15.000',500100,450030,3,20,46000),
 request('d','exec','await tools.view_image({})'),output('d',[{type:'image',data:'X'.repeat(2000),mimeType:'image/png'}]),
 token('12:20.000',900100,850030,4,90,86000),end('12:21.000','one')]
 rows.forEach(r=>m.line(JSON.stringify(r)))
 const r=m.result(),v=r.lastTurn.categories
 assert.equal(v.leitura.calls,2);assert.equal(v.leitura.outputs,2);assert.equal(v.leitura.duplicateReads,1);assert.equal(v.leitura.duplicateOutputs,1)
 assert.equal(v.leitura.inputObserved,250000);assert.equal(v.misto.inputObserved,250000);assert.equal(v.pesquisa.inputObserved,0)
 assert.equal(v.visual.images,1);assert.equal(v.visual.textTokensEstimated,0);assert.equal(v.visual.inputObserved,400000)
 assert.equal(Object.values(v).reduce((s,x)=>s+x.inputObserved,0),900000)
 assert.ok(!JSON.stringify(r).includes('SECRET'));assert.ok(!JSON.stringify(r).includes('same private result'))
})
test('audit excludes image base64 and marks truncated token estimates',()=>{
 const image='data:image/png;base64,'+'a'.repeat(3000)
 const a=A.cleanText('hello '+image+' end')
 assert.equal(a.images,1);assert.ok(a.sample.length<100)
 assert.equal(A.cleanText('x'.repeat(300000)).partial,true)
})
test('audit CLI can run without tokenizer, reports counts and no raw user text',t=>{
 const {file}=writeFixture(t)
 const r=spawnSync(process.execPath,[path.join(__dirname,'rtkx.cjs'),'codex-audit','--file',file,'--bytes-only','--json'],{encoding:'utf8'})
 assert.equal(r.status,0,r.stderr);const a=JSON.parse(r.stdout)
 assert.equal(a.tokenizer,'unavailable; bytes only');assert.ok(a.lastTurn.categories.agentes.calls===3)
 assert.ok(!r.stdout.includes('NEVER_PRINT_ME'))
})
test('audit splits ambiguous shell execution from explicit file I/O',()=>{
 assert.equal(A.classify('exec','await tools.exec_command({cmd:"python generate.py"})').category,'execucao')
 assert.equal(A.classify('exec','await tools.exec_command({cmd:"python -c Path(x).write_text(data)"})').category,'alteracao')
 assert.equal(A.classify('exec','await tools.exec_command({cmd:"python -c Path(x).read_text()"})').category,'leitura')
 assert.equal(A.classify('exec','await tools.exec_command({cmd:"read_text then write_text"})').category,'misto')
})
test('last-turn audit skips historical output and preserves token baseline',async t=>{
 const rows=[start('03:00.000','past'),request('old','exec','tools.exec_command({cmd:"rg x"})'),output('old','OLD TEXT'),
 token('12:05.000',100,30,1,5,30000),end('12:05.001','past'),
 start('12:06.000','one'),request('new','exec','tools.exec_command({cmd:"rg y"})'),output('new','NEW TEXT'),
 token('12:10.000',200,60,2,10,40000),end('12:11.000','one')]
 // Use proper chronological timestamps for request/output fixture rows.
 rows[1].timestamp=ts('03:01.000');rows[2].timestamp=ts('03:02.000')
 rows[6].timestamp=ts('12:07.000');rows[7].timestamp=ts('12:08.000')
 const {file}=writeFixture(t,rows)
 const full=await A.read(file,{count:s=>s.length}),last=await A.read(file,{count:s=>s.length,from:ts('12:06.000')})
 assert.deepEqual(last.lastTurn.categories,full.lastTurn.categories)
 assert.equal(last.turns.length,1);assert.equal(last.lastTurn.categories.leitura.inputObserved,100)
})
