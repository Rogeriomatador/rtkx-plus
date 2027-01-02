'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const E=require('./efficiency-v4.cjs'),count=require('./token-counter.cjs').tokenCount
function home(t){const d=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-e4-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}
const ev=blocks=>({hook_event_name:'PostToolUse',tool_name:'mcp__Roblox_Studio__execute_luau',session_id:'s',tool_response:blocks.map(text=>({type:'text',text}))})
test('multiblock preview preserves short blocks, original and repeated exact result',t=>{const h=home(t),raw='item ♫ 😀 json value '.repeat(1000),i=ev(['status ok',raw,raw+'!']);const a=E.compact(i,{home:h,context:210000});assert.equal(a.updatedToolOutput[0].text,'status ok');const id=a.updatedToolOutput[1].text.match(E.ID.source.replace('^','').replace('$',''))[0];assert.equal(E.get(id,{home:h}),raw);const b=E.compact(i,{home:h,context:210000});assert.match(b.updatedToolOutput[1].text,/Identical/);assert.ok(b.updatedToolOutput[1].text.length<a.updatedToolOutput[1].text.length);E.reset(i,{home:h});assert.doesNotMatch(E.compact(i,{home:h}).updatedToolOutput[1].text,/Identical/)})
test('page is bounded, unicode safe and reconstructs exact single-line text',t=>{const h=home(t),raw='🔥a "x" \\\\ região 日 '.repeat(700),id=E.put(raw,{home:h});let end=1,s='',pages=0;while(end){const st=E.recall({id,format:'page',start:end,budgetTokens:350},{home:h});assert.ok(count(st)<=350);const p=JSON.parse(st);s+=p.text;end=p.nextStart;pages++;assert.ok(pages<200)}assert.equal(s,raw);assert.equal(E.recall({id,format:'raw'},{home:h}),raw)})
test('do not hide errors or cache credential-like values, mixed media, unrelated tools',t=>{const h=home(t),r='x'.repeat(20000);assert.equal(E.compact(ev(['Error: failed',r]),{home:h}),null);assert.equal(E.compact(ev(['api_key = "abcdefghijklmnopqrstuv" '+r]),{home:h}),null);assert.equal(E.compact({...ev([r]),tool_name:'mcp__any__execute_luau'},{home:h}),null);assert.equal(E.compact({...ev([r]),tool_response:[{type:'image'}, {type:'text',text:r}]},{home:h}),null)})
test('tampered cache fails closed and different context budgets shrink',t=>{const h=home(t),id=E.put('abc',{home:h});fs.writeFileSync(path.join(h,'.rtkx','efficiency-v4',id+'.txt'),'def');assert.throws(()=>E.get(id,{home:h}),/integrity/);assert.ok(E.budget(210000)<E.budget(0))})
test('new hook uses E receipts; scope resets on compaction',async t=>{const h=home(t),i=ev(['x '.repeat(12000)]),H=require('./hook.cjs');const a=await H.answer(i,{home:h});assert.match(a.updatedToolOutput[0].text,/E[0-9a-f]{32}/);await H.answer({hook_event_name:'SessionStart',source:'compact',session_id:'s'},{home:h});const b=await H.answer(i,{home:h});assert.doesNotMatch(b.updatedToolOutput[0].text,/Identical/)})

test('usage expands tail only as needed and reset allows later prevention after compaction',t=>{const h=home(t),f=path.join(h,'long.jsonl'),V=require('./efficiency-v3.cjs'),row=JSON.stringify({type:'assistant',message:{model:'opus',usage:{input_tokens:2,cache_read_input_tokens:170000}}});fs.writeFileSync(f,row+'\n'+JSON.stringify({type:'user',message:{content:'x'.repeat(200000)}})+'\n');assert.equal(V.usage(f).context,170002);const i={hook_event_name:'PostToolUse',session_id:'s',transcript_path:f};assert.ok(V.prevention(i,{home:h}));assert.equal(V.prevention(i,{home:h}),null);V.resetPrevention(i,{home:h});assert.ok(V.prevention(i,{home:h}))})
for(const mode of ['standard','compact','lean'])test('live MCP roundtrip via '+mode,async t=>{const h=home(t),raw='unicode 😀 exact abc região '.repeat(300),id=E.put(raw,{home:h}),{Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js'),client=new Client({name:'efficiency-v4-test',version:'1'});t.after(()=>client.close());await client.connect(new StdioClientTransport({command:process.execPath,args:[path.join(__dirname,'rtkx.cjs'),'mcp','--root',h,...mode==='standard'?[]:['--tools',mode]],env:{USERPROFILE:h,HOME:h}}));const call=async(args)=>{const r=await client.callTool(mode==='standard'?{name:'recall',arguments:args}:{name:'rtkx',arguments:mode==='lean'?{op:'recall',args}:{op:'recall',...args}});assert.ok(!r.isError,JSON.stringify(r));return r.content[0].text};let start=1,out='';while(start){const s=await call({id,format:'page',start,budgetTokens:500}),a=JSON.parse(s);assert.ok(count(s)<=500);out+=a.text;start=a.nextStart}assert.equal(out,raw);assert.equal(await call({id,format:'raw'}),raw)})

test('Lua runtime failures stay raw even without an error keyword',t=>{const h=home(t),raw='Workspace.Script:15: attempt to index nil with property X\n'+'x '.repeat(15000);assert.equal(E.compact(ev([raw]),{home:h}),null)})
test('many blocks keep preview budget and exact originals',t=>{const h=home(t),raw=Array.from({length:12},(_,i)=>('entry '+i+' ').repeat(1000)),a=E.compact(ev(raw),{home:h,context:210000});assert.ok(a);const preview=a.updatedToolOutput.reduce((n,x)=>n+x.text.length,0);assert.ok(preview<10000);for(let i=0;i<raw.length;i++){const id=a.updatedToolOutput[i].text.match(/E[0-9a-f]{32}/)[0];assert.equal(E.get(id,{home:h}),raw[i])}assert.equal(E.compact(ev(Array(17).fill(raw[0])),{home:h}),null)})

const V7=require('./efficiency-v7.cjs')
const ev7=(text,patch={})=>({hook_event_name:'PostToolUse',tool_name:'mcp__rtkx__rtkx',session_id:'v7-session',tool_use_id:'one',tool_input:{op:'capture',file:'a.js'},tool_response:[{type:'text',text}],...patch})
test('V7 first full, identical subsequent read compacted, raw recovery exact',t=>{const h=home(t),raw='ordinary source value 123 😀\n'.repeat(500),i=ev7(raw);assert.equal(V7.apply(i,{home:h,now:1000}),null);assert.equal(V7.apply({...i,tool_use_id:'two'},{home:h,now:1100}),null);assert.equal(V7.apply(i,{home:h,now:2100}),null);const a=V7.apply({...i,tool_use_id:'three'},{home:h,now:2200});assert.ok(a);const text=a.updatedToolOutput[0].text,id=text.match(/E[0-9a-f]{32}/)[0];assert.equal(E.get(id,{home:h}),raw);assert.ok(count(text)<count(raw)*.2);assert.equal(V7.apply({...i,tool_use_id:'four',tool_input:{op:'recall',id,format:'raw'}},{home:h,now:3500}),null)})
test('V7 no suppression across different inputs, output changes, agents, sessions or prompt resets',t=>{const h=home(t),raw='ordinary output line 123\n'.repeat(400),i=ev7(raw);V7.apply(i,{home:h,now:1000});for(const patch of [{session_id:'another'},{agent_id:'a',agent_type:'rtkx-read'},{tool_input:{op:'capture',file:'b.js'}},{tool_response:[{type:'text',text:raw+' changed'}]}])assert.equal(V7.apply({...i,...patch,tool_use_id:'two'},{home:h,now:2000}),null);V7.reset(i,{home:h});assert.equal(V7.apply({...i,tool_use_id:'new'},{home:h,now:3000}),null);assert.equal(V7.apply({...i,tool_use_id:'later'},{home:h,now:900000}),null)})
test('V7 avoids raw/ranges, mutations, secret-like payloads, mixed blocks, first errors',t=>{const h=home(t),raw='ordinary output line 123\n'.repeat(400);for(const patch of [{tool_input:{op:'recall',format:'rows'}},{tool_input:{op:'recall',format:'ranges'}},{tool_input:{op:'qa',params:{action:'step'}}},{tool_response:[{type:'text',text:'api_key = "abcdefghijklmnopqrstuv" '+raw}]},{tool_response:[{type:'text',text:raw},{type:'image'}]},{agent_type:'rtkx-read'}]){const i=ev7(raw,patch);assert.equal(V7.apply(i,{home:h,now:1000}),null);assert.equal(V7.apply({...i,tool_use_id:'two'},{home:h,now:2000}),null)}})
test('V7 repeated errors stay raw with one recovery hint, no retry',t=>{const h=home(t),i=ev7('Studio unavailable',{tool_input:{op:'studio'},is_error:true});assert.equal(V7.apply(i,{home:h,now:1000}),null);const a=V7.apply({...i,tool_use_id:'two'},{home:h,now:2000});assert.match(a.additionalContext,/Studio sessions/);assert.equal(a.updatedToolOutput,undefined);assert.equal(V7.apply({...i,tool_use_id:'three'},{home:h,now:3000}),null)})
test('V7 actual Claude hook stdin emits receipt and new prompt clears it',t=>{const h=home(t),raw='ordinary output line 123\n'.repeat(400),i=ev7(raw),{spawnSync}=require('node:child_process');const run=x=>{const p=spawnSync(process.execPath,[path.join(__dirname,'hook.cjs'),'compact'],{input:JSON.stringify(x),encoding:'utf8',env:{...process.env,USERPROFILE:h,HOME:h}});assert.equal(p.status,0);return p.stdout?JSON.parse(p.stdout):null};run(i);const dir=path.join(h,'.rtkx','efficiency-v7');const scope=fs.readdirSync(dir)[0],f=path.join(dir,scope,fs.readdirSync(path.join(dir,scope))[0]);const v=JSON.parse(fs.readFileSync(f,'utf8'));v.at-=2000;fs.writeFileSync(f,JSON.stringify(v));const r=run({...i,tool_use_id:'two'});assert.match(r.hookSpecificOutput.updatedToolOutput[0].text,/RTKX V7/);run({hook_event_name:'UserPromptSubmit',session_id:i.session_id,prompt:'new'});assert.ok(!fs.existsSync(path.join(dir,scope)))})

test('V8 partial overlap recovers exact rows across CRLF and Unicode',t=>{
 const h=home(t),id='1234567890abcdef',lines=Array.from({length:160},(_,i)=>'local value'+i+' = "🪴 espaço '+i+' test abcdefghijklmnop"\r\n')
 const read=(start,end,call,opts={})=>V7.apply(ev7(lines.slice(start-1,end).join(''),{tool_use_id:String(call),tool_input:{op:'recall',id,start,end,...opts}}),{home:h,now:Date.now()+call*1500})
 assert.equal(read(31,120,1),null)
 const out=JSON.parse(read(21,130,2).updatedToolOutput[0].text)
 assert.deepEqual(out.alreadyDelivered,[31,120])
 assert.equal(out.missing[0].text+lines.slice(30,120).join('')+out.missing[1].text,lines.slice(20,130).join(''))
 assert.equal(read(21,130,3,{format:'rows'}),null)
 assert.equal(read(21,130,4,{format:'raw'}),null)
 lines[75]='changed now\r\n'
 assert.equal(read(41,130,5),null)
})
test('V8 no row reuse across agents, IDs, prompt resets, or JSON pages',t=>{
 const h=home(t),id='1234567890abcdef',line='hello world abcdefghijklmnopqrstuvwxyz\n'
 const read=(start,call,patch={})=>V7.apply(ev7(line.repeat(80),{tool_use_id:String(call),tool_input:{op:'recall',id,start,end:start+79},...patch}),{home:h,now:Date.now()+call*1500})
 assert.equal(read(1,1),null)
 assert.equal(read(2,2,{agent_id:'other'}),null)
 assert.equal(read(2,3,{tool_input:{op:'recall',id:'1234567890abcdee',start:2,end:81}}),null)
 assert.equal(read(2,4,{tool_response:[{type:'text',text:JSON.stringify({text:line.repeat(80),nextStart:81})}]}),null)
 V7.reset(ev7(''),{home:h})
 assert.equal(read(2,5),null)
})
test('V8 restored file content after a change is delivered again',t=>{
 const h=home(t),run=(v,n)=>V7.apply(ev7(v.repeat(600),{tool_use_id:String(n)}),{home:h,now:Date.now()+n*1600})
 assert.equal(run('original text ',1),null)
 assert.equal(run('modified content ',2),null)
 assert.equal(run('original text ',3),null)
 assert.ok(run('original text ',4))
})
