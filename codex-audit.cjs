'use strict'
// Attribution is observational: output estimates and model usage intervals are different metrics.
const fs=require('node:fs'),path=require('node:path'),readline=require('node:readline'),crypto=require('node:crypto')
const C=require('./codex-cost.cjs')
const MAX_TEXT=200000, MAX_LINE=8*1024*1024
const CAT=['leitura','pesquisa','visual','teste','alteracao','agentes','planejamento','execucao','outros','misto','sem_saida']
const hash=s=>crypto.createHash('sha256').update(s).digest('hex')
const {classifyRtkx}=require('./codex-patterns.cjs')
function kind(name,source=''){
  const info=classifyRtkx(name,source)
  if(info)return info.category
  const n=String(name||'').toLowerCase(),s=String(source).slice(0,200000).toLowerCase()
  if(/spawn_agent|send_message|followup_task|agent_message|subagent/.test(n))return 'agentes'
  if(/web_run|web_search|search_service|browser|open_url|search_web|browse/.test(n))return 'pesquisa'
  if(/view_image|screen_capture|video_capture|image_gen|imagegen|screenshot|render_preview|inspect_artifact/.test(n))return 'visual'
  if(/apply_patch|write_file|edit_block|execute_luau|save_place|create_file|update_file/.test(n))return 'alteracao'
  if(/get_console_output|run_test|start_stop_play|test_/.test(n))return 'teste'
  if(/fetch_file|read_file|read_directory|list_directory|read_resource|list_roblox|script_grep|get_roblox_skill|get_best_practices|fetch_blob/.test(n))return 'leitura'
  if(/rtkx/.test(n)){
    if(/\b(?:op|view)\s*[:=]\s*["'](?:capture|outline|digest|search|studio|recall|project_find|auto|select|group|trace|graph|records)\b/.test(s))return 'leitura'
    if(/\b(?:save|execute|write|edit|build|apply|update)\b/.test(s))return 'alteracao'
    return 'leitura' // RTKX analysis/measurement by default; unknown nested actions are not expanded.
  }
  if(/exec_command|start_process|shell|bash/.test(n)){
    if(/\b(?:npm(?:\.cmd)?\s+(?:test|run\s+test)|node(?:\.exe)?\s+--test|pytest|cargo\s+test|go\s+test|dotnet\s+test|test-path)\b/.test(s))return 'teste'
    const reads=/\b(?:git\s+(?:diff|status|show|log|ls-files)|get-content|get-childitem|get-item|select-string|rg|grep|cat|head|tail|sed\s+-n|find-str|findstr|read_text|read_bytes|readfile(?:sync)?)\b/.test(s)
    const writes=/(?:set-content|out-file|remove-item|new-item|copy-item|move-item|writefile(?:sync)?|write_text|write_bytes|apply_patch|git\s+(?:apply|commit)|\bmkdir\b)/.test(s)
    if(reads&&writes)return 'misto'
    if(writes)return 'alteracao'
    if(reads)return 'leitura'
    return 'execucao' // script ran, its purpose is otherwise ambiguous
  }
  if(/plan|checkpoint|task_list/.test(n))return 'planejamento'
  return 'outros'
}
function classify(name,args=''){
  if(name!=='exec')return {...(classifyRtkx(name,args)??{category:kind(name,args)}),nested:[]}
  const names=[...String(args).matchAll(/\btools\.([A-Za-z0-9_]+)\b/g)].map(x=>x[1])
  const info=names.length===1?classifyRtkx(names[0],args,true):null
  if(info)return {...info,nested:names}
  const cats=[...new Set(names.map(n=>kind(n,args)))]
  return {category:cats.length===1?cats[0]:cats.length>1?'misto':'outros',nested:[...new Set(names)]}
}
function catRow(){return{calls:0,outputs:0,outputBytes:0,textBytes:0,textTokensEstimated:0,estimatedOutputs:0,
  partiallyEstimated:0,images:0,duplicateReads:0,duplicateOutputs:0,roundsObserved:0,
  inputObserved:0,cachedObserved:0,outputObserved:0,contextGrowthObserved:0}}
function cleanText(value){
  let images=0,chars=0,bytes=0,sample='',partial=false
  const add=t=>{if(!t)return;chars+=t.length;bytes+=Buffer.byteLength(t);const n=MAX_TEXT-sample.length;if(n>0)sample+=t.slice(0,n);if(t.length>n)partial=true}
  function visit(v,depth=0){
    if(depth>30){partial=true;return}
    if(typeof v==='string'){
      // Strip embedded data URLs; don't treat encoded pictures as text tokens.
      const re=/data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=\r\n]+/gi
      add(v.replace(re,()=>{images++;return '[image omitted]'}));return
    }
    if(Array.isArray(v)){for(const x of v)visit(x,depth+1);return}
    if(v&&typeof v==='object'){
      if(/^(image|image_url|input_image|output_image)$/i.test(String(v.type||''))||typeof v.mimeType==='string'&&v.mimeType.startsWith('image/')){
        images++;return
      }
      for(const [k,x] of Object.entries(v)){
        if(/^(data|base64|b64_json|image_url)$/i.test(k)&&typeof x==='string'&&x.length>256){partial=true;continue}
        add(k+':');visit(x,depth+1)
      }
      return
    }
    if(v!==undefined&&v!==null)add(String(v))
  }
  if(typeof value==='string'&&value.length<=MAX_LINE&&/^\s*[\[{]/.test(value)){
    try{visit(JSON.parse(value))}catch{visit(value)}
  }else visit(value)
  return {images,chars,bytes,sample,partial}
}
function makeAudit({count}={}){
  let current=null,last=null,history=[],skipped=0,invalid=0
  const begin=(row,id)=>({id:id||'unknown',start:row.timestamp??null,end:null,categories:Object.fromEntries(CAT.map(k=>[k,catRow()])),
    nestedMentions:Object.create(null),pending:new Map(),recentCategories:new Set(),seenReads:new Set(),seenOutputs:new Set(),
    unmatchedOutputs:0,oversizeLines:0,counterGaps:0})
  function finish(t){if(!t)return null;const {pending,recentCategories,seenReads,seenOutputs,...r}=t;return {...r,unmatchedCalls:pending.size}}
  function close(){if(current){history.push(finish(current));if(history.length>100)history.shift();current=null}}
  function push(row){
    const p=row?.payload??{},type=p.type
    if(row.type==='event_msg'&&type==='task_started'){close();current=begin(row,p.turn_id||p.task_id);return}
    if(row.type==='turn_context'){
      if(!current||(p.turn_id&&current.id!=='unknown'&&p.turn_id!==current.id)){close();current=begin(row,p.turn_id)}
      if(p.turn_id)current.id=p.turn_id;return
    }
    if(row.type==='event_msg'&&type==='task_complete'){if(current){current.end=row.timestamp;close()}return}
    const tok=C.tokenEvent(row)
    if(tok){
      if(!current)current=begin(row)
      const d=C.delta(last?.total,tok.total)
      if(!d)current.counterGaps++
      else if(C.fields.some(k=>d[k]>0)){
        const cats=[...current.recentCategories],c=cats.length===0?'sem_saida':cats.length===1?cats[0]:'misto'
        const a=current.categories[c];a.roundsObserved++;a.inputObserved+=d.input;a.cachedObserved+=d.cached;a.outputObserved+=d.output
        if(tok.input!==null&&last?.input!==null&&last?.input!==undefined)a.contextGrowthObserved+=Math.max(0,tok.input-last.input)
        current.recentCategories.clear()
      }
      current.end=tok.at||current.end;last=tok;return
    }
    if(row.type!=='response_item')return
    if(/^(function_call|custom_tool_call)$/.test(type)){
      if(!current)current=begin(row)
      const args=typeof p.input==='string'?p.input:typeof p.arguments==='string'?p.arguments:''
      const {category,nested}=classify(p.name,args)
      const a=current.categories[category];a.calls++
      for(const n of nested)current.nestedMentions[n]=(current.nestedMentions[n]||0)+1
      const id=p.call_id||p.id
      if(typeof id==='string')current.pending.set(id,category)
      if(['leitura','pesquisa','visual'].includes(category)){
        const signature=hash(String(p.name)+'\0'+args)
        if(current.seenReads.has(signature))a.duplicateReads++
        current.seenReads.add(signature)
      }
      return
    }
    if(!/^(function_call_output|custom_tool_call_output|agent_message)$/.test(type))return
    if(!current)current=begin(row)
    const id=p.call_id||p.id
    let category=type==='agent_message'?'agentes':current.pending.get(id)
    if(!category){category='outros';current.unmatchedOutputs++}
    if(id)current.pending.delete(id)
    const a=current.categories[category];a.outputs++
    current.recentCategories.add(category)
    // Never save the output itself. Sizes are observed in the on-disk representation.
    const out=p.output??p.content??p.message??p.text??null
    const serialized=typeof out==='string'?out:JSON.stringify(out)??''
    a.outputBytes+=Buffer.byteLength(serialized)
    const stats=cleanText(out);a.textBytes+=stats.bytes;a.images+=stats.images
    if(typeof count==='function'){
      try{a.textTokensEstimated+=count(stats.sample);a.estimatedOutputs++;if(stats.partial)a.partiallyEstimated++}catch{a.partiallyEstimated++}
    }
    if(!stats.partial&&!stats.images&&serialized.length>0){
      const signature=hash(serialized);if(current.seenOutputs.has(signature))a.duplicateOutputs++
      current.seenOutputs.add(signature)
    }
  }
  function line(str){
    if(str.length>MAX_LINE){skipped++;if(current)current.oversizeLines++;return}
    if(!/"type"\s*:\s*"(?:event_msg|turn_context|response_item)"/.test(str.slice(0,500)))return
    if(/"type"\s*:\s*"(?:reasoning|message)"/.test(str.slice(0,300)))return
    try{push(JSON.parse(str))}catch{invalid++}
  }
  return {line,push,seed(row){last=C.tokenEvent(row)||last},result(){const turns=current?[...history,finish(current)]:history
    return {client:'codex',attribution:'observed intervals, not causal cost',tokenizer:count?'o200k_base approximate for model':'unavailable; bytes only',
      skippedOversizeLines:skipped,invalidLines:invalid,lastTurn:turns.at(-1)||null,turns}}}
}
async function read(file,{count,from}={}){
  const meter=makeAudit({count}),rl=readline.createInterface({input:fs.createReadStream(file,{encoding:'utf8'}),crlfDelay:Infinity})
  const fromMs=from?Date.parse(from):NaN
  for await(const line of rl){
    // Default report analyzes only the last turn, but seeds its exact prior usage snapshot.
    // Avoid tokenizing all previous output in huge conversations.
    const stamp=line.slice(0,160).match(/"timestamp"\s*:\s*"([^"]+)"/)?.[1]
    if(Number.isFinite(fromMs)&&stamp&&Date.parse(stamp)<fromMs){
      if(/"type"\s*:\s*"token_count"/.test(line.slice(0,400)))try{meter.seed(JSON.parse(line))}catch{}
      continue
    }
    meter.line(line)
  }
  return meter.result()
}
const n=x=>Math.round(x).toLocaleString('pt-BR')
function recommendations(t){
  if(!t)return []
  const rows=Object.entries(t.categories)
  const result=[]
  const expensive=rows.filter(([k])=>k!=='sem_saida').sort((a,b)=>b[1].textBytes-a[1].textBytes)[0]
  if(expensive?.[1].textBytes)result.push('Maior volume textual observado: '+expensive[0]+'. Use respostas delimitadas, não logs ou arquivos completos.')
  const repeated=rows.reduce((s,[,a])=>s+a.duplicateReads,0)
  if(repeated)result.push(repeated+' leituras/pesquisas/visuais idênticos: reaproveite recibos e só releia quando o conteúdo mudar.')
  if(t.categories.visual.images)result.push('Imagens: compare apenas quadros necessários; veja os detalhes sob demanda.')
  if(t.categories.agentes.calls)result.push('Agentes: divida apenas etapas realmente independentes e passe um checkpoint curto.')
  if(t.categories.misto.calls)result.push('Chamadas mistas: agrupe leituras homogêneas para permitir atribuição sem duplicar custo.')
  return result
}
function render(r,{all=false}={}){
  if(!r.lastTurn)return 'Nenhuma atividade de ferramenta encontrada.\n'
  const lines=['RTKX | Auditoria do Codex: bytes/texto estimado vs uso observado entre amostras. Não atribui fatura por ferramenta.']
  for(const t of all?r.turns:r.turns.slice(-1)){
    lines.push('\nTurno '+t.id+' | '+(t.start??'horário indisponível'))
    lines.push('Categoria | chamadas | texto KB | tokens texto estimados | entrada nos intervalos | repetições')
    for(const [k,v] of Object.entries(t.categories).filter(([,v])=>v.calls||v.outputs||v.roundsObserved).sort((a,b)=>b[1].textBytes-a[1].textBytes))
      lines.push([k,v.calls,n(v.textBytes/1024),v.estimatedOutputs?n(v.textTokensEstimated):'—',n(v.inputObserved),v.duplicateReads].join(' | '))
    const images=Object.values(t.categories).reduce((a,x)=>a+x.images,0)
    const partial=Object.values(t.categories).reduce((a,x)=>a+x.partiallyEstimated,0)
    lines.push('Imagens identificadas: '+images+' | saídas sem vínculo: '+t.unmatchedOutputs+' | linhas grandes ignoradas: '+t.oversizeLines)
    if(partial)lines.push('Estimativas parciais: '+partial+' saídas; total de texto pode ser maior.')
    for(const x of recommendations(t))lines.push('- '+x)
  }
  return lines.join('\n')+'\n'
}
async function command(args,opts){
  const raw=args.filter(a=>a!=='--bytes-only'),selection=C.choose(raw,opts)
  if(!selection.file)return selection.json?'null\n':'Nenhuma sessão Codex localizada.\n'
  let count
  if(!args.includes('--bytes-only'))try{count=require('./token-counter.cjs').tokenCount;count('')}catch{count=undefined}
  const from=selection.all?null:(await C.read(selection.file)).lastTurn?.start
  const r=await read(selection.file,{count,from})
  return selection.json?JSON.stringify(selection.all?r:{...r,turns:undefined})+'\n':render(r,selection)
}
module.exports={kind,classify,cleanText,makeAudit,read,recommendations,render,command}
