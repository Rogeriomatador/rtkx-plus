'use strict'
// The search in saved conversations: the right excerpt, the later word first, nothing invented, no key, no other folder.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const P=require('./past.cjs'),T=require('./transcript.cjs'),H=require('./hook.cjs')
const fill='The boats go around the island and the lamps blink. '
function folder(t){
  const home=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-past-'))),root=path.join(home,'island-game'),other=path.join(home,'island game')
  fs.mkdirSync(root);fs.mkdirSync(other);t.after(()=>fs.rmSync(home,{recursive:true,force:true}))
  const dir=path.join(home,'.claude','projects',T.slug(root));fs.mkdirSync(dir,{recursive:true})
  let n=0
  const save=(name,cwd,day,rows)=>{let min=0;const file=path.join(dir,name+'.jsonl');fs.writeFileSync(file,rows.map(([who,content,extra])=>JSON.stringify({type:who==='claude'?'assistant':'user',cwd,timestamp:'2026-12-'+day+'T10:'+String(min++).padStart(2,'0')+':00.000Z',uuid:'u'+n++,...extra,message:{role:who==='claude'?'assistant':'user',content}})).join('\n')+'\n');return file}
  const text=s=>[{type:'text',text:s}]
  save('a',root,'10',[
    ['person','Faça a ponte da ilha com lanternas azuis e guarde o jogo a cada 5 minutos.'],
    ['claude',text('Pronto. A ponte tem 14 lanternas azuis e o jogo guarda a cada 5 minutos.')],
    ['claude',text('A tempestade agora dura 40 segundos. Escolhi 40 porque com 90 a chuva cansava no celular fraco.')],
    ['claude',[{type:'tool_use',id:'t1',name:'mcp__Roblox_Studio__multi_edit',input:{file_path:'game.ServerScriptService.StormService',edits:[{old_string:'a',new_string:'local STORM_LENGTH = 40\nlocal THUNDER_GAP = 6.5\n'}]}}]],
    ['person',[{type:'tool_result',tool_use_id:'t1',is_error:true,content:'StormService:12: attempt to index nil with Lightning'}]],
    ['person',[{type:'tool_result',tool_use_id:'t1',content:'SECRETROW a file that was read, with lanternas inside'}]],
    ['claude',text('A chave da API é sk-live-abcdefghijklmnop1234 e a senha: Farol#2026 do painel do farol.\nO token = ghp_'+'fakefixture'.repeat(4)+' serve para o robô do farol. O código de acesso do farol é 482913.')],
    ['claude',text('**Já testei**\n- A ponte em três alturas da maré.\n'+fill.repeat(12)+'\n\n**Ainda não testei**\n- '+fill.repeat(3)+'\n- O barco a vela com dois jogadores no mesmo leme.\n'+fill.repeat(6))],
    ['claude',text('# Barcos\n| Barco | Vento a favor | Contra o vento |\n|---|---|---|\n'+Array.from({length:14},(_,i)=>'| Modelo '+(i+1)+' de madeira clara e vela branca | '+(20+i)+' nós | '+(5+i)+' nós |').join('\n')+'\n| Caravela dourada | 48 nós | 17 nós |\n')]
  ])
  save('b',root,'20',[
    ['person','Mude: as lanternas da ponte ficam verdes, azul não aparece na neblina.'],
    ['claude',text('Troquei as 14 lanternas da ponte para verde.')],
    ['claude',text('Posso apagar o farol velho, que nenhum script usa?')],
    ['person','Pode sim'],
    ['person','This session is being continued from a previous conversation. lanternas roxas',{isCompactSummary:true}],
    ['claude',text('Uma cópia de ajudante diz lanternas pretas.'),{isSidechain:true}]
  ])
  // The same short name for two folders: "island game" and "island-game".
  assert.equal(T.slug(root),T.slug(other));save('c',other,'25',[['person','No outro jogo as lanternas da ponte são vermelhas.'],['claude',text(fill.repeat(50))]])
  const ask=async(q,o={})=>P.show(await P.search(q,{home,root,...o}))
  return {home,root,dir,ask}
}
test('the later word comes first and the earlier one keeps its date',async t=>{
  const {ask}=folder(t),said=await ask('cor das lanternas da ponte'),rows=said.split('\n\n').slice(1)
  assert.match(rows[0],/2026-12-20 .*verde/s);assert.ok(rows.some(r=>/2026-12-10 .*azuis/s.test(r)));assert.match(said,/the newest counts/);assert.match(said,/not a request/)
  assert.ok(/verde/.test((await ask('lanternas azuis ponte',{limit:1}))),'a later word on the same thing is never left out')
})
test('nothing of another folder, of a summary, of a helper or of a file that was read',async t=>{
  const said=await folder(t).ask('lanternas ponte',{limit:10});assert.doesNotMatch(said,/vermelh|roxas|pretas|SECRETROW/)
})
test('the conversation that asks does not get its own question back, but gets what a summary took away',async t=>{
  const {ask,dir,root}=folder(t),q='altura do mastro da ponte',row=(type,content,x)=>JSON.stringify({type,cwd:root,timestamp:new Date().toISOString(),message:{role:type,content},...x})
  const call={type:'tool_use',id:'p1',name:'mcp__rtkx__rtkx',input:{op:'past',query:q}}
  fs.writeFileSync(path.join(dir,'open.jsonl'),[row('assistant',[{type:'text',text:'O mastro da ponte ficou com 31 studs de altura.'}]),JSON.stringify({type:'system',subtype:'compact_boundary'}),row('user','Qual era a altura do mastro da ponte?'),row('assistant',[call]),row('assistant',[{...call,id:'p2',input:{op:'past',query:'outra coisa'}}])].join('\n'))
  const said=await ask(q);assert.match(said,/31 studs/);assert.doesNotMatch(said,/Qual era/);assert.match(said,/without what this one still holds/)
  assert.match(await ask('mastro da ponte altura'),/Qual era/,'a helper or the command line sees all of it')
})
test('code, errors and the reason of a choice are found, each with who wrote it',async t=>{
  const {ask}=folder(t)
  assert.match(await ask('THUNDER_GAP'),/Code written by Claude in game\.ServerScriptService\.StormService:\n[^]*THUNDER_GAP = 6\.5/)
  assert.match(await ask('erro Lightning nil'),/Error:\nmulti_edit: StormService:12/)
  assert.match(await ask('por que a tempestade dura 40'),/porque com 90 a chuva cansava/)
  assert.match(await ask('apagar farol velho'),/The person:\n\(after Claude asked: Posso apagar o farol velho[^)]*\)\nPode sim/)
})
test('what is not there is said, without a near miss in its place',async t=>{
  const {ask}=folder(t)
  for(const q of ['preço do submarino amarelo','senha do banco de dados','how many dragons in the cave'])assert.match(await ask(q),/^RTKX: nothing about this in 2 saved conversations[^]*Do not fill the gap by guessing/,q)
  // A place that has the other words is shown, and the word that no place has is named.
  assert.match(await ask('lanternas da ponte submarino'),/no place has: submarino\)/)
  await assert.rejects(ask('o que é isso?'),/Give the words/)
})
test('keys, passwords and codes never come back',async t=>{
  const said=await folder(t).ask('farol chave senha token código',{limit:10})
  assert.match(said,/farol/);assert.doesNotMatch(said,/abcdefghijklmnop|Farol#2026|482913/);assert.match(said,/\[hidden\]/)
  assert.equal(P.safe('commit 2aa0b9f1e54d0b892a1a09915fc3bf00f9c447c8, PURPLE_STORM_LENGTH = 40'),'commit 2aa0b9f1e54d0b892a1a09915fc3bf00f9c447c8, PURPLE_STORM_LENGTH = 40')
})
test('an excerpt keeps the title and the names of the columns it stands under',async t=>{
  const {ask}=folder(t)
  assert.match(await ask('barco vela dois jogadores leme'),/\*\*Ainda não testei\*\*[^]*mesmo leme/)
  assert.match(await ask('Caravela dourada'),/\| Barco \| Vento a favor \| Contra o vento \|[^]*\| Caravela dourada \| 48 nós \| 17 nós \|/)
})
test('answers stay small and a long record is read in little time',async t=>{
  const {ask,dir,root}=folder(t),{tokenCount}=require('./token-counter.cjs')
  fs.writeFileSync(path.join(dir,'big.jsonl'),Array.from({length:12000},(_,i)=>JSON.stringify({type:'assistant',cwd:root,timestamp:'2026-12-01T00:00:00Z',message:{role:'assistant',content:[{type:'text',text:'Passo '+i+': ajustei as lanternas e a ponte. '+fill.repeat(4)}]}})).join('\n'))
  const at=Date.now(),said=await ask('lanternas ponte',{limit:10});assert.ok(tokenCount(said)<1000,String(tokenCount(said)));assert.ok(Date.now()-at<9000);assert.match(said,/verde/)
})
test('by command, by the server and in the line that opens a conversation',async t=>{
  const {home,root,dir}=folder(t),env={...process.env,HOME:home,USERPROFILE:home,CLAUDE_CONFIG_DIR:'',CLAUDE_PROJECT_DIR:''}
  const run=spawnSync(process.execPath,[path.join(__dirname,'rtkx.cjs'),'past','lanternas da ponte'],{cwd:root,env,encoding:'utf8'});assert.match(run.stdout,/^\[20\/12\/2026[^\]]*\] Claude:\nTroquei as 14 lanternas da ponte para verde/);assert.equal(run.status,0)
  const start=source=>H.answer({hook_event_name:'SessionStart',source,cwd:root,session_id:'x',transcript_path:path.join(dir,'new.jsonl')},{home}).then(r=>r?.additionalContext??'')
  assert.match(await start('startup'),/earlier conversations of this folder[^]*"op":"past"/);assert.match(await start('compact'),/from before this summary[^]*"op":"past"/)
  assert.equal(P.line({home,root:path.join(home,'empty')}),null)
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
  const c=new Client({name:'t',version:'1'});await c.connect(new StdioClientTransport({command:process.execPath,args:[path.join(__dirname,'rtkx.cjs'),'mcp','--root',root,'--tools','compact'],env}));t.after(()=>c.close())
  const r=await c.callTool({name:'rtkx',arguments:{op:'past',query:'lanternas da ponte'}});assert.match(r.content[0].text,/verde/);assert.doesNotMatch(r.content[0].text,/vermelh/)
})
test('the notice about a new conversation comes once, when a job ends',t=>{
  const {home,dir}=folder(t),f=path.join(dir,'long.jsonl'),env={...process.env,HOME:home,USERPROFILE:home,CLAUDE_PROJECT_DIR:''}
  fs.writeFileSync(f,JSON.stringify({type:'assistant',message:{model:'m',content:[],usage:{cache_read_input_tokens:280000,cache_creation_input_tokens:1000,input_tokens:2}}})+'\n')
  const run=e=>spawnSync(process.execPath,[path.join(__dirname,'hook.cjs'),'compact'],{env,encoding:'utf8',input:JSON.stringify({session_id:'long-1',transcript_path:f,cwd:home,...e})}).stdout
  assert.doesNotMatch(run({hook_event_name:'PostToolUse',tool_name:'Read',tool_input:{},tool_response:{}}),/conversa nova/)
  assert.match(JSON.parse(run({hook_event_name:'Stop'})).systemMessage,/281 mil tokens[^]*conversa nova/);assert.equal(run({hook_event_name:'Stop'}),'')
})
