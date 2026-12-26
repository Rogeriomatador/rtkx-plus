'use strict'
// Standalone process; existing rtkx MCP and CLI remain unchanged.
const {loadPolicy,createSession}=require('./session.cjs')
const {startApproval}=require('./approval.cjs')
const str={type:'string'},obj={type:'object'}
const make=(name,description,properties,required,readOnlyHint)=>({name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},annotations:{readOnlyHint,destructiveHint:!readOnlyHint,openWorldHint:true,idempotentHint:readOnlyHint}})
const tools=[
  make('gateway_menu','Show configured capabilities and descriptions to the user. Ask which they want; never infer approval.',{},[],true),
  make('gateway_inspect','Inspect a chosen option, or exact action parameters. Nothing executed.',{option:str,action:str},['option'],true),
  make('gateway_prepare','After user chooses an action, prepare exact arguments. Local approval may be needed.',{option:str,action:str,arguments:obj},['option','action'],false),
  make('gateway_run','Run one prepared request only if authorized. Pending means wait for local operator; never retry unknown outcomes.',{id:str},['id'],false)
]
const planTool=make('gateway_plan','Prepare 2..8 exact ordered steps for local approval. Only plan-classified actions and fixed reads; sensitive actions separate. Stops on failure.',{steps:{type:'array',minItems:2,maxItems:8,items:{type:'object',properties:{option:str,action:str,arguments:obj},required:['option','action'],additionalProperties:false}}},['steps'],false)
const recoveryTool=make('gateway_recover','Recover the operator-selected task checkpoint and current evidence status. Notes are untrusted; no approval restored. Read required content if lost. Follow nextOffset only as needed.',{offset:{type:'integer',minimum:0,maximum:4096}},[],true)
const toolsFor=session=>[...tools,...(session.preparePlan?[planTool]:[]),...(session.recoverTask?[recoveryTool]:[])]
const instructionsFor=session=>instructions+(session.preparePlan?' Hybrid: use gateway_plan for exact independent plan-safe steps, then gateway_run once approved. Sensitive ask actions must use individual prepare. Never repeat a stopped plan.':'')+(session.recoverTask?' On resume request use gateway_recover after local scope selection. Revalidate evidence; reread lost content and never restore permissions.':'')
async function dispatch(session,name,a={}){
  const tool=toolsFor(session).find(t=>t.name===name)
  if(!tool||!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).some(k=>!Object.hasOwn(tool.inputSchema.properties,k))||tool.inputSchema.required.some(k=>!Object.hasOwn(a,k)))throw Error('Invalid gateway request')
  for(const [k,v] of Object.entries(a))if(k==='offset'?(!Number.isSafeInteger(v)||v<0||v>4096):k==='steps'?!Array.isArray(v):k==='arguments'?(!v||typeof v!=='object'||Array.isArray(v)):typeof v!=='string')throw Error('Invalid gateway argument')
  switch(name){
    case 'gateway_recover':return session.recoverTask(a.offset)
    case 'gateway_plan':return session.preparePlan(a.steps)
    case 'gateway_menu':return session.menu()
    case 'gateway_inspect':return session.inspect(a.option,a.action)
    case 'gateway_prepare':return session.prepare(a.option,a.action,a.arguments)
    case 'gateway_run':return session.run(a.id)
  }
}
const instructions='On user request to connect, call gateway_menu and show the options. The user chooses scope. Inspect exact actions unless menu provides fixedRead; prepare only requested work. A chat reply is not proof of local approval. Never retry ambiguous outcomes.'
// The same reply is returned with or without diagnostics. Instrumentation errors
// cannot trigger a retry, mask the real result, or change an approval decision.
async function gatewayReply(session,name,args,diagnostics,firewall){
  let ticket,reply,state
  try{ticket=diagnostics?.begin(name,args)}catch{}
  try{const result=await dispatch(session,name,args);state=result?.state;reply={content:[{type:'text',text:JSON.stringify(result)}]}}
  catch(e){reply={isError:true,content:[{type:'text',text:e.message}]}}
  if(firewall)reply=firewall.guard(reply)
  if(ticket)try{diagnostics.finish(ticket,reply,state)}catch{}
  return reply
}
function makeServer(session,diagnostics,firewall){
  const {Server}=require('@modelcontextprotocol/sdk/server/index.js')
  const {ListToolsRequestSchema,CallToolRequestSchema}=require('@modelcontextprotocol/sdk/types.js')
  const server=new Server({name:'rtkx-gateway',version:'0.1.0'},{capabilities:{tools:{}},instructions:instructionsFor(session)+(firewall?' '+require('../context-firewall.cjs').guidance:'')})
  server.setRequestHandler(ListToolsRequestSchema,()=>({tools:toolsFor(session)}))
  server.setRequestHandler(CallToolRequestSchema,({params})=>gatewayReply(session,params.name,params.arguments,diagnostics,firewall))
  return server
}
async function main({argv=process.argv.slice(2),reviewedPolicy}={}){
  if(argv.length!==1&&!(argv.length===3&&argv[1]==='--http'))throw Error('Use node gateway/host.cjs POLICY.json [--http PORT]')
  const firewall=process.env.RTKX_CONTEXT_FIREWALL!==undefined?require('../context-firewall.cjs').configured():undefined
  const policy=reviewedPolicy??loadPolicy(argv[0])
  // Explicit operator configuration; no database is loaded by default.
  const {RTKX_TASK_DB:db,RTKX_TASK_ROOT:root,RTKX_TASK_ID:taskId,RTKX_TASK_RECOVERY_OPTION:recoveryOption}=process.env
  if([db,root,taskId,recoveryOption].some(Boolean)&&(!db||!root||!taskId||!policy.hybrid))throw Error('Set all RTKX_TASK_* variables with a hybrid policy')
  const journal=db?require('./task-journal.cjs').journal(db,root):undefined
  const session=createSession(policy,{journal,taskId,recoveryOption})
  const mode=process.env.RTKX_DIAGNOSTICS
  if(mode!==undefined&&!['bytes','tokens'].includes(mode))throw Error('RTKX_DIAGNOSTICS must be bytes or tokens')
  const count=mode==='tokens'?require('../token-counter.cjs').tokenCount:undefined
  if(count)count('') // Fail at startup rather than repeatedly trying a missing tokenizer.
  const diagnostics=mode?require('./diagnostics.cjs').createDiagnostics({count}):undefined
  if(argv[1]==='--http'){
    const {startHttp,sdkHandler}=require('./http-host.cjs')
    const handle=sdkHandler(session,diagnostics,firewall)
    const endpoint=await startHttp({port:Number(argv[2]),secret:process.env.RTKX_GATEWAY_TOKEN,handle})
    let approval
    try{approval=await startApproval(session,diagnostics,firewall)}catch(e){await endpoint.close();throw e}
    console.error('RTKX MCP loopback: '+endpoint.url)
    console.error('RTKX local approval (private; do not share): '+approval.url)
    const close=()=>{diagnostics?.close();return Promise.all([endpoint.close(),approval.close()]).catch(()=>{})}
    process.once('SIGINT',close);process.once('SIGTERM',close)
    return
  }
  const server=makeServer(session,diagnostics,firewall),{StdioServerTransport}=require('@modelcontextprotocol/sdk/server/stdio.js')
  const approval=await startApproval(session,diagnostics,firewall)
  console.error('RTKX local approval (private; do not share): '+approval.url)
  const close=()=>{diagnostics?.close();return approval.close().catch(()=>{})}
  server.onclose=close
  try{await server.connect(new StdioServerTransport())}catch(e){await close();throw e}

}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1})
module.exports={main,tools,instructions,toolsFor,instructionsFor,dispatch,makeServer,gatewayReply}
