'use strict'
// One command for any computer: finds the AI clients, registers this version and checks it.
// Edits the user files directly, so the claude or codex programs do not need to be on PATH.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {randomUUID}=require('node:crypto')
function clients(home,env=process.env){
  const desktop=process.platform==='win32'?path.join(env.APPDATA||path.join(home,'AppData','Roaming'),'Claude'):
    process.platform==='darwin'?path.join(home,'Library','Application Support','Claude'):path.join(home,'.config','Claude')
  const codex=env.CODEX_HOME||path.join(home,'.codex'),claude=env.CLAUDE_CONFIG_DIR
  return {
    claude:{name:'Claude Code',file:claude?path.join(claude,'.claude.json'):path.join(home,'.claude.json'),marks:[claude||path.join(home,'.claude')],extra:{type:'stdio'},skills:path.join(claude||path.join(home,'.claude'),'skills'),agents:path.join(claude||path.join(home,'.claude'),'agents'),hooks:path.join(claude||path.join(home,'.claude'),'settings.json')},
    codex:{name:'Codex',file:path.join(codex,'config.toml'),marks:[codex],toml:true,skills:path.join(codex,'skills')},
    cursor:{name:'Cursor',file:path.join(home,'.cursor','mcp.json'),marks:[path.join(home,'.cursor')]},
    // Not automatic: these folders can exist without the client, or the client has no project folder.
    gemini:{name:'Gemini CLI',file:path.join(home,'.gemini','settings.json'),marks:[],manual:true},
    desktop:{name:'Claude Desktop (chat)',file:path.join(desktop,'claude_desktop_config.json'),marks:[],manual:true}
  }
}
// process.execPath can point to a versioned folder that the next Node update removes.
function stableNode(env=process.env){
  const real=fs.realpathSync(process.execPath)
  for(const dir of (env.PATH||env.Path||'').split(path.delimiter)){
    if(!path.isAbsolute(dir))continue
    const file=path.join(dir,process.platform==='win32'?'node.exe':'node')
    try{if(fs.realpathSync(file)===real)return file}catch{}
  }
  return process.execPath
}
function setJson(text,entry,extra){
  let data
  try{data=text.trim()?JSON.parse(text.replace(/^\uFEFF/,'')):{}}catch{throw Error('JSON inválido ou com comentários')}
  if(!data||typeof data!=='object'||Array.isArray(data)||data.mcpServers!==undefined&&(typeof data.mcpServers!=='object'||!data.mcpServers||Array.isArray(data.mcpServers)))throw Error('Formato inesperado')
  if(entry){
    const {command,args,type,...kept}=data.mcpServers?.rtkx||{}
    data.mcpServers={...data.mcpServers,rtkx:{...extra,command:entry.command,args:entry.args,...kept}}
  }else if(data.mcpServers)delete data.mcpServers.rtkx
  return JSON.stringify(data,null,2)+'\n'
}
const MARK='rtkx-aviso'
const ours=h=>h?.type==='command'&&Array.isArray(h.args)&&h.args.at(-1)===MARK
// The help inside Claude Code: after reads, and after a compaction. hook null removes it and leaves no empty group behind.
const EVENTS={
  PostToolUse:{matcher:'^(?:Read|Bash|PowerShell|mcp__.+__(?:script_read|execute_luau|get_console_output|search_game_tree|inspect_instance))$',timeout:10},
  SessionStart:{matcher:'compact|clear',timeout:5},
  // The helpers: when a request arrives in a heavy conversation, and when the cheap reader delivers its answer.
  UserPromptSubmit:{timeout:5},
  SubagentStop:{matcher:'^rtkx-(?:read|test)$',timeout:10},
  PreToolUse:{matcher:'^(?:Agent|Task|SubagentHandback)$',timeout:10},
  // At the end of a job, once, for the person: when a new conversation costs less.
  Stop:{timeout:5},
  // What the worker needs to begin goes with its brief.
  SubagentStart:{matcher:'^rtkx-work$',timeout:15}
}
function setHook(text,hook){
  let data
  try{data=text.trim()?JSON.parse(text.replace(/^\uFEFF/,'')):{}}catch{throw Error('JSON inválido ou com comentários')}
  const plain=x=>x&&typeof x==='object'&&!Array.isArray(x)
  if(!plain(data)||data.hooks!==undefined&&!plain(data.hooks)||Object.keys(EVENTS).some(e=>data.hooks?.[e]!==undefined&&!Array.isArray(data.hooks[e])))throw Error('Formato inesperado')
  const mine=g=>Array.isArray(g?.hooks)&&g.hooks.some(ours)
  if(!hook&&!Object.keys(EVENTS).some(e=>(data.hooks?.[e]??[]).some(mine)))return text
  data.hooks={...data.hooks}
  for(const [event,o] of Object.entries(EVENTS)){
    const had=data.hooks[event]??[]
    const kept=had.map(g=>mine(g)?{...g,hooks:g.hooks.filter(h=>!ours(h))}:g).filter(g=>!Array.isArray(g?.hooks)||g.hooks.length||had.includes(g))
    if(hook&&(!hook.leanHooks||['PostToolUse','SessionStart'].includes(event)))kept.push({...(o.matcher&&{matcher:o.matcher}),hooks:[{type:'command',command:hook.command,args:hook.args,timeout:o.timeout}]})
    data.hooks[event]=kept
    if(!kept.length)delete data.hooks[event]
  }
  if(!Object.keys(data.hooks).length)delete data.hooks
  return JSON.stringify(data,null,2)+'\n'
}
function setToml(text,entry){
  const eol=text.includes('\r\n')?'\r\n':'\n',lines=text.split(/\r?\n/)
  const own=/^\s*\[\s*mcp_servers\s*\.\s*(?:rtkx|"rtkx"|'rtkx')\s*\]\s*(?:#.*)?$/,sub=/^\s*\[\s*mcp_servers\s*\.\s*(?:rtkx|"rtkx"|'rtkx')\s*\./,table=/^\s*\[{1,2}\s*[A-Za-z0-9_"'-]/
  if(lines.some(l=>/^\s*(?:mcp_servers\s*(?:\.|=)|\[\s*mcp_servers\s*\]\s*$)/.test(l)&&!sub.test(l)&&!own.test(l)))throw Error('Cadastro TOML em formato não suportado')
  const quote=s=>JSON.stringify(s).replace(/\x7f/g,'\\u007f')
  const block=entry?['command = '+quote(entry.command),'args = ['+entry.args.map(quote).join(', ')+']']:[]
  const out=[]
  let mode='',depth=0,found=false,pending=[]
  for(const line of lines){
    if(depth){ // Inside the old multi-line args array.
      depth+=brackets(line);continue
    }
    if(own.test(line)){
      if(found)throw Error('Cadastro duplicado no TOML')
      found=true;mode='own'
      if(entry)out.push(line,...block)
      continue
    }
    if(sub.test(line))mode='sub'
    else if(table.test(line)){
      // Comments just above the next section belong to it.
      if(mode&&!entry)out.push(...pending.filter(l=>l.trim()))
      mode=''
    }
    if(mode==='own'){
      if(/^\s*args\s*=/.test(line)){depth=brackets(line.slice(line.indexOf('=')+1));continue}
      if(/^\s*command\s*=/.test(line))continue
    }
    if(mode&&!entry){if(/^\s*(#.*)?$/.test(line))pending.push(line);else pending=[];continue}
    out.push(line)
  }
  if(entry&&!found){
    while(out.length&&!out.at(-1).trim())out.pop()
    if(out.length)out.push('')
    out.push('[mcp_servers.rtkx]',...block,'')
  }
  return out.join(eol)
}
function brackets(line){
  const bare=line.replace(/"(?:\\.|[^"\\])*"|'[^']*'/g,'').replace(/#.*/,'')
  return (bare.match(/\[/g)||[]).length-(bare.match(/\]/g)||[]).length
}
function save(file,text,home){
  const exists=fs.existsSync(file),target=exists?fs.realpathSync(file):file
  if(exists){
    const old=fs.readFileSync(target,'utf8')
    if(old===text)return false
    const dir=path.join(home,'.rtkx','backups','cadastros')
    fs.mkdirSync(dir,{recursive:true,mode:0o700})
    fs.writeFileSync(path.join(dir,Date.now()+'-'+randomUUID()+'-'+path.basename(file)),old,{mode:0o600})
  }
  fs.mkdirSync(path.dirname(target),{recursive:true})
  const temp=target+'.rtkx-'+randomUUID()
  fs.writeFileSync(temp,text,{mode:exists?fs.statSync(target).mode&0o777:0o600,flag:'wx'})
  try{fs.renameSync(temp,target)}catch(e){fs.rmSync(temp,{force:true});throw e}
  return true
}
function defaults(){
  const flags=['--root','auto','--memory','local','--meter','o200k_base']
  try{require('./studio-path.cjs')();flags.push('--studio','auto')}catch{}
  return flags
}
function install(argv,{home=os.homedir(),remove=false,log=console.log}={}){
  const names=[],flags=[],all=clients(home)
  let dry=false,hooks=true,withHelpers=false
  for(let i=0;i<argv.length;i++){
    if(argv[i]==='--dry-run')dry=true
    else if(argv[i]==='--no-hook')hooks=false
    else if(argv[i]==='--helpers')withHelpers=true
    else if(argv[i]==='--no-helpers')withHelpers=false
    else if(argv[i].startsWith('--')){if(argv[i+1]===undefined)throw Error('Falta o valor de '+argv[i]);flags.push(argv[i],argv[++i])}
    else if(Object.hasOwn(all,argv[i]))names.push(argv[i])
    else throw Error('Clientes: '+Object.keys(all).join(', '))
  }
  if(!remove&&/[\\/]_npx[\\/]/.test(__filename))throw Error('Instale antes com npm install -g. Uma cópia do npx pode ser apagada')
  const chosen=names.length?names:Object.keys(all).filter(k=>!all[k].manual&&[all[k].file,...all[k].marks].some(f=>fs.existsSync(f)))
  if(!chosen.length)throw Error('Nenhum cliente encontrado. Informe um: rtkx install claude|codex|cursor|gemini|desktop')
  // --tools alone chooses the tool format and keeps the usual sources.
  const own=flags.flatMap((f,i)=>i%2||f==='--tools'?[]:[f,flags[i+1]]),used=own.length?flags:[...defaults(),...flags]
  const mode=used.lastIndexOf('--tools')<0?'lean':used[used.lastIndexOf('--tools')+1]
  const entry=remove?null:JSON.parse(require('./rtkx.cjs').run(['config','--tools',mode,...used])).mcpServers.rtkx
  if(entry)entry.command=stableNode()
  const done=[],failed=[]
  for(const key of chosen){
    const c=all[key]
    try{
      const before=fs.existsSync(c.file)?fs.readFileSync(c.file,'utf8'):''
      if(remove)clean(c,{home,dry,log})
      if(remove&&!before)continue
      const text=c.toml?setToml(before,entry):setJson(before,entry,c.extra)
      const changed=dry?text!==before:save(c.file,text,home)
      if(!dry&&!remove&&c.skills){
        for(const k of SKILLS)syncSkill(c,k,home,log)
        if(c.agents&&hooks&&withHelpers)helpers(c,home) // Without the hook nobody compares the answers of the reader.
      }
      done.push(key)
      log((dry?'[simulação] ':'')+c.name+': '+(remove?'cadastro removido':changed?'cadastrado':'já estava em dia')+' · '+c.file)
      if(!remove&&c.hooks)hook(c,hooks?{leanHooks:!withHelpers,command:stableNode(),args:[path.join(__dirname,'hook.cjs'),used[used.lastIndexOf('--tools')+1]==='compact'?'compact':'lean',MARK]}:null,{home,dry,log})
    }catch(e){failed.push(key);log(c.name+': não alterado. '+e.message+'. Arquivo: '+c.file)}
  }
  return {done,failed,flags:used,dry}
}
// Reading in fewer tokens, and making things. The other skills are installed only by name.
const SKILLS=['rtkx','rtkx-make','rtkx-fx','rtkx-blender'],skillText=k=>fs.readFileSync(path.join(__dirname,'skills',k,'SKILL.md'),'utf8')
const LEGACY_SKILLS={rtkx:new Set(['1400e06fbda7f82b546338987d185c54b8210aca020852045b248a3c7b4ebd6a','6c9354487b1cdeeaf147d86e9288d3f46fdb7a00b202093f12cb406a2f683468','cdd7c35858bce1a89c89317468c196d860feb82dc95d9b832740ef470278d845','8c689bfc6657c92d6554c07942067a0ebf585f030be12d3633e89c8ced3dec88']),'rtkx-fx':new Set(['648be2902fbeb8817c8efd0cb4e0527bb9af7eaf7638c7a47790dafda032e880'])}
;(LEGACY_SKILLS['rtkx-make']??=new Set()).add('66e5ea6b6a88b2193ee8ffbe2d99b18d867f098910c3b2189f401456a4a3e99d')
;(LEGACY_SKILLS['rtkx-fx']??=new Set()).add('d0de3d8ec625248bed8a05f865cd357bdee6c7ad8d37d710ea549568b19dbe87')
;(LEGACY_SKILLS['rtkx-blender']??=new Set()).add('332d7436517b8e9ad8f3fcac216d2e99d90e4e34f3f11bd8676e0d349260a76d')
;(LEGACY_SKILLS['rtkx']??=new Set()).add('a4159957328a228c830dc74a1c29047ce6e97cda8b2b2228177493f4ab3243cf')
function syncSkill(c,k,home,log=()=>{}){
  const file=path.join(c.skills,k,'SKILL.md'),next=skillText(k)
  const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex')
  const stamp=path.join(home,'.rtkx','skill-revisions',hash(file))
  if(fs.existsSync(file)){
    const old=fs.readFileSync(file,'utf8')
    if(old!==next&&!LEGACY_SKILLS[k]?.has(hash(old.replaceAll('\r\n','\n')))&&(!fs.existsSync(stamp)||fs.readFileSync(stamp,'utf8')!==hash(old))){
      const dir=path.join(home,'.rtkx','backups','cadastros')
      fs.mkdirSync(dir,{recursive:true,mode:0o700})
      const backup=path.join(dir,hash(old)+'-'+k+'-SKILL.md')
      if(!fs.existsSync(backup))fs.writeFileSync(backup,old,{flag:'wx',mode:0o600})
      log('Skill personalizada preservada: '+file)
      return false
    }
  }
  const changed=save(file,next,home)
  fs.mkdirSync(path.dirname(stamp),{recursive:true,mode:0o700})
  if(!fs.existsSync(stamp)||fs.readFileSync(stamp,'utf8')!==hash(next))save(stamp,hash(next),home)
  return changed
}
// The helpers of Claude Code. One that the person changed (another model, other tools) stays as it is.
const HELPERS=['rtkx-read','rtkx-work','rtkx-test'],SENT=path.join('.rtkx','helpers.json')
const sum=t=>require('node:crypto').createHash('sha256').update(t.replaceAll('\r\n','\n')).digest('hex').slice(0,16)
const helperText=n=>require('./helpers.cjs').text(n,stableNode())
const sent=home=>{try{return JSON.parse(fs.readFileSync(path.join(home,SENT),'utf8'))??{}}catch{return {}}}
function helpers(c,home){
  const old=sent(home),now={...old};let changed=false
  if(old.off)return false
  for(const n of HELPERS){
    const f=path.join(c.agents,n+'.md'),t=helperText(n);let have=null;try{have=fs.readFileSync(f,'utf8')}catch{}
    if(have!==null&&sum(have)!==sum(t)&&sum(have)!==old[n])continue
    if(save(f,t,home))changed=true
    now[n]=sum(t)
  }
  save(path.join(home,SENT),JSON.stringify(now)+'\n',home);return changed
}
function dropHelpers(c,home,{dry,log}={}){
  if(!c.agents)return
  const old=sent(home)
  for(const n of HELPERS){
    const f=path.join(c.agents,n+'.md')
    try{const h=sum(fs.readFileSync(f,'utf8'));if(h!==old[n]&&h!==sum(helperText(n)))continue;if(!dry){fs.rmSync(f);if(!fs.readdirSync(c.agents).length)fs.rmdirSync(c.agents)}log?.((dry?'[simulação] ':'')+c.name+': ajudante removido · '+f)}catch{}
  }
}
// A settings file that cannot be read never stops the registration: the reminder is optional.
function hook(c,entry,{home,dry,log}){
  try{
    const before=fs.existsSync(c.hooks)?fs.readFileSync(c.hooks,'utf8'):'',text=setHook(before,entry)
    if(text===before)return
    if(!dry)save(c.hooks,text,home)
    log((dry?'[simulação] ':'')+c.name+': economia automática '+(entry?'ligado. Para desligar: rtkx hook off':'desligado')+' · '+c.hooks)
  }catch(e){log(c.name+': economia automática não alterado. '+e.message+'. Arquivo: '+c.hooks)}
}
// Uninstall takes back the reminder and the skill, when the skill is still the copy that came with this version.
function clean(c,o){
  if(c.hooks)hook(c,null,o)
  dropHelpers(c,o.home,o)
  if(!c.skills)return
  for(const k of SKILLS){
    const dir=path.join(c.skills,k),file=path.join(dir,'SKILL.md')
    try{
      if(fs.readFileSync(file,'utf8')!==skillText(k))continue
      if(!o.dry){fs.rmSync(file);if(!fs.readdirSync(dir).length)fs.rmdirSync(dir)}
      o.log((o.dry?'[simulação] ':'')+c.name+': skill removida · '+file)
    }catch{}
  }
}
// After rtkx update: only where the skill is already installed.
function refreshSkills({home=os.homedir()}={}){
  const done=[]
  for(const c of Object.values(clients(home)))if(c.skills){
    const target=path.join(c.skills,'rtkx','SKILL.md')
    // A hook that is already on learns the matchers of this version. One that is off stays off.
    try{
      const text=c.hooks&&fs.existsSync(c.hooks)?fs.readFileSync(c.hooks,'utf8'):''
      if(text.includes('"'+MARK+'"')){
        const next=setHook(text,{leanHooks:!helperHooks(text),command:stableNode(),args:[path.join(__dirname,'hook.cjs'),/"--tools",\s*"lean"/.test(fs.existsSync(c.file)?fs.readFileSync(c.file,'utf8'):'')?'lean':'compact',MARK]})
        if(next!==text)save(c.hooks,next,home)
      }
    }catch{}
    if(fs.existsSync(target)&&SKILLS.map(k=>syncSkill(c,k,home)).concat(c.agents&&c.hooks&&fs.existsSync(c.hooks)&&helperHooks(fs.readFileSync(c.hooks,'utf8'))?helpers(c,home):false).some(Boolean))done.push(c.name)
  }
  return done
}
// rtkx hook [on|off]: without a word, only tells the state.
// An older version is about to take this place. It would leave alone, and even break on, what only this version knows: the
// reminder after a compaction, the Studio names of the hook and the second skill. Called before, it gives the work for after.
function stepBack({home=os.homedir()}={}){
  const make=skillText('rtkx-make'),old=sent(home),drop=HELPERS.map(n=>[path.join(clients(home).claude.agents,n+'.md'),old[n]])
  return ()=>{for(const c of Object.values(clients(home))){
    try{
      const text=c.hooks&&fs.existsSync(c.hooks)?fs.readFileSync(c.hooks,'utf8'):''
      if(text.includes('"'+MARK+'"')){
        const own=JSON.parse(text.replace(/^\uFEFF/,'')).hooks.PostToolUse?.flatMap(g=>g.hooks??[]).find(ours),data=JSON.parse(setHook(text,null))
        if(own)data.hooks={...data.hooks,PostToolUse:[...data.hooks?.PostToolUse??[],{matcher:'Read|Bash|PowerShell',hooks:[{...own,timeout:5}]}]}
        save(c.hooks,JSON.stringify(data,null,2)+'\n',home)
      }
    }catch{}
    for(const [f,h] of drop)try{if(sum(fs.readFileSync(f,'utf8'))===h)fs.rmSync(f)}catch{}
    if(c.skills)try{const dir=path.join(c.skills,'rtkx-make'),f=path.join(dir,'SKILL.md');if(fs.readFileSync(f,'utf8')===make){fs.rmSync(f);if(!fs.readdirSync(dir).length)fs.rmdirSync(dir)}}catch{}
  }}
}
function hookCommand([word,...rest],{home=os.homedir(),log=console.log}={}){
  if(rest.length||![undefined,'on','off'].includes(word))throw Error('rtkx hook [on|off]')
  const c=clients(home).claude,text=fs.existsSync(c.hooks)?fs.readFileSync(c.hooks,'utf8'):''
  if(word){
    const lean=/"--tools",\s*"lean"/.test(fs.existsSync(c.file)?fs.readFileSync(c.file,'utf8'):'')
    const next=setHook(text,word==='on'?{leanHooks:!HELPERS.some(n=>fs.existsSync(path.join(c.agents,n+'.md')))||sent(home).off===true,command:stableNode(),args:[path.join(__dirname,'hook.cjs'),lean?'lean':'compact',MARK]}:null)
    if(next!==text)save(c.hooks,next,home)
    log('Economia automática no Claude Code '+(word==='on'?'ligado':'desligado')+' · '+c.hooks)
    return
  }
  const on=text.includes('"'+MARK+'"'),t=require('./hook.cjs').totals({home,days:7})
  log('Economia automática no Claude Code: '+(on?'ligado':'desligado')+' · '+c.hooks)
  log('Últimos 7 dias (UTC): '+t.reads+' leituras grandes de arquivo sem o RTKX, cerca de '+t.tokens.toLocaleString('pt-BR')+' tokens.')
  const f=require('./fold-store.cjs').totals({home,days:7}),n=x=>Math.round(x/3.4/100)*100
  log('Scripts do Studio encurtados: '+f.folds+(f.folds?', de cerca de '+n(f.before).toLocaleString('pt-BR')+' para '+n(f.after).toLocaleString('pt-BR')+' tokens, sem contar o que foi aberto depois':'')+'.')
}
// rtkx helpers [on|off] [--work inherit|opus|sonnet|haiku]: the helpers of Claude Code.
function helperHooks(text){
  try{return (JSON.parse(text.replace(/^\uFEFF/,'')).hooks?.UserPromptSubmit??[]).some(g=>g.hooks?.some(ours))}catch{return false}
}
function changeHelperHooks(c,home,on){
  if(!c.hooks||!fs.existsSync(c.hooks))return
  const text=fs.readFileSync(c.hooks,'utf8')
  try{const entry=JSON.parse(text.replace(/^\uFEFF/,'')).hooks?.PostToolUse?.flatMap(g=>g.hooks??[]).find(ours)
    if(entry)save(c.hooks,setHook(text,{...entry,leanHooks:!on}),home)
  }catch{}
}
function helpersCommand(argv,{home=os.homedir(),log=console.log}={}){
  const [word,...rest]=argv[0]?.startsWith('--')?[undefined,...argv]:argv,c=clients(home).claude,file=n=>path.join(c.agents,n+'.md')
  if(![undefined,'on','off'].includes(word)||rest.length&&(rest.length!==2||rest[0]!=='--work'||!/^(?:inherit|opus|sonnet|haiku|claude-[\w.-]{1,60})$/.test(rest[1])))throw Error('rtkx helpers [on|off] [--work inherit|sonnet|opus|haiku]')
  if(word==='off'){dropHelpers(c,home,{log});changeHelperHooks(c,home,false);save(path.join(home,SENT),'{"off":true}\n',home);log('Ajudantes desligados. Vale na próxima conversa.');return}
  if(word==='on'){const s=sent(home);delete s.off;save(path.join(home,SENT),JSON.stringify(s)+'\n',home);helpers(c,home);changeHelperHooks(c,home,true)}
  if(rest.length){
    if(!fs.existsSync(file('rtkx-work')))throw Error('Ligue antes: rtkx helpers on')
    save(file('rtkx-work'),fs.readFileSync(file('rtkx-work'),'utf8').replace(/^model:.*$/m,'model: '+rest[1]),home)
  }
  for(const n of HELPERS){let t='';try{t=fs.readFileSync(file(n),'utf8')}catch{}
    log(n+': '+(t?'ligado, modelo '+(/^model:\s*(.*)$/m.exec(t)?.[1]??'da conversa').replace('inherit','igual ao da conversa'):'desligado')+' · '+{'rtkx-read':'lê e procura, não muda nada','rtkx-work':'faz um trabalho longo a partir de um resumo','rtkx-test':'roda o jogo no Studio e conta o que quebrou'}[n])}
}
async function command(argv,remove=false){
  const r=install(argv,{remove})
  if(r.failed.length)process.exitCode=1
  if(r.dry||remove||!r.done.length)return
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
  const client=new Client({name:'rtkx-install',version:require('./package.json').version})
  try{
    const entry=JSON.parse(require('./rtkx.cjs').run(['config','--tools','lean',...r.flags])).mcpServers.rtkx
    await client.connect(new StdioClientTransport({command:stableNode(),args:entry.args}))
    const status=JSON.parse((await client.callTool({name:'rtkx',arguments:{op:'connect'}})).content[0].text)
    console.log('RTKX Plus '+status.rtkx+' respondeu. Feche e abra o cliente e diga “Conecte ao RTKX Plus”.')
    if(r.flags.includes('auto')&&r.flags[r.flags.indexOf('--root')+1]==='auto')console.log('Ele poderá ler os arquivos de texto do projeto aberto em cada sessão. Para limitar: rtkx install --root PASTA')
  }finally{await client.close()}
}
module.exports={install,command,hookCommand,helpersCommand,helpers,dropHelpers,HELPERS,refreshSkills,clients,setJson,setToml,setHook,stableNode,stepBack}
