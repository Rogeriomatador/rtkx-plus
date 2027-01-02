'use strict'
// Optional help inside Claude Code (PostToolUse), so saving does not depend on the model remembering a tool.
// 1. After a large native file read it adds one line: what the read cost and which RTKX call answers the same.
// 2. A whole Luau script that arrives from Roblox Studio is folded: signatures stay, long bodies open by name.
//    The console, lists of objects and tables of numbers lose only what repeats.
// 3. After a summary it names the scripts that were read, so that only the needed functions are read again.
// 4. A picture comes without its plain border and in the size that its detail needs; the whole one is a Read away.
// 5. Once a day it tells the person, outside the conversation, when it opened very heavy.
// Any problem here ends in silence and the original result stays.
// Runs once per call, so it loads nothing but Node itself until there is something to fold.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const MIN=6144 // Below this, a native read is the cheaper choice.
const known=/\.(?:[cm]?[jt]sx?|py|luau?|rs|go|java|kt|cs|c|h|cc|cpp|hpp|swift|rb|php|scala|dart|gd|tscn|tres|vue|svelte|json|jsonl|log|css|scss|sql)$/i
const file=home=>path.join(home,'.rtkx','native-reads.json')
const day=now=>new Date(now).toISOString().slice(0,10)
// About 3.4 characters per token in code, measured with o200k_base. An estimate, shown as one.
const tokens=chars=>Math.round(chars/3.4/100)*100
function load(home){
  try{
    const d=JSON.parse(fs.readFileSync(file(home),'utf8'))
    if(d&&typeof d==='object'&&d.days&&d.sessions)return d
  }catch{}
  return {days:{},sessions:{}}
}
function store(home,d){
  const target=file(home),temp=target+'.'+process.pid
  for(const [k,max] of [['days',90],['sessions',50]]){
    const list=Object.entries(d[k])
    if(list.length>max)d[k]=Object.fromEntries((k==='days'?list.sort():list.sort((a,b)=>a[1].at-b[1].at)).slice(-max))
  }
  fs.mkdirSync(path.dirname(target),{recursive:true,mode:0o700})
  try{fs.writeFileSync(temp,JSON.stringify(d),{mode:0o600});fs.renameSync(temp,target)}
  catch(e){fs.rmSync(temp,{force:true});throw e}
}
// `cd dir && cat file` is a read. A pipe or a redirect already chooses what comes back.
function shellRead(command){
  const text=String(command).replace(/^\s*cd\s+(?:"[^"]*"|'[^']*'|\S+)\s*(?:&&|;)\s*/,'').trim()
  if(/[|<>`]|\$\(|&&|;|\n/.test(text))return null
  const words=(text.match(/"[^"]*"|'[^']*'|\S+/g)??[]).map(w=>w.replace(/^(["'])(.*)\1$/,'$2'))
  if(!/^(?:cat|bat|nl|less|more|type|gc|head|tail|sed|get-content)$/i.test(words[0]??''))return null
  const names=words.slice(1).filter(w=>known.test(w)&&!w.startsWith('-'))
  return names.length===1?names[0]:null
}
// {name, chars} of a whole native read, or null when RTKX has nothing better to offer.
function native(input){
  const a=input.tool_input??{},r=input.tool_response??{}
  if(input.tool_name==='Read'){
    if(a.offset!==undefined||a.limit!==undefined||a.pages!==undefined)return null
    const text=typeof r==='string'?r:r.file?.content
    return typeof text==='string'&&typeof a.file_path==='string'&&known.test(a.file_path)?{name:a.file_path,chars:text.length}:null
  }
  if(!['Bash','PowerShell'].includes(input.tool_name)||typeof a.command!=='string')return null
  const name=shellRead(a.command),text=typeof r==='string'?r:r.stdout
  return name&&typeof text==='string'?{name,chars:text.length}:null
}
// Only files the server can open: inside the project folder of this session. The current folder can be deeper,
// after a cd, while the server keeps the folder where the session began.
function inside(name,cwd,root){
  const rel=path.relative(root,path.resolve(cwd,name))
  return rel&&!rel.startsWith('..')&&!path.isAbsolute(rel)?rel.replaceAll('\\','/'):null
}
function message(rel,n,mode){
  const calls=mode==='lean'
    ?[{file:rel},{file:rel,q:'NAME'}]
    :[{op:'capture',view:'auto',file:rel},{op:'capture',view:'auto',file:rel,query:'NAME'}]
  return 'RTKX Plus: this native read put about '+n.toLocaleString('en-US')+' tokens in the context. The rtkx tool answers with less: '+
    JSON.stringify(calls[0])+' gives the outline or digest, '+JSON.stringify(calls[1])+' the exact code of one name.'
}
function react(input,{home=os.homedir(),mode='compact',now=Date.now(),project=process.env.CLAUDE_PROJECT_DIR}={}){
  const read=native(input)
  if(!read||read.chars<MIN)return null
  const cwd=typeof input.cwd==='string'?input.cwd:process.cwd(),rel=inside(read.name,cwd,project||cwd)
  if(!rel)return null
  const n=tokens(read.chars),d=load(home),today=d.days[day(now)]??={reads:0,tokens:0}
  today.reads++;today.tokens+=n
  // Subagents have their own context, so each one is counted apart.
  const key=String(input.session_id??'')+(input.agent_id?'/'+input.agent_id:''),s=d.sessions[key]??={n:0,at:now}
  s.n++;s.at=now
  store(home,d)
  // First, second, fourth, eighth... A reminder on every read would cost what it wants to save.
  return (s.n&(s.n-1))===0?message(rel,n,mode):null
}
// Whole native reads of the last days. Aggregates only: no names, paths or text.
function totals({home=os.homedir(),days=0,now=Date.now()}={}){
  const from=days?day(now-(days-1)*86400000):''
  return Object.entries(load(home).days).filter(([k])=>k>=from).reduce((t,[,v])=>({reads:t.reads+v.reads,tokens:t.tokens+v.tokens}),{reads:0,tokens:0})
}
const STUDIO=/^mcp__.+__(?:script_read|execute_luau|get_console_output|search_game_tree|inspect_instance)$/
// Pictures: a file that was read, a render, a capture from a chosen camera. Never the screen that is being clicked, because
// the points of a click are read from the picture.
const PICTURE=/^mcp__(?!.*(?:computer|chrome|browser|desktop|playwright|puppeteer|rtkx)).+__\w*(?:render|viewport|preview|thumbnail|capture|screenshot|generate|draw|paint|image|picture|sprite|pixels|frames|animate)\w*$/i
function pictures(input,{home=os.homedir(),now=Date.now()}={}){
  const r=input.tool_response,key=String(input.session_id??'')+(input.agent_id?'/'+input.agent_id:''),old=/haiku-4|sonnet-4|opus-4-[0-6]|claude-3/.test(input.model??''),o={key,home,now,high:!old}
  if(/__screen_capture$/.test(input.tool_name??'')&&input.tool_input?.camera_position){o.key=key+'/camera-'+require('node:crypto').createHash('sha256').update(JSON.stringify([input.tool_input.studio_id,input.tool_input.datamodel_type,input.tool_input.camera_position,input.tool_input.look_at_position])).digest('hex').slice(0,16)}
  if(input.tool_name==='Read'){
    if(r?.type!=='image'||typeof r.file?.base64!=='string'||typeof input.tool_input?.file_path!=='string')return null
    const f=require('./look.cjs').picture(r.file.base64,{...o,from:input.tool_input.file_path});if(!f?.data)return null
    return {hookEventName:'PostToolUse',updatedToolOutput:{...r,file:{...r.file,base64:f.data,type:f.type,originalSize:f.data.length*3>>2,// Of a picture shown whole but smaller the client itself says how to go from its points to the original ones.
      dimensions:{originalWidth:f.all?.[0]??f.w,originalHeight:f.all?.[1]??f.h,displayWidth:f.w,displayHeight:f.h}}},additionalContext:f.said}
  }
  if(!Array.isArray(r))return null
  if(!r.some(c=>c?.type==='image'))return drawn(input,o)
  // The tester names the file of a picture, because the model that called it cannot see what the tester saw.
  if(input.agent_type==='rtkx-test'&&/__screen_capture$/.test(input.tool_name)){const p=require('./look.cjs').keep(r.find(c=>c?.type==='image')?.source,{home,now});return p&&{hookEventName:'PostToolUse',updatedToolOutput:[...r,{type:'text',text:'RTKX kept this picture in '+p}]}}
  if(!Array.isArray(r)||/__screen_capture$/.test(input.tool_name)&&!input.tool_input?.camera_position)return null
  const list=r.filter(c=>c?.type==='image');if(list.length!==1||typeof list[0].source?.data!=='string')return null
  const kept=r.map(c=>/^\[Image: source: (.+)\]$/.exec(c?.text??'')?.[1]).find(Boolean),f=require('./look.cjs').picture(list[0].source.data,{...o,kept});if(!f)return null
  return {hookEventName:'PostToolUse',updatedToolOutput:r.flatMap(c=>c!==list[0]?[c]:[{type:'text',text:f.said},...f.data?[{type:'image',source:{type:'base64',media_type:f.type,data:f.data}}]:[]])}
}
// A render that only answers with the name of its file: the next step is always to read it, and one more step rereads the whole
// conversation. The picture comes with the answer instead. Only files written in the last two minutes.
const RENDERS=/render\.(?:render|opengl)\b|save_render\s*\(|screenshot/
function drawn(input,o){
  const code=/__execute_\w*code$/.test(input.tool_name),told=input.tool_response.filter(c=>c?.type==='text').map(c=>c.text).join('\n').slice(0,20000)
  if(code&&!RENDERS.test(String(input.tool_input?.code)))return null
  const names=new Set(),find=s=>{for(const m of s.matchAll(/(?:[A-Za-z]:[\\/]|\/)[^"'`<>|*?\n\r]{1,240}?\.(?:png|jpe?g)\b/gi))names.add(m[0].replace(/\\\\/g,'\\'))}
  find(told);if(code)find(String(input.tool_input.code))
  const files=[...names].map(f=>{try{const s=fs.statSync(f);return s.isFile()&&s.size<3e7&&o.now-s.mtimeMs<120000&&{f,at:s.mtimeMs}}catch{return null}}).filter(Boolean).sort((a,b)=>a.at-b.at).slice(-3)
  if(!files.length)return null
  const out=[]
  for(const {f} of files){
    const b=fs.readFileSync(f),p=require('./look.cjs').picture(b.toString('base64'),{...o,from:f,drawn:true})
    if(p?.same){out.push({type:'text',text:'RTKX: '+f+' shows the same as the last picture above. No Read needed.'});continue}
    if(!p&&b.length>1500000)continue
    out.push({type:'text',text:'RTKX: '+f+' is below, no Read needed'+(p?': '+p.said.replace('RTKX picture: ','').replace('Read the same file again','Read the file'):'.')},{type:'image',source:{type:'base64',media_type:p?.type??(b[0]===137?'image/png':'image/jpeg'),data:p?.data??b.toString('base64')}})
  }
  return out.length?{hookEventName:'PostToolUse',updatedToolOutput:[...input.tool_response,...out]}:null
}
// The new content for the same tool result, or null to leave it alone.
async function studio(input,{home=os.homedir(),now=Date.now()}={}){
  const list=input.tool_response
  if(!STUDIO.test(input.tool_name)||!Array.isArray(list))return null
  const at=list.findIndex(c=>c?.type==='text'&&c.text?.length>=300)
  if(at<0||list.filter(c=>c?.type==='text').length!==1)return null
  const text=list[at].text,kind=input.tool_name.split('__').pop(),key={session:input.session_id,agent:input.agent_id},store=require('./fold-store.cjs')
  const swap=said=>{store.count(text.length,said.length,{home,now});return list.map((c,i)=>i===at?{...c,text:said}:c)}
  // The console asked again with nothing new in it.
  if(kind==='get_console_output'&&text.length<4000&&store.seen(key,'C'+require('node:crypto').createHash('sha256').update(text).digest('hex').slice(0,8),{home}))
    return swap('RTKX: the console is the same '+text.length+' characters as the last time, already above. Nothing new.')
  if(kind==='search_game_tree'){const t=require('./tree.cjs'),f=t.tree(text);if(f)return swap(t.about(f)+f.text)}
  if(text.length<1500)return null
  const fold=require('./fold.cjs')
  let about=fold.about,f=await fold.shorten(text)
  if(f&&!store.pays({home})){
    // On this computer the closed bodies are nearly always opened: send the script once, whole.
    store.mark('whole','-',0,{home});f=null
  }else if(f)store.mark('closed',store.put(f.rows.join('\n'),{home,now}),f.hide.reduce((n,[a,b])=>n+b-a+1,0),{home})
  else if(text.length>=4000){const s=require('./squeeze.cjs');f=s.squeeze(text);about=s.about}
  if(!f){
    // Studio numbers every row. The numbers are a quarter of the tokens and no edit uses them.
    const plain=kind==='script_read'?require('./studio-code.cjs').script(text):null
    if(!plain||store.seen(key,'N'+require('node:crypto').createHash('sha256').update(text).digest('hex').slice(0,8),{home}))return null
    return swap('RTKX: rows '+plain.first+'-'+(plain.first+plain.text.split('\n').length-1)+', exact, row numbers left out.\n'+plain.text)
  }
  const id=store.put(f.rows.join('\n'),{home,now})
  return store.seen(key,id,{home})?null:swap(about(id,f)+f.text)
}
// Any other long text: a log, a build, a list from another connector. Only when a good part of the rows repeats, and never code
// or a file that was opened to be read or edited.
function wide(input,{home=os.homedir(),now=Date.now()}={}){
  const r=input.tool_response,shell=['Bash','PowerShell'].includes(input.tool_name),at=Array.isArray(r)&&/__\w*(?:log|console|output|list|search|find|query|build|run|exec|test|status|summary|report|history|event)\w*$/i.test(input.tool_name)?r.findIndex(c=>c?.type==='text'&&c.text?.length>=4000):-1
  if(shell&&(r?.isImage||shellRead(input.tool_input?.command??'')||/\b(?:cat|sed|head|tail|git\s+(?:diff|show)|get-content)\b/i.test(input.tool_input?.command??'')))return null
  const text=shell?typeof r==='string'?r:r?.stdout:at>=0&&r.filter(c=>c?.type==='text').length===1?r[at].text:null
  if(typeof text!=='string'||text.length<4000)return null
  const lines=text.split('\n'),code=lines.filter(l=>/[{};]\s*$|^\s*(?:local|function|end|def|class|import|return|if|for|const|let|var|public|#include)\b/.test(l)).length
  if(code>lines.length*.2&&!/^\s*[[{]/.test(text))return null
  const S=require('./squeeze.cjs'),f=S.squeeze(text);if(!f||f.hidden<f.rows.length*.25)return null
  const store=require('./fold-store.cjs'),id=store.put(f.rows.join('\n'),{home,now}),said=S.about(id,f)+f.text;store.count(text.length,said.length,{home,now})
  return {hookEventName:'PostToolUse',updatedToolOutput:shell?typeof r==='string'?said:{...r,stdout:said}:r.map((c,i)=>i===at?{...c,text:said}:c)}
}
// After a summary the scripts are gone from the conversation, and the usual next step is to read them all again.
async function remember(input){
  const all=await require('./transcript.cjs').scriptsRead(input.transcript_path),list=all.filter(n=>/^[\w ]{1,60}$/.test(n)).slice(-12)
  return list.length?'RTKX: scripts read whole before this summary: '+list.join(', ')+'. Do not read them whole again to change a part. rtkx '+
    JSON.stringify({op:'studio',query:list.at(-1)+'.NAME'})+' gives the exact code of a function, several names in one call, and '+JSON.stringify({op:'studio',query:list.at(-1)})+' the list of its functions.':null
}
// Once a day, for the person and not for the model: how heavy the conversation was before the first request.
const HEAVY=80000
function heavy(input,{home=os.homedir(),now=Date.now()}={}){
  if(typeof input.transcript_path!=='string'||input.agent_id)return null
  const mark=path.join(home,'.rtkx','heavy.txt'),today=day(now),key=today+' '+String(input.session_id??'').slice(0,8)
  let last='';try{last=fs.readFileSync(mark,'utf8')}catch{}
  if(last.startsWith(today)||last.includes(key.slice(11)))return null
  const o=require('./transcript.cjs').opening(input.transcript_path,undefined,true)
  if(!o)return null
  fs.mkdirSync(path.dirname(mark),{recursive:true,mode:0o700})
  if(o.tokens<HEAVY){fs.writeFileSync(mark,'- '+key.slice(11),{mode:0o600});return null}
  fs.writeFileSync(mark,key,{mode:0o600})
  const fmt=x=>x.toLocaleString('pt-BR')
  return 'RTKX: primeira chamada, incluindo seu pedido: '+fmt(o.tokens)+' tokens de entrada ('+fmt(o.read)+' lidos do cache, '+fmt(o.write)+' gravados, '+fmt(o.direct)+' diretos).'+(o.skills?' '+o.skills+' skills listadas.':'')+' Isso mede contexto, não custo.'
}
// Once in each conversation, for the person, when a job ends: it is long, and another subject costs less in a new one. A new one pays
// its opening again, about 80 thousand input tokens at full price, and every step then rereads less. From 250 thousand tokens on that is
// even after about ten steps, and at once after more than an hour without use, because then all of it is written to the cache again.
const LONG=250000
function long(input,{home=os.homedir()}={}){
  if(typeof input.transcript_path!=='string'||input.agent_id)return null
  const mark=path.join(home,'.rtkx','long.txt'),key=String(input.session_id??'').slice(0,12);let told=[];try{told=fs.readFileSync(mark,'utf8').split('\n')}catch{}
  if(!key||told.includes(key))return null
  const n=require('./transcript.cjs').context(input.transcript_path)
  if(n<LONG)return null
  fs.mkdirSync(path.dirname(mark),{recursive:true,mode:0o700});fs.writeFileSync(mark,[key,...told.filter(Boolean)].slice(0,40).join('\n'),{mode:0o600})
  return 'RTKX: esta conversa já tem '+Math.round(n/1000)+' mil tokens de contexto na última chamada (incluindo cache, não apenas tokens novos). Se o próximo pedido for outro assunto, ou se você for parar por mais de uma hora, uma conversa nova nesta mesma pasta gasta menos. Ela já abre com a nota do que foi feito aqui e busca o resto quando precisar.'
}
async function answer(input,{mode='compact',...o}={}){
  if(input.hook_event_name==='Stop')return null
  try{const V7=require('./efficiency-v7.cjs');if(input.hook_event_name==='UserPromptSubmit'||input.hook_event_name==='SessionStart'){V7.reset(input,o);if(input.hook_event_name==='SessionStart')V7.cleanup(o.home,Date.now())}const reused=V7.apply(input,o);if(reused)return reused}catch{}
  if(input.agent_type==='rtkx-test'&&/__get_console_output$/.test(input.tool_name??''))return null
  try{const capped=require('./efficiency-v4.cjs').compact(input,o);if(capped)return capped}catch{}
  if(input.hook_event_name==='UserPromptSubmit'){require('./helpers.cjs').newRequest(input.session_id,o);const said=require('./helpers.cjs').nudge(input,o);return said&&{hookEventName:'UserPromptSubmit',additionalContext:said}}
  if(input.hook_event_name==='SessionStart'){
    // Plugins and connectors that rtkx slim left out here: one line, so that a request for one of them is not answered with a no.
    let out='';if(input.source!=='resume')try{if(fs.existsSync(path.join(o.home??os.homedir(),'.rtkx','slim.json'))){const names=require('./slim.cjs').hidden({home:o.home,root:path.resolve(process.env.CLAUDE_PROJECT_DIR||input.cwd)});if(names.length)out='RTKX: switched off in this folder because it never used them: '+names.slice(0,10).join(', ')+(names.length>10?' and '+(names.length-10)+' more':'')+'. If the person asks for one: rtkx slim --undo, then a new conversation.'}}catch{}
    // A new conversation starts from the end of the last work here, so the project is not read again to go on with it.
    if(['startup','clear'].includes(input.source)&&!process.env.RTKX_NO_LAST)try{const H=require('./handoff.cjs'),r=H.last({home:o.home,root:path.resolve(process.env.CLAUDE_PROJECT_DIR||input.cwd),skip:input.transcript_path});if(r)out=[out,H.note(r)].filter(Boolean).join('\n')}catch{}
    if(input.source!=='resume'&&!process.env.RTKX_NO_PAST)try{const l=require('./past.cjs').line({home:o.home,root:path.resolve(process.env.CLAUDE_PROJECT_DIR||input.cwd),skip:input.transcript_path,compact:input.source==='compact',mode});if(l)out=[out,l].filter(Boolean).join('\n')}catch{}
    if(input.source!=='resume')try{const l=fs.existsSync(path.join(o.home??os.homedir(),'.rtkx','pieces'))&&require('./pieces.cjs').line(o);if(l)out=[out,l].filter(Boolean).join('\n')}catch{}
    if(!['compact','clear'].includes(input.source))return out?{hookEventName:'SessionStart',additionalContext:out}:null
    require('./fold-store.cjs').forget({session:input.session_id},o)
    try{require('./efficiency-v4.cjs').reset(input,o);require('./efficiency-v3.cjs').resetPrevention(input,o)}catch{}
    try{if(fs.existsSync(path.join(o.home??os.homedir(),'.rtkx','looks')))require('./look.cjs').forget({session:String(input.session_id)},o)}catch{}
    const said=input.source==='compact'&&typeof input.transcript_path==='string'?await remember(input).catch(()=>null):null
    return said||out?{hookEventName:'SessionStart',additionalContext:[said,out].filter(Boolean).join('\n')}:null
  }
  // The cheap reader answers with row numbers, so it keeps them.
  if(STUDIO.test(input.tool_name)&&!(input.agent_type==='rtkx-read'&&/__script_read$/.test(input.tool_name))){
    const updated=await studio(input,o)
    return updated&&{hookEventName:'PostToolUse',updatedToolOutput:updated}
  }
  if(input.tool_response?.type==='image'||PICTURE.test(input.tool_name)||/^mcp__.+__execute_\w*code$/.test(input.tool_name))return pictures(input,o)
  const short=wide(input,o);if(short)return short
  const said=react(input,{mode,...o})
  return said&&{hookEventName:'PostToolUse',additionalContext:said}
}
function main(mode){
  let text=''
  process.stdin.setEncoding('utf8').on('data',s=>text+=s).on('end',async()=>{
    try{
      if(process.env.RTKX_NO_HOOK)return
      const input=JSON.parse(text)
      if(input.hook_event_name==='SubagentStart'){const said=await require('./brief.cjs').start(input);if(said)process.stdout.write(JSON.stringify(said));return}
      if(input.hook_event_name==='PreToolUse'&&/^(?:Agent|Task)$/.test(input.tool_name)){require('./brief.cjs').hold(input);return}
      if(input.hook_event_name==='SubagentStop'||input.hook_event_name==='PreToolUse'){if(input.hook_event_name==='PreToolUse'&&input.agent_type==='rtkx-test'&&/__execute_luau$/.test(input.tool_name??'')){const g=require('./qa-guard.cjs').guard(input);if(g){process.stdout.write(JSON.stringify(g));return}}const back=require('./helpers.cjs').stop(input);if(back)process.stdout.write(JSON.stringify(back));return}
      let said=/^mcp__rtkx/.test(input.tool_name??'')?(()=>{try{return require('./efficiency-v7.cjs').apply(input)}catch{return null}})():await answer(input,{mode}).catch(()=>null)
      if(['PostToolUse','UserPromptSubmit'].includes(input.hook_event_name)){
        const H=require('./helpers.cjs'),more=[];try{more.push(require('./efficiency-v3.cjs').prevention(input))}catch{}try{more.push(H.late(input))}catch{}if(input.hook_event_name==='PostToolUse')try{more.push(H.meter(said?.updatedToolOutput?{...input,tool_response:said.updatedToolOutput}:input))}catch{}
        if(more.some(Boolean))said={hookEventName:input.hook_event_name,...said,additionalContext:[said?.additionalContext,...more].filter(Boolean).join('\n')}
      }
      let tell=null;if(!['SessionStart','UserPromptSubmit'].includes(input.hook_event_name))try{tell=input.hook_event_name==='Stop'?long(input):heavy(input)}catch{}
      if(said||tell)process.stdout.write(JSON.stringify({...(said&&{hookSpecificOutput:said}),...(tell&&{systemMessage:tell})}))
    }catch{}
  }).on('error',()=>{})
}
if(require.main===module)main(process.argv[2]==='lean'?'lean':'compact')
module.exports={react,studio,wide,long,pictures,PICTURE,answer,heavy,remember,STUDIO,native,shellRead,totals,message,file,MIN}
