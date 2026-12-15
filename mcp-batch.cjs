'use strict'
// An explicitly reviewed, bounded sequential plan. One server launch, no dynamic
// arguments, no retries. Emit each completed result before starting the next step.
const {catalog}=require('./tool-catalog.cjs')
const {withServer}=require('./mcp-discovery.cjs')
const {callVerified,readBounded}=require('./mcp-gateway.cjs')
const {encode}=require('./response-codec.cjs')
function validatePlan(raw,saved){
  const plan=JSON.parse(raw)
  if(!Array.isArray(plan)||plan.length<1||plan.length>8)throw Error('Plan must contain 1..8 explicit calls')
  return plan.map((step,i)=>{
    if(!step||typeof step!=='object'||Array.isArray(step)||Object.keys(step).length!==2||
      !Object.hasOwn(step,'name')||!Object.hasOwn(step,'arguments')||typeof step.name!=='string'||
      !step.arguments||typeof step.arguments!=='object'||Array.isArray(step.arguments))
      throw Error('Invalid call at step '+(i+1))
    const expected=saved.byName.get(step.name)
    if(!expected)throw Error('Tool missing from reviewed catalog at step '+(i+1))
    return {name:step.name,args:step.arguments,expected}
  })
}
async function batch(argv,{compact=false,open=withServer,emit=record=>console.log(JSON.stringify(record))}={}){
  const [catalogFile,planFile,flag,...launch]=argv
  if(!catalogFile||!planFile||flag!=='--execute'||launch[0]!=='--')
    throw Error('Use mcp-batch CATALOG PLAN_JSON --execute -- ABSOLUTE_EXECUTABLE [ARG ...]')
  const saved=catalog(readBounded(catalogFile,1048576))
  const steps=validatePlan(readBounded(planFile,65536),saved)
  return open(launch,async(client,list,signal)=>{
    let completed=0
    for(const step of steps){
      signal?.throwIfAborted()
      const index=completed+1
      let result
      try{result=await callVerified(client,list,step.expected,step.name,step.args,signal)}
      catch(e){throw Error('Batch stopped at step '+index+'; '+completed+' prior replies emitted. No retry. '+e.message)}
      signal?.throwIfAborted()
      const raw=JSON.stringify(result)
      let encoded=raw
      if(compact)try{encoded=encode(raw)}catch{}
      emit({type:'result',index,name:step.name,representation:encoded===raw?'original':'compact',result:JSON.parse(encoded)})
      completed++
      if(result.isError){
        const summary={type:'summary',status:'stopped',completed,total:steps.length,reason:'MCP tool error'}
        emit(summary)
        return summary
      }
    }
    const summary={type:'summary',status:'complete',completed,total:steps.length}
    emit(summary)
    return summary
  })
}
module.exports={batch,validatePlan}
