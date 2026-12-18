'use strict'
// Same exact synthetic operations; count the visible model request/response,
// instructions and tool catalog, including a pending poll if requested.
const assert=require('node:assert/strict')
const {createSession}=require('./session.cjs'),{dispatch,toolsFor,instructionsFor}=require('./host.cjs'),{tools:defs}=require('./demo-server.cjs')
const bytes=process.argv.includes('--local-bytes'),count=bytes?s=>Buffer.byteLength(s):require('../token-counter.cjs').tokenCount
const size=v=>count(JSON.stringify(v))
function config(hybrid){
  const map=new Map([['preview',{id:'preview',title:'Preview',description:'Harmless synthetic changes',actions:new Map([['show',{id:'show',server:'demo',tool:'preview',description:'Preview exact change',mode:hybrid?'plan':'ask',expected:defs[1],launch:['--',process.execPath]}]])}]])
  Object.defineProperty(map,'profiles',{value:new Map([['work',{id:'work',title:'Work',description:'Preview only',options:['preview']} ]])})
  if(hybrid)Object.defineProperty(map,'hybrid',{value:true});return map
}
async function trial(n,mode,warm,poll){
  const actual=[],expected=Array.from({length:n},(_,i)=>({option:'preview',action:'show',arguments:{text:'Preview change '+i}}))
  const s=createSession(config(mode!=='legacy'),{now:()=>1800000000000,open:async(_,op)=>op({callTool:async r=>{actual.push(r.arguments);return {content:[{type:'text',text:'Verified: '+r.arguments.text}]} }},async()=>({tools:defs}))})
  const initial=size({tools:toolsFor(s)})+count(instructionsFor(s));let traffic=0,calls=0,approvals=0,formBytes=0
  async function ask(name,args={}){const r=await dispatch(s,name,args);traffic+=size({name,arguments:args})+size({content:[{type:'text',text:JSON.stringify(r)}]});calls++;return r}
  // Warm excludes previously paid discovery and catalog but never approval or execution.
  if(!warm)await ask('gateway_menu')
  s.setScope(0,undefined,'work')
  if(!warm){await ask('gateway_menu');await ask('gateway_inspect',{option:'preview',action:'show'})}
  const outputs=[]
  async function execute(p){if(poll)assert.equal((await ask('gateway_run',{id:p.id})).state,'pending');const {digest}=s.review().find(r=>r.id===p.id);formBytes+=Buffer.byteLength(new URLSearchParams({id:p.id,digest,decision:'allow'}).toString());approvals++;s.decide(p.id,digest,true);const r=await ask('gateway_run',{id:p.id});assert.equal(r.state,'done');outputs.push(...(r.outputs?r.outputs.map(o=>o.result):[r.result]))}
  if(mode==='plan')await execute(await ask('gateway_plan',{steps:expected}))
  else for(const step of expected)await execute(await ask('gateway_prepare',step))
  assert.deepEqual(actual,expected.map(s=>s.arguments));assert.deepEqual(outputs,expected.map(s=>({content:[{type:'text',text:'Verified: '+s.arguments.text}]})))
  return {total:traffic+(warm?0:initial),catalogAndInstructions:warm?0:initial,traffic,calls,approvals,formBytes,upstream:actual.length}
}
async function main(){const rows=[];for(const n of [2,4,8])for(const warm of [false,true])for(const poll of [false,true])rows.push({steps:n,warm,poll,legacy:await trial(n,'legacy',warm,poll),individual:await trial(n,'individual',warm,poll),plan:await trial(n,'plan',warm,poll)});console.log(JSON.stringify({unit:bytes?'UTF-8 bytes':'o200k_base tokens',scope:'12 scenarios, identical ordered synthetic outputs verified. Warm assumes tool catalog and selected scope/schema already in context; no result cache. Counts full serialized model-facing envelopes; approval form bytes separate. Excludes UI HTML, scope selection form, upstream traffic, natural language and billing. Pending poll charged only when indicated; avoid unnecessary polling.',rows},null,2))}
main().catch(e=>{console.error(e);process.exitCode=1})
