'use strict'
// Compare equivalent status reads, menu refreshes, and explicit operator selection.
// No model, SDK transport, or upstream traffic; operator form is tracked separately.
const assert=require('node:assert/strict'),{createSession}=require('./session.cjs'),{dispatch,tools,instructions}=require('./host.cjs'),{tools:defs}=require('./demo-server.cjs')
const bytes=process.argv.includes('--local-bytes'),count=bytes?s=>Buffer.byteLength(s):require('../token-counter.cjs').tokenCount
const size=v=>count(JSON.stringify(v)),reply={content:[{type:'text',text:'Synthetic verified status'}]}
function config(n,scoped){
  const map=new Map(Array.from({length:n},(_,i)=>{const id='project'+i;return [id,{id,title:'Projeto '+i,description:'Consultar situação revisada do projeto '+i,actions:new Map([['status',{id:'status',server:'demo',tool:'status',description:'Consultar status',mode:'auto-read',fixedArguments:{},expected:defs[0],launch:['--',process.execPath]}]])}]}))
  if(scoped)Object.defineProperty(map,'profiles',{value:new Map([['focus',{id:'focus',title:'Projeto ativo',description:'Consultar somente o projeto ativo.',options:['project0']} ]])})
  return map
}
async function trial(n,refreshes,scoped){
  let cost=size({tools})+count(instructions),calls=0,upstream=0,initialMenu,refreshCost=0
  const s=createSession(config(n,scoped),{now:()=>1800000000000,open:async(_,op)=>op({callTool:async()=>{upstream++;return reply}},async()=>({tools:defs}))})
  async function ask(name,args={}){const result=await dispatch(s,name,args),c=size({name,arguments:args})+size({content:[{type:'text',text:JSON.stringify(result)}]});cost+=c;calls++;return {result,c}}
  initialMenu=(await ask('gateway_menu')).c
  if(scoped)s.setScope(0,undefined,'focus')
  // Scoped client needs a fresh menu after selecting the profile; charge it.
  if(scoped)refreshCost+=(await ask('gateway_menu')).c
  for(let i=0;i<refreshes;i++)refreshCost+=(await ask('gateway_menu')).c
  const p=(await ask('gateway_prepare',{option:'project0',action:'status'})).result
  const r=(await ask('gateway_run',{id:p.id})).result;assert.equal(r.state,'done');assert.deepEqual(r.result,reply);assert.equal(upstream,1)
  return {total:cost,calls,initialMenu,refreshCost,operatorFormBytes:scoped?Buffer.byteLength(new URLSearchParams({revision:'0',profile:'focus'}).toString()):0,upstream}
}
async function main(){const rows=[];for(const n of [2,8,16])for(const refreshes of [0,1,5])rows.push({options:n,refreshes,legacy:await trial(n,refreshes,false),scoped:await trial(n,refreshes,true)});console.log(JSON.stringify({unit:bytes?'UTF-8 bytes':'o200k_base tokens',scope:'Synthetic; one verified fixed read, menu refresh count shown, extra scoped refresh charged, tool listing and instructions counted. Operator POST body bytes separate. Excludes HTTP/UI markup, natural language, SDK, upstream, latency, billing. Not a recommendation to refresh menus unnecessarily.',rows},null,2))}
main().catch(e=>{console.error(e);process.exitCode=1})
