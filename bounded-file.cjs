'use strict'
// Bounded binary snapshot for source, policy and journal evidence readers.
// This detects ordinary concurrent changes; it is NOT a filesystem sandbox or
// a proof against an adversary who can replace directories during a read.
const fs=require('node:fs'),path=require('node:path')
const same=(a,b)=>a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeNs===b.mtimeNs&&a.ctimeNs===b.ctimeNs
function readBoundedBytes(file,max,{invalid='Invalid or oversized input file',changed='Input changed while reading',canonical=false,validateTarget}={}){
  if(!Number.isSafeInteger(max)||max<0||max>4194304)throw Error(invalid)
  // Reject FIFOs before opening; NONBLOCK additionally avoids waiting if a
  // regular file is replaced by a pipe in the check/open window on POSIX.
  const resolved=fs.realpathSync(file)
  if(validateTarget)validateTarget(resolved)
  if(canonical&&path.relative(file,resolved)!=='')throw Error(changed)
  const before=fs.statSync(resolved,{bigint:true})
  if(!before.isFile()||before.size>BigInt(max))throw Error(invalid)
  const flags=fs.constants.O_RDONLY|(process.platform==='win32'?0:(fs.constants.O_NONBLOCK??0)|(fs.constants.O_NOFOLLOW??0))
  const fd=fs.openSync(resolved,flags)
  try{
    const st=fs.fstatSync(fd,{bigint:true})
    if(!st.isFile()||!same(before,st))throw Error(changed)
    const size=Number(st.size),b=Buffer.alloc(size+1)
    let n=0
    while(n<b.length){const k=fs.readSync(fd,b,n,b.length-n,null);if(!k)break;n+=k}
    if(n!==size||!same(st,fs.fstatSync(fd,{bigint:true})))throw Error(changed)
    // Also reject a pathname replaced while the original descriptor stayed valid.
    let final
    try{if(canonical&&path.relative(file,fs.realpathSync(file))!=='')throw Error(changed);final=fs.statSync(file,{bigint:true})}catch{throw Error(changed)}
    if(!same(st,final))throw Error(changed)
    return b.subarray(0,n)
  }finally{fs.closeSync(fd)}
}
module.exports={readBoundedBytes}
