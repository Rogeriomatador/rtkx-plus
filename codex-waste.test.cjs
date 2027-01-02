'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const W=require('./codex-waste.cjs'),G=require('./codex-guard.cjs')
const tok=n=>({type:'event_msg',timestamp:'2026-12-30T10:00:00Z',payload:{type:'token_count',info:{total_token_usage:{input_tokens:n,cached_input_tokens:0,output_tokens:n,reasoning_output_tokens:0},last_token_usage:{input_tokens:n}}}})
const start=id=>({type:'event_msg',timestamp:'2026-12-30T10:00:00Z',payload:{type:'task_started',turn_id:id}})
const call=(id,name='mcp__fs__read_file',arg='private args')=>({type:'response_item',payload:{type:'function_call',call_id:id,name,arguments:arg}})
const out=(id,v)=>({type:'response_item',payload:{type:'function_call_output',call_id:id,output:v}})
test('same request and result repeats; exposure counts only subsequent intervals',()=>{
 const m=W.makeReplay({cap:4,count:s=>s.length});m.seed(tok(10));m.push(start('t'))
 m.push(call('a'));m.push(out('a','secret'));m.push(tok(20));m.push(tok(20))
 m.push(call('b'));m.push(out('b','secret'));m.push(tok(30));const r=m.result(),g=r.lastTurn.groups[0]
 assert.equal(g.repeatBytes,6);assert.equal(g.repeatCount,1);assert.equal(g.exposureBytes,18);assert.equal(g.repeatExposureBytes,6);assert.equal(g.large,2)
 assert(!JSON.stringify(r).includes('secret'));assert(!JSON.stringify(r).includes('private args'))
})
test('different request or response not exact repeat; mutation excluded',()=>{
 const m=W.makeReplay();m.push(start('t'))
 for(const [i,name,arg,v] of [['a','mcp__fs__read_file','x','one'],['b','mcp__fs__read_file','y','one'],['c','mcp__fs__read_file','x','two'],['d','apply_patch','z','one'],['e','apply_patch','z','one']]){m.push(call(i,name,arg));m.push(out(i,v))}
 assert(m.result().lastTurn.groups.every(g=>g.repeatCount===0))
})
test('images omitted; unknown and unmatched marked',()=>{
 const m=W.makeReplay();m.push(start('x'));m.push(call('a'));m.push(out('a',[{type:'image',data:'private'}]));m.push(out('orphan','v'))
 const t=m.result().lastTurn;assert.equal(t.unmatched,1);assert.equal(t.groups.find(g=>g.images).images,1);assert.equal(t.groups.find(g=>g.images).repeatBytes,0)
})
test('static single nested call labeling and mixed call not falsely attributed',()=>{
 const m=W.makeReplay();m.push(start('x'));m.push(call('a','exec','await tools.mcp__fs__read_file({})'));m.push(out('a','v'));m.push(call('b','exec','tools.mcp__fs__read_file({}); tools.apply_patch({})'));m.push(out('b','v'));const g=m.result().lastTurn.groups
 assert(g.some(x=>x.name==='mcp__fs__read_file'&&x.category==='leitura'));assert(g.some(x=>x.name==='exec'&&x.category==='misto'))
})
test('turn boundaries do not equate separate turns',()=>{
 const m=W.makeReplay();m.push(start('a'));m.push(call('a'));m.push(out('a','one'));m.push(start('b'));m.push(call('b'));m.push(out('b','one'));assert.equal(m.result().lastTurn.groups[0].repeatCount,0)
})
test('counter reset not a usage interval',()=>{const m=W.makeReplay();m.seed(tok(100));m.push(start('t'));m.push(tok(10));assert.equal(m.result().lastTurn.counterGaps,1)})
test('guard large output plus duplicate distinct tool uses; no raw data stored',()=>{
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-guard-test-'))
 try{const p={hook_event_name:'PostToolUse',tool_name:'mcp__fs__read_file',tool_use_id:'first',tool_input:{path:'secret-path'},tool_response:'secret-value'}
 assert.deepEqual(G.inspect(p,{outputBytes:5},d,'key').map(x=>x.code),['large_output'])
 assert.deepEqual(G.inspect(p,{outputBytes:5},d,'key').map(x=>x.code),['large_output'])
 assert.deepEqual(G.inspect({...p,tool_use_id:'second'},{outputBytes:5},d,'key').map(x=>x.code),['large_output','repeat_output'])
 const dir=path.join(d,'key.reads'),files=fs.readdirSync(dir);assert.equal(files.length,1);assert(!files.join().includes('secret'));assert(!fs.readFileSync(path.join(dir,files[0]),'utf8').includes('secret'))
 assert.deepEqual(G.inspect({...p,tool_name:'Bash',tool_use_id:'third'},{outputBytes:100},d,'key'),[])
 }finally{fs.rmSync(d,{recursive:true,force:true})}
})
test('guard ignores absent results and other events',()=>{assert.deepEqual(G.inspect({hook_event_name:'UserPromptSubmit'},{},'',''),[]);assert.deepEqual(G.inspect({hook_event_name:'PostToolUse'},{},'',''),[])})


test('budget hook warns for oversized result once, preserves response and skips repeated hook callback',()=>{
 const B=require('./codex-budget.cjs'),home=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-budget-guard-'))
 try{const file=path.join(home,'sessions','rollout-fixture.jsonl'),stateDir=path.join(home,'state');fs.mkdirSync(path.dirname(file));fs.writeFileSync(file,JSON.stringify(tok(10))+'\n')
 const p={hook_event_name:'PostToolUse',session_id:'s',turn_id:'t',transcript_path:file,tool_name:'mcp__fs__read_file',tool_use_id:'one',tool_input:{path:'secret'},tool_response:'x'.repeat(12001)}
 const r=B.hook(p,B.DEFAULT,{home,stateDir});assert.match(r.systemMessage,/KB/);assert(!('decision' in r));assert(!('continue' in r));assert(!JSON.stringify(r).includes('secret'));assert.deepEqual(B.hook(p,B.DEFAULT,{home,stateDir}),{})
 const s=B.hook({...p,tool_use_id:'two'},B.DEFAULT,{home,stateDir});assert.match(s.systemMessage,/identico/);assert.deepEqual(B.hook({...p,tool_use_id:'three'},B.DEFAULT,{home,stateDir}),{})
 }finally{fs.rmSync(home,{recursive:true,force:true})}
})


for(const compact of [false,true])test('opt-in search budget caps default page and preserves all hits ('+(compact?'compact':'standard')+')',async t=>{
 const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
 const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
 const {tokenCount,unpackSearch}=require('./context-governor.cjs')
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-waste-search-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 fs.writeFileSync(path.join(root,'src.js'),Array.from({length:40},(_,i)=>'match '+i+' alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima '+i).join('\n'))
 const connect=async budget=>{
  const client=new Client({name:'rtkx-budget-test',version:'1'}),env={RTKX_CODEX_SEARCH_BUDGET:budget}
  if(process.env.NODE_PATH)env.NODE_PATH=process.env.NODE_PATH
  await client.connect(new StdioClientTransport({command:process.execPath,args:[path.join(__dirname,'rtkx.cjs'),'mcp','--root',root,...(compact?['--tools','compact']:[])],env}))
  t.after(()=>client.close());return args=>client.callTool(compact?{name:'rtkx',arguments:{op:'project_find',...args}}:{name:'project_find',arguments:args})
 }
 const direct=await connect('0'),budgeted=await connect('220')
 const read=async(call,args)=>{const r=await call(args);assert(!r.isError,JSON.stringify(r));return r.content[0].text}
 const raw=await read(direct,{query:'match',limit:40}),small=await read(budgeted,{query:'match',limit:40})
 assert(tokenCount(raw)>220);assert(tokenCount(small)<=220);assert(tokenCount(small)<tokenCount(raw))
 const expected=unpackSearch(JSON.parse(raw));let page=JSON.parse(small),all=unpackSearch(page),n=0
 while(page.nextOffset!==undefined&&n++<40){const prev=page.nextOffset;page=JSON.parse(await read(budgeted,{query:'match',limit:40,offset:prev}));all.push(...unpackSearch(page));if(page.nextOffset!==undefined)assert(page.nextOffset>prev)}
 assert.deepEqual(all,expected);assert.equal(all.length,40)
 const explicit=await read(budgeted,{query:'match',limit:40,budgetTokens:3300})
 assert.deepEqual(unpackSearch(JSON.parse(explicit)),expected)
 const count=JSON.parse(await read(budgeted,{query:'match',countOnly:true}));assert.equal(count.matchedLines,40)
 console.log('search cap benchmark',compact?'compact':'standard',tokenCount(raw),'->',tokenCount(small),'tokens first page; all hits retained via',n+1,'pages')
})

test('replay distinguishes successful repeats, changed evidence, explicit failures and ambiguous commands',()=>{
 const m=W.makeReplay({count:s=>s.length});m.push(start('x'))
 for(const [id,name,value] of [['a','mcp__fs__read_file','old'],['b','mcp__fs__read_file','new'],['c','mcp__fs__read_file','new'],['d','mcp__fs__read_file',{isError:true}],['e','mcp__fs__read_file',{isError:true}],['f','exec_command','same'],['g','exec_command','same']]){
  m.push(call(id,name,name==='exec_command'?'cat x; arbitrary-command':'{}'));m.push(out(id,value))
 }
 const groups=m.result().lastTurn.groups,reads=groups.find(g=>g.name==='mcp__fs__read_file')
 assert.equal(reads.repeatRequestCount,2);assert.equal(reads.changedResponseCount,1);assert.equal(reads.repeatCount,1);assert.equal(reads.repeatTextTokens,3);assert.equal(reads.failedOutputs,2)
 assert.equal(groups.find(g=>g.name==='exec_command').repeatCount,0)
})
test('compact RTKX read operations are eligible, mutation and opaque scripts are not',()=>{
 const O=require('./codex-observation.cjs')
 assert(O.verifiedRead('mcp__rtkx__rtkx',{op:'project_find'}))
 assert(O.verifiedRead('mcp__rtkx__rtkx','{"op":"recall"}'))
 assert(!O.verifiedRead('mcp__rtkx__rtkx',{op:'studio'}))
 assert(!O.verifiedRead('exec','tools.mcp__fs__read_file({})'))
 assert(O.failed('{"isError":true}'));assert(O.failed({exit_code:1}));assert(!O.failed({exit_code:0}))
})

test('token estimates reuse identical samples within a turn without retaining text',()=>{
 let computed=0;const m=W.makeReplay({count:s=>{computed++;return s.length}});m.push(start('x'));for(let i=0;i<20;i++){m.push(call(String(i)));m.push(out(String(i),'private'.repeat(1000)))}
 const t=m.result().lastTurn;assert.equal(computed,1);assert.equal(t.tokenizerCalls,1);assert.equal(t.tokenizerCacheHits,19);assert.equal(t.groups[0].textTokens,140000);assert.equal(t.groups[0].repeatTextTokens,133000);assert(!JSON.stringify(t).includes('private'))
})
