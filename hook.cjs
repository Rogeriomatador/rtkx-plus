'use strict'
// Optional help inside Claude Code (PostToolUse), so saving does not depend on the model remembering a tool.
// 1. After a large native file read it adds one line: what the read cost and which RTKX call answers the same.
// 2. A whole Luau script that arrives from Roblox Studio is folded: signatures stay, long bodies open by name.
//    The console, lists of objects and tables of numbers lose only what repeats.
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
// The new content for the same tool result, or null to leave it alone.
async function studio(input,{home=os.homedir(),now=Date.now()}={}){
  const list=input.tool_response
  if(!STUDIO.test(input.tool_name)||!Array.isArray(list))return null
  const at=list.findIndex(c=>c?.type==='text'&&c.text?.length>=4000)
  if(at<0||list.filter(c=>c?.type==='text').length!==1)return null
  const fold=require('./fold.cjs'),store=require('./fold-store.cjs'),text=list[at].text
  let about=fold.about,f=await fold.shorten(text)
  if(!f){const s=require('./squeeze.cjs');f=s.squeeze(text);about=s.about}
  if(!f)return null
  const id=store.put(f.rows.join('\n'),{home,now})
  if(store.seen({session:input.session_id,agent:input.agent_id},id,{home}))return null
  const said=about(id,f)+f.text
  store.count(text.length,said.length,{home,now})
  return list.map((c,i)=>i===at?{...c,text:said}:c)
}
async function answer(input,{mode='compact',...o}={}){
  if(input.hook_event_name==='SessionStart'){
    if(['compact','clear'].includes(input.source))require('./fold-store.cjs').forget({session:input.session_id},o)
    return null
  }
  if(STUDIO.test(input.tool_name)){
    const updated=await studio(input,o)
    return updated&&{hookEventName:'PostToolUse',updatedToolOutput:updated}
  }
  const said=react(input,{mode,...o})
  return said&&{hookEventName:'PostToolUse',additionalContext:said}
}
function main(mode){
  let text=''
  process.stdin.setEncoding('utf8').on('data',s=>text+=s).on('end',async()=>{
    try{
      const said=process.env.RTKX_NO_HOOK?null:await answer(JSON.parse(text),{mode})
      if(said)process.stdout.write(JSON.stringify({hookSpecificOutput:said}))
    }catch{}
  }).on('error',()=>{})
}
if(require.main===module)main(process.argv[2]==='lean'?'lean':'compact')
module.exports={react,studio,answer,STUDIO,native,shellRead,totals,message,file,MIN}
