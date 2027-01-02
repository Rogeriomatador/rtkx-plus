'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const TARGET=/^mcp__Roblox_Studio__(?:execute_luau|script_grep|search_game_tree|get_console_output|inspect_instance)$/i
const LIMIT=8000, PREVIEW=5600
function compact(input,{home=os.homedir(),now=Date.now()}={}){
  if(process.env.RTKX_EFFICIENCY_OFF==='1'||!TARGET.test(input.tool_name??'')||input.hook_event_name!=='PostToolUse'||input.is_error)return null
  const r=input.tool_response
  if(!Array.isArray(r)||r.some(x=>x?.isError||x?.is_error||x?.type!=='text')||r.length!==1)return null
  const raw=r[0]?.text
  if(typeof raw!=='string'||raw.length<=LIMIT||/^(?:\s*(?:error|exception|traceback|failed)\b)|\b(?:stack traceback|stack trace|error while executing|execution failed|fatal error|syntax error)\b|"(?:isError|is_error|error)"\s*:\s*(?:true|"(?!")\S)/i.test(raw))return null
  const store=require('./fold-store.cjs'),id=store.put(raw,{home,now})
  if(store.get(id,{home})!==raw)return null
  const lines=raw.split('\n'),cut=PREVIEW/2
  let head=raw.slice(0,cut),tail=raw.slice(-cut)
  if(head.charCodeAt(head.length-1)>=0xd800&&head.charCodeAt(head.length-1)<=0xdbff)head=head.slice(0,-1)
  if(tail.charCodeAt(0)>=0xdc00&&tail.charCodeAt(0)<=0xdfff)tail=tail.slice(1)
  const report='RTKX Efficiency: partial Studio output; exact original saved locally. '+raw.length+' chars, '+lines.length+' lines. ID '+id+'. Retrieve exact lines with rtkx {op:"recall",id:"'+id+'",start:1,end:20}; for full exact output use {op:"recall",id:"'+id+'",format:"raw"}. Do not assume omitted text or edit from a partial result.\n'
  const text=report+head+'\n[... OMITTED '+(raw.length-head.length-tail.length)+' characters ...]\n'+tail
  if(text.length>=raw.length)return null
  store.count(raw.length,text.length,{home,now})
  return {hookEventName:'PostToolUse',updatedToolOutput:[{...r[0],text}]}
}
function usage(file,bytes=2097152){
  if(typeof file!=='string'||!Number.isSafeInteger(bytes)||bytes<=0)return null
  let fd;try{
    fd=fs.openSync(file,'r');const size=fs.fstatSync(fd).size
    const windows=[...new Set([65536,262144,bytes].map(n=>Math.min(size,bytes,n)))].sort((a,b)=>a-b)
    for(const window of windows){if(!window)continue;const b=Buffer.alloc(window);fs.readSync(fd,b,0,window,size-window)
      const lines=b.toString('utf8').split('\n');if(window<size)lines.shift()
      for(const line of lines.reverse()){
        if(!line.includes('"usage"')&&!line.includes('compact_boundary'))continue
        let e;try{e=JSON.parse(line)}catch{continue}
        if(e.subtype==='compact_boundary')return null
        if(e.type!=='assistant'||e.isSidechain||/synthetic/.test(e.message?.model??''))continue
        const u=e.message?.usage;if(!u)continue
        const fresh=Number(u.input_tokens??0),write=Number(u.cache_creation_input_tokens??0),read=Number(u.cache_read_input_tokens??0)
        if(![fresh,write,read].every(n=>Number.isFinite(n)&&n>=0))continue
        return {context:fresh+write+read,newInput:fresh,cacheWrite:write,cacheRead:read,output:Number(u.output_tokens??0)}
      }
    }
  }catch{}finally{if(fd!==undefined)fs.closeSync(fd)}
  return null
}
function resetPrevention(input,{home=os.homedir()}={}){
 if(!input.session_id)return
 const file=path.join(home,'.rtkx','efficiency-v3-sessions.json')
 try{const state=JSON.parse(fs.readFileSync(file,'utf8'));if(!Object.hasOwn(state,input.session_id))return;delete state[input.session_id];const tmp=file+'.'+process.pid;fs.writeFileSync(tmp,JSON.stringify(state));fs.renameSync(tmp,file)}catch{}
}
function prevention(input,{home=os.homedir(),now=Date.now()}={}){
  if(process.env.RTKX_EFFICIENCY_OFF==='1'||input.agent_id||!input.session_id||!['UserPromptSubmit','PostToolUse'].includes(input.hook_event_name))return null
  const u=usage(input.transcript_path);if(!u||u.context<100000)return null
  const stage=u.context>=200000?3:u.context>=150000?2:1
  const file=path.join(home,'.rtkx','efficiency-v3-sessions.json');let state={}
  try{state=JSON.parse(fs.readFileSync(file,'utf8'))}catch{}
  if(state[input.session_id]?.stage>=stage)return null
  state[input.session_id]={stage,at:now}
  state=Object.fromEntries(Object.entries(state).sort((a,b)=>b[1].at-a[1].at).slice(0,80))
  try{fs.mkdirSync(path.dirname(file),{recursive:true});const tmp=file+'.'+process.pid;fs.writeFileSync(tmp,JSON.stringify(state));fs.renameSync(tmp,file)}catch{}
  return 'RTKX Efficiency: context '+Math.round(u.context/1000)+'k (cached read '+Math.round(u.cacheRead/1000)+'k, new/cache-write '+Math.round((u.newInput+u.cacheWrite)/1000)+'k). Use targeted reads, batched exact queries, and short tool results; avoid whole files, repeated searches, and unnecessary helpers. '+(stage>=3?'Finish the current change safely, validate, and suggest a compact/new conversation before another large task.':'Continue the current task without loading unrelated evidence.')
}
if(require.main===module){if(!process.argv[2]){console.error('Usage: node efficiency-v3.cjs TRANSCRIPT.jsonl');process.exitCode=1}else{const u=usage(process.argv[2]);console.log(JSON.stringify(u,null,2));if(!u)process.exitCode=1}}
module.exports={compact,usage,prevention,resetPrevention,LIMIT}
