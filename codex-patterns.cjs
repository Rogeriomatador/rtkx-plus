'use strict'
// Observational labels only. Never evaluate transcript code or expose arguments.
const crypto=require('node:crypto')
const operations=new Map([
 ['capture','leitura'],['recall','leitura'],['search','pesquisa'],['project_find','pesquisa'],
 ['feedback','alteracao'],['forget','alteracao'],['vault','outros'],['studio','outros'],
 ['connect','outros'],['guide','leitura']
])
function classifyRtkx(name,args='',nested=false){
 const match=/^mcp__rtkx__([a-z_]+)$/i.exec(name)
 if(!match)return null
 let op=match[1].toLowerCase(),view
 if(op==='rtkx'){
  if(!nested){
   try{const a=typeof args==='string'?JSON.parse(args):args;op=a?.op;view=a?.view}
   catch{op=null}
  }else{
   // Only a single literal op in a single static call. Dynamic/batched JS stays unknown.
   const source=String(args)
   const names=[...source.matchAll(/\btools\.mcp__rtkx__rtkx\s*\(/g)]
   const keys=[...source.matchAll(/(?:^|[,{])\s*["']?op["']?\s*:/g)]
   const label=source.match(/\btools\.mcp__rtkx__rtkx\s*\(\s*\{\s*["']?op["']?\s*:\s*["']([a-z_]+)["']\s*[,}]/)
   op=source.length<=200000&&names.length===1&&keys.length===1&&!source.includes('...')?label?.[1]:null
   if(op==='capture'&&/[,{]\s*["']?view["']?\s*:\s*["']auto["']/.test(source))view='auto'
  }
 }
 if(!operations.has(op))return {category:'outros',operation:'unknown'}
 return {category:operations.get(op),operation:op==='capture'&&view==='auto'?'capture.auto':op}
}

// Count exact runs of at least three lines shared with an earlier read response.
// Only one digest per window, never transcript text. Do not count runs twice.
function overlap(index,text){
 const lines=text.match(/[^\n]*\n|[^\n]+$/g)??[]
 const pending=new Set()
 let bytes=0,covered=0,limited=false
 for(let i=0;i+2<lines.length;i++){
  const window=lines[i]+lines[i+1]+lines[i+2]
  if(window.trim().length<96)continue
  const digest=crypto.createHash('sha256').update(window).digest('base64')
  if(index.has(digest)){
   for(let j=Math.max(i,covered);j<i+3;j++)bytes+=Buffer.byteLength(lines[j])
   covered=i+3
  }else if(index.size+pending.size<16384)pending.add(digest)
  else limited=true
 }
 for(const digest of pending)index.add(digest)
 return {bytes,limited}
}
module.exports={classifyRtkx,overlap}
