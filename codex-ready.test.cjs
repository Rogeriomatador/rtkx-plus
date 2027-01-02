'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto')
const P=require('./codex-prepare.cjs'),Q=require('./codex-compare.cjs'),B=require('./codex-budget.cjs'),R=require('./codex-recall-page.cjs'),{Context}=require('./context.cjs'),{tokenCount}=require('./token-counter.cjs')
const tmp=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-ready-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}
test('review kit creates four immutable artifacts without touching project settings',t=>{
 const root=tmp(t),project=path.join(root,'project'),out=path.join(root,'ready');fs.mkdirSync(project);fs.mkdirSync(path.join(project,'.codex'));fs.writeFileSync(path.join(project,'.codex','config.toml'),'# existing\n')
 const opts=P.parse(['--out',out,'--project',project,'--search-budget','900','--studio']),r=P.build(opts)
 assert.equal(r.applied,false);assert.equal(r.files.length,4);assert.equal(fs.readFileSync(path.join(project,'.codex','config.toml'),'utf8'),'# existing\n')
 const config=fs.readFileSync(path.join(out,'config.toml'),'utf8'),hooks=JSON.parse(fs.readFileSync(path.join(out,'hooks.json'),'utf8')),m=JSON.parse(fs.readFileSync(path.join(out,'manifest.json'),'utf8'))
 assert.match(config,/RTKX_CODEX_SEARCH_BUDGET = "900"/);assert.match(config,/RTKX_CODEX_RECALL_BUDGET = "900"/);assert.match(config,/--studio/);assert.match(hooks.hooks.PostToolUse[0].hooks[0].command,/codex-budget --hook/)
 for(const [k,v] of Object.entries(m.files))assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(out,k))).digest('hex'),v)
 assert.throws(()=>P.build(opts),/already exists/);assert.throws(()=>P.build({...opts,out:path.join(root,'.codex')}),/separate/)
})
test('compare only reports token deltas when complete matching model and effort; no quota claim',()=>{
 const a={model:'m',effort:'medium',completeAccounting:true,usage:{input:1000,cached:600,uncached:400,output:100},peakInput:500,rounds:3,primaryPoints:10}
 const b={...a,usage:{input:500,cached:300,uncached:200,output:200},peakInput:300,primaryPoints:5}
 const r=Q.compare(a,b);assert.equal(r.differences.input.reductionPercent,50);assert.equal(r.differences.output.reductionPercent,-100);assert.equal(r.quotaSavings,null);assert.equal(r.qualityVerified,false)
 assert.equal(Q.compare(a,{...b,effort:'high'}).differences,null);assert.equal(Q.compare(a,{...b,completeAccounting:false}).differences,null);assert.equal(Q.compare(a,null).differences,null)
})
test('exact page reconstruction, legacy explicit raw/rows, single oversized row',()=>{
 const raw=Array.from({length:70},(_,i)=>'line '+i+' alpha bravo charlie delta echo foxtrot golf\r\n').join(''),c=new Context(),d=c.put(raw,'x')
 let from=1,parts=[],n=0
 while(from){const text=R.makePage(c,d,{start:from,end:70,budgetTokens:240}),p=JSON.parse(text);assert(tokenCount(text)<=240);assert.equal(p.start,from);parts.push(p.text);from=p.nextStart;n++;assert(n<70)}
 assert.equal(parts.join(''),raw);assert.equal(R.maybePage(c,d,{start:1,end:70,format:'rows'},240),null);assert.equal(R.maybePage(c,d,{start:1,end:1},64),null)
 assert.throws(()=>R.makePage(c,c.put(' abc'.repeat(1000),'huge'),{start:1,end:1,budgetTokens:64}),/Single row/)
 assert.throws(()=>R.makePage(c,d,{start:0,end:2,budgetTokens:90}),/Invalid/)
})
test('large-output warning still works when token snapshot is temporarily unavailable',t=>{
 const home=tmp(t),file=path.join(home,'sessions','rollout-empty.jsonl'),stateDir=path.join(home,'state');fs.mkdirSync(path.dirname(file));fs.writeFileSync(file,'')
 const p={session_id:'s',turn_id:'t',transcript_path:file,hook_event_name:'PostToolUse',tool_name:'Bash',tool_response:'x'.repeat(12001)}
 const r=B.hook(p,B.DEFAULT,{home,stateDir});assert.match(r.systemMessage,/KB/);assert.deepEqual(B.hook(p,B.DEFAULT,{home,stateDir}),{});assert(!r.systemMessage.includes('quota'))
})
for(const compact of [false,true])test('MCP recall pages reduce initial output and reconstruct exact source ('+(compact?'compact':'standard')+')',async t=>{
 const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
 const root=tmp(t),raw=Array.from({length:80},(_,i)=>'line '+i+' alpha bravo charlie delta echo foxtrot golf hotel india juliet\r\n').join('')
 fs.writeFileSync(path.join(root,'src.txt'),raw)
 const client=new Client({name:'recall-test',version:'1'});t.after(()=>client.close());await client.connect(new StdioClientTransport({command:process.execPath,args:[path.join(__dirname,'rtkx.cjs'),'mcp','--root',root,...(compact?['--tools','compact']:[])],env:{RTKX_CODEX_RECALL_BUDGET:'300'}}))
 const call=async(op,args)=>{const r=await client.callTool(compact?{name:'rtkx',arguments:{op,...args}}:{name:op,arguments:args});assert(!r.isError,JSON.stringify(r));return r.content[0].text}
 const id=(await call('capture',{file:'src.txt',query:'line',take:2})).split(' ')[0]
 const legacy=await call('recall',{id,start:1,end:80,format:'rows'});assert.equal(legacy,raw)
 const first=await call('recall',{id,start:1,end:80}),p=JSON.parse(first);assert(tokenCount(first)<=300);assert(tokenCount(first)<tokenCount(legacy));let all=p.text,from=p.nextStart,pages=1
 while(from){const s=await call('recall',{id,start:from,end:80,format:'page',budgetTokens:300}),q=JSON.parse(s);assert(tokenCount(s)<=300);assert.equal(q.start,from);all+=q.text;from=q.nextStart;assert(++pages<80)}
 assert.equal(all,raw);assert.equal(await call('recall',{id,format:'raw'}),raw)
 console.log('recall benchmark',compact?'compact':'standard',tokenCount(legacy),'->',tokenCount(first),'first page tokens;',pages,'pages reconstruct exactly')
})
