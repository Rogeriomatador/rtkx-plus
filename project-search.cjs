'use strict'
// Bounded local literal search. No index, external process, telemetry or source persistence.
const fs=require('node:fs')
const path=require('node:path')
const {blocked}=require('./workspace.cjs')
const MAX_FILES=1000, MAX_ENTRIES=20000, MAX_BYTES=32*1024*1024, MAX_FILE=4*1024*1024
function projectFind(ws,query,limit=20,offset=0){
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
      let raw
      try{
        const file=ws.resolve(rel)
        const size=fs.statSync(file).size
        if(size>MAX_FILE){skipped++;continue}
        if(bytes+size>MAX_BYTES){reason='byte budget';break scan}
        const fd=fs.openSync(file,'r')
        let data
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
        raw=new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(data)
      }catch{skipped++;continue}
      const rows=raw.split(/\r?\n/)
      for(let i=0;i<rows.length;i++){
        const row=rows[i],at=row.indexOf(query)
        if(at<0)continue
        if(matched++<offset)continue
        if(hits.length>=limit){reason='hit limit';break scan}
        const start=Math.max(0,at-40),end=Math.min(row.length,start+240)
        hits.push({file:rel,line:i+1,preview:(start?'…':'')+row.slice(start,end)+(end<row.length?'…':'')})
      }
    }
  }
  const result={hits,files,bytes,skipped,complete:!reason&&!skipped,reason:reason||(skipped?'unreadable, oversized, binary or changed files skipped':null),offset}
  if(reason==='hit limit'&&offset+hits.length<=1000000)result.nextOffset=offset+hits.length
  return result
}
module.exports={projectFind}
