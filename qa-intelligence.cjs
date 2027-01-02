'use strict'
// State-driven, read-only discovery and bounded Studio QA. No game code modified.
const crypto=require('node:crypto')
const PROBE=[[
'local Players=game:GetService("Players")',
'local Http=game:GetService("HttpService")',
'local p=Players.LocalPlayer',
'local result={ready=false,buttons={},labels={},screens={},layoutCandidates={},truncated=false}',
'local function finish() return "RTKX_QA_JSON:"..Http:JSONEncode(result) end',
'if not p then return finish() end',
'local pg=p:FindFirstChildOfClass("PlayerGui")',
'local camera=workspace.CurrentCamera',
'result.loaded=game:IsLoaded()',
'if not pg or not camera then return finish() end',
'result.ready=true',
'result.camera=tostring(camera.CameraType.Name)',
'result.viewport={x=camera.ViewportSize.X,y=camera.ViewportSize.Y}',
'local char=p.Character local hum=char and char:FindFirstChildOfClass("Humanoid")',
'result.character=char~=nil',
'if hum then result.health=hum.Health result.walkSpeed=hum.WalkSpeed end',
'local root=char and char:FindFirstChild("HumanoidRootPart")',
'if root and root:IsA("BasePart") then local v=root.Position result.position={x=math.round(v.X*100)/100,y=math.round(v.Y*100)/100,z=math.round(v.Z*100)/100} end',
'result.cameraSubject=camera.CameraSubject and camera.CameraSubject.ClassName or "none"',
'local function short(s) return string.sub(tostring(s or ""),1,140) end',
'local function visible(o)',
' local x=o while x and x~=pg do',
'  if x:IsA("GuiObject") and not x.Visible then return false end',
'  if x:IsA("LayerCollector") and not x.Enabled then return false end',
'  x=x.Parent',
' end return x==pg',
'end',
'local function hit(o,x,y)',
' local ok,arr=pcall(function() return pg:GetGuiObjectsAtPosition(x,y) end)',
' if not ok or not arr or not arr[1] then return false end',
' return arr[1]==o or arr[1]:IsDescendantOf(o)',
'end',
'local q=pg:GetChildren() local i=1',
'while i<=#q and i<=1600 do',
' local o=q[i] i=i+1',
' if visible(o) then',
'  if o:IsA("ScreenGui") and #result.screens<24 then table.insert(result.screens,short(o.Name)) end',
'  if o:IsA("GuiObject") then',
'   local pos,size=o.AbsolutePosition,o.AbsoluteSize',
'   local x,y=math.floor(pos.X+size.X/2),math.floor(pos.Y+size.Y/2)',
'   local onscreen=size.X>1 and size.Y>1 and x>=0 and y>=0 and x<camera.ViewportSize.X and y<camera.ViewportSize.Y',
'   if o:IsA("GuiButton") and size.X>0 and size.Y>0 and #result.layoutCandidates<12 and ((not onscreen) or size.X<24 or size.Y<24) then table.insert(result.layoutCandidates,{name=short(o.Name),w=math.floor(size.X),h=math.floor(size.Y),onscreen=onscreen}) end',
'   if o:IsA("GuiButton") and onscreen then',
'    if #result.buttons<48 then',
'     local active=false local good=pcall(function() active=o.Active and o.Interactable end)',
'     local label=o:IsA("TextButton") and o.Text or ""',
'     if label=="" then local t=o:FindFirstChildWhichIsA("TextLabel") if t and visible(t) then label=t.Text end end',
'     table.insert(result.buttons,{name=short(o.Name),path=short(o:GetFullName()),text=short(label),x=x,y=y,active=good and active,hit=hit(o,x,y)})',
'    else result.truncated=true end',
'   elseif o:IsA("TextLabel") and onscreen and o.Text~="" then',
'    if #result.labels<48 then table.insert(result.labels,{name=short(o.Name),path=short(o:GetFullName()),text=short(o.Text)}) else result.truncated=true end',
'   end',
'  end',
'  for _,child in o:GetChildren() do if #q>=1600 then result.truncated=true break end table.insert(q,child) end',
' end',
'end',
'if i<=#q then result.truncated=true end',
'return finish()'
].join('\n')][0]
const norm=s=>String(s??'').replace(/([a-z])([A-Z])/g,'$1 $2').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim()
const limit=(s,n=140)=>String(s??'').slice(0,n)
const patterns={
 cinematic:/\b(cutscene|cut scene|cinematic|cinematica|intro cinematic|cena cinematografica|cena de abertura|cinematografica|dialogue|dialogo)\b/,
 tutorial:/\b(tutorial|training|treinamento|how to play|como jogar|onboarding|learn to play)\b/,
 loading:/\b(loading|carregando|connecting|conectando|please wait|aguarde)\b/,
 results:/\b(results|resultado|game over|fim de jogo|victory|vitoria|defeat|derrota|round ended|match ended)\b/,
 lobby:/\b(lobby|waiting room|sala de espera|waiting for players|aguardando jogadores|intermission|intervalo)\b/,
 menu:/\b(main menu|menu principal|start menu|play menu|home screen)\b/,
 match:/\b(match in progress|round in progress|partida em andamento|round active|round started|survive|sobreviva|objetivo)\b/
}
const nav={
 settings:/^(settings|configuracoes|opcoes|options|settings button|configuracoes button)$/,
 inventory:/^(inventory|inventario|backpack|mochila|inventory button)$/,
 help:/^(help|ajuda|guide|guia|how to play|como jogar|help button)$/,
 profile:/^(profile|perfil|profile button)$/,
 ranking:/^(leaderboard|ranking|classificacao|leaderboards|leaderboard button)$/,
 close:/^(close|fechar|back|voltar|return|retornar|close button|back button)$/
}
const SKIP=/^(skip|skip intro|skip cutscene|skip cinematic|skip tutorial|skip dialogue|skip dialog|skip button|skip cutscene button|skip intro button|skip tutorial button|pular|pular intro|pular introducao|pular cutscene|pular cena|pular cinematica|pular tutorial|pular dialogo|pular botao|ignorar|ignorar intro|saltar|saltar intro|saltar escena|omitir|omitir escena|passer|passer la cinematique)$/
const RISK=/\b(buy|purchase|comprar|compra|robux|product|produto|donate|doar|trade|troca|gift|presente|delete|excluir|reset|redefinir|confirm|confirmar|pay|pagar|teleport|join server|skip level|skip stage|skip wait|skip timer|skip countdown|skip ad|skip reward|premium|upgrade|equip|sell|vender|redeem|resgatar|shop|loja|store|market|subscription|offer|oferta|bundle|pack|revive|reviver)\b/
const names=b=>[norm(b.text),norm(b.name)].filter(Boolean)
function usable(b,s){return b?.active===true&&b?.hit===true&&Number.isFinite(b.x)&&Number.isFinite(b.y)&&b.x>=0&&b.y>=0&&b.x<s.viewport?.x&&b.y<s.viewport?.y}
function sanitize(s){
 if(!s||typeof s!=='object'||Array.isArray(s))throw Error('Missing valid QA observation')
 const buttons=(Array.isArray(s.buttons)?s.buttons:[]).slice(0,48).map(b=>({name:limit(b?.name),text:limit(b?.text),path:limit(b?.path),x:Number(b?.x),y:Number(b?.y),active:b?.active===true,hit:b?.hit===true}))
 const labels=(Array.isArray(s.labels)?s.labels:[]).slice(0,48).map(b=>({name:limit(b?.name),text:limit(b?.text),path:limit(b?.path)}))
 const screens=(Array.isArray(s.screens)?s.screens:[]).slice(0,24).map(x=>limit(x))
 const position=s.position&&['x','y','z'].every(k=>Number.isFinite(s.position[k]))?{x:s.position.x,y:s.position.y,z:s.position.z}:null
 const layoutCandidates=(Array.isArray(s.layoutCandidates)?s.layoutCandidates:[]).slice(0,12).map(x=>({name:limit(x?.name),w:Number(x?.w),h:Number(x?.h),onscreen:x?.onscreen===true}))
 return {ready:s.ready===true,loaded:s.loaded===true,camera:limit(s.camera,40),cameraSubject:limit(s.cameraSubject,40),position,layoutCandidates,character:s.character===true,health:Number.isFinite(s.health)?s.health:null,walkSpeed:Number.isFinite(s.walkSpeed)?s.walkSpeed:null,viewport:{x:Number(s.viewport?.x),y:Number(s.viewport?.y)},buttons,labels,screens,truncated:s.truncated===true}
}
function classify(raw){
 const s=sanitize(raw),text=[...s.labels.flatMap(b=>[b.name,b.text,b.path]),...s.buttons.flatMap(b=>[b.name,b.text,b.path])].map(norm).join(' | ')
 const hits=Object.fromEntries(Object.entries(patterns).map(([k,re])=>[k,re.test(text)]))
 const scriptable=s.camera==='Scriptable',skip=s.buttons.filter(b=>usable(b,s)&&names(b).some(x=>SKIP.test(x))&&!RISK.test(norm([b.name,b.text,b.path].join(' ')))&&(!b.text||SKIP.test(norm(b.text))))
 let state='unknown',reasons=[]
 if(!s.ready||!s.loaded){state='loading';reasons=['client not ready']}
 else if(hits.cinematic||scriptable&&skip.length&&!hits.tutorial&&!hits.loading){state='cutscene';reasons=[hits.cinematic?'visible cinematic marker':'scriptable camera + explicit skip']}
 else if(hits.loading){state='loading';reasons=['visible loading marker']}
 else if(hits.tutorial){state='tutorial';reasons=['visible tutorial marker']}
 else if(hits.results){state='results';reasons=['visible results marker']}
 else if(hits.lobby){state='lobby';reasons=['visible lobby marker']}
 else if(hits.menu){state='menu';reasons=['visible main-menu marker']}
 else if(hits.match){state='match';reasons=['visible match marker']}
 else if(s.character&&s.health>0&&!scriptable){state='playable_unknown';reasons=['living character and non-scriptable camera; match not established']}
 else if(scriptable){state='unknown';reasons=['scriptable camera alone is not proof of cutscene']}
 const candidates={}
 for(const [k,re] of Object.entries(nav))candidates[k]=s.buttons.filter(b=>usable(b,s)&&names(b).some(t=>re.test(t))&&!RISK.test(norm([b.name,b.text,b.path].join(' ')))&&(!b.text||re.test(norm(b.text))||k==='close'&&norm(b.text)===''))
 return {state,reasons,snapshot:s,skip,candidates}
}
function newRun(studioId,opts={}){
 if(typeof studioId!=='string'||!studioId.trim())throw Error('Explicit Studio ID required')
 if(opts.cutsceneMode!==undefined&&!['auto','natural','skip'].includes(opts.cutsceneMode))throw Error('Invalid cutsceneMode')
 return {id:crypto.randomBytes(8).toString('hex'),studioId,startedAt:opts.now??Date.now(),cutsceneMode:opts.cutsceneMode??'auto',observations:0,steps:0,states:{},coverage:{launch:'pending',cutscene:'unobserved',cutsceneNatural:'unobserved',skip:'unobserved',tutorial:'unobserved',lobby:'unobserved',menu:'unobserved',match:'unobserved',results:'unobserved',settings:'unobserved',inventory:'unobserved',help:'unobserved',profile:'unobserved',ranking:'unobserved',movement:'unverified',respawn:'unverified',mobile:'unverified',multiplayer:'unverified',console:'unverified'},events:[],attempts:{},pending:null,lastState:null,lastSignature:null,stalls:0,maxSteps:Math.min(16,Math.max(1,Number.isInteger(opts.maxSteps)?opts.maxSteps:12))}
}
const shortButton=b=>({name:b.name,text:b.text,path:b.path,x:b.x,y:b.y})
const markers=(c,k)=>c.snapshot.labels.filter(x=>nav[k]?.test(norm(x.text))||nav[k]?.test(norm(x.name))).map(x=>JSON.stringify([x.path,x.name,x.text]))
const signature=c=>JSON.stringify([c.state,c.snapshot.camera,c.snapshot.character,c.snapshot.screens,c.snapshot.buttons.map(b=>[b.name,b.text,b.x,b.y,b.active,b.hit]),c.snapshot.labels.map(b=>b.text)])
function track(run,c){
 run.observations++;run.states[c.state]=(run.states[c.state]??0)+1
 if(c.snapshot.ready&&c.snapshot.loaded)run.coverage.launch='observed'
 if(Object.hasOwn(run.coverage,c.state)&&run.coverage[c.state]==='unobserved')run.coverage[c.state]='observed'
 if(run.lastState==='cutscene'&&!run.attempts['skip:cutscene']&&!run.pending&&c.snapshot.ready&&c.snapshot.loaded&&!c.snapshot.truncated&&!['unknown','loading','cutscene','tutorial'].includes(c.state)&&c.snapshot.camera!=='Scriptable'&&c.skip.length===0){run.coverage.cutsceneNatural='observed_transition';run.events.push({kind:'natural_cutscene',status:'observed_transition',to:c.state})}
 const sig=signature(c);run.stalls=sig===run.lastSignature?run.stalls+1:0;run.lastSignature=sig;run.lastState=c.state
 if(run.pending){
  const p=run.pending
  if(p.kind==='skip'){
   if(c.state!==p.state&&c.snapshot.ready&&c.snapshot.loaded&&!c.snapshot.truncated&&!['loading','unknown','cutscene','tutorial'].includes(c.state)&&c.skip.length===0){run.coverage.skip='verified_transition';run.events.push({kind:'skip',status:'verified_transition',from:p.state,to:c.state});run.pending=null}
   else if(run.observations-p.at>=3){run.coverage.skip='blocked';run.events.push({kind:'skip',status:'blocked',from:p.state,to:c.state});run.pending=null}
  }else if(p.kind==='open'){
   const fresh=markers(c,p.target).filter(x=>!p.markers.includes(x)),found=fresh.length>0&&!c.snapshot.truncated
   if(found&&sig!==p.sig){run.openMarkers={target:p.target,values:fresh};run.coverage[p.target]='observed_open';run.events.push({kind:'open',target:p.target,status:'observed_open'});run.pending=null}
   else if(run.observations-p.at>=3){run.coverage[p.target]='blocked';run.pending=null}
  }else if(p.kind==='close'){
   if(sig!==p.sig&&!c.snapshot.truncated&&run.openMarkers?.target===p.target&&run.openMarkers.values.every(x=>!markers(c,p.target).includes(x))){run.coverage[p.target]='verified_open_close';run.openMarkers=null;run.events.push({kind:'close',target:p.target,status:'verified_open_close'});run.pending=null}
   else if(run.observations-p.at>=3){run.coverage[p.target]='blocked';run.pending=null}
  }
 }
 if(run.events.length>40)run.events=run.events.slice(-40)
 return c
}
function next(run,c,{allowSkip=false,allowExplore=false}={}){
 if(run.finished)return {kind:'stop',reason:'run finalized'}
 if(run.steps>=run.maxSteps)return {kind:'stop',reason:'action budget reached'}
 if(run.pending)return {kind:'wait',ms:1000,reason:'verify prior action before another input'}
 if(c.snapshot.truncated)return {kind:'inspect',reason:'UI scan incomplete; do not auto-click'}
 if(c.state==='loading')return {kind:run.stalls>=4?'blocked':'wait',ms:1000,reason:'loading; never force through'}
 if(c.state==='cutscene'||c.state==='tutorial'){
  if(c.state==='cutscene'&&run.cutsceneMode==='natural')return {kind:'wait',ms:1500,reason:'natural completion test; do not skip; report timeout without forcing'}
  if(c.skip.length===1&&!run.attempts['skip:'+c.state])return {kind:allowSkip?'skip':'recommend_skip',state:c.state,button:shortButton(c.skip[0]),reason:'unique visible hit-tested skip; observe transition'}
  if(c.skip.length>1)return {kind:'inspect',reason:'ambiguous skip controls; use screenshot and select manually'}
  return {kind:run.stalls>=4?'blocked':'wait',ms:1000,reason:run.attempts['skip:'+c.state]?'skip attempted; not repeating':'no verified skip control; wait for natural end'}
 }
 if(!['cutscene','tutorial','loading','results','unknown'].includes(c.state)&&run.openMarkers){const k=run.openMarkers.target;if(run.coverage[k]==='observed_open'&&c.candidates.close.length===1&&!run.attempts['close:'+k])return {kind:allowExplore?'close':'recommend_close',target:k,button:shortButton(c.candidates.close[0]),reason:'return from observed menu'};return {kind:'inspect',reason:'open menu needs verified close; do not open another'}}
 if(['menu','lobby','playable_unknown'].includes(c.state)){
  for(const k of Object.keys(nav).filter(k=>k!=='close')){
   const a=c.candidates[k]
   if(run.coverage[k]==='observed_open'&&c.candidates.close.length===1&&!run.attempts['close:'+k])return {kind:allowExplore?'close':'recommend_close',target:k,button:shortButton(c.candidates.close[0]),reason:'return from observed menu'}
   if(run.coverage[k]==='observed_open')return {kind:'inspect',reason:'safe close control not identified'}
   if(run.coverage[k]==='unobserved'&&a.length===1&&!run.attempts['open:'+k])return {kind:allowExplore?'open':'recommend_open',target:k,button:shortButton(a[0]),reason:'explore safe non-purchase menu before gameplay'}
  }
 }
 return {kind:'inspect',reason:'verify movement, core gameplay, result/respawn and device paths using real input; never equate observed with passed'}
}
function confirm(run,c,action){
 if(!['skip','open','close'].includes(action.kind)||run.pending||run.steps>=run.maxSteps)throw Error('Invalid QA action')
 const check=next(run,c,{allowSkip:true,allowExplore:true})
 if(check.kind!==action.kind||check.target!==action.target||check.state!==action.state||JSON.stringify(check.button)!==JSON.stringify(action.button))throw Error('UI changed; no click')
 const k=action.kind+':'+(action.target??action.state)
 if(run.attempts[k])throw Error('Action already attempted')
 run.attempts[k]=1;run.steps++;run.pending={kind:action.kind,state:c.state,target:action.target,at:run.observations,sig:signature(c),markers:action.target?markers(c,action.target):[]}
 run.events.push({kind:action.kind,target:action.target??action.state,status:'attempted'})
}
function matrix(run){
 const cases=[
 ['launch','Wait for actual player/client readiness; check loading exits and no new console errors.'],
 ['cutscene','Observe cinematic if present.'],
 ['cutsceneNatural','Use cutsceneMode natural in its own run; observe natural end and manually confirm camera/player input recovery.'],
 ['skip','In a separate run when possible, use only the actual visible Skip control; confirm overlay/state changes and controls recover.'],
 ['tutorial','Complete/discover tutorial steps; skip only if explicitly offered; verify progression and avoid repeated clicks.'],
 ['lobby','Inspect lobby UI/queue and transitions; verify menu actions outside any round.'],
 ['menu','Open and close safe navigation, inspect modal focus and return without changing saved settings.'],
 ['movement','In an appropriate playable state, use real input; compare observed position/camera before and after; release keys.'],
 ['match','Identify the actual game rule first; test normal and failure paths, cooldown/interaction as applicable.'],
 ['results','Check outcome, replay/return, and whether UI/camera/input reset; do not force results.'],
 ['respawn','If supported and safe, verify death/reset recovery in isolated Play; do not mutate character to fake test.'],
 ['mobile','If permitted use Device Simulator, check layout/touch in supported orientations and restore device configuration.'],
 ['multiplayer','Only an isolated multi-client run; verify synchronization, reconnect and latency where supported.'],
 ['console','Compare exact baseline and final console; report new errors, never count them as passed.']
 ];return cases.map(([id,check])=>({id,status:run.coverage[id]??'unverified',check}))
}
function observation(c){const s=c.snapshot;return {ready:s.ready,loaded:s.loaded,camera:s.camera,cameraSubject:s.cameraSubject,character:s.character,health:s.health,walkSpeed:s.walkSpeed,position:s.position,viewport:s.viewport,screens:s.screens.slice(0,8),labels:s.labels.slice(0,12).map(x=>x.text),layoutCandidates:s.layoutCandidates,layoutNote:'Candidates only; scrolling/clipping may be intentional. Confirm visually.',truncated:s.truncated}}
function report(run,detailed=true){return {runId:run.id,studioId:run.studioId,observations:run.observations,actions:run.steps,states:run.states,coverage:run.coverage,events:run.events,...(detailed?{matrix:matrix(run)}:{}),verdict:'PARTIAL / requires evidence for manual cases and baseline/final console; observed is not passed',pending:run.pending?.kind??null,finished:!!run.finished,cutsceneMode:run.cutsceneMode}}
function parseProbe(result){
 if(result?.isError)throw Error('Studio read-only probe failed')
 const search=(v,depth=0)=>{if(depth>4)return null;if(typeof v==='string'){const mark='RTKX_QA_JSON:',i=v.indexOf(mark);if(i>=0){const tail=v.slice(i+mark.length);for(let end=tail.lastIndexOf('}'),n=0;end>=0&&n<12;end=tail.lastIndexOf('}',end-1),n++){try{return JSON.parse(tail.slice(0,end+1))}catch{}}}try{return search(JSON.parse(v),depth+1)}catch{return null}}if(v&&typeof v==='object')for(const k of ['text','result','output','content','value','data']){const x=v[k];if(Array.isArray(x)){for(const b of x){const z=search(b,depth+1);if(z)return z}}else{const z=search(x,depth+1);if(z)return z}}return null}
 const s=search(result);if(!s||typeof s.ready!=='boolean')throw Error('No valid RTKX_QA_JSON snapshot returned')
 return sanitize(s)
}
const BAD=/\b(?:error|exception|failed|failure|attempt to|invalid|not a valid|unable to|cannot|infinite yield|expected|timed? ?out|stack begin)\b|:\d+: /i
function consoleRows(result){
 if(result?.isError||!Array.isArray(result?.content))throw Error('Console read failed')
 const texts=result.content.filter(x=>x.type==='text').map(x=>x.text);if(!texts.length)throw Error('Console text unavailable')
 const rows=texts.join('\n').split(/\r?\n/).filter(x=>BAD.test(x));return {rows:rows.slice(0,4000),truncated:rows.length>4000}
}
const errorKey=x=>x.replace(/^\s*(?:\d{1,2}:\d\d:\d\d(?:\.\d+)?|\[\d[^\]]*\])\s*(?:-\s*)?/,'').trim()
function compareConsole(before,after){
 const count=new Map();for(const line of before.rows){const k=errorKey(line);count.set(k,(count.get(k)??0)+1)}
 const fresh=new Map();for(const line of after.rows){const k=errorKey(line),n=count.get(k)??0;if(n){count.set(k,n-1);continue}const f=fresh.get(k)??{line,count:0};f.count++;fresh.set(k,f)}
 const all=[...fresh.values()];return {newKinds:all.length,newOccurrences:all.reduce((n,x)=>n+x.count,0),exactNewErrors:all.slice(0,24),more:Math.max(0,all.length-24),incomplete:before.truncated||after.truncated||all.length>24||[...count.values()].some(n=>n>0),note:'Compared retained console rows, not hidden or rotated logs; use raw final console for complete evidence.'}
}
function createController({call,now=Date.now}={}){
 const runs=new Map()
 const pick=async (id,requirePlay=true)=>{const r=await call('list_roblox_studios',{});if(r.isError)throw Error('Studio unavailable');const list=JSON.parse(r.content[0].text).studios;if(!Array.isArray(list))throw Error('No Studio list');const one=list.find(x=>x.id===id);if(!one)throw Error('Select a current Studio explicitly');if(requirePlay&&one.mode!=='Play')throw Error('QA needs an existing local Studio Play session; no automatic start/stop');if(requirePlay&&typeof one.state==='string'&&/Available DataModels:/i.test(one.state)&&!/Available DataModels:[^\n]*Client/i.test(one.state))throw Error('Client DataModel is not ready; wait and observe again');return one}
 const probe=async id=>{await pick(id);const r=await call('execute_luau',{studio_id:id,datamodel_type:'Client',code:PROBE,timeout:8});return classify(parseProbe(r))}
 return async params=>{
  if(!params||typeof params!=='object')throw Error('QA params object required')
  const action=params.action??'help'
  if(action==='help')return {actions:['prepare (studio_id, maxSteps?, cutsceneMode?: natural|skip|auto; Edit console baseline)','begin (studio_id, maxSteps?, cutsceneMode?; existing Play)','observe (runId)','step (runId, allowSkip:true, allowExplore:true optional)','report (runId)','finish (runId; final console, seals run)','plan (snapshot: offline)'],rule:'Begin only in a local playtest you own or have permission to test. No starts/stops, purchases, game mutations or guessed clicks.'}
  if(action==='plan'){const c=classify(params.snapshot);return {simulated:true,state:c.state,reasons:c.reasons,next:next(newRun('offline',{cutsceneMode:params.cutsceneMode}),c),snapshot:c.snapshot}}
  if(action==='prepare'||action==='begin'){const target=await pick(params.studio_id,action==='begin');if(action==='prepare'&&target.mode!=='Edit')throw Error('Prepare must occur before Play');if(runs.size>=12)runs.delete(runs.keys().next().value);const r=newRun(params.studio_id,{maxSteps:params.maxSteps,cutsceneMode:params.cutsceneMode,now:now()});if(action==='prepare'){r.baseline=consoleRows(await call('get_console_output',{studio_id:r.studioId}));r.coverage.console='baseline_recorded'}runs.set(r.id,r);return report(r)}
  const r=runs.get(params.runId);if(!r)throw Error('Unknown QA run; begin again')
  if(action==='report')return report(r)
  if(action==='finish'){if(r.finalResult)return r.finalResult;if(r.busy)throw Error('QA run already in progress');r.busy=true;try{await pick(r.studioId);const final=consoleRows(await call('get_console_output',{studio_id:r.studioId}));if(!r.baseline){r.coverage.console='no_preplay_baseline';r.finished=true;return r.finalResult={report:report(r),warning:'No pre-Play baseline; inspect raw console and do not mark pass'}}r.consoleDiff=compareConsole(r.baseline,final);r.coverage.console=r.consoleDiff.newKinds?'new_errors':r.consoleDiff.incomplete?'incomplete':'no_new_errors_observed';r.finished=true;return r.finalResult={report:report(r),console:r.consoleDiff}}finally{r.busy=false}}
  if(!['observe','step'].includes(action))throw Error('Unknown QA action')
  if(r.finished)throw Error('QA run finalized; prepare or begin a new run')
  if(r.observations>=60||now()-r.startedAt>900000)return {state:r.lastState,next:{kind:'stop',reason:'observation/time budget reached'},report:report(r)}
  if(r.busy)throw Error('QA run already in progress')
  r.busy=true
  try{
    let c=track(r,await probe(r.studioId)),a=next(r,c,{allowSkip:action==='step'&&params.allowSkip===true,allowExplore:action==='step'&&params.allowExplore===true})
    if(['skip','open','close'].includes(a.kind)){
      if(r.observations>58||now()-r.startedAt>900000)return {state:c.state,next:{kind:'stop',reason:'insufficient remaining observation budget for action'},report:report(r,false)}
      // A second fresh read must yield the exact same candidate before an official click.
      c=track(r,await probe(r.studioId))
      if(now()-r.startedAt>900000)return {state:c.state,next:{kind:'stop',reason:'time budget reached during recheck'},report:report(r,false)}
      confirm(r,c,a);r.lastDetail=null
      const res=await call('user_mouse_input',{studio_id:r.studioId,datamodel_type:'Client',actions:[{action:'mouseButtonClick',mouse_button:'left',x:a.button.x,y:a.button.y},{action:'wait',wait_time_ms:800}]})
      if(res?.isError){r.events.push({kind:a.kind,status:'input_error_no_retry'});return {state:c.state,action:a,interaction:'failed or uncertain; observe before any retry',report:report(r,false)}}
      c=track(r,await probe(r.studioId));return {state:c.state,reasons:c.reasons,observation:observation(c),action:a,interaction:'sent; only observed transition is evidence',next:next(r,c),report:report(r,false)}
    }
    const detail={observation:observation(c),buttons:c.snapshot.buttons.filter(b=>usable(b,c.snapshot)).map(shortButton).slice(0,24)};const digest=crypto.createHash('sha256').update(JSON.stringify(detail)).digest('hex');const unchanged=r.lastDetail===digest;r.lastDetail=digest
    return {state:c.state,reasons:c.reasons,...(unchanged&&params.full!==true?{unchanged:true,note:'Same observation and buttons; pass full:true to retrieve again.'}:detail),next:a,report:report(r,false)}
  }finally{r.busy=false}
 }
}
module.exports={PROBE,sanitize,classify,newRun,track,next,confirm,report,parseProbe,consoleRows,compareConsole,createController}
