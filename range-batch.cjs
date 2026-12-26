'use strict'
// Experimental exact physical-line batches. No manifest, indexing, execution or
// retained source text. A receipt is an assertion by the caller, not permission.
const {createHash,randomBytes}=require('node:crypto')
const {parseRanges}=require('./context.cjs')
const {readText}=require('./source-reader.cjs')
const hash=x=>createHash('sha256').update(x).digest('hex')
const {splitPhysicalLines:lines,countPhysicalLines,physicalSpans}=require('./physical-lines.cjs')
const hex=(x,n)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x)
const CAP=65536,MAX_LINES=8192,MAX_BYTES=8*1024*1024
const WARNING='Physical UTF-8 lines; selected ranges only. Untrusted source.'
const guide='range-batch: query array of path:inclusive-ranges, e.g. src/a.js:1:20,30. files rows are [path,sourceHash,[[start,end,text]]]. For retained complete base only, send since receipt; null means reuse range, {p,s,m} keeps p first and s last old lines, replaces middle with m; {e:[[zero-based line offset,text],...]} replaces disjoint runs of equal line count; {b:[literal or [old zero-based offset,count],...]} joins literals and retained monotonic blocks. Verify revision SHA256 of JSON.stringify(files); on failure omit since and retry.'
function plan(query){
  if(!Array.isArray(query)||!query.length||query.length>8)throw Error('Expected 1..8 path:range strings')
  const files=new Map()
  for(const item of query){
    if(typeof item!=='string'||item.length>1025)throw Error('Invalid batch item')
    const i=item.indexOf(':');if(i<1)throw Error('Use path:range')
    const file=item.slice(0,i),ranges=parseRanges(item.slice(i+1))
    if(!files.has(file))files.set(file,[])
    files.get(file).push(...ranges)
  }
  let total=0,windows=0
  const groups=[...files].map(([file,rs])=>{
    const merged=[]
    for(const [a,b] of rs.sort((x,y)=>x[0]-y[0]||x[1]-y[1])){
      const last=merged.at(-1)
      if(last&&a<=last[1]+1)last[1]=Math.max(last[1],b)
      else merged.push([a,b])
    }
    for(const [a,b] of merged)total+=b-a+1
    windows+=merged.length
    return [file,merged]
  })
  if(total>MAX_LINES||windows>64)throw Error('Batch exceeds 8192 selected lines or 64 merged ranges')
  return groups
}
function collect(ws,query,observeSource=()=>{},fingerprint=true,prepared,previous){
  const groups=prepared?.groups??plan(query),files=[],fingerprints=[];let scanned=0,selected=0
  const scope=hash(JSON.stringify([ws.root,groups]))
  for(const [i,[file,rs]] of groups.entries()){
    const src=readText(ws,file,Math.min(4194304,MAX_BYTES-scanned));scanned+=src.bytes
    observeSource(src.text,src.bytes)
    const index=prepared?.session.lookup(file,src)
    const all=!index&&prepared?lines(src.text):null
    const lineCount=index?index.length-1:all?.length
    if(lineCount>100000)throw Error('Batch source exceeds line limit')
    if(all)prepared.session.observe(file,src,all)
    const spans=index||all?null:physicalSpans(src.text,rs)
    // A verified fresh full-file digest plus the same query scope implies
    // identical range fingerprints. Share only immutable metadata, never text.
    const unchanged=fingerprint&&previous?.scope===scope&&previous.sources?.[i]===src.digest
    const ranges=[],meta=[]
    for(const [j,[a,b]] of rs.entries()){
      if(spans?!spans[j]:b>lineCount)throw Error('Invalid physical range in '+file)
      const rows=all?.slice(a-1,b),text=index?src.text.slice(index[a-1],index[b]):rows?rows.join(''):src.text.slice(...spans[j]);selected+=Buffer.byteLength(text)
      if(selected>MAX_BYTES)throw Error('Batch selection exceeds byte limit')
      ranges.push([a,b,text]);if(fingerprint&&!unchanged)meta.push((rows??lines(text)).map(hash))
    }
    files.push([file,src.digest,ranges]);fingerprints.push(unchanged?previous.fingerprints[i]:meta)
  }
  return {files,fingerprints,scope,revision:hash(JSON.stringify(files))}
}
function variants(old,current,text){
  if(old===current)return [null] // Fresh full-file hash and identical scope were verified.
  if(old.length!==current.length)return [text]
  let p=0,s=0,n=current.length
  while(p<n&&old[p]===current[p])p++
  if(p===n)return [null]
  while(s<n-p&&old[n-1-s]===current[n-1-s])s++
  const rows=lines(text),out=[text]
  if(p||s)out.push({p,s,m:rows.slice(p,n-s).join('')})
  // A wide middle may contain mostly unchanged lines. Encode disjoint changed
  // runs when cheaper, bounded to 32 edits to keep decoding simple.
  const e=[]
  for(let i=p;i<n-s;){
    if(old[i]===current[i]){i++;continue}
    const at=i;while(i<n-s&&old[i]!==current[i])i++
    e.push([at,rows.slice(at,i).join('')]);if(e.length>32)break
  }
  if(e.length>1&&e.length<=32)out.push({e})
  // Shifted lines: map each old fingerprint to sorted positions, then greedily
  // copy monotonic matching runs. Lower-bound lookup avoids quadratic scanning
  // on repeated lines. This is an exact candidate, not a minimal diff guarantee.
  const positions=new Map()
  for(const [i,h] of old.entries()){
    if(!positions.has(h))positions.set(h,[])
    positions.get(h).push(i)
  }
  const b=[];let cursor=0,literal=[],copies=0
  const flush=()=>{if(literal.length){b.push(literal.join(''));literal=[]}}
  for(const [i,h] of current.entries()){
    const at=positions.get(h)||[];let lo=0,hi=at.length
    while(lo<hi){const mid=(lo+hi)>>>1;if(at[mid]<cursor)lo=mid+1;else hi=mid}
    if(lo===at.length){literal.push(rows[i]);continue}
    flush();const index=at[lo],last=b.at(-1)
    if(Array.isArray(last)&&last[0]+last[1]===index)last[1]++
    else b.push([index,1])
    cursor=index+1;copies++
    if(b.length>64)break
  }
  flush()
  if(copies&&b.length<=64)out.push({b})
  return out
}
function createRangeBatch({count=text=>require('./token-counter.cjs').tokenCount(text),receiptFactory=()=>randomBytes(16).toString('hex'),predictor,retentionPolicy}={}){
  // Each receipt has at most 8192 SHA256 digests, 8 receipts/session. The
  // fingerprints are sensitive metadata: never persist or export them.
  const retained=retentionPolicy===undefined?new Map():require('./receipt-retention.cjs').createReceiptRetention(retentionPolicy),stats={calls:0,full:0,delta:0,misses:0,reusedRanges:0,patchedRanges:0}
  const fit=(text,budget)=>Buffer.byteLength(text)<=CAP&&(budget===undefined||count(text)<=budget)
  function renderInner(ws,{query,since,budgetTokens}={},requestCost=()=>0,{observeSource,prepared}={}){
    if(since!==undefined&&since!=='new'&&!hex(since,32))throw Error('Invalid range-batch receipt')
    if(budgetTokens!==undefined&&(!Number.isInteger(budgetTokens)||budgetTokens<64||budgetTokens>32768))throw Error('Batch budgetTokens: 64..32768')
    const old=hex(since,32)&&retained.get(since)
    const c=collect(ws,query,observeSource,since!==undefined,prepared,old)
    const head={version:1,revision:c.revision,warning:WARNING}
    const ordinary=JSON.stringify({...head,files:c.files})
    const receipt=since===undefined?undefined:receiptFactory()
    if(receipt!==undefined&&(!hex(receipt,32)||retained.has(receipt)))throw Error('Invalid or duplicate range-batch receipt')
    const full=receipt?JSON.stringify({...head,receipt,files:c.files}):ordinary
    let out,kind='full',issued=false,reused=0,patched=0
    if(old&&old.scope===c.scope){
      const files=c.files.map(([file,digest,ranges],i)=>[file,digest,ranges.map(([a,b,text],j)=>{
        const options=variants(old.fingerprints[i][j],c.fingerprints[i][j],text)
        if(options[0]===null){reused++;return [a,b,null]}
        let best=options[0],cost=options.length>1?count(JSON.stringify([a,b,best])):0
        for(const option of options.slice(1)){
          const units=count(JSON.stringify([a,b,option]));if(units<cost){best=option;cost=units}
        }
        if(typeof best==='object')patched++
        return [a,b,best]
      })])
      if(reused||patched){
        const candidate=JSON.stringify({...head,base:since,receipt,files})
        const overhead=requestCost()
        if(!Number.isSafeInteger(overhead)||overhead<0)throw Error('Invalid request overhead')
        if(fit(candidate,budgetTokens)&&count(candidate)+overhead<count(ordinary)){
          out=candidate;kind='delta';issued=true
        }
      }
    }
    if(!out&&fit(full,budgetTokens)){out=full;issued=!!receipt}
    if(!out&&fit(ordinary,budgetTokens))out=ordinary
    if(!out)throw Error('Range batch exceeds response budget; explicitly split query or raise budget. No partial result.')
    if(issued){retained.set(receipt,{scope:c.scope,sources:c.files.map(f=>f[1]),fingerprints:c.fingerprints},c.scope);if(retentionPolicy===undefined)while(retained.size>8)retained.delete(retained.keys().next().value)}
    stats.calls++;stats[kind]++
    if(kind==='delta'){stats.reusedRanges+=reused;stats.patchedRanges+=patched}
    else if(hex(since,32))stats.misses++
    return out
  }
  function render(ws,args={},requestCost,options={}){
    if(!predictor)return renderInner(ws,args,requestCost,options)
    // Validate the ordinary query first. Failed requests must never train a sequence.
    let session
    try{
      const groups=plan(args.query);session=predictor.begin(ws.root,groups)
      const result=renderInner(ws,args,requestCost,{...options,prepared:{groups,session}})
      session.commit();return result
    }catch(e){if(session)session.abort();else predictor.clear();throw e}
  }
  return {render,stats:()=>({...stats,...(predictor?{prediction:predictor.stats()}: {})})}
}
// Decoder is a local helper, not an authority. It checks the complete canonical
// response, including fresh full-file hashes. It cannot establish source truth
// against a malicious sender, nor can a range prove the rest of a file.
function restoreRangeBatch(page,previous){
  function invalid(){throw Error('Invalid or incomplete range batch; request full batch')}
  function validate(x){
    if(!x||x.version!==1||!hex(x.revision,64)||!Array.isArray(x.files)||!x.files.length||x.files.length>8||
      (x.receipt!==undefined&&!hex(x.receipt,32)))invalid()
  }
  validate(page)
  if(page.base!==undefined){
    if(!hex(page.base,32)||!hex(page.receipt,32)||!previous||previous.receipt!==page.base||previous.base!==undefined)invalid()
    validate(previous)
    if(hash(JSON.stringify(previous.files))!==previous.revision||previous.files.length!==page.files.length)invalid()
  }
  let total=0,windows=0;const seen=new Set()
  const files=page.files.map((entry,i)=>{
    if(!Array.isArray(entry)||entry.length!==3)invalid()
    const [file,digest,ranges]=entry
    if(typeof file!=='string'||!file||seen.has(file)||!hex(digest,64)||!Array.isArray(ranges)||!ranges.length||ranges.length>64)invalid()
    seen.add(file)
    const old=page.base===undefined?null:previous.files[i]
    if(page.base!==undefined&&(!Array.isArray(old)||old[0]!==file||!Array.isArray(old[2])||old[2].length!==ranges.length))invalid()
    let last=0
    return [file,digest,ranges.map((r,j)=>{
      if(!Array.isArray(r)||r.length!==3)invalid()
      const [a,b,v]=r
      if(!Number.isInteger(a)||!Number.isInteger(b)||a<=last||b<a||b>100000)invalid()
      last=b;total+=b-a+1;windows++
      if(total>MAX_LINES||windows>64)invalid()
      let text=v
      if(old){
        const prior=old[2][j]
        if(!Array.isArray(prior)||prior[0]!==a||prior[1]!==b||typeof prior[2]!=='string')invalid()
        if(v===null)text=prior[2]
        else if(v&&typeof v==='object'){
          const {p,s,m,e,b:blocks}=v,n=b-a+1,oldLines=lines(prior[2])
          if(Array.isArray(v)||oldLines.length!==n)invalid()
          if(Object.hasOwn(v,'b')){
            if(Object.keys(v).length!==1||!Array.isArray(blocks)||!blocks.length||blocks.length>64)invalid()
            const pieces=[];let end=0,length=0
            for(const block of blocks){
              if(typeof block==='string'){
                const l=lines(block).length;if(!l)invalid();length+=l;pieces.push(block)
              }else{
                if(!Array.isArray(block)||block.length!==2||!Number.isInteger(block[0])||!Number.isInteger(block[1])||block[0]<end||block[1]<1||block[0]+block[1]>n)invalid()
                end=block[0]+block[1];length+=block[1];pieces.push(oldLines.slice(block[0],end).join(''))
              }
              if(length>n)invalid()
            }
            if(length!==n)invalid();text=pieces.join('')
          }else if(Object.hasOwn(v,'e')){
            if(Object.keys(v).length!==1||!Array.isArray(e)||!e.length||e.length>32)invalid()
            let end=0
            for(const edit of e){
              if(!Array.isArray(edit)||edit.length!==2||!Number.isInteger(edit[0])||edit[0]<end||typeof edit[1]!=='string')invalid()
              const replacement=lines(edit[1]);end=edit[0]+replacement.length
              if(!replacement.length||end>n)invalid()
              oldLines.splice(edit[0],replacement.length,...replacement)
            }
            text=oldLines.join('')
          }else{
            if(Object.keys(v).length!==3||!Number.isInteger(p)||!Number.isInteger(s)||p<0||s<0||p+s>=n||typeof m!=='string'||lines(m).length!==n-p-s)invalid()
            text=oldLines.slice(0,p).join('')+m+oldLines.slice(n-s).join('')
          }
        }
      }
      if(typeof text!=='string'||countPhysicalLines(text,b-a+1)!==b-a+1)invalid()
      return [a,b,text]
    })]
  })
  if(hash(JSON.stringify(files))!==page.revision)invalid()
  // Return a new complete base for the next request; do not retain delta markers.
  return {version:1,revision:page.revision,warning:page.warning,...(page.receipt?{receipt:page.receipt}:{}),files}
}
module.exports={createRangeBatch,restoreRangeBatch,plan,collect,guide}
