'use strict'
// Local Codex JSONL meter. Never exports prompts, file contents, command args, images or reasoning.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const readline = require('node:readline')
const ZERO = Object.freeze({input:0,cached:0,output:0,reasoning:0})
const fields = ['input','cached','output','reasoning']
const safeInt = v => Number.isSafeInteger(v) && v >= 0
const safeTime = v => typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : null
const safeName = v => typeof v === 'string' && /^[a-zA-Z0-9_.:/-]{1,120}$/.test(v) ? v : 'unknown'
function usage(t) {
  if (!t || !safeInt(t.input_tokens) || !safeInt(t.cached_input_tokens) ||
      !safeInt(t.output_tokens) || t.cached_input_tokens > t.input_tokens) return null
  return {input:t.input_tokens,cached:t.cached_input_tokens,output:t.output_tokens,
    reasoning:safeInt(t.reasoning_output_tokens) ? t.reasoning_output_tokens : 0}
}
function quota(v) {
  if (!v || typeof v.used_percent !== 'number' || !Number.isFinite(v.used_percent) ||
      v.used_percent < 0 || v.used_percent > 100) return null
  return {used:v.used_percent, minutes:safeInt(v.window_minutes) ? v.window_minutes : null,
    reset:safeInt(v.resets_at) ? v.resets_at : null}
}
function tokenEvent(row) {
  if (row?.type !== 'event_msg' || row.payload?.type !== 'token_count') return null
  const p=row.payload, total=usage(p.info?.total_token_usage)
  if (!total) return null
  const last=p.info?.last_token_usage
  return {at:safeTime(row.timestamp), total,
    input:safeInt(last?.input_tokens) && last.input_tokens > 0 ? last.input_tokens : null,
    window:safeInt(p.info?.model_context_window) ? p.info.model_context_window : null,
    primary:quota(p.rate_limits?.primary), secondary:quota(p.rate_limits?.secondary)}
}
// An unchanged total is a duplicate record; values from last_token_usage are not sums.
function delta(previous, current) {
  if (!previous || !current) return null
  if (fields.some(k => current[k] < previous[k])) return null
  return Object.fromEntries(fields.map(k => [k,current[k]-previous[k]]))
}
function sameWindow(a,b) {
  return a && b && a.reset !== null && a.reset===b.reset && a.minutes===b.minutes
}
function addTotal(a,b) {for(const k of fields) a[k]+=b[k]}
function openingTurn(at,base,id) {
  return {id:safeName(id),start:safeTime(at),end:null,model:'unknown',effort:'unknown',
    closed:false,mixedSettings:false,tokenRecords:0,rounds:0,counterGaps:0,usage:{...ZERO},tools:Object.create(null),
    execCalls:0,subagents:0,rtkxCalls:0,firstInput:null,peakInput:null,lastInput:null,
    primaryStart:base?.primary??null,primaryEnd:null,quotaBaseline:base?.primary?'prior_snapshot':null,
    firstSnapshot:null,lastSnapshot:null}
}
function finishTurn(t) {
  if (!t) return null
  const r={...t}
  delete r.firstSnapshot; delete r.lastSnapshot
  const u=r.usage
  r.usage={...u,uncached:u.input-u.cached,total:u.input+u.output}
  r.primaryPoints=sameWindow(r.primaryStart,r.primaryEnd) && r.primaryEnd.used>=r.primaryStart.used
    ? Math.round((r.primaryEnd.used-r.primaryStart.used)*100)/100 : null
  r.durationSeconds=r.start && r.end ? Math.max(0,(Date.parse(r.end)-Date.parse(r.start))/1000) : null
  // A missing baseline is explicitly unknown, not zero usage.
  r.completeAccounting=r.counterGaps===0 && r.tokenRecords>0
  return r
}
function makeMeter({onSnapshot}={}) {
  let last=null, current=null, turns=[], invalid=0, ignoredHuge=0
  const close=()=>{if(current){turns.push(finishTurn(current));if(turns.length>100)turns.shift();current=null}}
  function push(row) {
    const p=row?.payload||{}
    if(row?.type==='event_msg' && p.type==='task_started') {
      close(); current=openingTurn(row.timestamp,last,p.turn_id||p.task_id)
      return
    }
    if(row?.type==='turn_context') {
      // Some client versions omit task_started. Start only when the turn ID changes.
      if(!current || (p.turn_id && current.id!=='unknown' && p.turn_id!==current.id)) {
        close(); current=openingTurn(row.timestamp,last,p.turn_id)
      }
      if(p.turn_id)current.id=safeName(p.turn_id)
      const model=safeName(p.model),effort=safeName(p.effort||p.reasoning_effort)
      if((current.model!=='unknown'&&current.model!==model)||(current.effort!=='unknown'&&current.effort!==effort))current.mixedSettings=true
      current.model=model; current.effort=effort
      return
    }
    if(row?.type==='event_msg' && p.type==='task_complete') {
      if(current){current.closed=!p.turn_id||p.turn_id===current.id;current.end=safeTime(row.timestamp)||current.end;close()} return
    }
    const tok=tokenEvent(row)
    if(!tok&&current&&row?.type==='event_msg'&&p.type==='token_count'&&p.info!=null)current.counterGaps++
    if(tok) {
      if(!current)current=openingTurn(row.timestamp,last,undefined)
      current.tokenRecords++
      const d=delta(last?.total,tok.total)
      if(d===null)current.counterGaps++
      else if(d.cached>d.input)current.counterGaps++
      else if(fields.some(k=>d[k]>0)){addTotal(current.usage,d);current.rounds++}
      if(tok.input!==null){
        current.firstInput??=tok.input
        current.lastInput=tok.input
        current.peakInput=Math.max(current.peakInput??0,tok.input)
      }
      if(tok.primary) {
        if(!sameWindow(current.primaryStart,tok.primary)) {
          current.primaryStart=tok.primary
          current.quotaBaseline='first_snapshot_in_window'
        }
        current.primaryEnd=tok.primary
      }
      current.firstSnapshot??=tok
      current.lastSnapshot=tok
      current.end=tok.at||current.end
      last=tok
      if(onSnapshot)onSnapshot(finishTurn(current),tok)
      return
    }
    if(row?.type==='response_item' && /^(function_call|custom_tool_call)$/.test(p.type)) {
      if(!current)current=openingTurn(row.timestamp,last,undefined)
      const name=safeName(p.name)
      current.tools[name]=(current.tools[name]||0)+1
      if(name==='exec')current.execCalls++
      if(name==='spawn_agent')current.subagents++
      // Count presence only; never print or persist the input.
      const args=typeof p.input==='string'?p.input:typeof p.arguments==='string'?p.arguments:''
      if(/(?:^|[.])mcp__rtkx__rtkx\b/.test(name)||/\bmcp__rtkx__rtkx\b/.test(args)) current.rtkxCalls++
    }
  }
  function line(str) {
    // A giant image/tool result cannot contain relevant top-level records; skip it.
    if(str.length>8*1024*1024){ignoredHuge++;return}
    if(!/"type"\s*:\s*"(?:event_msg|turn_context|response_item)"/.test(str))return
    if(/"type"\s*:\s*"(?:function_call_output|custom_tool_call_output|reasoning|message|agent_message)"/.test(str.slice(0,512)))return
    try{push(JSON.parse(str))}catch{invalid++;if(current)current.counterGaps++}
  }
  return {line,push,result(){const all=current?[...turns,finishTurn(current)]:turns
    return {client:'codex',lastTurn:all.at(-1)||null,turns:all,latest:last,invalidLines:invalid,oversizeLinesSkipped:ignoredHuge}
  }}
}
async function read(file,opts) {
  const meter=makeMeter(opts)
  const stream=fs.createReadStream(file,{encoding:'utf8'})
  const rl=readline.createInterface({input:stream,crlfDelay:Infinity})
  for await(const line of rl)meter.line(line)
  return meter.result()
}
function homeDir(){return process.env.CODEX_HOME||path.join(os.homedir(),'.codex')}
function candidates(home=homeDir(),session) {
  const result=[]
  function walk(dir){let entries;try{entries=fs.readdirSync(dir,{withFileTypes:true})}catch{return}
    for(const e of entries){const p=path.join(dir,e.name)
      if(e.isSymbolicLink())continue
      if(e.isDirectory())walk(p)
      else if(e.isFile()&&/^rollout-.*\.jsonl$/.test(e.name)&&(!session||e.name.endsWith('-'+session+'.jsonl'))) {
        try{result.push({file:p,at:fs.statSync(p).mtimeMs})}catch{}
      }
    }
  }
  walk(path.join(home,'sessions')); if(session)walk(path.join(home,'archived_sessions'))
  return result.sort((a,b)=>b.at-a.at)
}
function choose(args,{home=homeDir()}={}) {
  const flags=new Map()
  for(let i=0;i<args.length;i++){
    const k=args[i];if(!['--file','--session','--json','--all'].includes(k)||flags.has(k))throw Error('Use codex-cost [--file JSONL | --session ID] [--json] [--all]')
    if(k==='--json'||k==='--all')flags.set(k,true)
    else{const v=args[++i];if(!v||v.startsWith('--'))throw Error(k+' exige um valor');flags.set(k,v)}
  }
  if(flags.has('--file')&&flags.has('--session'))throw Error('Escolha --file ou --session.')
  const id=flags.get('--session')
  if(id&&!/^[a-zA-Z0-9-]{1,100}$/.test(id))throw Error('ID de sessão inválido')
  const file=flags.has('--file')?path.resolve(flags.get('--file')):candidates(home,id)[0]?.file
  return {file,json:flags.has('--json'),all:flags.has('--all')}
}
const fmt=n=>Number.isFinite(n)?Math.round(n).toLocaleString('pt-BR'):'indisponível'
function render(r,{all=false}={}) {
  if(!r.lastTurn)return 'Nenhum turno com dados encontrado.\n'
  const lines=['RTKX | Codex: medição local (não é fatura).']
  for(const t of all?r.turns:r.turns.slice(-1)){
    lines.push('\n'+(t.start??'horário indisponível')+' | '+t.model+' / '+t.effort)
    lines.push('Entrada '+fmt(t.usage.input)+' | cache '+fmt(t.usage.cached)+' | nova '+fmt(t.usage.uncached)+' | saída '+fmt(t.usage.output))
    if(!t.completeAccounting)lines.push('Contadores incompletos: somente deltas observados; não inferir o total real.')
    lines.push('Contexto por chamada: '+fmt(t.firstInput)+' → '+fmt(t.lastInput)+' (pico '+fmt(t.peakInput)+')')
    lines.push(t.rounds+' deltas de uso | '+t.execCalls+' exec | '+t.subagents+' subagentes | '+t.rtkxCalls+' chamadas com RTKX')
    lines.push('Uso da janela: '+(t.primaryPoints===null?'indisponível':t.primaryPoints+' pontos percentuais'+(t.quotaBaseline==='prior_snapshot'?'':' desde a primeira amostra da janela')))
  }
  if(r.latest?.primary)lines.push('\nÚltima amostra (não saldo ao vivo): '+r.latest.primary.used+'% utilizado.')
  if(r.invalidLines||r.oversizeLinesSkipped)lines.push('Linhas inválidas/volumosas ignoradas: '+(r.invalidLines+r.oversizeLinesSkipped))
  return lines.join('\n')+'\n'
}
async function command(args,opts){
  const {file,json,all}=choose(args,opts)
  if(!file)return json?'null\n':'Nenhuma sessão Codex localizada.\n'
  const r=await read(file)
  if(json)return JSON.stringify(all?r:{...r,turns:undefined})+'\n'
  return render(r,{all})
}
module.exports={ZERO,fields,usage,quota,tokenEvent,delta,sameWindow,makeMeter,read,homeDir,candidates,choose,render,command}
