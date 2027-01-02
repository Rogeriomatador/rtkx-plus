'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),Q=require('./qa-intelligence.cjs')
const b=(text,extra={})=>({name:text+'Button',text,path:'PlayerGui.Screen.'+text,x:100,y:100,active:true,hit:true,...extra})
const s=(patch={})=>({ready:true,loaded:true,camera:'Custom',viewport:{x:800,y:600},character:true,health:100,walkSpeed:16,screens:[],labels:[],buttons:[],...patch})
const label=text=>({name:'Title',text,path:'PlayerGui.Main.Title'})
const cut=()=>s({camera:'Scriptable',labels:[label('Cutscene')],buttons:[b('Pular')]})
const lobby=()=>s({labels:[label('Lobby')],buttons:[b('Settings'),b('Inventory')]})
const response=x=>({content:[{type:'text',text:'RTKX_QA_JSON:'+JSON.stringify(x)}]})
test('detects cutscene, localized skip, preroll loading and top-down camera without guessing',()=>{
 let c=Q.classify(cut());assert.equal(c.state,'cutscene');assert.equal(c.skip.length,1)
 assert.equal(Q.next(Q.newRun('a'),c).kind,'recommend_skip')
 assert.equal(Q.next(Q.newRun('a'),c,{allowSkip:true}).kind,'skip')
 assert.equal(Q.classify(s({camera:'Scriptable'})).state,'unknown')
 assert.equal(Q.classify(s({camera:'Scriptable',labels:[label('Loading')],buttons:[b('Skip')]})).state,'loading')
 assert.equal(Q.classify(s({screens:['CutsceneGui']})).state,'playable_unknown')
})
test('rejects hidden, occluded, out-of-viewport, purchase and ambiguous skip',()=>{
 for(const patch of [{hit:false},{active:false},{x:900},{path:'PlayerGui.Shop.Skip'},{text:'Skip purchase'},{text:'Buy skip'}]){
  const c=Q.classify(s({camera:'Scriptable',labels:[label('Cutscene')],buttons:[b('Skip',patch)]}));assert.equal(c.skip.length,0);assert.notEqual(Q.next(Q.newRun('a'),c,{allowSkip:true}).kind,'skip')
 }
 const c=Q.classify(s({camera:'Scriptable',labels:[label('Cutscene')],buttons:[b('Skip'),b('Pular')]}));assert.equal(Q.next(Q.newRun('a'),c,{allowSkip:true}).kind,'inspect')
 assert.equal(Q.next(Q.newRun('a'),Q.classify({...cut(),truncated:true}),{allowSkip:true}).kind,'inspect')
})
test('post-click transition required; no repeated skip; report distinguishes observation from pass',()=>{
 const r=Q.newRun('a');let c=Q.track(r,Q.classify(cut())),a=Q.next(r,c,{allowSkip:true});Q.confirm(r,c,a);assert.equal(Q.next(r,c,{allowSkip:true}).kind,'wait')
 for(let i=0;i<3;i++)Q.track(r,Q.classify(cut()));assert.equal(r.coverage.skip,'blocked');assert.notEqual(Q.next(r,c,{allowSkip:true}).kind,'skip')
 const k=Q.newRun('a');c=Q.track(k,Q.classify(cut()));a=Q.next(k,c,{allowSkip:true});Q.confirm(k,c,a);Q.track(k,Q.classify(lobby()));assert.equal(k.coverage.skip,'verified_transition');assert.equal(k.coverage.lobby,'observed');assert.equal(k.coverage.match,'unobserved');assert.match(Q.report(k).verdict,/PARTIAL/)
})
test('safe menu exploration before gameplay with confirmed open and close',()=>{
 const r=Q.newRun('a');let c=Q.track(r,Q.classify(lobby())),a=Q.next(r,c,{allowExplore:true});assert.equal(a.target,'settings');Q.confirm(r,c,a)
 c=Q.track(r,Q.classify(s({labels:[label('Lobby'),label('Settings')],buttons:[b('Close')]})));assert.equal(r.coverage.settings,'observed_open');a=Q.next(r,c,{allowExplore:true});assert.equal(a.kind,'close');Q.confirm(r,c,a)
 c=Q.track(r,Q.classify(lobby()));assert.equal(r.coverage.settings,'verified_open_close');assert.equal(Q.next(r,c,{allowExplore:true}).target,'inventory')
})
test('recognizes tutorial, results, menu, lobby and match without assuming a genre',()=>{
 for(const [text,state] of [['Como jogar','tutorial'],['Victory','results'],['Menu principal','menu'],['Waiting for players','lobby'],['Match in progress','match']])assert.equal(Q.classify(s({labels:[label(text)]})).state,state)
})
test('controller uses fresh official Client observations, one click, and verifies result',async()=>{
 const calls=[],seq=[cut(),cut(),lobby()];const qa=Q.createController({call:async(n,a)=>{calls.push([n,a]);if(n==='list_roblox_studios')return {content:[{text:JSON.stringify({studios:[{id:'s',mode:'Play'}]})}]};if(n==='execute_luau'){assert.equal(a.datamodel_type,'Client');assert.equal(a.code,Q.PROBE);return response(seq.shift())}if(n==='user_mouse_input')return {content:[{text:'Success'}]};throw Error(n)}})
 const run=await qa({action:'begin',studio_id:'s'});const r=await qa({action:'step',runId:run.runId,allowSkip:true});assert.equal(r.report.coverage.skip,'verified_transition');assert.equal(calls.filter(x=>x[0]==='user_mouse_input').length,1);assert.equal(calls.filter(x=>x[0]==='execute_luau').length,3);assert.equal((await qa({action:'report',runId:run.runId})).actions,1)
})
test('changed target between observations fails closed; Edit never clicked',async()=>{
 let clicks=0,j=0,mode='Play';const qa=Q.createController({call:async(n,a)=>n==='list_roblox_studios'?{content:[{text:JSON.stringify({studios:[{id:'s',mode}]})}]}:n==='execute_luau'?response(j++===0?cut():s({camera:'Scriptable',labels:[label('Cutscene')],buttons:[b('Pular',{x:200})]})):(clicks++,{content:[]})})
 const run=await qa({action:'begin',studio_id:'s'});await assert.rejects(qa({action:'step',runId:run.runId,allowSkip:true}),/changed/);assert.equal(clicks,0);mode='Edit';await assert.rejects(qa({action:'begin',studio_id:'s'}),/Play/)
})
test('guard blocks mutations, purchases and external services in all DataModels; observations allowed',()=>{
 const G=require('./qa-guard.cjs'),e=code=>({agent_type:'rtkx-test',tool_name:'mcp__Roblox_Studio__execute_luau',tool_input:{code,datamodel_type:'Server'}})
 for(const code of ['workspace.Door.Transparency = 1','game:GetService("DataStoreService"):GetDataStore("x")','game.ReplicatedStorage.X:FireServer()','game:GetService("MarketplaceService")','Instance.new("Part")'])assert.equal(G.guard(e(code)).hookSpecificOutput.permissionDecision,'deny')
 assert.equal(G.guard(e('return #workspace:GetChildren()')),null)
})
test('probe parser supports direct and wrapped return; refuses failed reads',()=>{
 assert.equal(Q.parseProbe(response(cut())).ready,true)
 assert.equal(Q.parseProbe({content:[{text:JSON.stringify({result:'RTKX_QA_JSON:'+JSON.stringify(lobby())})}]}).ready,true)
 assert.throws(()=>Q.parseProbe({isError:true}),/failed/)
})

test('preplay baseline and final console compare distinct errors without hiding changed numbers',async()=>{
 let mode='Edit',consoleText='12:00:00.123  Script:12: error code 3';const qa=Q.createController({call:async(n)=>n==='list_roblox_studios'?{content:[{text:JSON.stringify({studios:[{id:'s',mode}]})}]}:n==='get_console_output'?{content:[{type:'text',text:consoleText}]}:response(lobby())})
 const run=await qa({action:'prepare',studio_id:'s'});assert.equal(run.coverage.console,'baseline_recorded');mode='Play';await qa({action:'observe',runId:run.runId});consoleText+='\n12:00:02.100  Script:12: error code 4';const end=await qa({action:'finish',runId:run.runId});assert.equal(end.console.newKinds,1);assert.match(end.console.exactNewErrors[0].line,/code 4/);assert.equal(end.report.coverage.console,'new_errors')
})

test('natural completion separate from skip and not a pass',()=>{const r=Q.newRun('s',{cutsceneMode:'natural'});let c=Q.track(r,Q.classify(cut()));assert.equal(Q.next(r,c,{allowSkip:true}).kind,'wait');Q.track(r,Q.classify(lobby()));assert.equal(r.coverage.cutsceneNatural,'observed_transition');assert.equal(r.coverage.skip,'unobserved');assert.match(Q.report(r).verdict,/PARTIAL/)})
test('skip does not count as natural finish',()=>{const r=Q.newRun('s');let c=Q.track(r,Q.classify(cut()));Q.confirm(r,c,Q.next(r,c,{allowSkip:true}));Q.track(r,Q.classify(lobby()));assert.equal(r.coverage.cutsceneNatural,'unobserved')})
test('unchanged polling compact and full detail on demand',async()=>{const qa=Q.createController({call:async n=>n==='list_roblox_studios'?{content:[{text:JSON.stringify({studios:[{id:'s',mode:'Play'}]})}]}:response(lobby())});const r=await qa({action:'begin',studio_id:'s'}),a=await qa({action:'observe',runId:r.runId}),b=await qa({action:'observe',runId:r.runId}),c=await qa({action:'observe',runId:r.runId,full:true});assert.ok(a.observation);assert.equal(b.unchanged,true);assert.equal(b.observation,undefined);assert.ok(c.observation)})
test('finish seals run and repeat uses cached evidence',async()=>{let reads=0,mode='Edit';const qa=Q.createController({call:async n=>n==='list_roblox_studios'?{content:[{text:JSON.stringify({studios:[{id:'s',mode}]})}]}:n==='get_console_output'?(reads++,{content:[{type:'text',text:'ok'}]}):response(lobby())});const r=await qa({action:'prepare',studio_id:'s'});mode='Play';const a=await qa({action:'finish',runId:r.runId});assert.equal(a.report.finished,true);assert.deepEqual(await qa({action:'finish',runId:r.runId}),a);assert.equal(reads,2);await assert.rejects(qa({action:'step',runId:r.runId}),/finalized/)})
test('old visible menu title is not evidence of opening',()=>{const r=Q.newRun('s');let c=Q.track(r,Q.classify(s({labels:[label('Lobby'),label('Settings')],buttons:[b('Settings')]})));Q.confirm(r,c,Q.next(r,c,{allowExplore:true}));Q.track(r,Q.classify(s({labels:[label('Lobby'),label('Settings')],buttons:[b('Settings',{x:200})]})));assert.notEqual(r.coverage.settings,'observed_open')})
test('possible console rotation incomplete rather than clean',()=>{const d=Q.compareConsole({rows:['12:00:00 Error: old'],truncated:false},{rows:[],truncated:false});assert.equal(d.incomplete,true)})

test('V8 returning to lobby after menu action returns full observation',async()=>{
 const menu=s({labels:[label('Lobby'),label('Settings')],buttons:[b('Close')]})
 const seq=[lobby(),lobby(),lobby(),menu,menu,menu,lobby(),lobby()]
 const qa=Q.createController({call:async n=>n==='list_roblox_studios'?{content:[{text:JSON.stringify({studios:[{id:'s',mode:'Play'}]})}]}:n==='execute_luau'?response(seq.shift()):{content:[]}})
 const {runId}=await qa({action:'begin',studio_id:'s'})
 await qa({action:'observe',runId})
 for(const kind of ['open','close'])assert.equal((await qa({action:'step',runId,allowExplore:true})).action.kind,kind)
 assert.ok((await qa({action:'observe',runId})).observation)
})
test('V8 no click if deadline expired during second probe',async()=>{
 let time=0,reads=0,clicks=0
 const qa=Q.createController({now:()=>time,call:async n=>{
 if(n==='list_roblox_studios')return {content:[{text:JSON.stringify({studios:[{id:'s',mode:'Play'}]})}]}
 if(n==='execute_luau'){if(++reads===2)time=900001;return response(cut())}
 clicks++;return {content:[]}
 }})
 const {runId}=await qa({action:'begin',studio_id:'s'})
 assert.equal((await qa({action:'step',runId,allowSkip:true})).next.kind,'stop')
 assert.equal(clicks,0)
})
