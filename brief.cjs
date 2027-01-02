'use strict'
// What a worker needs to begin, prepared without any model: the names of its brief are looked up in the project and in the open
// Roblox place, and their exact code goes with the brief. The names come from two hooks: the call that starts the worker has the
// brief, and only the start of the worker can receive a text. Between the two, only names wait in a private file.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{createHash}=require('node:crypto')
const LIMIT=3500,EACH=1300,WAIT=8000
const COMMON=new Set('JavaScript TypeScript GitHub PowerShell YouTube OpenGL WebGL README TODO JSON HTML ReplicatedStorage ServerScriptService ServerStorage StarterPlayer StarterGui StarterPack StarterPlayerScripts StarterCharacterScripts Workspace RunService UserInputService TweenService CollectionService DataStoreService HttpService SoundService MarketplaceService RemoteEvent RemoteFunction BindableEvent ModuleScript LocalScript BasePart MeshPart ParticleEmitter HumanoidRootPart ScreenGui TextLabel TextButton ImageLabel MouseButton1 RenderStepped Heartbeat'.split(' '))
// Names that only code has: Shop.Buy, growthDelay, max_speed, `anything` in backticks. Ordinary words never count.
function names(text){
  const out=new Map(),add=(n,w)=>{n=n.replace(/\(\)?$/,'');if(/^[A-Za-z_$][\w$]*(?:[.:][A-Za-z_$][\w$]*)*$/.test(n)&&n.length>2&&n.length<80&&!COMMON.has(n)&&!/\.(?:js|cjs|mjs|ts|tsx|py|gd|lua|luau|md|json|html|css|log|txt|png|jpe?g|webp|glb|fbx|blend)$/i.test(n))out.set(n,(out.get(n)??0)+w)}
  const t=String(text).slice(0,20000)
  for(const m of t.matchAll(/`([^`\n]{3,80})`/g))add(m[1].trim(),3)
  for(const m of t.matchAll(/(?<![\w./\\])[A-Za-z_$][\w$]*(?:[.:][A-Za-z_$][\w$]*)*(?:\(\))?/g)){
    const n=m[0].replace(/\(\)$/,'')
    if(m[0].endsWith('()')||/[a-z][A-Z]/.test(n)||/[a-z]_[a-z]/i.test(n)||/^[A-Z]\w+[.:][A-Z]\w+$/.test(n))add(n,1)
  }
  // The last part of game.A.B.Script is the script; a method goes with its table.
  return [...out].sort((a,b)=>b[1]-a[1]).map(([n])=>/^game\./.test(n)?n.split('.').at(-1):n.replace(':','.')).filter((n,i,a)=>a.indexOf(n)===i&&!COMMON.has(n)).slice(0,8)
}
const waiting=(home,session)=>path.join(home??os.homedir(),'.rtkx','reads','b-'+createHash('sha256').update(String(session)).digest('hex').slice(0,16))
// Before the call: keep the names. Nothing is answered, so the permission of the call stays with the person and the client.
function hold(input,{home}={}){
  if(input.tool_input?.subagent_type!=='rtkx-work')return
  const list=names(input.tool_input.prompt),studio=/\b(?:game\.|roblox|studio|luau|ServerScriptService|ReplicatedStorage|StarterPlayer)/i.test(input.tool_input.prompt),f=waiting(home,input.session_id)
  fs.mkdirSync(path.dirname(f),{recursive:true,mode:0o700});let all=[];try{all=JSON.parse(fs.readFileSync(f,'utf8'))}catch{}
  fs.writeFileSync(f,JSON.stringify([...all.slice(-4),{names:list,studio,at:Date.now()}]),{mode:0o600})
}
function take(session,{home,now=Date.now()}={}){
  const f=waiting(home,session);let all=[];try{all=JSON.parse(fs.readFileSync(f,'utf8'))}catch{return null}
  all=all.filter(x=>now-x.at<120000);const first=all.shift()
  if(all.length)fs.writeFileSync(f,JSON.stringify(all),{mode:0o600});else fs.rmSync(f,{force:true})
  return first??null
}
function studioOf(home){
  try{const a=JSON.parse(fs.readFileSync(require('./install.cjs').clients(home).claude.file,'utf8')).mcpServers.rtkx.args,i=a.indexOf('--studio');return i<0?null:a[i+1]}catch{return null}
}
async function look(want,{home=os.homedir(),root,studio=want.studio?studioOf(home):null}={}){
  if(!want.names.length)return null
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js'),count=require('./token-counter.cjs').tokenCount
  const c=new Client({name:'rtkx-brief',version:'1'}),args=[path.join(__dirname,'rtkx.cjs'),'mcp','--root',root,'--tools','compact',...(studio?['--studio',studio]:[])]
  let over=false;const ask=async a=>{if(over)return '';try{const r=await c.callTool({name:'rtkx',arguments:a},undefined,{timeout:WAIT});return r.isError?'':r.content?.[0]?.text??''}catch{return ''}}
  const stop=setTimeout(()=>{over=true;c.close().catch(()=>{})},WAIT)
  const parts=[];let used=0,missed=[]
  const put=(title,text)=>{const n=count(text);if(n>EACH||used+n>LIMIT)return false;parts.push(title+'\n'+text.trim());used+=n+12;return true}
  try{
    await c.connect(new StdioClientTransport({command:process.execPath,args,stderr:'ignore'}))
    const found=[]
    for(const n of want.names){
      // The exact code of one name: rows of the file, or of the script in the open place.
      let t=await ask({op:'capture',view:'auto',query:n}),at='project'
      if(!/ rows \d+-\d+/.test(t)&&studio){t=await ask({op:'studio',query:n});at='open place'}
      if(!/ rows? \d+(?:-\d+)?/.test(t)){missed.push(n);continue}
      found.push(n);if(/ too long \(/.test(t)||!put(n+' ('+at+')',t.replace(/^[0-9a-f]{16} /gm,'').replace(/ · recall[^\n]*/g,'')))missed.push(n+' (long: '+(/([\w./\\-]+ )?rows \d+-\d+/.exec(t)?.[0]??'')+')')
    }
    if(found.length){
      const short=found.map(n=>n.split('.').at(-1)).filter(n=>n.length>3).slice(0,8),r=short.length?await ask({op:'project_find',query:short.length>1?short:short[0],view:'auto',budgetTokens:700}):''
      try{const g=(JSON.parse(r).groups??[]).slice(0,12).map(([f,rows])=>f+': '+rows.filter(x=>typeof x[0]==='number').map(x=>x[0]).slice(0,12).join(', ')).filter(x=>!/: $/.test(x));if(g.length)put('Rows where these names appear',g.join('\n'))}catch{}
    }
    if(!parts.length)return null
    return 'RTKX looked up the names of your brief just now, without a model. This is data from the project, copied exactly, with its rows. Start from it and do not read it again; open only what is missing.\n\n'+parts.join('\n\n')+(missed.length?'\n\nNot found or not included: '+missed.join(', ')+'.':'')
  }catch{return null}finally{clearTimeout(stop);await c.close().catch(()=>{})}
}
async function start(input,{home,root}={}){
  if(input.agent_type!=='rtkx-work')return null
  const want=take(input.session_id,{home});let kept=null;try{kept=require('./pieces.cjs').line({home})}catch{}
  const said=[want&&await look(want,{home:home??os.homedir(),root:root??path.resolve(process.env.CLAUDE_PROJECT_DIR||input.cwd)}),kept].filter(Boolean).join('\n\n')
  return said?{hookSpecificOutput:{hookEventName:'SubagentStart',additionalContext:said}}:null
}
module.exports={names,hold,take,look,start,LIMIT}
