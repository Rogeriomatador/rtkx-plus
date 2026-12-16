'use strict'
// Session-only, content-addressed memoization. Never persisted or sent to a server.
const {createHash}=require('node:crypto')
function searchKey(data,query){
  return createHash('sha256').update(JSON.stringify(query),'utf8').update('\0').update(data).digest('hex')
}
function createSearchCache({maxEntries=128,maxBytes=2*1024*1024,maxRows=512}={}){
  if(![maxEntries,maxBytes,maxRows].every(n=>Number.isSafeInteger(n)&&n>0))
    throw Error('Invalid cache limits')
  const entries=new Map()
  let bytes=0,hits=0,misses=0,evictions=0
  return {
    maxRows,
    key:searchKey,
    get(key){
      const item=entries.get(key)
      if(!item){misses++;return undefined}
      hits++
      entries.delete(key);entries.set(key,item)
      return item.rows
    },
    put(key,rows){
      if(rows.length>maxRows)return
      const size=Buffer.byteLength(JSON.stringify(rows))+Buffer.byteLength(key)
      if(size>maxBytes)return
      if(entries.has(key)){bytes-=entries.get(key).size;entries.delete(key)}
      while(entries.size&&(entries.size>=maxEntries||bytes+size>maxBytes)){
        const oldest=entries.keys().next().value
        bytes-=entries.get(oldest).size;entries.delete(oldest);evictions++
      }
      entries.set(key,{rows,size});bytes+=size
    },
    stats(){return {hits,misses,evictions,entries:entries.size,serializedBytes:bytes}},
    clear(){entries.clear();bytes=0}
  }
}
module.exports={createSearchCache,searchKey}
