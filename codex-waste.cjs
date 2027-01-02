'use strict'
// Offline replay: no model calls, no transcript mutation, no text export.
const fs=require('node:fs'),readline=require('node:readline'),crypto=require('node:crypto')
const C=require('./codex-cost.cjs'),A=require('./codex-audit.cjs')
const LIMIT=8*1024*1024,MAX_CALLS=10000
const hash=v=>crypto.createHash('sha256').update(v).digest('hex')
const safeName=v=>typeof v==='string'&&/^[a-zA-Z0-9_.:-]{1,120}$/.test(v)?v:'unknown'
const {overlap}=require('./codex-patterns.cjs')
const O=require('./codex-observation.cjs')
function makeReplay({cap=6000,count}={}){
 let last=null,t=null,turns=[],skipped=0
 function begin(row,id){return{id:safeName(id),start:row.timestamp??null,rounds:0,pending:new Map(),seen:new Map(),windows:new Set(),overlapLimited:false,requests:new Map(),tokenCache:new Map(),tokenizerCalls:0,tokenizerCacheHits:0,groups:new Map(),events:[],counterGaps:0,unmatched:0,agentMessages:0,overflow:0,skipped:0}}
 function group(c){const key=c.category+'|'+c.name;if(!t.groups.has(key))t.groups.set(key,{category:c.category,name:c.name,calls:0,outputs:0,textBytes:0,textTokens:0,estimated:0,partial:0,images:0,overlapBytes:0,repeatBytes:0,repeatCount:0,large:0,exposureBytes:0,repeatExposureBytes:0,failedOutputs:0,repeatRequestCount:0,changedResponseCount:0,repeatTextTokens:0});return t.groups.get(key)}
 function close(){if(!t)return
  for(const e of t.events){const n=Math.max(0,t.rounds-e.round);e.g.exposureBytes+=e.bytes*n;if(e.repeat)e.g.repeatExposureBytes+=e.bytes*n}
  const groups=[...t.groups.values()].sort((a,b)=>b.exposureBytes-a.exposureBytes||b.textBytes-a.textBytes)
  turns.push({id:t.id,overlapLimited:t.overlapLimited,start:t.start,rounds:t.rounds,counterGaps:t.counterGaps,unmatched:t.unmatched,agentMessages:t.agentMessages,pending:t.pending.size,overflow:t.overflow,skipped:t.skipped,tokenizerCalls:t.tokenizerCalls,tokenizerCacheHits:t.tokenizerCacheHits,groups})
  if(turns.length>100)turns.shift();t=null
 }
 function push(row){
  const p=row?.payload||{},k=p.type
  if(row.type==='event_msg'&&k==='task_started'){close();t=begin(row,p.turn_id||p.task_id);return}
  if(row.type==='turn_context'){if(!t||(p.turn_id&&t.id!=='unknown'&&t.id!==p.turn_id)){close();t=begin(row,p.turn_id)}if(p.turn_id)t.id=safeName(p.turn_id);return}
  if(row.type==='event_msg'&&k==='task_complete'){close();return}
  const token=C.tokenEvent(row)
  if(token){if(!t)t=begin(row);const d=C.delta(last?.total,token.total);if(!d)t.counterGaps++;else if(C.fields.some(k=>d[k]>0))t.rounds++;last=token;return}
  if(row.type!=='response_item')return
  if(/^(function_call|custom_tool_call)$/.test(k)){
   if(!t)t=begin(row)
   const args=typeof p.input==='string'?p.input:typeof p.arguments==='string'?p.arguments:''
   const cl=A.classify(p.name,args), name=safeName(p.name)
   // Static nested names are useful labels, not proof of executed calls.
   const label=cl.operation?'rtkx.'+cl.operation:name==='exec'&&cl.nested.length===1?safeName(cl.nested[0]):name
   const c={category:cl.category,name:label,signature:hash(name+'\0'+args),verified:O.verifiedRead(name,args)}
   group(c).calls++
   const id=p.call_id||p.id
   if(typeof id==='string'&&t.pending.size<MAX_CALLS)t.pending.set(id,c);else t.overflow++
   return
  }
  if(!/^(function_call_output|custom_tool_call_output|agent_message)$/.test(k))return
  if(!t)t=begin(row)
  const id=p.call_id||p.id,c=t.pending.get(id)||{category:k==='agent_message'?'agentes':'outros',name:'unmatched',signature:null}
  if(k==="agent_message")t.agentMessages++;else if(!t.pending.has(id))t.unmatched++
  t.pending.delete(id)
  const g=group(c),out=p.output??p.content??p.message??p.text??null,s=A.cleanText(out)
  g.outputs++;g.textBytes+=s.bytes;g.images+=s.images
  let estimated=null
  if(count)try{
   const sampleKey=hash(s.sample)
   if(t.tokenCache.has(sampleKey)){estimated=t.tokenCache.get(sampleKey);t.tokenizerCacheHits++}
   else{t.tokenizerCalls++;estimated=count(s.sample);if(t.tokenCache.size<512)t.tokenCache.set(sampleKey,estimated)}
   g.textTokens+=estimated;g.estimated++;if(s.partial)g.partial++
  }catch{g.partial++}
  const failed=p.is_error===true||O.failed(out);if(failed)g.failedOutputs++
  if(s.bytes>cap)g.large++
  // Exact same request + exact same response, read/search only, no images or partial text.
  // This is historical evidence, not permission to cache a future request.
  let repeat=false
  if(c.signature&&c.verified&&!failed&&!s.partial&&!s.images&&s.bytes>0){
   const serial=typeof out==='string'?out:JSON.stringify(out)??''
   const responseHash=hash(serial),key=c.signature+':'+responseHash
   if(t.requests.has(c.signature)){g.repeatRequestCount++;if(t.requests.get(c.signature)!==responseHash)g.changedResponseCount++}
   if(t.requests.size<MAX_CALLS||t.requests.has(c.signature))t.requests.set(c.signature,responseHash)
   if(t.seen.has(key)){repeat=true;g.repeatCount++;g.repeatBytes+=s.bytes;if(estimated!==null)g.repeatTextTokens+=estimated}
   else if(t.seen.size<MAX_CALLS)t.seen.set(key,true)
   else t.overflow++
   if(!repeat){const shared=overlap(t.windows,s.sample);g.overlapBytes+=shared.bytes;t.overlapLimited||=shared.limited}
  }
  if(t.events.length<MAX_CALLS)t.events.push({g,bytes:s.bytes,round:t.rounds,repeat})
  else t.overflow++
 }
 function line(s){
  if(s.length>LIMIT){skipped++;if(t)t.skipped++;return}
  if(!/"type"\s*:\s*"(?:response_item|event_msg|turn_context)"/.test(s.slice(0,500)))return
  if(/"type"\s*:\s*"(?:reasoning|message)"/.test(s.slice(0,300)))return
  try{push(JSON.parse(s))}catch{skipped++;if(t)t.skipped++}
 }
 return{push,line,seed(row){last=C.tokenEvent(row)||last},result(){close();return{mode:'offline_replay',unit:'text bytes x subsequent nonzero usage intervals; exposure proxy, not actual tokens or savings',cap,skipped,turns,lastTurn:turns.at(-1)||null}}}
}
async function read(file,opts={}){
 const meter=makeReplay(opts),rl=readline.createInterface({input:fs.createReadStream(file,{encoding:'utf8'}),crlfDelay:Infinity})
 const from=opts.from?Date.parse(opts.from):NaN
 for await(const s of rl){
  const stamp=s.slice(0,160).match(/"timestamp"\s*:\s*"([^"]+)"/)?.[1]
  if(Number.isFinite(from)&&stamp&&Date.parse(stamp)<from){if(/"type"\s*:\s*"token_count"/.test(s.slice(0,400)))try{meter.seed(JSON.parse(s))}catch{};continue}
  meter.line(s)
 }
 return meter.result()
}
function render(r,all=false){
 if(!r.lastTurn)return 'No matching Codex turn.\n'
 const lines=['RTKX Codex waste replay | read-only; no quota spent by this analysis.',
 'Exposure = text bytes x later usage intervals; opportunity ranking, NOT measured tokens or quota savings.']
 for(const t of all?r.turns:[r.lastTurn]){
  lines.push('\nTurn '+t.id+' | '+t.rounds+' usage intervals')
  lines.push('Category | Tool | Calls | Text bytes | Est. text tokens* | Duplicate read bytes | Other shared bytes | Failed | Outputs > '+r.cap+' B | Exposure proxy')
  for(const g of t.groups.slice(0,12))lines.push([g.category,g.name,g.calls,g.textBytes,g.estimated?g.textTokens:null,g.repeatBytes,g.overlapBytes,g.failedOutputs,g.large,g.exposureBytes].join(' | '))
  const repeats=t.groups.reduce((n,g)=>n+g.repeatBytes,0)
  const large=t.groups.reduce((n,g)=>n+g.large,0)
  lines.push('Exact repeated read/search output: '+repeats+' bytes; large outputs: '+large+'.')
  const failed=t.groups.reduce((n,g)=>n+g.failedOutputs,0),changed=t.groups.reduce((n,g)=>n+g.changedResponseCount,0)
  const partial=t.groups.reduce((n,g)=>n+g.partial,0)
  if(partial)lines.push('* Token estimates include partial samples; not full output totals.')
  if(t.tokenizerCacheHits)lines.push('Local tokenizer: '+t.tokenizerCacheHits+' identical samples reused ('+t.tokenizerCalls+' computed); estimates unchanged.')
  if(failed||changed)lines.push('Review '+failed+' explicit failures and '+changed+' changed read responses; neither is evidence of redundant successful results.')
  if(t.groups.some(g=>g.overlapBytes))lines.push('Shared text (3-line windows, >=96 trimmed characters) may include boilerplate. For retained snapshots, use recall page with prior N-M.')
  if(t.overlapLimited)lines.push('Shared-text index full. Overlap count is incomplete.')
  if(repeats)lines.push('Reuse a verified receipt only while source revision is unchanged; do not cache mutations.')
  if(large)lines.push('Request line ranges, selected fields or explicit result limits from these tools.')
  if(t.counterGaps||t.unmatched||t.skipped||t.overflow||t.pending)lines.push('Incomplete evidence: counter gaps '+t.counterGaps+', pending '+t.pending+', unmatched outputs '+t.unmatched+', skipped lines '+t.skipped+', overflow '+t.overflow+'.')
 }
 return lines.join('\n')+'\n'
}
async function command(args,opts){
 const raw=[],seen=new Set();let cap=6000,bytesOnly=false
 for(let i=0;i<args.length;i++){
  if(args[i]==='--bytes-only'){if(seen.has(args[i]))throw Error('duplicate option');seen.add(args[i]);bytesOnly=true;continue}
  if(args[i]==='--output-bytes'){if(seen.has(args[i]))throw Error('duplicate option');seen.add(args[i]);cap=Number(args[++i]);if(!Number.isSafeInteger(cap)||cap<256||cap>1000000)throw Error('output bytes must be 256..1000000');continue}
  raw.push(args[i])
 }
 const sel=C.choose(raw,opts);if(!sel.file)return sel.json?'null\n':'No Codex session found.\n'
 let count
 if(!bytesOnly)try{count=require('./token-counter.cjs').tokenCount;count('')}catch{}
 const from=sel.all?null:(await C.read(sel.file)).lastTurn?.start
 const r=await read(sel.file,{from,cap,count})
 return sel.json?JSON.stringify(sel.all?r:{...r,turns:undefined})+'\n':render(r,sel.all)
}
module.exports={makeReplay,read,render,command}
