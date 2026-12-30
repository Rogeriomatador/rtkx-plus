'use strict'
// Offline self-check. No user transcript, project, configuration or model required.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const assert=require('node:assert/strict')
const {tokenCount}=require('./token-counter.cjs')
const cli=path.join(__dirname,'rtkx.cjs')
async function check(){
 const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
 const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-check-'))
 const client=new Client({name:'rtkx-self-check',version:'1'})
 try{
  const root=path.join(temp,'fixture'),home=path.join(temp,'codex')
  fs.mkdirSync(root);fs.mkdirSync(path.join(home,'sessions'),{recursive:true})
  const lines=Array.from({length:60},(_,i)=>'const sample'+i+' = "teste \u00e7 \u03bb alpha bravo charlie delta echo";\r\n')
  fs.writeFileSync(path.join(root,'sample.js'),lines.join(''))
  const env={RTKX_HOME:path.join(temp,'state'),CODEX_HOME:home,RTKX_CODEX_RECALL_BUDGET:'240',RTKX_CODEX_SEARCH_BUDGET:'300'}
  await client.connect(new StdioClientTransport({command:process.execPath,args:[cli,'mcp','--root',root,'--tools','compact'],env}))
  const version=require('./package.json').version
  assert.equal(client.getServerVersion().version,version)
  const call=async args=>{
   const r=await client.callTool({name:'rtkx',arguments:args})
   if(r.isError)throw Error('MCP check failed: '+args.op)
   return r.content[0].text
  }
  const search=await call({op:'project_find',query:'const sample',limit:40})
  assert(tokenCount(search)<=300&&JSON.parse(search).nextOffset>0)
  const id=(await call({op:'capture',file:'sample.js',query:'sample0',take:1})).split(' ')[0]
  const first=await call({op:'recall',id,start:1,end:60})
  const page=JSON.parse(first)
  assert(tokenCount(first)<=240&&page.nextStart===page.end+1&&page.end<60)
  assert.equal(page.text,lines.slice(0,page.end).join(''))
  const part=await call({op:'recall',id,start:6,end:55,format:'rows'})
  const request={op:'recall',id,start:1,end:60,format:'page',budgetTokens:3000}
  const full=await call(request),smaller=await call({...request,prior:'6-55'})
  const out=JSON.parse(smaller)
  assert.deepEqual(out.reused,[6,55])
  assert(out.complete&&tokenCount(smaller)<tokenCount(full))
  assert.equal(out.ranges[0][2]+part+out.ranges[1][2],lines.join(''))
  assert.equal(JSON.parse(full).text,lines.join(''))
  const transcript=path.join(home,'sessions','rollout-check.jsonl')
  fs.writeFileSync(transcript,'')
  const hook=(uid)=>{
   const data={hook_event_name:'PostToolUse',session_id:'sample',turn_id:'check',transcript_path:transcript,tool_use_id:uid,tool_name:'mcp__rtkx__rtkx',tool_input:{op:'recall',id,start:6,end:55},tool_response:part}
   const proc=spawnSync(process.execPath,[cli,'codex-budget','--hook'],{env:{...process.env,...env,TMPDIR:temp,TEMP:temp,TMP:temp},input:JSON.stringify(data),encoding:'utf8',timeout:10000})
   assert.equal(proc.status,0)
   return JSON.parse(proc.stdout)
  }
  assert.deepEqual(hook('1'),{})
  assert.match(hook('2').systemMessage,/identico/)
  assert.deepEqual(hook('3'),{})
  return {ok:true,version,localMcp:true,searchBudget:true,recallBudget:true,exactReconstruction:true,hookSubprocess:true,liveCodexDispatch:false,modelCalls:0}
 }finally{
  try{await client.close()}finally{fs.rmSync(temp,{recursive:true,force:true,maxRetries:3})}
 }
}
async function command(args){
 if(args.length>1||args.length===1&&args[0]!=='--json')throw Error('Use codex-check [--json]')
 const result=await check()
 return args.length?JSON.stringify(result)+'\n':'RTKX Plus '+result.version+' OK | MCP, busca, leitura, reuso exato e aviso local. Sem chamadas de modelo.\n'
}
module.exports={check,command}
