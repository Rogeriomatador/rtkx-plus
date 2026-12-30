'use strict'
// Opt-in, fail-open Codex hooks. Advisory only: no cancellation, writes, approvals or tool result replacement.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto')
const C=require('./codex-cost.cjs')
const DEFAULT=Object.freeze({points:15,input:500000,context:45000,remaining:15})
const MAX_TAIL=2*1024*1024
const nowSeconds=()=>Math.floor(Date.now()/1000)
function parseArgs(args){
  const out={...DEFAULT,mode:'report',json:false}
  const numeric={'--warn-points':['points',1,100],'--max-input':['input',10000,100000000],
    '--max-context':['context',1000,1000000],'--min-remaining':['remaining',0,100]}
  const seen=new Set()
  for(let i=0;i<args.length;i++){
    const a=args[i];if(seen.has(a))throw Error('Opção repetida: '+a);seen.add(a)
    if(a==='--json'){out.json=true;continue}
    if(a==='--profile-preview'){if(out.mode!=='report')throw Error('Escolha um modo');out.mode='profile-preview';out.profile=args[++i];if(!['balanced','strict'].includes(out.profile))throw Error('Use --profile-preview balanced|strict');continue}
    if(a==='--hook'||a==='--hook-config'){if(out.mode!=='report')throw Error('Escolha um modo');out.mode=a.slice(2);continue}
    if(a==='--file'||a==='--session'){const v=args[++i];if(!v||v.startsWith('--'))throw Error(a+' exige valor');out[a.slice(2)]=v;continue}
    if(!numeric[a])throw Error('Use codex-budget [--file JSONL | --session ID] [--warn-points N] [--max-input N] [--max-context N] [--min-remaining N] [--json | --hook-config | --profile-preview balanced|strict]')
    const [k,min,max]=numeric[a],v=Number(args[++i]);if(!Number.isSafeInteger(v)||v<min||v>max)throw Error(a+': '+min+'..'+max)
    out[k]=v
  }
  if(out.file&&out.session)throw Error('Escolha --file ou --session.')
  if(out.mode!=='report'&&(out.file||out.session))throw Error('Hooks usam somente a sessão informada pelo Codex.')
  return out
}
function recent(file,max=MAX_TAIL){
  let fd;try{
    fd=fs.openSync(file,'r');const size=fs.fstatSync(fd).size,len=Math.min(size,max),buf=Buffer.alloc(len)
    const read=fs.readSync(fd,buf,0,len,size-len);let lines=buf.subarray(0,read).toString('utf8').split(/\r?\n/)
    if(size>len)lines.shift()
    for(let i=lines.length-1;i>=0;i--){
      if(!/"type"\s*:\s*"token_count"/.test(lines[i].slice(0,512)))continue
      try{const t=C.tokenEvent(JSON.parse(lines[i]));if(t)return t}catch{}
    }
  }catch{}finally{if(fd!==undefined)fs.closeSync(fd)}
  return null
}
function allowedTranscript(file,home=C.homeDir()){
  if(typeof file!=='string'||!path.isAbsolute(file)||!file.endsWith('.jsonl'))return null
  try{
    const actual=fs.realpathSync(file),root=fs.realpathSync(home)
    const rel=path.relative(root,actual)
    if(rel.startsWith('..'+path.sep)||path.isAbsolute(rel)||rel==='..')return null
    if(!['sessions','archived_sessions'].includes(rel.split(path.sep)[0]))return null
    if(!fs.statSync(actual).isFile()||!/^rollout-.*\.jsonl$/.test(path.basename(actual)))return null
    return actual
  }catch{return null}
}
function signals({base,current,peakInput,turnInput},opts=DEFAULT,now=nowSeconds()){
  const result=[]
  // Never report stale quota as current, or compare across a reset.
  const live=current?.primary&&current.primary.reset!==null&&current.primary.reset>now
  const points=live&&C.sameWindow(base?.primary,current.primary)&&current.primary.used>=base.primary.used
    ? current.primary.used-base.primary.used:null
  const remaining=live?100-current.primary.used:null
  const d=C.delta(base?.total,current?.total)
  const input=Number.isFinite(turnInput)?turnInput:d?.input??null
  const context=peakInput??current?.input??null
  if(points!==null&&points>=opts.points)result.push({code:'quota_turn',value:points,limit:opts.points})
  if(input!==null&&input>=opts.input)result.push({code:'input_turn',value:input,limit:opts.input})
  if(context!==null&&context>=opts.context)result.push({code:'context',value:context,limit:opts.context})
  if(remaining!==null&&remaining<=opts.remaining)result.push({code:'quota_low',value:remaining,limit:opts.remaining})
  return {points,remaining,input,context,signals:result}
}
function stateKey(session,turn){
  if(typeof session!=='string'||!session||typeof turn!=='string'||!turn)return null
  return crypto.createHash('sha256').update(session+'\0'+turn).digest('hex')
}
function readState(dir,key){
  try{return JSON.parse(fs.readFileSync(path.join(dir,key+'.json'),'utf8'))}catch{return null}
}
function putOnce(file,data){
  try{const fd=fs.openSync(file,'wx',0o600);try{fs.writeFileSync(fd,JSON.stringify(data))}finally{fs.closeSync(fd)}return true}catch{return false}
}
function concise(s){
  switch(s.code){
    case 'large_output':return Math.round(s.value/1024)+' KB de texto em uma resposta; solicite trechos ou campos selecionados'
    case 'repeat_output':return 'resultado de leitura identico; confira erros e revisao da fonte antes de repetir'
    case 'quota_turn':return 'cota +'+Math.round(s.value)+' pp neste turno'
    case 'quota_low':return 'restam '+Math.round(s.value)+'% na janela'
    case 'input_turn':return Math.round(s.value/1000)+' mil tokens de entrada no turno'
    case 'context':return Math.round(s.value/1000)+' mil tokens na última chamada'
    default:return 'limite de economia atingido'
  }
}
// The hook emits only one bounded warning for each threshold on a turn. No raw transcript text.
function hook(payload,opts,{home=C.homeDir(),stateDir=path.join(os.tmpdir(),'rtkx-codex-budget'),now=nowSeconds()}={}){
  if(!payload||!['UserPromptSubmit','PostToolUse'].includes(payload.hook_event_name))return {}
  const key=stateKey(payload.session_id,payload.turn_id)
  const file=allowedTranscript(payload.transcript_path,home)
  if(!key||!file)return {}
  const current=recent(file)
  try{fs.mkdirSync(stateDir,{recursive:true,mode:0o700})}catch{return {}}
  const row=path.join(stateDir,key+'.json')
  let base=readState(stateDir,key)
  if(current&&!base){
    // Lazy baseline is optional if the UserPromptSubmit event was not delivered.
    putOnce(row,{total:current.total,primary:current.primary,at:current.at,observed:payload.hook_event_name})
    base=readState(stateDir,key)
  }
  // If a new quota window starts mid-turn, compare against its first observed sample.
  // Keep the original token baseline so input still includes the whole turn.
  if(current&&base&&current.primary?.reset!==null&&current.primary?.reset!==undefined&&!C.sameWindow(base.primary,current.primary)){
    const windowFile=path.join(stateDir,key+'.window-'+current.primary.reset+'.json')
    putOnce(windowFile,current.primary)
    try{base={...base,primary:JSON.parse(fs.readFileSync(windowFile,'utf8'))}}catch{}
  }
  const all=current?signals({base,current},opts,now).signals:[]
  all.push(...require("./codex-guard.cjs").inspect(payload,opts,stateDir,key))
  if(!all.length)return {}
  // One marker per signal, even if two hooks execute simultaneously.
  const fresh=all.filter(s=>putOnce(path.join(stateDir,key+'.'+s.code),{at:now}))
  if(!fresh.length)return {}
  const warning='RTKX: '+fresh.map(concise).join('; ')+'.'
  const action='Preserve as alteracoes e os testes. Termine a etapa segura com um checkpoint curto; agrupe leituras e evite novos agentes ou repeticoes. Nao descarte erros.'
  return {systemMessage:warning,hookSpecificOutput:{hookEventName:payload.hook_event_name,additionalContext:warning+' '+action}}
}
function config(opts,cliPath=path.join(__dirname,'rtkx.cjs'),nodePath=process.execPath){
  // Preview only. Use a trusted user-installed path and review/enable the hook in Codex.
  const quote=s=>process.platform==='win32'?'"'+s.replace(/"/g,'""')+'"':"'"+s.replace(/'/g,"'\\''")+"'"
  const command=quote(nodePath)+' '+quote(cliPath)+' codex-budget --hook --warn-points '+opts.points+' --max-input '+opts.input+' --max-context '+opts.context+' --min-remaining '+opts.remaining
  const group={hooks:[{type:'command',command,timeout:3,statusMessage:'RTKX: verificando orçamento'}]}
  return {description:'RTKX Plus | Codex budget, advisory only',hooks:{UserPromptSubmit:[group],PostToolUse:[{matcher:'*',...group}]}}
}
function profilePreview(name){
  // Do not merge or install: profile capabilities are version-specific.
  if(name==='balanced')return '# RTKX: suggested isolated Codex profile; review before use.\nmodel_auto_compact_token_limit = 60000\nmodel_auto_compact_token_limit_scope = "total"\n\n[agents]\nmax_concurrent_threads_per_session = 1\n'
  return '# RTKX: experimental single-agent profile; review before use.\nmodel_auto_compact_token_limit = 45000\nmodel_auto_compact_token_limit_scope = "total"\ntool_output_token_limit = 6000\n\n[agents]\nenabled = false\n'
}
async function command(args,{home=C.homeDir(),stdin=process.stdin}={}){
  const opts=parseArgs(args)
  if(opts.mode==='profile-preview')return profilePreview(opts.profile)
  if(opts.mode==='hook-config')return JSON.stringify(config(opts),null,2)+'\n'
  if(opts.mode==='hook'){
    try{let raw='';for await(const chunk of stdin){raw+=chunk;if(raw.length>4*1024*1024)return '{}\n'}
      return JSON.stringify(hook(JSON.parse(raw),opts,{home}))+'\n'
    }catch{return '{}\n'}
  }
  const selection=C.choose([...(opts.file?['--file',opts.file]:opts.session?['--session',opts.session]:[])],{home})
  if(!selection.file)return opts.json?'null\n':'Nenhuma sessão Codex localizada.\n'
  let replayKey=null,firstWarnings={}
  const r=await C.read(selection.file,{onSnapshot(t,snapshot){
    const key=t.id+'@'+t.start
    if(key!==replayKey){replayKey=key;firstWarnings={}}
    const historicalNow=snapshot.at?Math.floor(Date.parse(snapshot.at)/1000):0
    const check=signals({base:{primary:t.primaryStart},current:snapshot,peakInput:t.peakInput,
      turnInput:t.completeAccounting?t.usage.input:undefined},opts,historicalNow)
    for(const signal of check.signals)if(!firstWarnings[signal.code])firstWarnings[signal.code]={
      at:snapshot.at,value:signal.value,limit:signal.limit,used:snapshot.primary?.used??null
    }
  }}),t=r.lastTurn
  // Historical quota points are useful; the live remaining value is only from an unexpired window.
  const report=signals({base:{primary:t?.primaryStart},current:r.latest,peakInput:t?.peakInput,
    turnInput:t?.completeAccounting?t.usage.input:undefined},opts)
  const result={client:'codex',historical: true,advisory:true,thresholds:{points:opts.points,input:opts.input,context:opts.context,remaining:opts.remaining},
    lastTurn:t,report,replayFirstWarnings:firstWarnings}
  return opts.json?JSON.stringify(result)+'\n':
    C.render(r)+'\nOrçamento consultivo: '+(report.signals.length?report.signals.map(concise).join('; '):'nenhum limite observado')+'\n'+
    Object.entries(firstWarnings).map(([code,w])=>'Replay: '+concise({code,value:w.value})+' em '+w.at+(w.used!==null?' ('+w.used+'% usado)':'')).join('\n')+
    '\nReplays mostram quando o aviso teria sido acionado, não tokens economizados. Não encerra tarefas nem altera a cota da OpenAI.\n'
}
module.exports={DEFAULT,parseArgs,recent,allowedTranscript,signals,hook,config,profilePreview,command}
