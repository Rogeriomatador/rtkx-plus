'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process')
const P=require('./pieces.cjs'),B=require('./brief.cjs'),{tokenCount}=require('./token-counter.cjs')
const temp=t=>{const d=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-piece-')));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}
const RING='local Ring = {}\nfunction Ring.play(at)\n\tlocal s = [[a ]=] b]] -- "x" \\ y\n\treturn at, s\nend\nreturn Ring'
// A Studio that keeps the scripts it is given.
const studio=(scripts,log=[])=>()=>({close:async()=>log.push('closed'),
  luau:async code=>{log.push(code);if(/return o\.ClassName/.test(code)){const n=/for _, n in \{([^}]*)\}/.exec(code)[1].replace(/[" ]/g,'').split(',').join('.');if(!scripts[n])throw Error('Studio: not found: '+n);return 'ModuleScript'}return 'placed'},
  call:async(name,a)=>({content:[{type:'text',text:(scripts[a.target_file.replace(/^game\./,'')]).split('\n').map((l,i)=>String(i+1).padStart(6)+'→'+l).join('\n')}]})})
test('a script of Studio is kept exactly, and placed in another game without the model writing it',async t=>{
  const home=temp(t),log=[],p=await P.add('blue-ring',{studio:['ReplicatedStorage.Ring'],about:'Anel azul de energia que gira',home,open:studio({'ReplicatedStorage.Ring':RING})})
  assert.equal(p.parts[0].text,RING);assert.equal(p.parts[0].kind,'ModuleScript')
  assert.deepEqual(await P.use('blue-ring',{into:'game.ServerScriptService.Effects',home,open:studio({},log)}),['ServerScriptService.Effects.Ring'])
  const code=log[0];assert.ok(code.includes('[==[\n'+RING+']==]'));assert.match(code,/already there/);assert.ok(code.indexOf('already there')<code.indexOf('Instance.new'));assert.match(code,/TryBeginRecording[\s\S]*FinishRecording/);assert.equal(log.at(-1),'closed')
})
test('files and chosen rows; nothing that exists is ever replaced on use',async t=>{
  const home=temp(t),cwd=path.join(home,'game');fs.mkdirSync(cwd);fs.writeFileSync(path.join(cwd,'menu.gd'),'a\nb\nc\nd\n')
  await P.add('shop-menu',{from:['menu.gd:2-3'],about:'Menu da loja com abas',home,cwd});assert.equal(P.read('shop-menu',{home}).parts[0].text,'b\nc\n')
  assert.deepEqual(await P.use('shop-menu',{to:'ui',home,cwd}),[path.join('ui','menu.gd')]);assert.equal(fs.readFileSync(path.join(cwd,'ui','menu.gd'),'utf8'),'b\nc\n')
  await assert.rejects(P.use('shop-menu',{to:'ui',home,cwd}),/already exists/)
  await assert.rejects(P.use('shop-menu',{into:'Workspace',home,open:studio({})}),/not Roblox code/)
  await assert.rejects(P.add('shop-menu',{from:['menu.gd:3-9'],about:'Menu da loja',home,cwd}),/has 5 rows/);await assert.rejects(P.add('../x',{from:['menu.gd'],about:'Menu da loja',home,cwd}),/3 to 40/)
  await assert.rejects(P.add('no-words',{from:['menu.gd'],home,cwd}),/--about/)
})
test('found by words with or without accents, and told in one short line',async t=>{
  const home=temp(t);fs.writeFileSync(path.join(home,'a.luau'),RING);assert.equal(P.line({home}),null)
  await P.add('sky-tear',{from:['a.luau'],about:'Rasgo no céu com raios roxos',home,cwd:home});await P.add('blue-ring',{from:['a.luau'],about:'Anel azul de energia',home,cwd:home})
  assert.deepEqual(P.find('quero um rasgo no ceu',{home}).map(p=>p.name),['sky-tear']);assert.deepEqual(P.find('menu',{home}),[])
  for(let i=0;i<14;i++)await P.add('extra-'+i,{from:['a.luau'],about:'Efeito extra numero '+i+' com muitas palavras para encher a linha toda',home,cwd:home})
  const l=P.line({home});assert.match(l,/6 more/);assert.ok(tokenCount(l)<280,String(tokenCount(l)))
})
test('a new conversation and a worker are told of the pieces, and drop takes one away',async t=>{
  const home=temp(t);fs.writeFileSync(path.join(home,'a.luau'),RING);await P.add('blue-ring',{from:['a.luau'],about:'Anel azul de energia',home,cwd:home})
  const run=(file,args,input)=>spawnSync(process.execPath,[path.join(__dirname,file),...args],{input,encoding:'utf8',cwd:home,env:{...process.env,HOME:home,USERPROFILE:home,CLAUDE_PROJECT_DIR:''}})
  const hook=x=>run('hook.cjs',['compact','rtkx-aviso'],JSON.stringify({session_id:'s',cwd:home,...x})).stdout
  assert.match(JSON.parse(hook({hook_event_name:'SessionStart',source:'startup'})).hookSpecificOutput.additionalContext,/blue-ring \(Anel azul de energia\)/)
  assert.match((await B.start({agent_type:'rtkx-work',session_id:'s',cwd:home},{home})).hookSpecificOutput.additionalContext,/blue-ring/);assert.equal(await B.start({agent_type:'Explore',session_id:'s',cwd:home},{home}),null)
  assert.match(run('rtkx.cjs',['piece']).stdout,/blue-ring · Anel azul de energia · a\.luau · 6 linhas/);assert.match(run('rtkx.cjs',['piece','use','blue-ring','--to','x']).stdout,/a\.luau/)
  assert.match(run('rtkx.cjs',['piece','drop','blue-ring']).stdout,/removida/);assert.equal(P.line({home}),null);assert.equal(run('rtkx.cjs',['piece','use','blue-ring','--to','y']).status,1)
})
