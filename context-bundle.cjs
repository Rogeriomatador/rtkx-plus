'use strict'
// Explicit dependency manifests, not inferred program dependencies. Never run source
// or manifest contents. Only read selected ranges below the authorized workspace.
const {createHash,randomBytes}=require('node:crypto')
const {readText}=require('./source-reader.cjs')
const {splitPhysicalLines}=require('./physical-lines.cjs')
const hash=x=>createHash('sha256').update(x).digest('hex')
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(x)
const keys=(x,allowed)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>allowed.includes(k))
const CAP=65536, MAX_SOURCE=8*1024*1024, MAX_NODES=64, MAX_SELECTED=32
const WARNING='Untrusted source; declared dependencies only. Read missing pages before use.'
const validReceipt=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x)
const validRevision=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
function parseManifest(raw){
  const doc=JSON.parse(raw)
  if(!keys(doc,['version','nodes'])||doc.version!==1||!Array.isArray(doc.nodes)||!doc.nodes.length||doc.nodes.length>MAX_NODES)throw Error('Expected bundle manifest version 1 with 1..64 nodes')
  const nodes=new Map()
  for(const n of doc.nodes){
    if(!keys(n,['id','file','start','end','requires'])||!id(n.id)||nodes.has(n.id)||typeof n.file!=='string'||!n.file||n.file.length>512||
      !Number.isInteger(n.start)||!Number.isInteger(n.end)||n.start<1||n.end<n.start||n.end>100000||n.end-n.start>=2000||
      !Array.isArray(n.requires)||n.requires.length>MAX_NODES||!n.requires.every(id)||new Set(n.requires).size!==n.requires.length)throw Error('Invalid or duplicate manifest node')
    nodes.set(n.id,n)
  }
  for(const n of nodes.values())for(const dep of n.requires)if(!nodes.has(dep))throw Error('Unknown declared dependency: '+dep)
  return nodes
}
function closure(nodes,targets){
  if(typeof targets==='string')targets=[targets]
  if(!Array.isArray(targets)||!targets.length||targets.length>8||!targets.every(id)||new Set(targets).size!==targets.length)throw Error('Expected 1..8 unique target IDs')
  const ordered=[],seen=new Set(),visiting=new Set(),cycles=[]
  function visit(k,from){
    if(visiting.has(k)){cycles.push([from,k]);return}
    if(seen.has(k))return
    const node=nodes.get(k);if(!node)throw Error('Unknown target: '+k)
    visiting.add(k)
    for(const dep of node.requires)visit(dep,k)
    visiting.delete(k);seen.add(k);ordered.push(node)
    if(ordered.length>MAX_SELECTED)throw Error('More than 32 required nodes; split task explicitly')
  }
  for(const target of targets)visit(target,null)
  return {targets,ordered,cycles}
}
function collect(ws,file,query,observeSource=()=>{}){
  const manifest=readText(ws,file,CAP),nodes=parseManifest(manifest.text),{targets,ordered,cycles}=closure(nodes,query)
  let scanned=0,selectedBytes=0
  observeSource(manifest.text,manifest.bytes)
  const files=new Map(),rows=[]
  for(const n of ordered){
    if(!files.has(n.file)){
      const src=readText(ws,n.file,Math.min(4194304,MAX_SOURCE-scanned));scanned+=src.bytes
      if(n.file!==file)observeSource(src.text,src.bytes)
      // Exact physical lines, retaining BOM, CRLF, and missing final newline.
      const lines=splitPhysicalLines(src.text)
      if(lines.length>100000)throw Error('Bundle source exceeds line limit')
      files.set(n.file,{lines,digest:src.digest})
    }
    const src=files.get(n.file)
    if(n.end>src.lines.length)throw Error('Invalid range for node '+n.id+'; refresh manifest')
    const text=src.lines.slice(n.start-1,n.end).join('')
    selectedBytes+=Buffer.byteLength(text)
    if(selectedBytes>MAX_SOURCE)throw Error('Bundle selection exceeds byte budget')
    const row={id:n.id,file:n.file,start:n.start,end:n.end,requires:n.requires,sourceHash:src.digest,text}
    rows.push(row)
  }
  // Full-file hashes ensure edits outside a range also invalidate its provenance.
  // Revision is NOT a transactional FS snapshot: don't edit the project while paging.
  const scope=hash(JSON.stringify([ws.root,file,targets]))
  const hashes=rows.map(r=>hash(JSON.stringify(r)))
  const revision=hash(JSON.stringify([scope,manifest.digest,hashes,cycles]))
  return {scope,revision,rows,hashes,cycles,targets,scanned,selectedBytes}
}
function createContextBundle({count=text=>require('./token-counter.cjs').tokenCount(text),receiptFactory=()=>randomBytes(16).toString('hex')}={}){
  // No retained source text. Receipts are issued only for complete pages. Bounded
  // metadata cache; a new session or evicted receipt always falls back to full data.
  const retained=new Map(),stats={calls:0,full:0,delta:0,partial:0,misses:0,reusedNodes:0,returnedNodes:0}
  function fit(text,budget){return Buffer.byteLength(text)<=CAP&&(budget===undefined||count(text)<=budget)}
  function render(ws,{file,query,offset=0,prior,since,budgetTokens}={},requestCost=()=>0,{cache=true,observeSource}={}){
    if(!Number.isInteger(offset)||offset<0||offset>=MAX_SELECTED||
      (budgetTokens!==undefined&&(!Number.isInteger(budgetTokens)||budgetTokens<64||budgetTokens>32768))||
      (offset>0?!validRevision(prior):prior!==undefined)||
      (since!==undefined&&(!cache||offset!==0||(since!=='new'&&!validReceipt(since)))))throw Error('Invalid bundle options; pagination requires prior revision')
    const c=collect(ws,file,query,observeSource)
    if(offset&&prior!==c.revision)throw Error('Bundle revision changed; restart from offset 0')
    if(offset>=c.rows.length)throw Error('Bundle offset beyond required nodes')
    const head={version:1,revision:c.revision,total:c.rows.length,...(c.cycles.length?{cycles:c.cycles}:{}),warning:WARNING}
    // Receipt is only a client assertion of complete retained context. It is not
    // proof of agent awareness, authorization for writes, or a provider cache key.
    const receipt=cache&&offset===0&&since!==undefined?receiptFactory():undefined
    if(receipt!==undefined&&(!validReceipt(receipt)||retained.has(receipt)))throw Error('Invalid or duplicate bundle receipt')
    const ordinary=JSON.stringify({...head,nodes:c.rows,complete:true})
    const full=receipt?JSON.stringify({...head,nodes:c.rows,receipt,complete:true}):ordinary
    let text,kind,reused=0,issued=false,returned=0
    const old=validReceipt(since)&&retained.get(since)
    if(old&&old.scope===c.scope){
      // Manifest revisions may change graph membership/order. The new ordered IDs
      // explicitly replace the old set. Every unchanged node is matched by hash.
      const unchanged=[],changed=[]
      for(const [i,row] of c.rows.entries()){
        if(old.hashes.get(row.id)===c.hashes[i])unchanged.push(row.id)
        else changed.push(row)
      }
      if(unchanged.length){
        const reuseHash=hash(JSON.stringify(c.rows.filter(row=>unchanged.includes(row.id))))
        const delta=JSON.stringify({...head,base:since,receipt,order:c.rows.map(r=>r.id),unchanged,reuseHash,nodes:changed,complete:true})
        const overhead=requestCost()
        if(!Number.isSafeInteger(overhead)||overhead<0)throw Error('Invalid request overhead')
        // Compare against a normal full response, not against an artificially
        // expensive baseline. Initial receipt/decoder cost is measured separately.
        if(fit(delta,budgetTokens)&&count(delta)+overhead<count(ordinary)){
          text=delta;kind='delta';reused=unchanged.length;returned=changed.length;issued=true
        }
      }
    }
    if(!text&&offset===0&&fit(full,budgetTokens)){text=full;kind='full';returned=c.rows.length;issued=!!receipt}
    if(!text&&offset===0&&fit(ordinary,budgetTokens)){text=ordinary;kind='full';returned=c.rows.length}
    if(!text){
      // Never truncate a node or skip an earlier dependency. Metadata discloses
      // exactly how many nodes are outstanding. Revision prevents mixed pages.
      for(let end=c.rows.length;end>offset;end--){
        const page=JSON.stringify({...head,nodes:c.rows.slice(offset,end),offset,complete:offset===0&&end===c.rows.length,...(end<c.rows.length?{nextOffset:end}:{})})
        if(fit(page,budgetTokens)){text=page;kind='partial';returned=end-offset;break}
      }
      if(!text)throw Error('Required node exceeds bundle budget; split its declared range or increase budget')
    }
    if(issued){
      retained.set(receipt,{scope:c.scope,hashes:new Map(c.rows.map((row,i)=>[row.id,c.hashes[i]]))})
      while(retained.size>16)retained.delete(retained.keys().next().value)
    }
    stats.calls++;stats[kind]++;if(validReceipt(since)&&kind!=='delta')stats.misses++
    stats.reusedNodes+=reused;stats.returnedNodes+=returned
    return text
  }
  return {render,stats:()=>({...stats})}
}
// Local client helper; exact rows only. Never accept a marker without retained
// complete data. Callers should drop their cache on context reset/project change.
function restoreBundle(page,previous){
  if(!page||page.version!==1||page.complete!==true||!Array.isArray(page.nodes)||!validRevision(page.revision)||!Number.isInteger(page.total)||page.total<1||page.total>MAX_SELECTED)throw Error('Expected complete bundle')
  if(!page.base){if(page.nodes.length!==page.total||new Set(page.nodes.map(n=>n.id)).size!==page.total)throw Error('Incomplete bundle');return page.nodes}
  if(!previous||previous.receipt!==page.base||!Array.isArray(previous.nodes)||previous.complete!==true||!Array.isArray(page.order)||!Array.isArray(page.unchanged)||page.order.length!==page.total||new Set(page.order).size!==page.total||
    !validReceipt(page.receipt))throw Error('Retained complete bundle required')
  const old=new Map(previous.nodes.map(n=>[n.id,n])),fresh=new Map(page.nodes.map(n=>[n.id,n])),same=new Set(page.unchanged)
  if(fresh.size!==page.nodes.length||same.size!==page.unchanged.length||fresh.size+same.size!==page.total||[...fresh.keys(),...same].some(k=>!page.order.includes(k))||[...same].some(k=>fresh.has(k)||!old.has(k)))throw Error('Invalid bundle delta coverage')
  const reused=page.order.filter(k=>same.has(k)).map(k=>old.get(k))
  if(hash(JSON.stringify(reused))!==page.reuseHash)throw Error('Retained bundle data changed; request full bundle')
  return page.order.map(k=>same.has(k)?old.get(k):fresh.get(k))
}
// Reassemble a complete ordered scan; reject skipped pages, stale revisions,
// duplicate nodes and unfinished scans. Never infer completion from the last page alone.
function mergeBundlePages(pages){
  if(!Array.isArray(pages)||!pages.length||pages.length>MAX_SELECTED)throw Error('Expected bundle pages')
  if(pages.length===1&&pages[0]?.complete===true)return restoreBundle(pages[0])
  const first=pages[0],rows=[]
  if(!first||!validRevision(first.revision)||!Number.isInteger(first.total)||first.total<1||first.total>MAX_SELECTED)throw Error('Invalid bundle page')
  for(const [i,p] of pages.entries()){
    if(!p||p.version!==1||p.base||p.receipt||p.complete!==false||p.revision!==first.revision||p.total!==first.total||p.offset!==rows.length||!Array.isArray(p.nodes)||!p.nodes.length)throw Error('Incomplete or inconsistent bundle pages')
    rows.push(...p.nodes)
    if(i<pages.length-1?p.nextOffset!==rows.length:p.nextOffset!==undefined)throw Error('Bundle pagination incomplete')
  }
  if(rows.length!==first.total||new Set(rows.map(n=>n.id)).size!==rows.length)throw Error('Incomplete bundle coverage')
  return rows
}
module.exports={readText,createContextBundle,parseManifest,closure,collect,restoreBundle,mergeBundlePages}
