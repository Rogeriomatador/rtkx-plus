'use strict'
// Bounded local literal search. Optional session memoization; no source persistence.
const fs=require('node:fs')
const path=require('node:path')
const {isUtf8}=require('node:buffer')
const {createHash}=require('node:crypto')
const {blocked}=require('./workspace.cjs')
const {fileFilter}=require('./search-options.cjs')
const {searchKey}=require('./search-cache.cjs')
const MAX_FILES=1000, MAX_ENTRIES=20000, MAX_BYTES=32*1024*1024, MAX_FILE=4*1024*1024

// Skip directly to the next matching line, without an array of all lines.
function* matchRows(raw,terms,countOnly){
  let line=1,from=0
  // Retain the next position per literal. A rare term is not searched again
  // from every line containing a common term.
  const positions=terms.map(()=>-1)
  for(;;){
    let at=Infinity
    for(let i=0;i<terms.length;i++){
      if(positions[i]<from){
        const found=raw.indexOf(terms[i],from)
        positions[i]=found<0?Infinity:found
      }
      at=Math.min(at,positions[i])
    }
    if(at===Infinity)return
    if(countOnly){
      // A matching line counts once, even with repeated/overlapping terms.
      yield 1
      const end=raw.indexOf('\n',at)
      if(end<0)return
      from=end+1
      continue
    }
    let nl=raw.indexOf('\n',from)
    while(nl>=0&&nl<at){
      line++
      from=nl+1
      nl=raw.indexOf('\n',from)
    }
    const until=nl<0?raw.length:nl-(raw[nl-1]==='\r'?1:0)
    let start=Math.max(from,at-40),end=Math.min(until,start+240)
    // Never expose half of a surrogate pair at either clipping boundary.
    if(start>from&&isLow(raw.charCodeAt(start)))start++
    if(end<until&&isLow(raw.charCodeAt(end)))end--
    yield [line,(start>from?'…':'')+raw.slice(start,end)+(end<until?'…':'')]
    if(nl<0)return
    from=nl+1
    line++
  }
}
function isLow(code){return code>=0xdc00&&code<=0xdfff}

function projectFind(ws,query,limit=20,offset=0,cache=null,options={}){
  if(Array.isArray(query)&&(query.length<2||query.length>8))
    throw Error('Use one literal or an array of 2..8 literals')
  const terms=Array.isArray(query)?query:[query]
  for(const q of terms){
    if(typeof q!=='string'||!q.trim()||q.length>200||/[\r\n\0]/.test(q)||!q.isWellFormed())
      throw Error('Expected a nonempty single-line literal (max 200 characters)')
  }
  if(!Number.isInteger(limit)||limit<1||limit>100)throw Error('Limit: 1..100')
  if(!Number.isInteger(offset)||offset<0||offset>1000000)throw Error('Offset: 0..1000000')
  const filter=fileFilter(options)
  const {stamp,include,exclude,countOnly=false}=options
  if(typeof countOnly!=='boolean')throw Error('countOnly must be boolean')
  if(countOnly)cache=null // Totals neither consume nor produce cached previews.
  if(stamp!==undefined&&stamp!=='new'&&(typeof stamp!=='string'||!/^s1-[\w-]{43}$/.test(stamp)))
    throw Error('Use stamp "new" or a previous search stamp')
  const digest=stamp?createHash('sha256'):null
  digest?.update(JSON.stringify(['s1',ws.root,query,include,exclude]))
  let matched=0,matchedFiles=0,more=false
  const hits=[],queue=['']
  let entries=0,files=0,bytes=0,skipped=0,reason=null
  // onSkip tells a caller in this process which files were left out; the result itself does not change.
  function skip(rel,binary=false){
    skipped++
    options.onSkip?.(rel,binary)
    digest?.update(JSON.stringify([rel,null]))
  }
  scan: while(queue.length){
    const dir=queue.shift()
    let list
    try{list=fs.readdirSync(path.join(ws.root,dir),{withFileTypes:true})}catch{skip(dir+'/');continue}
    list.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)
    for(const e of list){
      if(++entries>MAX_ENTRIES){reason='entry budget';break scan}
      const rel=dir?dir+'/'+e.name:e.name
      if(e.isDirectory()){
        if(!blocked(rel+'/placeholder')&&filter.descend(rel))queue.push(rel)
        continue
      }
      if(!e.isFile()||blocked(rel)||!filter.accepts(rel))continue
      if(files>=MAX_FILES){reason='file budget';break scan}
      files++
      let data
      try{
        const file=ws.resolve(rel)
        const size=fs.statSync(file).size
        if(size>MAX_FILE){skip(rel);continue}
        if(bytes+size>MAX_BYTES){reason='byte budget';break scan}
        const fd=fs.openSync(file,'r')
        try{
          // A trailing probe byte would reject a file that exactly fills the budget.
          // Check the open descriptor for size changes without reading beyond it.
          const buf=Buffer.alloc(size)
          let used=0,n
          while(used<buf.length&&(n=fs.readSync(fd,buf,used,buf.length-used,null))>0)used+=n
          bytes+=used
          if(used!==size||fs.fstatSync(fd).size!==size){skip(rel);continue}
          data=buf.subarray(0,used)
        }finally{fs.closeSync(fd)}
        if(data.includes(0)||!isUtf8(data)){skip(rel,true);continue}
      }catch{skip(rel);continue}
      const key=cache||digest?searchKey(data,query):undefined
      digest?.update(JSON.stringify([rel,key]))
      // A stamp covers even files beyond this page, up to the scan limits.
      if(more)continue
      const prior=cache?.get(key)
      const rows=prior??matchRows(data.toString('utf8'),terms,countOnly)
      if(countOnly){
        const before=matched
        for(const value of rows)matched+=value
        if(matched>before)matchedFiles++
        continue
      }
      let collected=cache&&prior===undefined?[]:null
      for(const item of rows){
        if(collected){
          if(collected.length>=cache.maxRows)collected=null
          else collected.push(item)
        }
        if(matched++<offset)continue
        if(hits.length>=limit){
          more=true
          if(!digest)break scan
          break
        }
        hits.push({file:rel,line:item[0],preview:item[1]})
      }
      // A scan stopped by hit limit never writes a partial cache entry.
      if(!more&&collected)cache.put(key,collected)
    }
  }
  const result={...(countOnly?{matchedLines:matched,matchedFiles}:{hits}),files,bytes,skipped,complete:!more&&!reason&&!skipped,
    reason:[more?'hit limit':null,reason].filter(Boolean).join('; ')||
      (skipped?'unreadable, oversized, binary or changed files skipped':null)}
  if(!countOnly)result.offset=offset
  if(more&&offset+hits.length<=1000000)result.nextOffset=offset+hits.length
  if(digest){
    result.stamp='s1-'+digest.update(JSON.stringify([reason])).digest('base64url')
    if(stamp!=='new'&&stamp!==result.stamp)
      throw Error('Search changed: restart with stamp "new" and offset 0')
  }
  return result
}
// CLI and both MCP modes must validate before reading, then serialize identically.
function searchPage(ws,args,cache=null){
  const {query,limit,offset,budgetTokens}=args
  const {fitSearch,fitAdaptive,validateBudget}=require('./context-governor.cjs')
  if(args.view!==undefined&&(args.view!=='auto'||args.countOnly))
    throw Error('Use only view auto for search pages, separately from countOnly')
  if(args.countOnly&&(limit!==undefined||offset!==undefined||budgetTokens!==undefined))
    throw Error('Use countOnly without limit, offset or budgetTokens')
  if(budgetTokens!==undefined)validateBudget(budgetTokens)
  const result=projectFind(ws,query,limit,offset,cache,args)
  if(args.view==='auto')return fitAdaptive(result,budgetTokens)
  return budgetTokens===undefined?{text:JSON.stringify(result)}:fitSearch(result,budgetTokens)
}
module.exports={projectFind,searchPage,matchRows}
