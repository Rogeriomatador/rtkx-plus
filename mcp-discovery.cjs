'use strict'
// Explicit local CLI only. Starting a server executes trusted local software;
// this module is not a sandbox and never exposes process launch via MCP.
const fs=require('node:fs')
const path=require('node:path')
const {catalog}=require('./tool-catalog.cjs')
const MAX_PAGES=32, MAX_TOOLS=3000, MAX_BYTES=1048576
async function collectTools(list,{maxPages=MAX_PAGES}={}){
  if(!Number.isInteger(maxPages)||maxPages<1||maxPages>MAX_PAGES)throw Error('Invalid page cap')
  const tools=[],names=new Set(),cursors=new Set()
  let cursor
  for(let i=0;i<maxPages;i++){
    const page=await list(cursor)
    if(!Array.isArray(page?.tools))throw Error('Invalid tools/list response')
    // Validate each page before incorporating it; keep definitions intact.
    const raw=JSON.stringify(page)
    catalog(raw)
    if(tools.length+page.tools.length>MAX_TOOLS)throw Error('Catalog exceeds 3000 tools')
    for(const tool of page.tools){
      if(names.has(tool.name))throw Error('Duplicate tool across pages')
      names.add(tool.name);tools.push(tool)
    }
    const result={tools}
    if(Buffer.byteLength(JSON.stringify(result))>MAX_BYTES)throw Error('Catalog exceeds 1 MiB')
    if(page.nextCursor===undefined||page.nextCursor===null)return result
    if(typeof page.nextCursor!=='string'||!page.nextCursor||page.nextCursor.length>4096||cursors.has(page.nextCursor))
      throw Error('Invalid or repeated MCP cursor')
    cursor=page.nextCursor;cursors.add(cursor)
  }
  throw Error('Catalog exceeds page cap; no partial export produced')
}
function validateLaunch(args){
  if(args[0]!=='--'||!args[1]||!path.isAbsolute(args[1])||args.length>66||
    args.slice(1).some(a=>typeof a!=='string'||a.length>8192||a.includes('\0')))
    throw Error('Expected -- ABSOLUTE_EXECUTABLE [ARG ...]')
  const command=fs.realpathSync(args[1])
  if(!fs.statSync(command).isFile())throw Error('Expected executable file')
  if(process.platform==='win32'&&!/\.exe$/i.test(command))throw Error('Use a trusted .exe, not a shell script')
  return {command,args:args.slice(2)}
}
async function withServer(args,operation){
  const launch=validateLaunch(args)
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
  const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
  const client=new Client({name:'rtkx-discovery',version:require('./package.json').version})
  const transport=new StdioClientTransport({...launch,stderr:'inherit'})
  let timer
  const controller=new AbortController(),signal=controller.signal
  try{
    const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{
      const error=Error('MCP operation timed out; if a call was sent its outcome may be unknown')
      controller.abort(error);reject(error)
    },30000)})
    const work=(async()=>{
      await client.connect(transport,{timeout:10000,signal})
      signal.throwIfAborted()
      return operation(client,()=>collectTools(cursor=>{
        signal.throwIfAborted()
        return client.listTools(cursor===undefined?{}:{cursor},{timeout:10000,signal})
      }),signal)
    })()
    return await Promise.race([work,deadline])
  }finally{
    clearTimeout(timer)
    controller.abort()
    await transport.close()
  }
}
async function discover(args){return withServer(args,(_client,list)=>list())}
module.exports={collectTools,discover,withServer,validateLaunch}
