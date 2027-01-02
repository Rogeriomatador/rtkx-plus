'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const {tree}=require('./tree.cjs'),F=require('./fold.cjs'),store=require('./fold-store.cjs'),{answer,heavy}=require('./hook.cjs'),T=require('./transcript.cjs'),cost=require('./cost.cjs'),place=require('./research/session/neutral-place.cjs')
const temp=t=>{const d=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-real-')));t.after(()=>fs.rmSync(d,{recursive:true,force:true,maxRetries:5,retryDelay:100}));return d}
const job=place.job(),source=n=>job.scripts[Object.keys(job.scripts).find(k=>k.endsWith('.'+n))]
const studio=(name,text,extra={})=>({session_id:'s',hook_event_name:'PostToolUse',tool_name:'mcp__Roblox_Studio__'+name,tool_input:{},tool_response:[{type:'text',text}],...extra}),said=r=>r?.updatedToolOutput[0].text

// The tree read back: how many objects of each path, class and inside. Several objects with one path share what is inside them,
// because Studio itself does not say which one holds it.
function back(text){
  const out={},put=(p,kind,more,n)=>{const k=p+' '+kind+more;out[k]=(out[k]??0)+n},word='("(?:[^"\\\\]|\\\\.)*"|[^\\s,:=×"]+(?: [^\\s,:=×"]+)*)',name=s=>s[0]==='"'?JSON.parse(s):s,rows=text.split('\n').filter(r=>!/^Note: /.test(r)),stack=[],kept=new Map()
  let base='',under=0
  const walk=(list,up,pad)=>{for(let i=0;i<list.length;i++){
    const row=list[i].slice(pad),leaf=new RegExp('^([\\w ]+): (.+)$').exec(row),node=new RegExp('^'+word+' = (\\w+)(.*)$').exec(row)
    if(node){
      const path=up+name(node[1]);let more=node[3],same=/ · same objects as (.+)$/.exec(more);if(same)more=more.slice(0,same.index);const n=/ ×(\d+)$/.exec(more);if(n)more=more.slice(0,n.index)
      put(path,node[2],more,+(n?.[1]??1));let j=i+1;while(j<list.length&&list[j].startsWith(' '.repeat(pad+1)))j++
      const kids=same?kept.get(name(same[1])):list.slice(i+1,j).map(r=>r.slice(pad+1));if(!same&&!kept.has(name(node[1])))kept.set(name(node[1]),kids);walk(kids,path+'.',0);i=j-1
    }else for(const m of leaf[2].matchAll(new RegExp(word+'(?: ×(\\d+))?(?:, |$)','g')))put(up+name(m[1]),leaf[1],'',+(m[2]??1))
  }}
  for(let i=0;i<rows.length;){if(/^in /.test(rows[i])){let j=i+1;while(j<rows.length&&rows[j][0]===' ')j++;walk(rows.slice(i+1,j).map(r=>r.slice(1)),rows[i].slice(3)+'.',0);i=j}else{let j=i;while(j<rows.length&&!/^in /.test(rows[j]))j++;walk(rows.slice(i,j),'',0);i=j}}
  return out
}
function own(list){const out={};for(const o of list){const m=/\((.+)\)/.exec(o.childSummary??''),{parentName:_,fullPath:p,name:_n,className:c,childSummary:_c,unexploredChildCount:_u,...rest}=o,k=p+' '+c+(m?' ('+m[1]+')':'')+(Object.keys(rest).length?' '+JSON.stringify(rest):'');out[k]=(out[k]??0)+1}return out}
test('an object list keeps every object, class and field, with each name written once',()=>{
  const text=place.objects(),list=JSON.parse(text.slice(text.indexOf('['))),f=tree(text)
  assert.ok(f.text.length<text.length*.05);assert.equal(f.objects,list.length);assert.ok(f.text.startsWith('Note: Output limited to 200 nodes'))
  assert.deepEqual(back(f.text),own(list))
  assert.match(f.text,/Beam = Part \(1 Weld\) ×6/);assert.match(f.text,/Part: Wall ×8/);assert.match(f.text,/House2 = Model · same objects as House1/)
  const one=[...list.slice(0,19),{...list[20],name:'a, b',fullPath:'Workspace.Village.a, b',parentName:'Village',locked:true,note:'x'}],g=tree(JSON.stringify(one))
  assert.match(g.text,/"a, b" = Part .*\{"locked":true,"note":"x"\}/)
  // Random places: the tree always reads back to the same objects.
  let seed=7;const r=n=>(seed=Math.imul(seed,48271)%2147483647,Math.abs(seed)%n),NAMES=['Door','Left Arm','a.b','x: y','1','Lamp ×2','K = V','é','Part'],KINDS=['Part','Model','Folder','Decal']
  for(let k=0;k<60;k++){
    const all=[],grow=(up,depth)=>{for(let i=1+r(5);i>0;i--){const name=NAMES[r(9)],fullPath=up+'.'+name;all.push({name,className:KINDS[r(4)],fullPath,parentName:up.split('.').at(-1),...(r(4)?{}:{childSummary:'2 children (2 Weld)',unexploredChildCount:2}),...(r(9)?{}:{Anchored:true})});if(depth<4&&r(3))grow(fullPath,depth+1)}}
    grow('Workspace.Place'+k,0);const f=tree(JSON.stringify(all.map(o=>({...o,parentName:undefined}))));if(f)assert.deepEqual(back(f.text),own(all))
  }
  for(const bad of ['short','['+'{"x":1},'.repeat(400)+'{"x":1}]',JSON.stringify(list.map(o=>({...o,fullPath:'Other.'+o.className}))),text.slice(0,-3)])assert.equal(tree(bad),null)
})
test('opening parts: every asked row comes, exact, in one reply or in the next ones',async()=>{
  let seed=3;const r=n=>(seed=Math.imul(seed,48271)%2147483647,Math.abs(seed)%n)
  for(let k=0;k<40;k++){
    const rows=Array.from({length:300+r(2500)},(_,i)=>'row '+(i+1)+' '+'z'.repeat(r(60))),shown=[];for(let at=1+r(50);at<rows.length;at+=60+r(300))shown.push([at,Math.min(rows.length,at+r(40))])
    const spans=Array.from({length:1+r(4)},()=>{const a=1+r(rows.length);return [a,Math.min(rows.length,a+r(1500))]}),have=new Set
    let query=spans.map(s=>s.join(':')).join(','),turns=0
    while(query){
      const o=await F.open(rows,query,shown);assert.ok(o.text.length<49500);assert.ok(++turns<12);query=/Next: (\S+)$/.exec(o.text)?.[1]??'';let at=0
      for(const t of o.text.split('\n')){const h=/^@(\d+)-/.exec(t),m=/^⋯(\d+)-(\d+) exact/.exec(t);if(h)at=+h[1];else if(m){assert.equal(+m[1],at);for(let i=+m[1];i<=+m[2];i++){assert.ok(shown.some(([a,b])=>i>=a&&i<=b));have.add(i)}at=+m[2]+1}else if(!/^NOT SENT/.test(t)){assert.equal(t,rows[at-1]);have.add(at++)}}
    }
    for(const [a,b] of spans)for(let i=a;i<=b;i++)assert.ok(have.has(i),'row '+i)
  }
})
test('tables of numbers close by name, settings with words stay, and the rows add up',()=>{
  const text='local A = {\n\tFrom = 0,\n'+'\t{ 1, 2.5, -30, 0.25, 90, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4 },\n'.repeat(8)+'}\nlocal Shop = {\n'+'\t{ Name = "Blue lamp", Price = 30, Kind = "light" },\n'.repeat(12)+'}\nreturn A',rows=text.split('\n'),hide=F.tables(rows)
  assert.deepEqual(hide,[[3,10]]);const short=F.print(rows,hide)
  assert.match(short,/^local A = \{\n\tFrom = 0, ⋯3-10\n\}/);assert.equal((short.match(/Blue lamp/g)??[]).length,12)
})
async function server(t){
  const home=temp(t),{launcher}=require('./scripts/fake-studio.cjs'),c=new Client({name:'test',version:'1'})
  await c.connect(new StdioClientTransport({command:process.execPath,args:[path.join(__dirname,'rtkx.cjs'),'mcp','--tools','compact','--studio',launcher(home,{scripts:job.scripts})],env:{...process.env,HOME:home,USERPROFILE:home,RTKX_NO_UPDATE_CHECK:'1'},stderr:'ignore'}))
  t.after(()=>c.close());return {home,call:async a=>{const r=await c.callTool({name:'rtkx',arguments:a});return r.content[0].text}}
}
test('a long script comes in replies that Claude Code keeps in the conversation, and nothing is lost',async t=>{
  const {call}=await server(t),all=source('Machines'),rows=all.split('\n').length
  const one=await call({op:'studio',query:'Machines:1-'+rows}),next=/NEXT, in another call: (Machines:\d+-\d+)/.exec(one)[1];assert.ok(one.length<49000,one.length)
  const two=await call({op:'studio',query:next});assert.equal((one.split('\n').slice(1).join('\n')+'\n'+two.split('\n').slice(1).join('\n')).trim(),all.trim())
  const many=await call({op:'studio',query:'Harbor:1-700, Market:1-500, Weather:1-200, Harbor:1-20'});assert.ok(many.length<50500,many.length);assert.ok(many.includes('NOT SENT, one reply holds 47000 characters. Ask in another call: Market:1-500'));assert.ok(many.includes('Weather rows 1-200'))
  assert.match(await call({op:'studio',query:'Traffic.applyDoor0,Traffic.checkLamp1'}),/function Traffic\.applyDoor0[\s\S]*function Traffic\.checkLamp1/)
})
test('the whole of a data script names its tables, and a range is exact',async t=>{
  const {call}=await server(t),all=source('Moves').split('\n'),r=await call({op:'studio',query:'Moves:1-'+all.length})
  assert.ok(r.length<all.join('\n').length*.75);const [from,to]=/exact rows: Moves:(\d+)-(\d+)/.exec(r).slice(1).map(Number)
  assert.equal((await call({op:'studio',query:'Moves:'+from+'-'+to})).split('\n').slice(1).join('\n').trimEnd(),all.slice(from-1,to).join('\n'))
  for(const name of all.join('\n').match(/^Moves\.\w+(?= = \{)/gm))assert.ok(r.includes(name),name)
})
test('opened again nearly whole three times: from then on the script comes whole at once, without row numbers',async t=>{
  const {home,call}=await server(t),names=['Harbor','Market','Traffic'],o={home}
  for(const [i,n] of names.entries()){
    const r=said(await answer(studio('script_read',place.lined(source(n))),o)),id=/RTKX fold (F\w+)/.exec(r)[1];assert.ok(r.length<source(n).length*.65)
    const back=await call({op:'recall',id,query:'1:'+source(n).split('\n').length});assert.ok(back.includes(source(n).split('\n').slice(60,90).join('\n')))
    assert.equal(store.pays(o),i<2)
  }
  const r=said(await answer(studio('script_read',place.lined(source('Weather'))),o));assert.match(r,/^RTKX: rows 1-377, exact, row numbers left out\.\n/);assert.equal(r.split('\n').slice(1).join('\n'),source('Weather'))
  assert.equal(await answer(studio('script_read',place.lined(source('Weather'))),o),null,'asked again: exactly what Studio sent')
  // One in six is still closed, to notice a change of habit.
  let folds=0;for(let i=0;i<12;i++)if(/RTKX fold/.test(said(await answer(studio('script_read',place.lined(place.logic('Extra'+i,16,40+i))),o))))folds++
  assert.ok(folds>=1&&folds<=3,folds+' folds')
})
test('rows that the short view already has are named, and all come back when no context has it',async t=>{
  const {home,call}=await server(t),text='-- header\n'+Array.from({length:40},(_,i)=>'local setting'+i+' = "'+'word '.repeat(6)+i+'"').join('\n')+'\n'+source('Harbor'),r=said(await answer(studio('script_read',place.lined(text)),{home})),id=/fold (F\w+)/.exec(r)[1]
  const back=await call({op:'recall',id,query:'1:120'});assert.match(back,/⋯1-4\d exact in the short view above/);assert.doesNotMatch(back,/setting7 /);assert.ok(back.includes(text.split('\n').slice(60,75).join('\n').split('\n').at(-1)))
  await answer({hook_event_name:'SessionStart',source:'compact',session_id:'s'},{home});assert.match(await call({op:'recall',id,query:'1:120'}),/setting7 /)
})
test('the console with nothing new is one row, a new row shows it all',async t=>{
  const o={home:temp(t)},text='Harbor ready - Server - Harbor:20\n'.repeat(12)
  assert.equal(await answer(studio('get_console_output',text),o),null);assert.match(said(await answer(studio('get_console_output',text),o)),/Nothing new/)
  assert.equal(await answer(studio('get_console_output',text+'Harbor: attempt to index nil'),o),null);assert.equal(await answer(studio('get_console_output',text,{agent_id:'a'}),o),null)
})
const usage=(write,read,output=50)=>({input_tokens:2,cache_creation_input_tokens:write,cache_read_input_tokens:read,output_tokens:output,cache_creation:{ephemeral_1h_input_tokens:write,ephemeral_5m_input_tokens:0}})
function talk(file,{opened=120000}={}){
  const say=(id,u,...content)=>content.map(c=>({type:'assistant',message:{id,model:'claude-opus-5-6',usage:u,content:[c]}})),use=(id,name,input)=>({type:'tool_use',id,name,input}),result=(id,text)=>({type:'user',message:{content:[{type:'tool_result',tool_use_id:id,content:[{type:'text',text}]}]}})
  const code=source('Harbor'),list='- alone: does one thing\n'+Array.from({length:30},(_,i)=>'- big-plugin:skill-'+i+': '+'helps with many different subjects of the plugin '.repeat(4)).join('\n')
  const rows=[{type:'attachment',attachment:{type:'skill_listing',content:list,skillCount:31}},{type:'user',message:{content:'Fix the harbor'}},
    ...say('m1',usage(opened,0),{type:'text',text:'I will read it.'},use('t1','mcp__rtkx__rtkx',{op:'studio',query:'Harbor:1-718'}),use('t2','mcp__Roblox_Studio__script_read',{target_file:'game.ServerScriptService.Market'})),
    result('t1',code),result('t2',source('Market')),
    ...say('m2',usage(30000,opened),{type:'text',text:'Done.'}),{type:'assistant',isSidechain:true,message:{id:'x',model:'claude-opus-5-6',usage:usage(999999,0),content:[]}},
    {type:'system',subtype:'compact_boundary'},{type:'user',message:{content:'This session is being continued. '+'summary '.repeat(300)}},
    ...say('m3',usage(90000,50000),use('t3','mcp__rtkx__rtkx',{op:'studio',query:['Harbor:1-718']})),result('t3',code),...say('m4',usage(15000,140000),{type:'text',text:'Ready.'})]
  fs.writeFileSync(file,rows.map(r=>JSON.stringify(r)).join('\n')+'\nnot json\n');return file
}
test('the real cost of a conversation: opening, cache, summaries, what RTKX sent, and nothing private',async t=>{
  const home=temp(t),dir=path.join(home,'.claude','projects',T.slug(home));fs.mkdirSync(dir,{recursive:true});const file=talk(path.join(dir,'a.jsonl')),count=require('./token-counter.cjs').tokenCount,r=await T.read(file,{count})
  assert.equal(r.steps,4);assert.equal(r.summaries,1);assert.equal(r.openedWith,120002);assert.equal(r.newTokens,120000+30000+90000+15000+8);assert.equal(r.reread,120000+50000+140000)
  assert.deepEqual(r.readAgain,[{name:'Harbor',times:2}]);assert.equal(r.skills.by[0].plugin,'big-plugin');assert.equal(r.parts[0].name,'opening')
  const total=r.parts.reduce((n,p)=>n+p.percent,0);assert.ok(total>60&&total<=100.5,total);assert.ok(r.parts.find(p=>p.name==='rtkx').percent>5)
  const old=process.env.CLAUDE_CONFIG_DIR;delete process.env.CLAUDE_CONFIG_DIR;t.after(()=>{if(old!==undefined)process.env.CLAUDE_CONFIG_DIR=old})
  const text=await cost.command([],{home,cwd:home});assert.match(text,/4 passos, 1 resumo\n/);assert.match(text,/Abriu com 120\.002 tokens/);assert.match(text,/big-plugin \(30 skills/);assert.match(text,/Não é a sua fatura/);assert.doesNotMatch(text,/Fix the harbor|jsonl/)
  assert.equal(JSON.parse(await cost.command(['--days','2','--json'],{home,cwd:home,root:path.join(home,'.rtkx')})).steps,4)
  const b=await cost.brief(home,{home});assert.equal(b.openedWith,120002);assert.ok(b.rtkxPercentOfCost>5)
  await assert.rejects(cost.command(['--days','0'],{home}),/Use cost/);assert.match(await cost.command([],{home:path.join(home,'none')}),/Nenhuma conversa/)
  assert.equal(T.reread('claude-opus-5-6'),.05);assert.equal(T.reread('claude-fable-5-2'),.025);assert.equal(T.reread('claude-opus-4-1'),.1)
})
test('after a summary the scripts read whole are named once, in a few tokens',async t=>{
  const home=temp(t),file=talk(path.join(home,'a.jsonl')),r=await answer({hook_event_name:'SessionStart',source:'compact',session_id:'s',transcript_path:file},{home})
  assert.equal(r.hookEventName,'SessionStart');assert.match(r.additionalContext,/before this summary: Harbor\. /);assert.ok(require('./token-counter.cjs').tokenCount(r.additionalContext)<130)
  assert.equal(await answer({hook_event_name:'SessionStart',source:'compact',session_id:'s',transcript_path:path.join(home,'none.jsonl')},{home}),null);assert.equal(await answer({hook_event_name:'SessionStart',source:'startup'},{home}),null)
})
test('a heavy opening is told to the person once a day, and a light one never',t=>{
  const home=temp(t),file=talk(path.join(home,'a.jsonl')),e={session_id:'one',transcript_path:file},o={home,now:Date.UTC(2026,11,27,12)}
  assert.match(heavy(e,o),/primeira chamada.*120\.002 tokens de entrada .*120\.000 gravados, 2 diretos.*31 skills/);assert.equal(heavy(e,o),null);assert.equal(heavy({...e,session_id:'two'},o),null);assert.equal(heavy(e,{home,now:o.now+86400000}),null,'the same conversation is told once');assert.match(heavy({...e,session_id:'three'},{home,now:o.now+86400000}),/120\.002 tokens/)
  const light=temp(t);assert.equal(heavy({session_id:'l',transcript_path:talk(path.join(light,'b.jsonl'),{opened:30000})},{home:light}),null);assert.equal(heavy({...e,agent_id:'x'},{home:light}),null)
})

test('opening separates direct input, cache reads and writes without changing the default result',t=>{
  const home=temp(t),file=path.join(home,'start.jsonl')
  const row=(usage,model='model')=>({type:'assistant',message:{model,usage}})
  const entries=[{attachment:{type:'skill_listing',skillCount:23}},
    row({input_tokens:89000},'<synthetic>'),{...row({input_tokens:99999}),isSidechain:true},
    row({input_tokens:-1}),row({input_tokens:'wrong'}),row({input_tokens:0}),
    row({input_tokens:7,cache_read_input_tokens:50000,cache_creation_input_tokens:30005}),
    row({input_tokens:4})]
  fs.writeFileSync(file,'broken\n'+entries.map(e=>JSON.stringify(e)).join('\r\n'))
  assert.deepEqual(T.opening(file),{tokens:80012,skills:23})
  assert.deepEqual(T.opening(file,undefined,true),{tokens:80012,skills:23,read:50000,write:30005,direct:7})
  const msg=heavy({session_id:'first',transcript_path:file},{home})
  assert.match(msg,/80\.012.*50\.000 lidos do cache, 30\.005 gravados, 7 diretos.*23 skills/)
  assert.doesNotMatch(msg,/antes do seu pedido|relê tudo/)
})
test('opening stays bounded and accepts a direct-only first call at the warning threshold',t=>{
  const home=temp(t),file=path.join(home,'start.jsonl')
  fs.writeFileSync(file,JSON.stringify({type:'assistant',message:{usage:{input_tokens:80000}}}))
  assert.equal(T.opening(file,10),null)
  assert.deepEqual(T.opening(file,undefined,true),{tokens:80000,skills:0,read:0,write:0,direct:80000})
  assert.match(heavy({session_id:'first',transcript_path:file},{home}),/80\.000 diretos/)
})

test('startup diagnosis counts visible startup text only, simulates name-only and never returns content',async t=>{
  const home=temp(t),file=path.join(home,'opening.jsonl')
  const skill={type:'attachment',attachment:{type:'skill_listing',skillCount:3,content:'- art:one: long private description\n- art:two\n- core: helpful private details'}}
  const connector={type:'attachment',attachment:{type:'mcp_instructions_delta',addedBlocks:['private connector text']}}
  const call={type:'assistant',message:{usage:{input_tokens:5,cache_read_input_tokens:90000,cache_creation_input_tokens:10000}}}
  fs.writeFileSync(file,[skill,connector,{...skill,isSidechain:true},call,{...connector,attachment:{...connector.attachment,addedBlocks:['after the first call']}}].map(x=>JSON.stringify(x)).join('\n'))
  const r=T.startup(file,{count:s=>s.length})
  assert.deepEqual(r.usage,{tokens:100005,skills:3,read:90000,write:10000,direct:5})
  assert.equal(r.visible.connectors,'private connector text'.length)
  assert.equal(r.listed,3)
  assert.equal(r.groups.find(x=>x.group==='art').described,1)
  assert.equal(r.simulatedSavings,': long private description'.length+': helpful private details'.length)
  assert.doesNotMatch(JSON.stringify(r),/private|after the first call/)
  const j=JSON.parse(await cost.command(['--startup','--file',file,'--json'],{home}))
  assert.equal(j.previous,null);assert.equal(j.delta,null);assert.equal(j.usage.tokens,100005)
  assert.doesNotMatch(await cost.command(['--startup','--file',file],{home}),/private/)
})
test('startup cannot mistake large or incomplete blocks for measured savings',t=>{
  const home=temp(t),file=path.join(home,'opening.jsonl')
  fs.writeFileSync(file,JSON.stringify({type:'attachment',attachment:{type:'skill_listing',skillCount:1,content:'x'.repeat(262145)}})+'\n')
  assert.equal(T.startup(file),null)
  fs.appendFileSync(file,JSON.stringify({type:'assistant',message:{usage:{input_tokens:100}}})+'\n')
  const r=T.startup(file)
  assert.equal(r.limited,true);assert.equal(r.simulatedSavings,0);assert.equal(r.usage.tokens,100)
})
