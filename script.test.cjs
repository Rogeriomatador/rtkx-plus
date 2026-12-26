'use strict'
// A short request gives a short plan, and the blocks that do the hard part hold against cheats, failures and spam.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const S=require('./script.cjs'),L=require('./luau-check.cjs'),{tokenCount}=require('./token-counter.cjs'),stage=require('./scripts/play.cjs'),skip=!stage.has()&&'the luau program is not here'
const cli=async(argv,o={})=>{let out='';await S.command(argv,{log:s=>out+=s+'\n',...o});return out},folder=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-script-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}
const scene=n=>stage.play(fs.readFileSync(path.join(__dirname,'scripts/scenes',n+'.luau'),'utf8')).join('\n')
test('the plan for a request is short, in any of the two languages, and names tested blocks',async()=>{
  for(const [q,block] of [['uma espada que corta e deixa rastro','Combat'],['save the coins of the player','Data'],['partida com rodadas e vencedor','Round'],['checkpoint do parkour e lava','Zone'],['um rasgo no ar','Tear'],['água que mexe quando a mão passa','Water'],['vento nas árvores','Wind'],['explosão mágica','Burst']]){const p=await cli(['plan',q]);assert.match(p,new RegExp('script add [\\w ]*'+block),q);assert.ok(tokenCount(p)<=760,q+' '+tokenCount(p))}
  const none=await cli(['plan','zzz']);assert.match(none,/No ready block/);assert.match(none,/The server owns/)
})
test('blocks go to the project with what they need, and what the person changed stays',async t=>{
  const root=folder(t);fs.mkdirSync(path.join(root,'src/shared'),{recursive:true});fs.writeFileSync(path.join(root,'default.project.json'),JSON.stringify({name:'x',tree:{$className:'DataModel',ReplicatedStorage:{Shared:{$path:'src/shared'}}}}))
  const a=await cli(['add','Combat'],{root}),dir=path.join(root,'src/shared/Blocks');assert.deepEqual(fs.readdirSync(dir).sort(),['Burst.luau','Combat.luau','Net.luau','Trail.luau']);assert.ok(tokenCount(a)<160,'the source never comes back to the model: '+a)
  fs.appendFileSync(path.join(dir,'Net.luau'),'-- mine\n');const b=await cli(['add','Combat','Data'],{root});assert.match(b,/Net/);assert.match(fs.readFileSync(path.join(dir,'Net.luau'),'utf8'),/-- mine/);assert.ok(fs.existsSync(path.join(dir,'Data.luau')))
  await assert.rejects(cli(['add','Nothing'],{root}),/No block "Nothing"/);await assert.rejects(cli(['fly']),/Unknown command/)
})
test('every block passes the check of old and slow Luau, and starts with its manual',async()=>{
  for(const n of stage.names()){const {notes}=await L.check(fs.readFileSync(path.join(__dirname,'blocks',n+'.luau'),'utf8'));assert.deepEqual(notes,[],n);const m=await cli(['show',n]);assert.match(m,new RegExp('^'+n));assert.ok(tokenCount(m)<=230,n+' '+tokenCount(m))}
})
test('effects run in the stand-in and leave nothing behind',{skip},()=>{
  const film=require('./scripts/film.cjs'),last=n=>film.play(path.join(__dirname,'scripts/scenes',n+'.luau'),8).shots,tear=last('rasgo'),hand=last('mao');assert.ok(Math.max(...tear.map(s=>s.items.length))>100);assert.equal(tear.at(-1).items.length,0,'the tear is gone');assert.ok(hand.some(s=>s.items.some(i=>i[0]==='MESH')),'the surface of the water moves')
  for(const s of [...tear,...hand])for(const i of s.items)assert.ok(!/nan|inf/i.test(i.join(' ')),i[0])
})
test('network: only what the server expects gets in, and only so many times',{skip},()=>{const o=scene('rede');assert.match(o,/got 6\b/);assert.match(o,/too many 9\d/);assert.match(o,/value \d/);assert.doesNotMatch(o,/ERROR/)})
test('saves: failures are tried again, a locked or unreadable save is never written over',{skip},()=>{const o=scene('dados');assert.match(o,/add true too much false 15 15/);assert.match(o,/saved 15 lock\s*$/m);assert.match(o,/ready\? false/);assert.match(o,/kicked true data untouched/);assert.doesNotMatch(o,/ERROR/)})
test('a weapon: one swing one hit, no hit from behind, through a team, from the dead or by messages alone',{skip},()=>{
  const o=scene('espada');assert.match(o,/not in hand 100 100 100/);assert.match(o,/one swing 75 100 100/);assert.match(o,/trail after click 0\.0[0-3]/);assert.match(o,/spam 1 s (?:10|25|50) 100 100/);assert.match(o,/dead hits 0/);assert.ok(Number(/5 s of clicks: damage (\d+)/.exec(o)[1])<=300);assert.doesNotMatch(o,/ERROR/)
})
test('a server that closes waits for every save, and a Studio that cannot save still plays',{skip},()=>{
  const o=scene('fecha');assert.match(o,/closed in time true 10 20 30\s*$/m);assert.doesNotMatch(o,/ERROR/);const s=scene('estudio');assert.match(s,/cannot save, so nothing is kept/);assert.match(s,/plays true 7 7/);assert.match(s,/kicked closes true|kicked nil closes true/);assert.doesNotMatch(s,/ERROR/)
})
test('walls stop a blow, slow limits work, broken letters stay out, and the script of the player goes on',{skip},()=>{const o=scene('parede');for(const x of [/server is ready true/,/behind a wall 100/,/through a curtain 75/,/in the open 50/,/slow messages 1\b/,/tall avatar 1\b/])assert.match(o,x);assert.doesNotMatch(o,/ERROR/)})
test('rounds go on after a death, a player who leaves and an error of the game',{skip},()=>{const o=scene('ronda');assert.match(o,/finish last 1 Caio/);assert.match(o,/finish time 2/);assert.match(o,/bug in the game/);assert.match(o,/rounds 2/);assert.doesNotMatch(o,/ERROR/)})
test('zones: no checkpoint is skipped, lava hurts, and a new life starts at the last one',{skip},()=>{const o=scene('zona');assert.match(o,/^LOG skip\s*$|LOG skip nil/m);assert.match(o,/reached 1[\s\S]*reached 2/);assert.match(o,/back at 40/);assert.doesNotMatch(o,/ERROR/)})
test('the test for the real Studio passes in the stand-in, from the first block to the last checkpoint',{skip},()=>{
  const r=f=>fs.readFileSync(path.join(__dirname,'scripts',f),'utf8'),o=stage.play(r('scenes/studio.luau'),{scripts:{server:r('studio/server.luau'),client:'local WAIT = 15\n'+r('studio/client.luau')}}).join('\n')
  assert.doesNotMatch(o,/^FAIL|ERROR/m);assert.equal(o.match(/^ok /gm).length,21);assert.match(o,/done\s+true\s+rastros rasgo impactos agua/)
})
test('the test for the real Studio stops at a place that has something of someone, and reads as few lines',async t=>{
  const {test:run,playing,between}=require('./scripts/studio-test.cjs'),out=folder(t),plainText=s=>({content:[{type:'text',text:s}]}),text=s=>plainText('Result: <<RTKX\n'+s+'\nRTKX>> (0.1 s)'),log=[]
  const fake=first=>{const sent=[];let play=false,turn=0;return {sent,listTools:async()=>({tools:[{name:'execute_luau',inputSchema:{properties:{code:{},studio_id:{},datamodel_type:{}},required:['code','datamodel_type','studio_id']}},{name:'start_stop_play',inputSchema:{properties:{is_start:{type:'boolean'},studio_id:{}}}},{name:'screen_capture',inputSchema:{properties:{studio_id:{},capture_id:{type:'string'}},required:['studio_id','capture_id']}}]}),
    callTool:async({name,arguments:a})=>{sent.push([name,a]);if(name==='list_roblox_studios')return plainText('{"studios":[{"id":"7"}]}');assert.equal(a.studio_id,'7');if(name==='start_stop_play'){play=a.is_start;return text('')}if(name==='screen_capture'){assert.equal(typeof a.capture_id,'string');return {content:[{type:'image',mimeType:'image/png',data:'iVBORw0KGgo='}]}}
      if(a.code.includes('local ONLY_LOOK'))return text(first);if(a.datamodel_type==='Server'){assert.ok(play);return text(++turn<3?'WAIT\nok one':'DONE\nok one\nok two')}if(a.datamodel_type==='Client')return text(a.code.includes('SetAttribute')?'':turn===1?'rasgo':'');if(a.code.includes('GetBoundingBox'))return text('ok smooth models have a shape: 9 copies, 0 empty');if(a.code.includes('IgnoreWater'))return text('ok path over the ground: 9 of 9 in sight');return text(/put2/.test(a.code)?'ok scripts can be written: 10 blocks':'RTKX teste: 9 pieces, with smooth models')}}}
  const busy=fake('STOP this place is published');await assert.rejects(run({client:busy,out,log:s=>log.push(s)}),/STOP this place is published/);assert.equal(busy.sent.filter(x=>x[0]==='execute_luau').length,1,'nothing else is sent')
  const c=fake('ok Studio: 0.751'),r=await run({client:c,out,log:()=>{},make:()=>({files:[{name:'a.luau',data:Buffer.from('return 1').toString('base64')}]})});assert.equal(r.bad,0,r.lines.join('\n'));assert.deepEqual(r.pics.map(f=>path.basename(f)),['mapa.png','rasgo.png']);assert.match(r.lines.at(-1),/ALL PASSED, 7 ok/);assert.equal(c.sent.filter(x=>x[0]==='start_stop_play').map(x=>x[1].is_start).join(),'true,false');assert.ok(tokenCount(r.lines.join('\n'))<200)
  assert.deepEqual(playing({properties:{mode:{type:'string',enum:['start_play','run_server','stop']}}},true),{mode:'start_play'});assert.deepEqual(playing({properties:{mode:{type:'string',enum:['start_play','stop']}}},false),{mode:'stop'});assert.equal(playing({properties:{x:{type:'string'}}},true),null)
  assert.equal(between('{"result":"<<RTKX\\nok a\\nok \\"b\\"\\nRTKX>>"}'),'ok a\nok "b"');assert.throws(()=>between('ok'),/does not know/);const odd={...fake('x'),callTool:async({name})=>plainText(name==='list_roblox_studios'?'{"studios":[{"id":"7"}]}':'ok')};await assert.rejects(run({client:odd,out,log:()=>{}}),/does not know/)
})
