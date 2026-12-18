'use strict'
// Shared bounded exact source reader. Preserve the existing workspace policy,
// UTF-8 bytes and SHA-256 provenance. No cache, parser or manifest required.
const path=require('node:path')
const {readBoundedBytes}=require('./bounded-file.cjs')
const {createHash}=require('node:crypto')
const {isUtf8}=require('node:buffer')
const hash=x=>createHash('sha256').update(x).digest('hex')
function readText(ws,file,max){
  // Canonical relative POSIX paths keep provenance unambiguous across platforms.
  if(typeof file!=='string'||file.length>512||!file||file.includes('\\')||file.includes(':')||file.split('/').some(p=>!p||p==='.'||p==='..'))throw Error('Expected canonical relative path')
  const options={invalid:'Bundle source exceeds read budget',changed:'Bundle source changed during read; retry',canonical:true}
  const fast=process.env.RTKX_FUSED_READ==='1'&&require('./workspace.cjs').canonicalReader(ws)
  let data
  if(fast)data=fast(file,max,options)
  else{
    const resolved=ws.resolve(file)
    if(path.relative(path.join(ws.root,file),resolved)!=='')throw Error('Bundle paths cannot be symbolic aliases')
    data=readBoundedBytes(resolved,max,options)
  }
  if(data.includes(0)||!isUtf8(data))throw Error('Bundle requires UTF-8 text')
  return {text:data.toString('utf8'),bytes:data.length,digest:hash(data)}
}
module.exports={readText}
