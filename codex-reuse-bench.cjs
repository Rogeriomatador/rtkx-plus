'use strict'
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const {tokenCount}=require('./token-counter.cjs')
const root=path.resolve(process.argv[2]||__dirname)
const tokenObject=x=>tokenCount(JSON.stringify(x))
async function run(cli,prior){
 const client=new Client({name:'rtkx-reuse-bench',version:'1'})
 const calls=[]
 try{
  await client.connect(new StdioClientTransport({command:process.execPath,args:[cli,'mcp','--root',root,'--tools','compact','--meter','o200k_base']}))
  const schema=tokenObject((await client.listTools()).tools)
  async function call(args){
   const req={name:'rtkx',arguments:args}
   const r=await client.callTool(req)
   assert(!r.isError,'MCP call failed: '+args.op)
   const text=r.content[0].text
   calls.push({op:args.op,request:tokenObject(req),reply:tokenCount(text)})
   return text
  }
  const id=(await call({op:'capture',file:'mcp.cjs',query:'require',take:1})).split(' ')[0]
  const first=await call({op:'recall',id,start:120,end:159,format:'rows'})
  const page=JSON.parse(await call({op:'recall',id,start:115,end:164,format:'page',budgetTokens:12000,...prior?{prior:'120-159'}:{}}))
  assert(page.complete)
  let exact=page.text
  if(prior){
   assert.deepEqual(page.reused,[120,159])
   exact=page.ranges[0][2]+first+page.ranges[1][2]
  }
  const expected=fs.readFileSync(path.join(root,'mcp.cjs'),'utf8').match(/[^\n]*\n|[^\n]+$/g)
  assert.equal(first,expected.slice(119,159).join(''))
  assert.equal(exact,expected.slice(114,164).join(''))
  const requestsAndText=calls.reduce((n,c)=>n+c.request+c.reply,0)
  return {schema,calls,requestsAndText,total:schema+requestsAndText,exact:true}
 }finally{await client.close()}
}
;(async()=>{
 const before=await run(path.join(root,'rtkx.cjs'),false)
 const after=await run(path.join(__dirname,'rtkx.cjs'),true)
 const result={unit:'o200k_base compact tools JSON once + call JSON + response text; not model usage',before,after,reductionPercent:Math.round(10000*(1-after.total/before.total))/100}
 console.log(JSON.stringify(result,null,2))
 assert(after.total<before.total)
})().catch(e=>{console.error(e.message.slice(0,160));process.exitCode=1})
