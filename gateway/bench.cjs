'use strict'
// Synthetic measurement, same verified result for both strategies. No LLM or MCP transport.
const assert=require('node:assert/strict'),{createSession}=require('./session.cjs'),{tools:gatewayTools,instructions,dispatch}=require('./host.cjs')
const {tools:demoTools}=require('./demo-server.cjs')
const args=process.argv.slice(2),bytes=args.includes('--local-bytes')
const count=bytes?s=>Buffer.byteLength(s):require('../token-counter.cjs').tokenCount
const size=o=>count(JSON.stringify(o))
const reply={content:[{type:'text',text:'Demo: projeto saudável (dados fictícios).'}]}
const resultText=value=>({content:[{type:'text',text:JSON.stringify(value)}]})
async function main(){
  const rows=[]
  for(const catalogSize of [2,15,100,450])for(const reads of [1,5,20]){
    const catalog=[...demoTools,...Array.from({length:catalogSize-2},(_,i)=>({name:'other_'+i,description:'Synthetic unrelated operation '+i,inputSchema:{type:'object',properties:{path:{type:'string',description:'Relative resource path'},limit:{type:'integer',minimum:1,maximum:100}},required:['path'],additionalProperties:false}}))]
    const options=new Map([['status',{id:'status',title:'Consultar projeto',description:'Exibir status fictício. Nenhuma alteração.',actions:new Map([['check',{id:'check',server:'demo',tool:'status',description:'Consultar status de demonstração',mode:'auto-read',fixedArguments:{},expected:catalog[0],launch:['--',process.execPath]}]])}],['preview',{id:'preview',title:'Simular alteração',description:'Prévia fictícia, com aprovação local. Não grava arquivos.',actions:new Map([['show',{id:'show',server:'demo',tool:'preview',description:'Mostrar a alteração proposta',mode:'ask',expected:catalog[1],launch:['--',process.execPath]}]])}]])
    let calls=0,launches=0
    const session=createSession(options,{now:()=>1800000000000,open:async(_launch,op)=>{launches++;return op({callTool:async()=>{calls++;return reply}},async()=>({tools:catalog}))}})
    const directCatalog=size({tools:catalog}),gatewayCatalog=size({tools:gatewayTools})+count(instructions)
    const perDirect=size({name:'status',arguments:{}})+size(reply)
    let gatewayTraffic=0,gatewayCalls=0
    const ask=async(name,arguments_)=>{
      const req={name,arguments:arguments_},res=await dispatch(session,name,arguments_)
      gatewayTraffic+=size(req)+size(resultText(res));gatewayCalls++;return res
    }
    const menu=await ask('gateway_menu',{});assert.equal(menu.options[0].fixedRead,'check')
    for(let i=0;i<reads;i++){
      const p=await ask('gateway_prepare',{option:'status',action:'check'}),r=await ask('gateway_run',{id:p.id})
      assert.equal(r.state,'done');assert.deepEqual(r.result,reply)
    }
    assert.equal(calls,reads);assert.equal(launches,reads)
    rows.push({catalogSize,reads,directCatalog,gatewayCatalog,directTraffic:perDirect*reads,gatewayTraffic,directTotal:directCatalog+perDirect*reads,gatewayTotal:gatewayCatalog+gatewayTraffic,directCalls:reads,gatewayCalls,upstreamLaunches:launches})
  }
  console.log(JSON.stringify({unit:bytes?'UTF-8 bytes':'o200k_base tokens',scope:'Synthetic fixed read. One tool listing per session; serialized requests/results and gateway instructions. Excludes model messages, MCP transport, upstream catalog traffic, config creation, approval, latency and billing. Direct client knows target; repeated direct reads charged; gateway menu once, fixed read shortcut avoids inspection. Random IDs vary.',rows},null,2))
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
