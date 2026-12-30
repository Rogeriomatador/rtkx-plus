'use strict'
// rtkx slim: what each conversation of this folder loads before the first request and never used here, and a way to leave it
// out in this folder only: plugins, connectors, and the long descriptions of single skills. It writes the official settings of
// Claude Code (enabledPlugins, skillOverrides, deniedMcpServers, permissions.deny) in .claude/settings.local.json, keeps what was there before, and --undo puts it back. Nothing is uninstalled.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),readline=require('node:readline')
const T=require('./transcript.cjs')
const say=n=>Math.round(n).toLocaleString('pt-BR')
const json=file=>{try{return JSON.parse(fs.readFileSync(file,'utf8'))}catch(e){if(e.code==='ENOENT')return {};throw Error('Não consegui ler '+file+': '+e.message)}}
const base=home=>process.env.CLAUDE_CONFIG_DIR||path.join(home,'.claude')
const MINE=/^rtkx/i,LEAST=25
// Parts of the app itself, not connectors that the person added.
const BUILT=/^(?:ccd_|cowork|computer-use|Claude_Browser|claude-in-chrome|visualize|ide$)/i
// The server of a tool, and the plugin that brings the server, as the client writes them.
const server=name=>/^mcp__(.+?)__/.exec(name)?.[1]
const flat=s=>String(s).replace(/[^A-Za-z0-9_-]/g,'_')
// One pass over a conversation: what was listed at the start, and what was called.
async function look(file,seen){
  const lists={skills:null,tools:[],agents:[],connectors:[]};let begun=false,steps=0,app=false
  for await(const line of readline.createInterface({input:fs.createReadStream(file,'utf8'),crlfDelay:Infinity})){
    const listing=!begun&&line.includes('"attachment"'),call=line.includes('"tool_use"'),typed=line.includes('<command-name>'),paid=line.includes('"usage"')
    if(!listing&&!call&&!typed&&!paid)continue
    let e;try{e=JSON.parse(line)}catch{continue}
    if(/desktop/.test(e.entrypoint??''))app=true
    if(e.type==='attachment'&&!begun){
      const a=e.attachment??{}
      if(a.type==='skill_listing')lists.skills=typeof a.content==='string'?a.content:[].concat(e.rendered??[]).map(r=>r?.content??'').join('\n')
      else if(a.type==='deferred_tools_delta')lists.tools.push(...a.addedNames??[])
      else if(a.type==='agent_listing_delta')lists.agents.push(...a.addedLines??[])
      else if(a.type==='mcp_instructions_delta')(a.addedNames??[]).forEach((n,i)=>lists.connectors.push([n,String(a.addedBlocks?.[i]??'')]))
      continue
    }
    if(e.type==='assistant'){
      if(e.message?.usage&&!e.isSidechain){begun=true;steps++}
      for(const b of [].concat(e.message?.content??[]))if(b.type==='tool_use'){
        const s=server(b.name);if(s)seen.servers.add(s)
        if(b.name==='Skill'&&b.input?.skill)seen.skills.add(String(b.input.skill))
        if(b.input?.subagent_type)seen.agents.add(String(b.input.subagent_type))
      }
    }else if(typed)for(const m of line.matchAll(/<command-name>\/?([\w:.-]+)/g))seen.skills.add(m[1])
  }
  return {...lists,steps,app}
}
// Every plugin this computer knows, by the short name that its skills carry.
function plugins(home,root){
  const dir=base(home),ids=new Map(),add=id=>{const n=id.slice(0,id.lastIndexOf('@'));if(n)(ids.get(n)??ids.set(n,new Set()).get(n)).add(id)}
  for(const f of [path.join(dir,'settings.json'),path.join(root,'.claude','settings.json'),path.join(root,'.claude','settings.local.json')])for(const [id,on] of Object.entries(json(f).enabledPlugins??{}))if(on)add(id)
  try{for(const d of fs.readdirSync(path.join(dir,'plugins','synced'),{withFileTypes:true}))if(d.isDirectory())add(d.name+'@synced')}catch{}
  return ids
}
async function plan({home=os.homedir(),root=process.cwd(),days=30,now=Date.now(),count=s=>s.length/3.4}={}){
  const here=T.newest({home,project:root,days,now}),few=here.length<3,files=(few?T.newest({home,days,now}):here).slice(0,60),seen={servers:new Set(),skills:new Set(),agents:new Set()}
  if(!files.length)return null
  let start=null,steps=0
  for(const f of files){const l=await look(f.file,seen);steps+=l.steps;if(!start&&(l.skills||l.tools.length)&&(few||l.steps))start={...l,file:f.file}}
  if(!start)return {empty:true,files:files.length}
  const report=await T.read(start.file,{count}),k=report?.tokenizer??1.3,by=new Map(),own=[]
  const group=n=>by.get(n)??by.set(n,{plugin:n,skills:0,agents:0,tools:0,tokens:0,used:false}).get(n)
  const ids=plugins(home,root)
  for(const row of (start.skills??'').split(/\n(?=- )/)){
    const m=/^- ([\w.-]+?)(?::([\w.-]+))?(?::|$)/.exec(row);if(!m)continue
    const name=m[2]?m[1]+':'+m[2]:m[1],n=count(row)*k
    // Skills of the account carry a prefix of their own and are not a plugin.
    if(m[2]&&m[1]!=='anthropic-skills'){const g=group(m[1]);g.skills++;g.tokens+=n;if(seen.skills.has(name)||seen.skills.has(m[2]))g.used=true}
    else own.push({name,tokens:n,rest:Math.max(0,n-count('- '+name)*k),used:seen.skills.has(name)||seen.skills.has(name.split(':').at(-1))})
  }
  for(const row of start.agents){const m=/^- ([\w.-]+):([\w.-]+):/.exec(row);if(!m)continue;const g=group(m[1]);g.agents++;g.tokens+=count(row)*k;if(seen.agents.has(m[1]+':'+m[2]))g.used=true}
  // A server that comes with a plugin is called plugin_NAME_SERVER.
  const owner=s=>{let best='';for(const n of [...ids.keys(),...by.keys()])if(s.startsWith('plugin_'+flat(n)+'_')&&n.length>best.length)best=n;return best},links=new Map()
  const link=n=>links.get(n)??links.set(n,{name:n,tools:0,tokens:0,said:0,used:seen.servers.has(n)}).get(n)
  const weigh=(s,label,tokens,tool)=>{const p=owner(s);if(p){const g=group(p);g.tools+=tool;g.tokens+=tokens;if(seen.servers.has(s))g.used=true}else{const l=link(s);l.tools+=tool;if(tool)l.tokens+=tokens;else l.said+=tokens;if(label)l.label=label}}
  for(const t of start.tools){const s=server(t);if(s)weigh(s,'',count(t+'\n')*k,1)}
  for(const [n,text] of start.connectors)weigh(flat(n.replace(/^plugin:([^:]+):/,'plugin_$1_')),n,count(text)*k,0)
  const off=[...by.values()].filter(g=>!g.used&&!MINE.test(g.plugin)&&g.tokens>=LEAST).map(g=>({...g,ids:[...ids.get(g.plugin)??[]]})).sort((a,b)=>b.tokens-a.tokens)
  const shorter=own.filter(s=>!s.used&&!MINE.test(s.name)&&s.rest>=LEAST).sort((a,b)=>b.rest-a.rest)
  // The app hands its connectors over by itself: there a rule takes the tools out, and the text about how to use them stays.
  const idle=[...links.values()].filter(l=>!l.used&&!MINE.test(l.name)&&!BUILT.test(l.name)&&l.tokens+l.said>=60).map(l=>({...l,off:l.tokens+(start.app?0:l.said)})).filter(l=>l.off>=LEAST).sort((a,b)=>b.off-a.off)
  const tokens=off.filter(g=>g.ids.length).reduce((n,g)=>n+g.tokens,0)+shorter.reduce((n,s)=>n+s.rest,0)+idle.reduce((n,l)=>n+l.off,0)
  return {root,app:start.app,days,few,files:files.length,steps,opened:report?.openedWith??0,share:report?.parts.find(p=>p.name==='opening')?.percent??0,off,shorter,idle,tokens:Math.round(tokens)}
}
// Windows writes the same folder with C: and c:.
const own=root=>process.platform==='win32'?path.resolve(root).toLowerCase():path.resolve(root)
// The folder where the conversations began: this one or one above it.
function project(home,dir){for(let d=path.resolve(dir);;d=path.dirname(d)){if(T.newest({home,project:d}).length)return d;if(d===path.dirname(d)||d===path.resolve(home))return path.resolve(dir)}}
const local=root=>path.join(root,'.claude','settings.local.json'),log=home=>path.join(home,'.rtkx','slim.json')
function save(file,value){
  fs.mkdirSync(path.dirname(file),{recursive:true});const temp=file+'.'+process.pid
  try{fs.writeFileSync(temp,JSON.stringify(value,null,2)+'\n',{mode:0o600});fs.renameSync(temp,file)}catch(e){fs.rmSync(temp,{force:true});throw e}
}
// This file is personal. A folder made by hand is not in the ignore list of git yet.
function keepOut(root){
  try{const f=path.join(root,'.git','info','exclude');if(!fs.statSync(path.join(root,'.git')).isDirectory())return;let t='';try{t=fs.readFileSync(f,'utf8')}catch{};if(!t.includes('.claude/settings.local.json')){fs.mkdirSync(path.dirname(f),{recursive:true});fs.appendFileSync(f,(t&&!t.endsWith('\n')?'\n':'')+'.claude/settings.local.json\n')}}catch{}
}
function apply(p,{home=os.homedir(),keep=[],now=Date.now()}={}){
  const file=local(p.root),now0=json(file),all=json(log(home)),was=all[own(p.root)]??{at:now,made:!fs.existsSync(file),set:{}},put=(key,name,value)=>{
    const box=now0[key]??={};if(box[name]===value)return 0
    ;(was.set[key]??={})[name]??={before:box[name]??null,value};was.set[key][name].value=value;box[name]=value;return 1
  };let n=0
  const kept=new Set(keep)
  for(const g of p.off)if(!kept.has(g.plugin))for(const id of g.ids)n+=put('enabledPlugins',id,false)
  for(const s of p.shorter)if(!kept.has(s.name))n+=put('skillOverrides',s.name,'name-only')
  const add=(name,box,key,item)=>{const list=box[key]??=[],same=x=>JSON.stringify(x)===JSON.stringify(item);if(list.some(same))return 0;list.push(item);(was.lists??={});(was.lists[name]??=[]).push(item);return 1}
  for(const l of p.idle)if(!kept.has(l.name)&&!kept.has(l.label)){
    n+=add('deniedMcpServers',now0,'deniedMcpServers',{serverName:l.label??l.name})
    if(l.tools)n+=add('deny',now0.permissions??={},'deny','mcp__'+l.name)
  }
  was.names=[...new Set([...was.names??[],...p.off.filter(g=>g.ids.length&&!kept.has(g.plugin)).map(g=>g.plugin),...p.idle.filter(l=>!kept.has(l.name)&&!kept.has(l.label)).map(l=>l.label??l.name)])]
  if(!n)return 0
  all[own(p.root)]=was;save(log(home),all);save(file,now0);keepOut(p.root);return n
}
// Puts back only what is still as slim left it. What the person changed later stays.
function undo({home=os.homedir(),root=process.cwd()}={}){
  const all=json(log(home)),was=all[own(root)];if(!was)return 0
  const file=local(root),now=json(file);let n=0
  for(const [key,names] of Object.entries(was.set)){
    const box=now[key];if(!box)continue
    for(const [name,{before,value}] of Object.entries(names))if(box[name]===value){if(before===null)delete box[name];else box[name]=before;n++}
    if(!Object.keys(box).length)delete now[key]
  }
  const drop=(box,key,items)=>{if(!Array.isArray(box?.[key]))return;for(const item of items??[]){const i=box[key].findIndex(x=>JSON.stringify(x)===JSON.stringify(item));if(i>=0){box[key].splice(i,1);n++}}if(!box[key].length)delete box[key]}
  drop(now,'deniedMcpServers',was.lists?.deniedMcpServers);drop(now.permissions,'deny',was.lists?.deny);if(now.permissions&&!Object.keys(now.permissions).length)delete now.permissions
  if(was.made&&!Object.keys(now).length)fs.rmSync(file,{force:true});else save(file,now)
  delete all[own(root)];save(log(home),all);return n
}
function render(p,{applied}={}){
  if(!p)return 'Nenhuma conversa do Claude Code encontrada. Use o Claude nesta pasta e tente de novo.\n'
  if(p.empty)return 'As conversas encontradas não guardaram a lista do que abre com elas. Abra uma conversa nova nesta pasta e tente de novo.\n'
  const can=p.off.filter(g=>g.ids.length),cannot=p.off.filter(g=>!g.ids.length),out=[]
  out.push('rtkx slim | '+(p.few?'esta pasta tem poucas conversas, então olhei '+p.files+' de todas as pastas':p.files+' conversas desta pasta')+' em '+p.days+' dias'+(p.opened>p.tokens?' | a última abriu com '+say(p.opened)+' tokens':''))
  if(!can.length&&!p.shorter.length&&!p.idle.length)out.push('Nada para desligar: tudo o que abre com a conversa já foi usado aqui, ou pesa muito pouco.')
  else{
    out.push((applied?'Desligado':'Dá para tirar')+' só nesta pasta, cerca de '+say(p.tokens)+' tokens de cada abertura'+(p.opened>p.tokens&&p.share?', perto de '+(p.share*p.tokens/p.opened).toLocaleString('pt-BR',{maximumFractionDigits:1})+'% do custo da última conversa':'')+':')
    for(const g of can.slice(0,12))out.push('- plugin '+g.plugin+': '+[g.skills&&g.skills+' skills',g.agents&&g.agents+' agentes',g.tools&&g.tools+' ferramentas'].filter(Boolean).join(', ')+', '+say(g.tokens)+' tokens, sem uso')
    if(can.length>12)out.push('- mais '+(can.length-12)+' plugins sem uso, '+say(can.slice(12).reduce((n,g)=>n+g.tokens,0))+' tokens')
    for(const l of p.idle.slice(0,12))out.push('- conector '+(l.label??l.name)+': '+[l.tools&&l.tools+' ferramentas'].filter(Boolean).join('')+(l.tools?', ':'')+say(l.off)+' tokens, sem uso')
    if(p.idle.length>12)out.push('- mais '+(p.idle.length-12)+' conectores sem uso, '+say(p.idle.slice(12).reduce((n,l)=>n+l.off,0))+' tokens')
    if(p.shorter.length)out.push('- '+p.shorter.length+' skills soltas ficam só com o nome, '+say(p.shorter.reduce((n,s)=>n+s.rest,0))+' tokens: '+p.shorter.slice(0,6).map(s=>s.name).join(', ')+(p.shorter.length>6?'...':'')+'. A IA ainda pode usar cada uma')
  }
  if(cannot.length)out.push('Sem uso, mas só saem pelo aplicativo ou pelo claude.ai: '+cannot.slice(0,6).map(g=>g.plugin+' ('+say(g.tokens)+')').join(', ')+'.')
  const rest=p.app?p.idle.filter(l=>l.said>=100):[]
  if(rest.length)out.push('No aplicativo, as instruções destes conectores continuam entrando ('+say(rest.reduce((n,l)=>n+l.said,0))+' tokens): '+rest.slice(0,8).map(l=>(l.label??l.name)+' ('+say(l.said)+')').join(', ')+'. Só saem desligando o conector na lista de conectores do aplicativo.')
  out.push(applied?'Vale para as próximas conversas desta pasta. Para voltar: rtkx slim --undo':can.length||p.shorter.length||p.idle.length?'Nada mudou ainda. Mostre à pessoa e, se ela aceitar: rtkx slim --apply (para manter algum: --keep NOME). Para voltar depois: rtkx slim --undo':'')
  return out.filter(Boolean).join('\n')+'\n'
}
async function command(args,{home=os.homedir(),cwd=process.cwd()}={}){
  const rest=[...args],flag=n=>{const i=rest.indexOf(n);return i>=0&&!!rest.splice(i,1)},pick=n=>{const i=rest.indexOf(n);return i<0?undefined:rest.splice(i,2)[1]},keep=[]
  const asked=flag('--apply'),back=flag('--undo'),raw=flag('--json'),d=pick('--days'),given=pick('--root'),root=given?path.resolve(given):project(home,cwd);for(let k;(k=pick('--keep'));)keep.push(...k.split(','))
  const days=d===undefined?30:Number(d)
  if(rest.length||asked&&back||!Number.isSafeInteger(days)||days<1||days>90)throw Error('Use slim [--days 1..90] [--root DIR] [--keep NAME[,NAME]] [--apply | --undo] [--json]')
  if(root===path.resolve(home)&&(asked||back))throw Error('Esta é a pasta do usuário, que vale para todos os projetos. Entre na pasta do projeto, ou use --root')
  if(back){const n=undo({home,root});return n?n+' ajustes voltaram ao que eram nesta pasta. Vale para as próximas conversas.\n':'O slim não mudou nada nesta pasta.\n'}
  const p=await plan({home,root,days,count:require('./token-counter.cjs').tokenCount})
  if(p?.off&&keep.length){const k=new Set(keep);p.tokens-=p.off.filter(g=>k.has(g.plugin)&&g.ids.length).reduce((n,g)=>n+g.tokens,0)+p.shorter.filter(s=>k.has(s.name)).reduce((n,s)=>n+s.rest,0)+p.idle.filter(l=>k.has(l.name)||k.has(l.label)).reduce((n,l)=>n+l.off,0);p.idle=p.idle.filter(l=>!k.has(l.name)&&!k.has(l.label));p.off=p.off.filter(g=>!k.has(g.plugin));p.shorter=p.shorter.filter(s=>!k.has(s.name));p.tokens=Math.max(0,Math.round(p.tokens))}
  const applied=asked&&p?.off?apply(p,{home}):0
  return raw?JSON.stringify({...p,applied})+'\n':render(p,{applied})
}
// What is out in this folder, for the note at the start of a conversation. The model then knows that it exists.
function hidden({home=os.homedir(),root}={}){return json(log(home))[own(root)]?.names??[]}
module.exports={hidden,plan,apply,undo,render,command,look,plugins}
