'use strict'
// Audit explicit local read traces only. Never suppress a call, cache external MCP
// operations, or infer read-only semantics from arbitrary tool descriptions.
const operations=new Set(['file-ranges','skills-header','project-search','tool-catalog','context-bundle'])
const keys=['task','scope','epoch','operation','request','revision','result','retained','verified','status','requestTokens','responseTokens']
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(x)
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
const units=x=>Number.isSafeInteger(x)&&x>=0&&x<=100000000
function auditTrace(input){
  if(!input||Object.keys(input).length!==2||input.encoding!=='o200k_base'||!Array.isArray(input.events)||!input.events.length||input.events.length>10000)throw Error('Expected 1..10000 o200k_base trace events')
  const last=new Map(),totals={calls:0,failed:0,requestTokens:0,responseTokens:0,repeatReads:0,retainedRepeats:0,unretainedRepeats:0,changedReads:0,potentialUpperBoundTokens:0},groups={}
  const candidates=[]
  for(const [i,r] of input.events.entries()){
    if(!r||Object.keys(r).length!==keys.length||!keys.every(k=>Object.hasOwn(r,k))||![r.task,r.scope,r.epoch].every(id)||!operations.has(r.operation)||!digest(r.request)||
      !['ok','error'].includes(r.status)||r.verified!==true||typeof r.retained!=='boolean'||!units(r.requestTokens)||!units(r.responseTokens)||
      (r.status==='ok'?(!digest(r.revision)||!digest(r.result)):(r.revision!==null||r.result!==null||r.retained)))throw Error('Invalid or unverified trace event '+(i+1))
    const group=groups[r.operation]??={calls:0,failed:0,retainedRepeats:0,potentialUpperBoundTokens:0}
    totals.calls++;group.calls++;totals.requestTokens+=r.requestTokens;totals.responseTokens+=r.responseTokens
    const key=JSON.stringify([r.task,r.scope,r.epoch,r.operation,r.request])
    if(r.status==='error'){totals.failed++;group.failed++;last.delete(key);continue}
    const previous=last.get(key)
    if(previous){
      if(previous.revision===r.revision&&previous.result===r.result){
        totals.repeatReads++
        if(r.retained){
          const upper=r.requestTokens+r.responseTokens
          totals.retainedRepeats++;group.retainedRepeats++;totals.potentialUpperBoundTokens+=upper;group.potentialUpperBoundTokens+=upper
          // Expose only ordinal positions and operation labels, not hashes or IDs.
          if(candidates.length<100)candidates.push({event:i+1,previous:previous.index,operation:r.operation,potentialUpperBoundTokens:upper})
        }else totals.unretainedRepeats++
      }else totals.changedReads++
    }
    last.set(key,{revision:r.revision,result:r.result,index:i+1})
  }
  return {encoding:input.encoding,totals,groups,candidates,omittedCandidates:totals.retainedRepeats-candidates.length,
    warning:'Upper bound only, before fresh validation cost or recovery. Retained is an external assertion; no calls skipped. Errors and context resets are not reuse evidence.'}
}
module.exports={auditTrace}
