'use strict'
// Optional observer, never a policy or execution decision. No raw payload or
// user-controlled labels are retained. The detailed window uses ephemeral HMACs.
const {randomBytes,createHmac}=require('node:crypto')
const {performance}=require('node:perf_hooks')
const names=['gateway_menu','gateway_inspect','gateway_prepare','gateway_run','gateway_plan','gateway_recover','other']
const reads=new Set(['gateway_menu','gateway_inspect','gateway_recover'])
const states=new Set(['done','pending','ready','running','revoked','denied','stopped','operator-stopped','expired-partial','expired-before-dispatch','result-budget-stopped','journal-blocked','result-too-large','tool-error','outcome-unknown'])
const MAX=131072, WINDOW=5*60*1000, CAP=128
const detailRow=()=>({comparisons:0,identical:0,changed:0,identicalBytes:0})
const empty=()=>({calls:0,errors:0,requestBytes:0,responseBytes:0,measuredBytes:0,requestTokens:0,responseTokens:0,measuredTokens:0,durationMs:0,states:{}})
function createDiagnostics({count,now=()=>performance.now(),windowMs=WINDOW}={}){
  if(!Number.isInteger(windowMs)||windowMs<1||windowMs>WINDOW)throw Error('Invalid diagnostic window')
  const rows=Object.fromEntries(names.map(n=>[n,empty()]))
  let window=null,timer,revision=0
  function stop(){if(timer)clearTimeout(timer);timer=undefined;if(window){window.key.fill(0);window.seen.clear();window=null;revision++}}
  function current(){if(window&&now()>=window.until)stop();return window}
  function start(expected){current();if(expected!==revision||window)throw Error('Diagnostic state changed');window={key:randomBytes(32),until:now()+windowMs,seen:new Map(),comparisons:0,identical:0,changed:0,evicted:0,groups:Object.fromEntries([...reads].map(n=>[n,detailRow()]))};revision++;timer=setTimeout(stop,windowMs);timer.unref?.()}
  function end(expected){current();if(expected!==revision)throw Error('Diagnostic state changed');stop()}
  function begin(name,args){
    const at=now(),label=names.includes(name)?name:'other',w=current();let req
    // This serialization is logical MCP request accounting, not wire or billing.
    // Never save the serialized request in the collector or its async ticket.
    try{req=JSON.stringify({name,arguments:args??{}})}catch{}
    const valid=typeof req==='string'&&Buffer.byteLength(req)<=MAX
    const ticket={label,at,bytes:valid?Buffer.byteLength(req):null,tokens:null,epoch:revision}
    if(valid&&count)try{const n=count(req);if(Number.isSafeInteger(n)&&n>=0)ticket.tokens=n}catch{}
    if(valid&&w&&reads.has(label))ticket.tag=createHmac('sha256',w.key).update('request\0').update(req).digest('hex')
    return ticket
  }
  function finish(t,reply,state){
    const r=rows[t.label];r.calls++;r.durationMs+=Math.max(0,now()-t.at)
    if(reply.isError)r.errors++
    if(states.has(state))r.states[state]=(r.states[state]??0)+1
    let text;try{text=JSON.stringify(reply)}catch{}
    if(t.bytes!==null&&typeof text==='string'&&Buffer.byteLength(text)<=MAX){
      r.measuredBytes++;r.requestBytes+=t.bytes;r.responseBytes+=Buffer.byteLength(text)
      if(t.tokens!==null&&count)try{const n=count(text);if(Number.isSafeInteger(n)&&n>=0){r.measuredTokens++;r.requestTokens+=t.tokens;r.responseTokens+=n}}catch{}
      const w=current()
      if(w&&t.epoch===revision&&t.tag&&!reply.isError){
        const result=createHmac('sha256',w.key).update('response\0').update(text).digest('hex'),prev=w.seen.get(t.tag)
        if(prev!==undefined){
          const group=w.groups[t.label];w.comparisons++;group.comparisons++
          if(prev===result){w.identical++;group.identical++;group.identicalBytes+=t.bytes+Buffer.byteLength(text)}
          else{w.changed++;group.changed++}
          w.seen.delete(t.tag)
        }
        else if(w.seen.size>=CAP){w.seen.delete(w.seen.keys().next().value);w.evicted++}
        w.seen.set(t.tag,result)
      }
    }
  }
  function snapshot(){const w=current();return {version:1,source:'partial-local-gateway-metrics',unit:'UTF-8 bytes',tokenEncoding:count?'o200k_base':null,scope:'Logical gateway requests/replies only; not upstream, model context or billing.',revision,metrics:Object.fromEntries(names.map(n=>[n,{...rows[n],durationMs:Math.round(rows[n].durationMs*1000)/1000,states:{...rows[n].states}}])),detail:w?{active:true,remainingMs:Math.max(0,Math.ceil(w.until-now())),tracked:w.seen.size,comparisons:w.comparisons,identical:w.identical,changed:w.changed,evicted:w.evicted,groups:structuredClone(w.groups),warning:'Identical observations only, not proof of waste or permission to skip.'}:{active:false}}}
  // Export intentionally excludes even detailed-window aggregates. Only fixed-label
  // session metrics can leave this module via the operator's manual export.
  function exportMetrics(){const {detail,revision,...report}=snapshot();return report}
  return {begin,finish,snapshot,exportMetrics,start,end,close:stop}
}
module.exports={createDiagnostics}
