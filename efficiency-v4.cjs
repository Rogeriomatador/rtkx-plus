'use strict'
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto')
const V3=require('./efficiency-v3.cjs')
const ID=/^E[0-9a-f]{32}$/, TARGET=/^mcp__Roblox_Studio__(?:execute_luau|script_grep|search_game_tree|get_console_output|inspect_instance)$/i
const MAX=1024*1024,DAYS=7,KEEP=128,MAX_DISK=48*1024*1024
const sha=s=>crypto.createHash('sha256').update(s).digest('hex')
const dir=home=>path.join(home??os.homedir(),'.rtkx','efficiency-v4')
const idFor=s=>'E'+sha(s).slice(0,32)
const error=/^\s*(?:error|exception|traceback|failed)\b|\b(?:stack traceback|stack trace|error while executing|execution failed|fatal error|syntax error)\b|"(?:isError|is_error|error)"\s*:\s*(?:true|"(?!")\S)|"success"\s*:\s*false/i
function prune(home,now=Date.now()){
 const d=dir(home);let entries=[];try{entries=fs.readdirSync(d).flatMap(n=>{if(!/^(?:E[0-9a-f]{32}\.txt|S[0-9a-f]{24}-E[0-9a-f]{32}\.seen)$/.test(n))return[];try{const f=path.join(d,n),s=fs.statSync(f);return [{f,n,at:s.mtimeMs,size:s.size}]}catch{return []}}).sort((a,b)=>b.at-a.at)}catch{return}
 let bytes=0,count=0,seen=0;for(const e of entries){const old=now-e.at>DAYS*86400000;let remove=old;if(e.n.endsWith('.seen'))remove ||= ++seen>512;else{bytes+=e.size;remove ||= ++count>KEEP||bytes>MAX_DISK}if(remove)try{fs.rmSync(e.f,{force:true})}catch{}}
}
function get(id,{home}={}){
 if(typeof id!=='string'||!ID.test(id))throw Error('Invalid Efficiency result ID')
 let raw;try{raw=fs.readFileSync(path.join(dir(home),id+'.txt'),'utf8')}catch{throw Error('Efficiency result expired or not found; use original transcript or repeat a safe read, not a mutation')}
 if(idFor(raw)!==id)throw Error('Efficiency result integrity check failed')
 return raw
}
function put(raw,{home,now=Date.now()}={}){
 if(typeof raw!=='string'||Buffer.byteLength(raw)>MAX||Buffer.from(raw,'utf8').toString('utf8')!==raw)return null
 const id=idFor(raw),d=dir(home),f=path.join(d,id+'.txt')
 fs.mkdirSync(d,{recursive:true,mode:0o700})
 if(!fs.existsSync(f)){const tmp=f+'.'+process.pid+'.'+crypto.randomBytes(4).toString('hex');try{fs.writeFileSync(tmp,raw,{mode:0o600,flag:'wx'});try{fs.renameSync(tmp,f)}catch(e){if(!fs.existsSync(f))throw e}}finally{fs.rmSync(tmp,{force:true})}}
 if(get(id,{home})!==raw)return null
 fs.utimesSync(f,new Date(now),new Date(now));prune(home,now)
 return fs.existsSync(f)?id:null
}
const sessionKey=input=>input.session_id?sha(String(input.session_id)).slice(0,16)+sha(String(input.agent_id??'')).slice(0,8):null
function seen(input,id,{home,now=Date.now()}={}){
 const key=sessionKey(input);if(!key)return false
 const f=path.join(dir(home),'S'+key+'-'+id+'.seen')
 try{fs.writeFileSync(f,'',{flag:'wx',mode:0o600});fs.utimesSync(f,new Date(now),new Date(now));return false}catch(e){return e.code==='EEXIST'}
}
function reset(input,{home}={}){
 if(!input.session_id)return
 const prefix='S'+sha(String(input.session_id)).slice(0,16)
 try{for(const n of fs.readdirSync(dir(home)))if(n.startsWith(prefix)&&n.endsWith('.seen'))fs.rmSync(path.join(dir(home),n),{force:true})}catch{}
}
function budget(context){return context>=200000?1800:context>=150000?2800:4000}
function compact(input,{home=os.homedir(),now=Date.now(),context}={}){
 if(process.env.RTKX_EFFICIENCY_OFF==='1'||!TARGET.test(input.tool_name??'')||input.hook_event_name!=='PostToolUse'||input.is_error||input.isError)return null
 const r=input.tool_response;if(!Array.isArray(r)||!r.length||r.some(x=>x?.type!=='text'||x?.isError||x?.is_error||typeof x.text!=='string'||error.test(x.text)||/(?:^|\n)[^\n]{0,180}:\d+:\s*(?:attempt to|invalid|expected|cannot|unable to|not a valid|infinite yield)|\b(?:attempt to index nil|attempt to call a nil value|stack begin|infinite yield possible)\b/i.test(x.text)))return null
 // Existing structured console folding is preferable when it preserves recurring rows more efficiently.
 if(/__get_console_output$/i.test(input.tool_name)&&r.length===1&&r[0].text.length>=4000){
  const f=require('./squeeze.cjs').squeeze(r[0].text);if(f&&f.text.length<r[0].text.length*.5)return null
 }
 // Avoid generating more live receipts than the retention policy can reliably retain in one response.
 if(r.length>16)return null
 const total=r.reduce((n,x)=>n+x.text.length,0)
 if(total<=3200)return null
 const current=context??V3.usage(input.transcript_path)?.context??0,cap=budget(current)
 if(total<=cap+1400)return null
 const large=r.filter(x=>x.text.length>1800).length;if(!large)return null
 let changed=false
 const out=r.map(x=>{
  const raw=x.text,per=Math.max(240,Math.floor(cap/large));if(raw.length<=per+600)return x
  // Do not make another persistent copy of credential-like or blocked/instruction-like data.
  const safety=require('./context-firewall.cjs').inspect(raw);if(safety.reason||safety.suspicious)return x
  const id=put(raw,{home,now});if(!id)return x
  const repeat=seen(input,id,{home,now}),hint='RTKX Efficiency '+id+': '+raw.length+' UTF-16 chars; exact original cached. Use rtkx {op:"recall",id:"'+id+'",format:"page",budgetTokens:1200} and nextStart (1-based Unicode characters), or format:"raw" for exact full text. '+(repeat?'Identical to an earlier output in this context.':'Partial preview; do not assume omitted text or edit from it.')
  const n=Math.floor(per/2),points=Array.from(raw),h=points.slice(0,n).join(''),t=points.slice(-n).join('')
  const text=repeat?hint:hint+'\n'+h+'\n[... omitted '+(raw.length-h.length-t.length)+' UTF-16 chars ...]\n'+t
  if(text.length>=raw.length)return x
  changed=true;require('./fold-store.cjs').count(raw.length,text.length,{home,now});return {...x,text}
 })
 return changed?{hookEventName:'PostToolUse',updatedToolOutput:out}:null
}
function recall(a,{home}={}){
 const raw=get(a.id,{home}),points=Array.from(raw)
 if(a.format==='raw'){if(a.start!==undefined||a.end!==undefined||a.query!==undefined||a.prior!==undefined)throw Error('Raw recall takes only ID');return raw}
 if(a.format==='header')return JSON.stringify({id:a.id,unit:'unicode-code-point',characters:points.length,bytes:Buffer.byteLength(raw)})
 if(a.query!==undefined||a.prior!==undefined||!['page',undefined].includes(a.format))throw Error('Efficiency result uses format page with character start/end, or raw/header')
 const start=a.start??1,end=a.end??points.length,b=a.budgetTokens??1200
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>points.length)throw Error('Invalid inclusive character range')
 require('./context-governor.cjs').validateBudget(b)
 const count=require('./token-counter.cjs').tokenCount,render=stop=>JSON.stringify({id:a.id,unit:'unicode-code-point',start,end:stop,requestedEnd:end,complete:stop===end,...stop<end?{nextStart:stop+1}:{},text:points.slice(start-1,stop).join('')})
 let lo=start,hi=Math.min(end,start+Math.max(256,b*6)-1),best=render(lo)
 if(count(best)>b)throw Error('Page budget too small')
 while(lo<hi){const mid=Math.ceil((lo+hi)/2),s=render(mid);if(count(s)<=b){lo=mid;best=s}else hi=mid-1}
 return best
}
if(require.main===module){
 try{const [id,from,to,b]=process.argv.slice(2);if(!id)throw Error('Usage: node efficiency-v4.cjs ID [start [end [budget]]] or ID --raw');const args=from==='--raw'?{id,format:'raw'}:{id,format:'page',...(from?{start:Number(from)}:{}),...(to?{end:Number(to)}:{}),...(b?{budgetTokens:Number(b)}:{})};process.stdout.write(recall(args))}
 catch(e){console.error(e.message);process.exitCode=1}
}
module.exports={compact,recall,put,get,reset,prune,budget,ID}
