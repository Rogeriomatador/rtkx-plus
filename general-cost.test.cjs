'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const S=require('./slim.cjs'),K=require('./look.cjs'),I=require('./make/image.cjs'),H=require('./hook.cjs'),T=require('./transcript.cjs')
const temp=t=>{const d=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-gen-')));t.after(()=>fs.rmSync(d,{recursive:true,force:true,maxRetries:5,retryDelay:100}));return d}
const json=f=>JSON.parse(fs.readFileSync(f,'utf8')),write=(f,v)=>{fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,typeof v==='string'?v:JSON.stringify(v))}
// A conversation as the client keeps it: what was listed at the start, then the calls.
const about='Plans and checks the work of a team, with drawings, schedules and costs, and says when to use it.'
function talk(home,root,name,{uses=[],app=false,typed=''}={}){
  const att=a=>({type:'attachment',entrypoint:app?'claude-desktop':'cli',attachment:a}),skill=n=>'- '+n+': '+about
  const rows=[att({type:'skill_listing',skillCount:9,content:[...['a','b','c'].map(x=>skill('academy:'+x)),...['x','y'].map(x=>skill('daily:'+x)),skill('drafts'),skill('review'),skill('rtkx-roblox'),skill('anthropic-skills:pdf')].join('\n')}),
    att({type:'deferred_tools_delta',addedNames:[...Array.from({length:12},(_,i)=>'mcp__garden__plan_part_number_'+i),...Array.from({length:12},(_,i)=>'mcp__studio__do_part_number_'+i),'mcp__rtkx__rtkx',...Array.from({length:9},(_,i)=>'mcp__plugin_academy_files__file_action_'+i)]}),
    att({type:'agent_listing_delta',addedLines:['- academy:helper: '+about]}),att({type:'mcp_instructions_delta',addedNames:['garden','studio'],addedBlocks:['## garden\n'+about.repeat(6),'## studio\n'+about.repeat(6)]})]
  if(typed)rows.push({type:'user',message:{role:'user',content:'<command-name>/'+typed+'</command-name>'}})
  uses.forEach(([tool,input],i)=>rows.push({type:'assistant',message:{id:'m'+i,model:'claude-opus-5-5',usage:{input_tokens:2,cache_creation_input_tokens:i?500:60000,cache_read_input_tokens:i?60000:0,output_tokens:9},content:[{type:'tool_use',id:'t'+i,name:tool,input}]}}))
  if(!uses.length)rows.push({type:'assistant',message:{id:'m',model:'claude-opus-5-5',usage:{input_tokens:60000,output_tokens:9},content:[{type:'text',text:'ok'}]}})
  write(path.join(home,'.claude','projects',T.slug(root),name+'.jsonl'),rows.map(r=>JSON.stringify(r)).join('\n')+'\n'+' '.repeat(2000))
}
const shop=t=>{const home=temp(t),root=path.join(home,'game');fs.mkdirSync(root);write(path.join(home,'.claude','settings.json'),{enabledPlugins:{'academy@market':true,'daily@market':true}});return {home,root}}

test('slim names what the folder never used and keeps what it used, whoever called it',async t=>{
  const {home,root}=shop(t);for(const n of ['one','two','three'])talk(home,root,n,{uses:[['mcp__studio__do_part_number_1',{}],['Skill',{skill:'daily:x'}]],typed:'review'})
  const p=await S.plan({home,root})
  assert.deepEqual(p.off.map(g=>[g.plugin,g.skills,g.agents,g.tools,g.ids]),[['academy',3,1,9,['academy@market']]]);assert.deepEqual(p.idle.map(l=>l.name),['garden'])
  assert.deepEqual(p.shorter.map(s=>s.name).sort(),['anthropic-skills:pdf','drafts'],'a typed command counts as use, and RTKX stays');assert.ok(p.tokens>300&&!p.few)
  const text=S.render(p);assert.match(text,/plugin academy: 3 skills, 1 agentes, 9 ferramentas/);assert.match(text,/Nada mudou ainda/);assert.ok(!fs.existsSync(path.join(root,'.claude')),'looking changes nothing')
})
test('slim writes only this folder, keeps what was there, and undo gives it back',async t=>{
  const {home,root}=shop(t),file=path.join(root,'.claude','settings.local.json');talk(home,root,'one',{uses:[['mcp__studio__do_part_number_1',{}]]});talk(home,root,'two');talk(home,root,'three')
  const mine={permissions:{allow:['Bash(npm test)'],deny:['WebFetch']},skillOverrides:{drafts:'on'},env:{A:'1'}};write(file,mine);fs.mkdirSync(path.join(root,'.git'))
  const user=fs.readFileSync(path.join(home,'.claude','settings.json'),'utf8');await S.command(['--apply'],{home,cwd:root});const now=json(file)
  assert.equal(now.enabledPlugins['academy@market'],false);assert.equal(now.skillOverrides.drafts,'name-only');assert.deepEqual(now.deniedMcpServers,[{serverName:'garden'}]);assert.deepEqual(now.permissions,{allow:['Bash(npm test)'],deny:['WebFetch','mcp__garden']});assert.equal(now.env.A,'1')
  assert.equal(fs.readFileSync(path.join(home,'.claude','settings.json'),'utf8'),user,'the settings of every project stay');assert.match(fs.readFileSync(path.join(root,'.git','info','exclude'),'utf8'),/settings\.local\.json/)
  assert.deepEqual(S.hidden({home,root}),['academy','daily','garden'])
  const said=await H.answer({hook_event_name:'SessionStart',source:'startup',session_id:'s',cwd:root},{home});assert.match(said.additionalContext,/switched off in this folder because it never used them: academy, daily, garden\./);assert.ok(said.additionalContext.split('\n')[0].length<260)
  now.skillOverrides.review='off';write(file,now)// The person changed one later.
  assert.match(await S.command(['--undo'],{home,cwd:root}),/voltaram/);assert.deepEqual(json(file),{...mine,skillOverrides:{drafts:'on',review:'off'}});assert.deepEqual(S.hidden({home,root}),[])
  // Only the line about the earlier conversations of the folder is left.
  assert.doesNotMatch((await H.answer({hook_event_name:'SessionStart',source:'startup',session_id:'s',cwd:root},{home})).additionalContext,/switched off/)
})
test('slim removes the file that it made, keeps names on request, and refuses the user folder',async t=>{
  const {home,root}=shop(t);talk(home,root,'one');talk(home,root,'two');talk(home,root,'three')
  await S.command(['--apply','--keep','academy,garden'],{home,cwd:root});const f=path.join(root,'.claude','settings.local.json');assert.ok(!('academy@market' in json(f).enabledPlugins));assert.ok(!JSON.stringify(json(f)).includes('garden'))
  await S.command(['--undo'],{home,cwd:root});assert.ok(!fs.existsSync(f));await assert.rejects(S.command(['--apply'],{home,cwd:home}),/pasta do usuário/);assert.match(await S.command([],{home:temp(t),cwd:root}),/Nenhuma conversa/)
  write(f,'{ broken');await assert.rejects(S.command(['--apply'],{home,cwd:root}),/Não consegui ler/);assert.equal(fs.readFileSync(f,'utf8'),'{ broken')
})
test('a folder with little history is judged by every folder, and in the app the text of a connector is not promised',async t=>{
  const {home,root}=shop(t),other=path.join(home,'other');talk(home,other,'one',{uses:[['mcp__garden__plan_part_number_1',{}]]});talk(home,root,'new',{app:true})
  const p=await S.plan({home,root});assert.ok(p.few);assert.deepEqual(p.idle.map(l=>l.name),['studio'],'garden was used elsewhere');assert.match(S.render(p),/No aplicativo, as instruções destes conectores continuam entrando .*studio/)
})

const paint=(w,h,f)=>{const rgb=new Uint8Array(w*h*3);for(let y=0;y<h;y++)for(let x=0;x<w;x++)rgb.set(f(x,y),(y*w+x)*3);return {w,h,rgb}}
// A neutral scene: hills, a sun and a tower. seed moves one small thing.
const scene=(w,h,seed=0)=>paint(w,h,(x,y)=>{const u=x/w,v=y/h,hill=.62+.12*Math.sin(u*9)+.05*Math.sin(u*31);if(Math.hypot(x-w*.8,y-h*.2)<h*.08)return [250,220,120];if(Math.abs(u-.35)<.05&&v>.25&&v<.8)return (Math.floor(y/22)+Math.floor(x/30))%2?[150,140,150]:[120,112,124];if(seed&&Math.hypot(x-w*.6,y-h*.85)<18)return [230,40,60];return v>hill?[60+90*(v-hill),130-40*u,70]:[90+120*v,150+70*v,230]})
const b64=p=>I.png(p,true).toString('base64'),size=d=>{const p=I.decode(Buffer.from(d,'base64'));return [p.w,p.h]}
test('the price of a picture follows the public table',()=>{
  for(const [w,h,high,low] of [[200,200,64,64],[1000,1000,1296,1296],[1092,1092,1521,1521],[1920,1080,2691,1560],[2000,1500,3888,1564],[3840,2160,4784,1560]]){assert.equal(K.tokens(w,h),high,w+'x'+h);assert.ok(Math.abs(K.tokens(w,h,false)-low)<=24,w+'x'+h+' '+K.tokens(w,h,false))}
})
test('a scene gets smaller, small letters keep their size, and a plain border goes away',()=>{
  const v=K.view(scene(1512,840));assert.ok(v.cost<v.full*.65&&v.cost>v.full*.3,v.cost+' of '+v.full);assert.match(v.said,/^the part 0,\d+,1512,\d+ of 1512 x 840, the rest is plain, at \d+% of the size$/)
  const page=paint(1400,840,()=>[250,250,250]);for(let y=16;y<820;y+=16)I.text(page,'THE PRICE OF ITEM 128 IS 47.50 AND THE ORDER SHIPS IN 3 DAYS TO THE GARDEN STORE NEAR THE BRIDGE AND THE TOWER',12,y,2,[20,20,30]);assert.ok(K.letters(page)>.1,'letters '+K.letters(page));const w=K.view(page);assert.ok(w.whole||w.p.w===w.part[2]-w.part[0],'letters are never made smaller')
  const small=paint(1512,840,(x,y)=>x>600&&x<900&&y>300&&y<600?((x>>4)+(y>>4)&1?[200,60,60]:[60,60,200]):[128,128,130]),s=K.view(small);assert.deepEqual([s.p.w,s.p.h],[s.part[2]-s.part[0],s.part[3]-s.part[1]],'cut, not made smaller');assert.ok(s.cost<s.full*.2)
})
test('pixel art loses no square, and a call that writes files keeps its own answer',async t=>{
  const home=temp(t),pick=(x,y)=>(x*7+y*13+(x*y%5)*3)%4,colors=[[20,20,30],[200,60,60],[60,160,90],[240,220,150]],art=paint(1024,1024,(x,y)=>colors[pick(x>>4,y>>4)]);assert.equal(K.squares(art),16)
  const v=K.view(art);assert.equal(v.p.w%64,0);const m=v.p.w/64;assert.ok(v.cost<v.full*.45);for(let y=0;y<64;y++)for(let x=0;x<64;x++){const o=((y*m+1)*v.p.w+x*m+1)*3;assert.deepEqual([...v.p.rgb.subarray(o,o+3)],colors[pick(x,y)])}
  assert.match(v.said,/^all of 64 x 64 squares, each one with \d+ points instead of 16$/);assert.equal(K.squares(scene(1512,840)),0)
  const r=await H.answer({hook_event_name:'PostToolUse',session_id:'p',tool_name:'mcp__art__generate_game_art',tool_input:{},tool_response:[{type:'text',text:'{"id":1}'},{type:'image',source:{type:'base64',media_type:'image/png',data:b64(art)}}]},{home});assert.equal(r.updatedToolOutput[0].text,'{"id":1}');assert.equal(r.updatedToolOutput.length,3)
})
test('the same picture again is words, a small change is only its part, and one more Read is the whole file',t=>{
  const home=temp(t),dir=temp(t),f=n=>path.join(dir,n),read=(file,key='s')=>H.pictures({session_id:key,tool_name:'Read',tool_input:{file_path:file},tool_response:{type:'image',file:{base64:fs.readFileSync(file).toString('base64'),type:'image/png'}}},{home})
  fs.writeFileSync(f('a.png'),I.png(scene(1512,840),true));fs.writeFileSync(f('b.png'),I.png(scene(1512,840,1),true))
  const a=read(f('a.png'));assert.ok(size(a.updatedToolOutput.file.base64)[0]<1300);assert.equal(a.updatedToolOutput.type,'image');assert.match(a.additionalContext,/For the whole picture Read the same file again\.$/)
  assert.equal(read(f('a.png')),null,'asked again: whole')
  const b=read(f('b.png'));assert.match(b.additionalContext,/only the part that changed since the last picture, \d+,\d+,\d+,\d+ of 1512 x 840/);const [w,h]=size(b.updatedToolOutput.file.base64);assert.ok(w<140&&h<140)
  const shot=(scn,input={camera_position:[1,2,3]},name='mcp__Roblox_Studio__screen_capture')=>H.pictures({session_id:'c',tool_name:name,tool_input:input,tool_response:[{type:'text',text:'ok'},{type:'image',source:{type:'base64',media_type:'image/png',data:b64(scn)}}]},{home})
  assert.ok(shot(scene(1512,840)).updatedToolOutput.some(c=>c.type==='image'));const again=shot(scene(1512,840));assert.ok(!again.updatedToolOutput.some(c=>c.type==='image'));assert.match(again.updatedToolOutput[1].text,/the same as the last one/)
  K.forget({session:'c'},{home});assert.ok(shot(scene(1512,840)).updatedToolOutput.some(c=>c.type==='image'),'after a summary it comes again')
  assert.equal(shot(scene(1512,840),{}),null,'points of a click are read from this one');assert.equal(H.PICTURE.test('mcp__computer-use__screenshot'),false);assert.equal(H.PICTURE.test('mcp__Claude_Browser__screenshot'),false);assert.ok(H.PICTURE.test('mcp__Blender__get_viewport_screenshot'))
  assert.equal(K.picture(I.png(scene(1512,840)).toString('base64'),{key:'own',home}),null,'a sheet that RTKX made keeps its size')
  const n=K.totals({home});assert.ok(n.looks>=4&&n.tokens>2000)
})
test('a render brings its picture, and only a new file of that call',async t=>{
  const home=temp(t),dir=temp(t),file=path.join(dir,'view one.png');fs.writeFileSync(file,I.png(scene(1512,840),true))
  const call=(name,input,text)=>H.answer({hook_event_name:'PostToolUse',session_id:'r',tool_name:'mcp__Blender__'+name,tool_input:input,tool_response:[{type:'text',text}]},{home}),told=JSON.stringify({status:'ok',result:{filepath:file}})
  const r=await call('render_viewport_to_path',{output_path:file},told);assert.equal(r.updatedToolOutput.length,3);assert.equal(r.updatedToolOutput[0].text,told);assert.match(r.updatedToolOutput[1].text,/view one\.png is below, no Read needed: the part .* of 1512 x 840/);assert.equal(r.updatedToolOutput[2].type,'image')
  assert.equal(await call('execute_blender_code',{code:'print(1)'},told),null);const c=await call('execute_blender_code',{code:'bpy.ops.render.render(write_still=True)'},told);assert.match(c.updatedToolOutput[1].text,/shows the same as the last picture above/)
  const old=new Date(Date.now()-600000);fs.utimesSync(file,old,old);assert.equal(await call('render_viewport_to_path',{},told),null,'an old file is not the result of this call')
})
test('a long log loses only what repeats, and a file that is read stays exact',()=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-gen-'));try{
    const log=['start',...Array.from({length:300},(_,i)=>'[12:00:'+String(i%60).padStart(2,'0')+'] building part '+i+' of 300 done'),'ERROR: bridge.lua:12 missing end','finished'].join('\n'),ask=(command,out=log)=>H.wide({session_id:'l',tool_name:'Bash',tool_input:{command},tool_response:{stdout:out,stderr:'',interrupted:false}},{home})
    const r=ask('npm run build');assert.ok(r.updatedToolOutput.stdout.length<log.length*.2);assert.match(r.updatedToolOutput.stdout,/ERROR: bridge\.lua:12 missing end/);assert.equal(r.updatedToolOutput.interrupted,false)
    for(const c of ['cat build.log','sed -n 1,400p a.js','git diff'])assert.equal(ask(c),null,c);assert.equal(ask('npm test',Array.from({length:200},(_,i)=>'row '+Math.sin(i)+' '+(i*7919%1000)+' word'+(i*31%97)).join('\n')),null)
  }finally{fs.rmSync(home,{recursive:true,force:true})}
})
test('a very long conversation is told to the person once',t=>{
  const home=temp(t),f=path.join(home,'t.jsonl'),row=n=>JSON.stringify({type:'assistant',message:{usage:{cache_read_input_tokens:n,cache_creation_input_tokens:10,input_tokens:1}}})
  write(f,row(90000));const e={session_id:'conversation-1',transcript_path:f};assert.equal(H.long(e,{home}),null);write(f,row(90000)+'\n'+row(262000)+'\n');assert.match(H.long(e,{home}),/262 mil tokens/);assert.equal(H.long(e,{home}),null);assert.equal(H.long({...e,agent_id:'a',session_id:'x'},{home}),null)
})
