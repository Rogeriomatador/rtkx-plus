'use strict'
// Explicit CLI bridge. No autonomous execution, no retries, no shell and no MCP-exposed process launcher.
const fs=require('node:fs')
const {isDeepStrictEqual}=require('node:util')
const {catalog}=require('./tool-catalog.cjs')
const {withServer}=require('./mcp-discovery.cjs')
const {encode}=require('./response-codec.cjs')
function readBounded(file,max){
  const fd=fs.openSync(file,'r')
  try{
    const st=fs.fstatSync(fd)
    if(!st.isFile()||st.size>max)throw Error('Invalid or oversized input file')
    const b=Buffer.alloc(st.size+1)
    let n=0,k
    while(n<b.length&&(k=fs.readSync(fd,b,n,b.length-n,null)))n+=k
    if(n!==st.size)throw Error('Input changed while reading')
    return new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(b.subarray(0,n))
  }finally{fs.closeSync(fd)}
}
async function callVerified(client,list,expected,name,args,signal){
  signal?.throwIfAborted()
  const fresh=catalog(JSON.stringify(await list()))
  signal?.throwIfAborted()
  const live=fresh.byName.get(name)
  if(!live||!isDeepStrictEqual(live,expected))throw Error('Tool definition changed or missing; discover and review again')
  // Names and arguments are supplied explicitly by the caller, never from descriptions.
  // Annotations are not trusted to establish read-only behavior.
  return client.callTool({name,arguments:args},undefined,{timeout:10000,signal})
}
async function gateway(argv,{compact=false,open=withServer}={}){
  const [catalogFile,name,argsFile,flag,...launch]=argv
  if(!catalogFile||!name||!argsFile||flag!=='--execute'||launch[0]!=='--')
    throw Error('Use mcp-call CATALOG NAME ARGS_JSON --execute -- ABSOLUTE_EXECUTABLE [ARG ...]')
  const saved=catalog(readBounded(catalogFile,1048576))
  const expected=saved.byName.get(name)
  if(!expected)throw Error('Tool missing from reviewed catalog')
  const args=JSON.parse(readBounded(argsFile,65536))
  if(!args||typeof args!=='object'||Array.isArray(args))throw Error('Expected JSON object arguments')
  const result=await open(launch,(client,list,signal)=>callVerified(client,list,expected,name,args,signal))
  const raw=JSON.stringify(result)
  if(!compact)return raw
  try{return encode(raw)}catch{return raw}
}
module.exports={gateway,callVerified,readBounded}
