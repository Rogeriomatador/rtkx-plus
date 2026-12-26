'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {open,parseChat,aiSave,checker}=require('./vault.cjs'),{tokenCount}=require('./token-counter.cjs')
const dir=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-vault-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}
const CHAT='[12/03/2026, 14:22:01] Ana: Vamos lançar na sexta\n[12/03/2026, 14:23:10] Bruno: Combinado: 18h\nsegunda linha\n[13/03/2026, 09:00:00] Ana: O orçamento ficou em 500 reais'

test('chat exports keep every message, date, author and continuation line',()=>{
  const c=parseChat(CHAT)
  assert.deepEqual(c.people,['Ana','Bruno']);assert.equal(c.messages,3)
  assert.match(c.body,/## 2026-03-12\n\n- 14:22 \*\*Ana:\*\* Vamos lançar na sexta\n- 14:23 \*\*Bruno:\*\* Combinado: 18h\n {2}segunda linha/)
  assert.equal(c.last,'2026-03-13')
  assert.match(parseChat('12/03/26 14:22 - Ana: oi\n12/03/26 14:23 - Mensagens protegidas\n12/03/26 14:24 - Bia: olá').body,/2026-03-12/)
  assert.match(parseChat('3/25/26, 2:05 PM - Ana: hi\n3/26/26, 12:01 AM - Bob: yo').body,/2026-03-25[\s\S]*14:05[\s\S]*2026-03-26[\s\S]*00:01/)
  assert.deepEqual(parseChat('Ana: oi\nBia: tudo bem?\nAna: sim').people,['Ana','Bia'])
  assert.equal(parseChat('Título: algo\nUm texto comum sem conversa.\nOutra linha.\nMais uma.'),null)
})
test('vault files round-trip, survive outside edits and keep unknown properties',t=>{
  const root=dir(t),v=open('a',root)
  v.importChat('Lançamento',CHAT)
  assert.deepEqual(v.load().map(n=>n.title),['Ana','Bruno','Lançamento'])
  const file=path.join(v.dir,'Pessoas','Ana.md')
  fs.writeFileSync(file,'---\ntipo: pessoa\naliases: Aninha\n---\n\nDesigner. Prefere mensagem curta.\n')
  const ana=v.get('ana')
  assert.equal(ana.body,'Designer. Prefere mensagem curta.')
  v.save({title:'Ana Souza',type:'pessoa',body:ana.body},{previous:'Ana',rev:ana.rev})
  assert.match(fs.readFileSync(path.join(v.dir,'Pessoas','Ana Souza.md'),'utf8'),/aliases: Aninha/)
  assert.equal(fs.existsSync(file),false)
  assert.match(v.get('Lançamento').body,/\[\[Ana Souza\]\]/)
  assert.throws(()=>v.save({title:'bruno',body:''}),/Já existe/)
  assert.throws(()=>v.save({title:'Bruno',body:'x'},{previous:'Bruno',rev:'old'}),/mudou/)
  const b=v.get('Bruno');v.remove('Bruno',b.rev)
  assert.equal(v.get('Bruno'),undefined)
  assert.equal(fs.readdirSync(path.join(v.dir,'.lixeira')).length,1)
  for(const title of ['../fora','CON','a/b:c?','...'])v.save({title,body:'x'})
  assert.equal(v.get('../fora').title,'../fora')
  assert.deepEqual(fs.readdirSync(root),['vault-a'])
})
test('previous JSON notes are imported once and left untouched',t=>{
  const root=dir(t),old=path.join(root,'notes-a.json'),raw=JSON.stringify({revision:3,notes:[{title:'Ideia #1',body:'[[X]]'},{title:'B',body:'---\nnão é cabeçalho'}]})
  fs.writeFileSync(old,raw)
  const v=open('a',root)
  assert.equal(v.get('Ideia #1').body,'[[X]]');assert.equal(v.get('B').body,'---\nnão é cabeçalho')
  assert.equal(fs.readFileSync(old,'utf8'),raw)
  const n=v.get('B');v.remove('B',n.rev)
  assert.equal(open('a',root).get('B'),undefined)
})
test('search returns the answer inside budget, tolerates accents and stays silent without matches',t=>{
  const v=open('a',dir(t))
  const filler=Array.from({length:600},(_,i)=>`[12/03/2026, 10:${String(i%60).padStart(2,'0')}:00] ${i%2?'Ana':'Bruno'}: conversa comum número ${i}`).join('\n')
  v.importChat('Longa',filler+'\n'+CHAT)
  v.save({title:'Motor do jogo',type:'decisao',body:'Escolhemos Godot 4 porque exporta para celular.'})
  for(const budget of [100,200,400]){
    const r=v.search('qual foi o orcamento?',{budget})
    assert.ok(r.tokens<=budget,r.tokens+' > '+budget);assert.equal(r.tokens,tokenCount(r.text))
    assert.match(r.text,/500 reais/);assert.match(r.text,/2026-03-13/)
  }
  assert.match(v.search('por que godot').text,/celular/)
  assert.equal(v.search('zebra').text,'Nada no cofre.')
  const text=v.search('orçamento').text,line=+/(\d+) - 09:00/.exec(text)[1]
  assert.match(v.read('Longa',{start:line,end:line}),/500 reais/)
  assert.match(v.read('Longa',{budget:200}),/continua: start \d+ de \d+$/)
})
test('search finds synonyms, and the word itself still wins',()=>{
  const v=require('./vault.cjs').vault(null)
  v.save({title:'Roblox',body:'Os efeitos usam poucas peças.'})
  v.save({title:'Outro',body:'Nada a ver com isso.'})
  assert.deepEqual(v.search('vfx').notes,['Roblox'])
  v.save({title:'Lista',body:'O vfx fica na pasta certa.'})
  assert.equal(v.search('vfx').notes[0],'Lista')
})
test('AI writes append only, refuse secrets and flag notes whose files changed',t=>{
  const root=dir(t),project=path.join(root,'jogo');fs.mkdirSync(project)
  fs.writeFileSync(path.join(project,'a.gd'),'one')
  const ws=require('./workspace.cjs').workspace(project),v=open('a',root),check=checker(ws)
  aiSave(v,{title:'Pulo',type:'decisao',text:'Usa coyote time.',files:['a.gd']},ws)
  assert.doesNotMatch(v.search('pulo',{check}).text,/mudou/)
  fs.writeFileSync(path.join(project,'a.gd'),'two')
  assert.match(v.search('pulo',{check}).text,/mudou desde a nota: a\.gd/)
  assert.throws(()=>aiSave(v,{title:'Pulo',text:'troca'},ws),/append/)
  aiSave(v,{title:'Pulo',text:'Agora 0,1 s.',append:true},ws)
  assert.equal(v.get('Pulo').body,'Usa coyote time.\n\nAgora 0,1 s.');assert.equal(v.get('Pulo').by,'ia')
  assert.throws(()=>aiSave(v,{title:'K',text:'senha: abc12345'},ws),/senha/)
  assert.throws(()=>aiSave(v,{title:'K',text:'x',files:['../votes']},ws))
  v.save({title:'Wifi',body:'senha: abc12345\nrede casa'})
  assert.doesNotMatch(v.search('wifi').text+v.read('Wifi'),/abc12345/)
})
test('MCP exposes the vault only with a profile',async t=>{
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
  const home=dir(t),env={...process.env,HOME:home,USERPROFILE:home}
  const clients=[]
  const connect=async extra=>{
    const c=new Client({name:'t',version:'1'});clients.push(c)
    await c.connect(new StdioClientTransport({command:process.execPath,args:[path.join(__dirname,'rtkx.cjs'),'mcp','--tools','compact',...extra],env}));return c
  }
  try{
  const plain=await connect([]),c=await connect(['--memory','t','--meter','o200k_base'])
  const size=async c=>tokenCount(JSON.stringify((await c.listTools()).tools))+tokenCount(c.getInstructions())
  console.log('startup tokens',{plain:await size(plain),vault:await size(c)})
  assert.doesNotMatch(JSON.stringify(await plain.listTools()),/vault/)
  assert.ok(tokenCount(c.getInstructions())<=90)
  const call=async a=>(await c.callTool({name:'rtkx',arguments:a})).content[0].text
  assert.match(await call({op:'vault',note:{title:'Papo',type:'conversa',text:CHAT}}),/"people":2/)
  assert.match(await call({op:'vault',query:'orçamento'}),/500 reais/)
  assert.match(await call({op:'vault',title:'Papo',start:1,end:1}),/Participantes/)
  assert.match(await call({op:'vault'}),/one of/)
  assert.match(await call({op:'recall',title:'Papo'}),/with vault/)
  }finally{for(const c of clients)await c.close()}
})
