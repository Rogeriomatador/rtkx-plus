'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto')
const E=require('./efficiency-v4.cjs'),F=require('./context-firewall.cjs'),A=require('./ai-friction.cjs')
const sha=s=>crypto.createHash('sha256').update(s).digest('hex')
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v
const TTL=10*60*1000,MIN=1800,MAX=1024*1024,KEEP=128
const eligible=new Set(['capture','project_find','recall','search'])
const base=home=>path.join(home??os.homedir(),'.rtkx','efficiency-v7')
const scope=i=>typeof i.session_id==='string'&&i.session_id&&(!i.agent_type||i.agent_id)?sha(i.session_id).slice(0,24):null
function folder(i,home){const s=scope(i);return s?path.join(base(home),s):null}
function reset(i,{home}={}){const d=folder(i,home);if(d&&!i.agent_id)try{fs.rmSync(d,{recursive:true,force:true})}catch{}}
function prune(d,now){try{const files=fs.readdirSync(d).filter(n=>/^[a-f0-9]{64}\.mark$/.test(n)).flatMap(n=>{const f=path.join(d,n);try{return [{f,at:fs.statSync(f).mtimeMs}]}catch{return []}}).sort((a,b)=>b.at-a.at);for(const [j,e] of files.entries())if(now-e.at>TTL||j>=KEEP)fs.rmSync(e.f,{force:true})}catch{}}
function cleanup(home,now){try{const root=base(home);for(const n of fs.readdirSync(root)){if(!/^[a-f0-9]{24}$/.test(n))continue;const d=path.join(root,n),st=fs.lstatSync(d);if(st.isDirectory()&&!st.isSymbolicLink()&&now-st.mtimeMs>86400000)fs.rmSync(d,{recursive:true,force:true})}}catch{}}
function previous(d,key,now,callId,version){fs.mkdirSync(d,{recursive:true,mode:0o700});const f=path.join(d,key+'.mark');let old;try{old=JSON.parse(fs.readFileSync(f,'utf8'))}catch{}const valid=old&&old.version===version&&Number.isFinite(old.at)&&now>=old.at&&now-old.at<=TTL&&typeof old.call==='string'&&old.call!==callId
 // Never count a duplicate callback for the same tool call. Do not suppress
 // potentially concurrent calls: allow at least 750ms after first observation.
 if(valid&&now-old.at>=750){prune(d,now);return true}
 if(!old||old.version!==version||now<old.at||now-old.at>TTL){const tmp=f+'.'+process.pid+'.'+crypto.randomBytes(3).toString('hex');try{fs.writeFileSync(tmp,JSON.stringify({at:now,call:callId,version}),{mode:0o600,flag:'wx'});fs.renameSync(tmp,f)}finally{fs.rmSync(tmp,{force:true})}prune(d,now)}
 return false}
const failure=/^\s*(?:error|exception|traceback|failed|not found)\b|\b(?:stack traceback|stack trace|error while executing|execution failed|fatal error|syntax error|attempt to index nil|attempt to call a nil value|context firewall|stack begin|infinite yield possible)\b|"(?:isError|is_error)"\s*:\s*true|"success"\s*:\s*false/i
function request(i){const match=/^mcp__rtkx__(rtkx|capture|project_find|recall|search|studio|qa|guide)$/i.exec(i.tool_name??'');if(!match)return null;let a=i.tool_input;if(!a||typeof a!=='object'||Array.isArray(a))return null;let nested=a.args;if(typeof nested==='string')try{nested=JSON.parse(nested)}catch{return null};if(nested!==undefined&&(!nested||typeof nested!=='object'||Array.isArray(nested)))return null;const {args,...flat}=a;a={...flat,...nested};const op=match[1]==='rtkx'?(a.op??(a.q?'capture':a.find?'project_find':null)):match[1];return {a,op}}
const hint={operation:'Use guide query="rtkx help" to discover available operations.',arguments:'Use guide query="rtkx help <operation>"; fix the arguments before retrying.',expired:'Get a fresh snapshot of the relevant file or exact script; do not guess an ID.',studio_state:'List the Studio sessions, select the correct ID and verify Edit/Play and DataModel before another call.',timeout:'Check connection and current state; use a narrower read. Never blindly retry an action.',access:'Check authorized root and permissions. Do not bypass restrictions.',other:'Inspect the original error; change approach only with evidence. Do not repeat the same action blindly.'}
function apply(i,{home=os.homedir(),now=Date.now()}={}){
 if(process.env.RTKX_EFFICIENCY_OFF==='1'||process.env.RTKX_V7_OFF==='1'||i.hook_event_name!=='PostToolUse'||typeof i.tool_use_id!=='string'||!i.tool_use_id)return null
 const d=folder(i,home),req=request(i);if(!d||!req)return null
 const {a,op}=req,agent=sha(String(i.agent_id??'main')),blocks=i.tool_response
 if(!Array.isArray(blocks)||blocks.length!==1||blocks[0]?.type!=='text'||typeof blocks[0].text!=='string')return null
 const raw=blocks[0].text,bytes=Buffer.byteLength(raw);if(bytes>MAX)return null
 // All error text is returned intact. Guidance appears only for a repeated failure,
 // once per error signature per request, and never executes anything.
 const isError=i.is_error||i.isError||blocks[0].isError||blocks[0].is_error||failure.test(raw)
 const key=sha(JSON.stringify([agent,op,stable(a),sha(raw)])),call=sha(i.tool_use_id)
 if(isError){const kind=A.errorKind(raw),err=sha('error:'+key);if(!previous(d,err,now,call))return null;const warned=sha('warned:'+err),f=path.join(d,warned+'.mark');try{fs.writeFileSync(f,JSON.stringify({at:now,call}),{flag:'wx',mode:0o600})}catch{return null}return {hookEventName:'PostToolUse',additionalContext:'RTKX: identical failure again. '+hint[kind]}}
 if(!eligible.has(op)||bytes<MIN||a.format==='raw'||a.format==='rows'||a.format==='ranges'||a.full===true||E.ID.test(a.id??'')||/\bRTKX (?:Efficiency|V7)\b|Response withheld by local Context Firewall/i.test(raw))return null
 const safety=F.inspect(raw);if(safety.reason||safety.suspicious)return null
 if(op==='recall'&&process.env.RTKX_V8_OFF!=='1'){
   const delta=require('./efficiency-v8.cjs').overlap({d,a,raw,agent,call,now,home,prune})
   if(delta){require('./fold-store.cjs').count(raw.length,delta.length,{home,now});return {hookEventName:'PostToolUse',updatedToolOutput:[{...blocks[0],text:delta}]}}
 }
 if(!previous(d,sha(JSON.stringify([agent,op,stable(a)])),now,call,sha(raw)))return null
 const id=E.put(raw,{home,now});if(!id)return null
 const text='RTKX V7: identical successful '+op+' response already returned in this request. Exact text receipt '+id+'. To read it again: rtkx {op:"recall",id:"'+id+'",format:"raw"} (or format:"page", budgetTokens:1200). No new content; if earlier evidence is unavailable, retrieve it before editing.'
 if(Buffer.byteLength(text)>=bytes)return null
 const count=require('./token-counter.cjs').tokenCount;if(count(text)>=count(raw))return null
 require('./fold-store.cjs').count(raw.length,text.length,{home,now})
 return {hookEventName:'PostToolUse',updatedToolOutput:[{...blocks[0],text}]}
}
module.exports={apply,reset,cleanup,request}
