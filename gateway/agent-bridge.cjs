'use strict'
// Local compatibility diagnostic for reviewed STDIO configurations. No extra
// agent tools, no client registration, no approvals or upstream calls.
const {isDeepStrictEqual}=require('node:util')
const {verify,runtime}=require('./install.cjs')
const {createSession}=require('./session.cjs')
const {toolsFor,instructionsFor,gatewayReply}=require('./host.cjs')
const {withServer}=require('../mcp-discovery.cjs')
const bytes=value=>Buffer.byteLength(JSON.stringify(value))
const sorted=tools=>[...tools].sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)
function expectedFor(policy){
  if(!policy.profiles)throw Error('Reviewed locked policy required')
  const session=createSession(policy)
  return {session,tools:toolsFor(session),menu:session.menu()}
}
// A compatibility check must detect missing/extra tools and altered definitions,
// not just matching names. It only observes the initial locked menu.
async function checkContract(expected,peer){
  const info=await peer.info()
  if(info?.name!=='rtkx-gateway'||typeof info.version!=='string')throw Error('Unexpected gateway identity')
  const catalog=await peer.list()
  if(!Array.isArray(catalog?.tools)||catalog.nextCursor!=null||!isDeepStrictEqual(sorted(catalog.tools),sorted(expected.tools)))
    throw Error('Gateway tool contract mismatch')
  const request={name:'gateway_menu',arguments:{}}
  const reply=await peer.menu(request)
  if(!reply||reply.isError||!Array.isArray(reply.content)||reply.content.length!==1||reply.content[0]?.type!=='text'||typeof reply.content[0].text!=='string'||Buffer.byteLength(reply.content[0].text)>65536)
    throw Error('Invalid gateway menu reply')
  let menu
  try{menu=JSON.parse(reply.content[0].text)}catch{throw Error('Invalid gateway menu JSON')}
  if(!isDeepStrictEqual(menu,expected.menu)||!Array.isArray(menu.scope?.selected)||menu.scope.selected.length||menu.scope.revision!==0)
    throw Error('Gateway did not present the expected initial locked menu')
  // No raw policy, arguments, local paths, or private approval URL in report.
  return {server:info.name,toolCount:catalog.tools.length,optionCount:menu.options.length,profileCount:menu.scope.profiles.length,locked:true,
    measured:{unit:'utf8-bytes',catalog:bytes(catalog),menuRequest:bytes(request),menuReply:bytes(reply)}}
}
async function check(file,receipt,{live=false}={}){
  const r=verify(file,receipt),expected=expectedFor(r.policy),health=runtime()
  let result
  if(live){
    if(!health.ready)throw Error('Live probe requires Node 24+ and installed MCP SDK')
    // Use the existing bounded STDIO client and exact reviewed launcher. Never
    // connect to an arbitrary host or execute one of the advertised actions.
    result=await withServer(['--',r.command,r.launcher,r.policyPath,r.receipt],(client,_list,signal)=>checkContract(expected,{
      info:()=>client.getServerVersion(),list:()=>client.listTools({},{timeout:10000,signal}),
      menu:request=>client.callTool(request,undefined,{timeout:10000,signal})
    }))
  }else{
    // Offline contract check uses the actual host dispatcher, not the SDK wire.
    result=await checkContract(expected,{
      info:()=>({name:'rtkx-gateway',version:'offline'}),list:()=>({tools:toolsFor(expected.session)}),
      menu:request=>gatewayReply(expected.session,request.name,request.arguments)
    })
  }
  return {mode:live?'reviewed-stdio':'in-process',...result,runtime:health,upstreamActionsRequested:0,agentConnected:false,
    instructionsBytes:Buffer.byteLength(instructionsFor(expected.session)),
    note:live?'Reviewed launcher handshake only; no ChatGPT/Claude/Codex connection tested.':'Local contract only; no MCP transport or assistant tested.'}
}
async function cli(args){
  if(args.length!==2&&!(args.length===3&&args[2]==='--live'))throw Error('Use node gateway/agent-bridge.cjs POLICY.json RECEIPT [--live]')
  return check(args[0],args[1],{live:args[2]==='--live'})
}
if(require.main===module)cli(process.argv.slice(2)).then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e.message);process.exitCode=1})
module.exports={check,checkContract,expectedFor,cli}
