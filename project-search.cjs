'use strict'
// Bounded local literal search. Optional session memoization; no source persistence.
const fs=require('node:fs')
const path=require('node:path')
const {blocked}=require('./workspace.cjs')
const MAX_FILES=1000, MAX_ENTRIES=20000, MAX_BYTES=32*1024*1024, MAX_FILE=4*1024*1024
function* matchRows(raw,query){
  // Preserve the existing one-hit-per-line semantics, including a final empty line.
  const rows=raw.split(/\r?\n/)
  for(let i=0;i<rows.length;i++){
    const row=rows[i],at=row.indexOf(query)
    if(at<0)continue
    const start=Math.max(0,at-40),end=Math.min(row.length,start+240)
    yield [i+1,(start?'…':'')+row.slice(start,end)+(end<row.length?'…':'')]
  }
}
function projectFind(ws,query,limit=20,offset=0,cache=null){
  if(typeof query!=='string'||!query.trim()||query.length>200||/[\r\n\0]/.test(query))
    throw Error('Expected a nonempty single-line literal (max 200 characters)')
  if(!Number.isInteger(limit)||limit<1||limit>100)throw Error('Limit: 1..100')
  if(!Number.isInteger(offset)||offset<0||offset>1000000)throw Error('Offset: 0..1000000')
  let matched=0
  const hits=[],queue=['']
  let entries=0,files=0,bytes=0,skipped=0,reason=null
  scan: while(queue.length){
    const dir=queue.shift()
    let list
    try{list=fs.readdirSync(path.join(ws.root,dir),{withFileTypes:true})}catch{skipped++;continue}
    list.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)
    for(const e of list){
      if(++entries>MAX_ENTRIES){reason='entry budget';break scan}
      const rel=dir?dir+'/'+e.name:e.name
      if(e.isDirectory()){if(!blocked(rel+'/placeholder'))queue.push(rel);continue}
      if(!e.isFile()||blocked(rel))continue
      if(files>=MAX_FILES){reason='file budget';break scan}
      files++
      let data
      try{
        const file=ws.resolve(rel)
        const size=fs.statSync(file).size
        if(size>MAX_FILE){skipped++;continue}
        if(bytes+size+1>MAX_BYTES){reason='byte budget';break scan}
        const fd=fs.openSync(file,'r')
        try{
          // Fixed-size read even if a file grows during the scan.
          const buf=Buffer.alloc(size+1)
          let used=0,n
          while(used<buf.length&&(n=fs.readSync(fd,buf,used,buf.length-used,null))>0)used+=n
          bytes+=used
          if(used!==size){skipped++;continue}
          data=buf.subarray(0,used)
        }finally{fs.closeSync(fd)}
        if(data.includes(0)){skipped++;continue}
      }catch{skipped++;continue}
      const key=cache?.key(data,query)
      const prior=cache?.get(key)
      let rows=prior
      if(rows===undefined){
        let raw
        try{raw=new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(data)}
        catch{skipped++;continue}
        rows=matchRows(raw,query)
      }
      let collected=cache&&prior===undefined?[]:null
      for(const item of rows){
        if(collected){
          if(collected.length>=cache.maxRows)collected=null
          else collected.push(item)
        }
        if(matched++<offset)continue
        if(hits.length>=limit){reason='hit limit';break scan}
        hits.push({file:rel,line:item[0],preview:item[1]})
      }
      // Reaching the end proves all matches in this file were enumerated.
      // A scan stopped by hit limit never writes a partial cache entry.
      if(collected)cache.put(key,collected)
    }
  }
  const result={hits,files,bytes,skipped,complete:!reason&&!skipped,reason:reason||(skipped?'unreadable, oversized, binary or changed files skipped':null),offset}
  if(reason==='hit limit'&&offset+hits.length<=1000000)result.nextOffset=offset+hits.length
  return result
}
module.exports={projectFind}
