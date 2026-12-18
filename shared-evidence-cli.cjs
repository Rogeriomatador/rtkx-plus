'use strict'
// Local operator/machine-client interface. Explicit paths; stdout is local data.
const fs=require('node:fs')
const {workspace}=require('./workspace.cjs')
const {full,recover,restore}=require('./shared-evidence.cjs')
function read(file){
  const fd=fs.openSync(file,'r')
  try{const s=fs.fstatSync(fd);if(!s.isFile()||s.size>65536)throw Error('Expected JSON file up to 64 KiB');const buf=Buffer.alloc(s.size+1);let n=0;while(n<buf.length){const got=fs.readSync(fd,buf,n,buf.length-n,null);if(!got)break;n+=got}if(n!==s.size)throw Error('Input changed; retry');return JSON.parse(buf.subarray(0,n).toString('utf8'))}finally{fs.closeSync(fd)}
}
function main([op,...args]){
  if(op==='export'&&args.length===2)return full(workspace(args[0]),read(args[1]))
  if(op==='recover'&&(args.length===2||args.length===3))return recover(workspace(args[0]),read(args[1]),args[2]?read(args[2]):undefined,{overhead:args[2]?Buffer.byteLength(JSON.stringify(args[2])):0})
  if(op==='restore'&&(args.length===1||args.length===2))return restore(read(args[0]),args[1]?read(args[1]):undefined)
  throw Error('Use export ROOT QUERY_JSON | recover ROOT QUERY_JSON [FULL_PACKET] | restore PACKET [FULL_PACKET]')
}
if(require.main===module){try{console.log(JSON.stringify(main(process.argv.slice(2))))}catch(e){console.error(e.message);process.exitCode=1}}
module.exports={main}
