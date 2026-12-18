'use strict'
// Controlled client. No agent-supplied paths, commands or permissions.
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {fixture,run}=require('./agent-trial.cjs')
const {tokenCount}=require('../token-counter.cjs')
async function prepared(mode,dir){
 const start=performance.now(),client=new Client({name:'offline-fixtures',version:'1'})
 const cwd=fs.mkdtempSync(path.join(dir,'source-')),file=path.join(cwd,'sample.txt')
 const {wire}=fixture('incident',mode)
 fs.writeFileSync(file,wire)
 const calls=[]
 try{
  await client.connect(new StdioClientTransport({command:process.execPath,args:[path.resolve(__dirname,'../rtkx.cjs'),'mcp','--tools','compact','--file',file]}))
  async function call(args){
   const request={name:'rtkx',arguments:args},reply=await client.callTool(request)
   assert(!reply.isError)
   const text=reply.content[0].text
   calls.push({op:args.op,logicalRequest:tokenCount(JSON.stringify(request)),logicalResponse:tokenCount(text)})
   return text
  }
  let text=await call({op:'capture',file:'f1'})
  if(text!==wire){
   const id=/^([a-f0-9]{16})\b/.exec(text)?.[1]
   assert.ok(id,'Unexpected capture format')
   text=await call({op:'recall',id,format:'raw'})
  }
  assert.equal(text,wire)
  return {text,calls,prepareMs:performance.now()-start}
 }finally{await client.close()}
}
async function main(){
 const dir=path.resolve(process.argv[2])
 for(const mode of ['refs','direct']){
  const {text,...local}=await prepared(mode,dir)
  fs.writeFileSync(path.join(dir,'incident-'+mode+'.local.json'),JSON.stringify(local),{flag:'wx'})
  run('incident',mode,dir,text)
 }
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1})
module.exports={prepared}
