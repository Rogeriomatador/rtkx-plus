'use strict'
// Research only. Input is already authorized evidence from one task.
// All text is opaque. Never fetch, execute, persist or infer permission from an ID.
const {tokenCount}=require('./token-counter.cjs')
const guide='rows=[id,text or zero-based index into texts]. Preserve row order and IDs.'
const bytes=s=>Buffer.byteLength(s)
function plan(rows,{budget,reserve=0,history=[],allowReferences=false,priorUsage=null,minSavings=1,strategy='greedy'}={}){
  if(!['greedy','adaptive'].includes(strategy))throw Error('Invalid budget strategy')
  if(![budget,reserve,minSavings].every(n=>Number.isSafeInteger(n)&&n>=0)||minSavings<1||reserve>budget||
     !Array.isArray(history)||history.length>128||!Array.isArray(rows)||rows.length>32)
    throw RangeError('Invalid budget or batch')
  const seen=new Set(),required=[],optional=[]
  let size=0
  for(const s of history){
    if(typeof s!=='string'||(size+=bytes(s))>131072)throw RangeError('Invalid history')
  }
  for(const r of rows){
    if(!r||typeof r.id!=='string'||!r.id||seen.has(r.id)||typeof r.text!=='string'||
       (size+=bytes(r.id)+bytes(r.text))>131072||typeof (r.required??true)!=='boolean'||
       !Number.isSafeInteger(r.priority??0)||(r.priority??0)<0)throw Error('Invalid evidence')
    seen.add(r.id)
    ;(r.required===false?optional:required).push(r)
  }
  // Each history element is a separate, already serialized message.
  // Prior usage belongs to a cumulative session cap, not the context window.
  // history contains only NEW messages to send now, including replayed context.
  let prior=0
  if(priorUsage!==null){
    const {input,output,complete}=priorUsage
    if(complete!==true||![input,output,input+output].every(n=>Number.isSafeInteger(n)&&n>=0))
      throw Error('Incomplete prior usage')
    prior=input+output
  }
  const spent=history.reduce((n,s)=>n+tokenCount(s),0)
  if(prior>budget-reserve-spent)throw RangeError('Session budget exhausted')
  function encode(selected){
    const pairs=rows.filter(r=>selected.has(r.id)).map(r=>[r.id,r.text])
    const deferred=rows.filter(r=>!selected.has(r.id)).map(r=>r.id)
    const plain=JSON.stringify({rows:pairs,deferred})
    let wire=plain,tokens=tokenCount(plain)
    if(allowReferences===true){
      const counts=new Map(),index=new Map(),texts=[]
      for(const [,t] of pairs)counts.set(t,(counts.get(t)||0)+1)
      for(const [t,n] of counts)if(n>1){index.set(t,texts.length);texts.push(t)}
      if(texts.length){
        const packed=JSON.stringify({guide,texts,rows:pairs.map(([id,t])=>[id,index.get(t)??t]),deferred})
        const cost=tokenCount(packed)
        if(tokens-cost>=minSavings){wire=packed;tokens=cost}
      }
    }
    return {wire,tokens,spent,reserve,prior,total:prior+spent+reserve+tokens}
  }
  const all=encode(seen)
  if(all.total<=budget)return all
  if(!optional.length)throw RangeError('Required evidence exceeds budget')
  // Bounded exhaustive admission for small batches. Score is the sum of
  // optional priorities plus one per retained item. Required rows are fixed.
  // Measure each serialized envelope, including deferred IDs and references.
  if(strategy==='adaptive'&&optional.length<=8&&size<=8192){
    let best=null,bestScore=-1n
    const requiredIds=required.map(r=>r.id)
    for(let mask=0;mask<2**optional.length;mask++){
      const selected=new Set(requiredIds);let score=0n
      optional.forEach((r,i)=>{if(mask&(1<<i)){selected.add(r.id);score+=BigInt(r.priority??0)+1n}})
      if(score<bestScore)continue
      const candidate=encode(selected)
      if(candidate.total<=budget&&(score>bestScore||!best||candidate.total<best.total)){
        best=candidate;bestScore=score
      }
    }
    if(!best)throw RangeError('Required evidence exceeds budget')
    return best
  }

  const selected=new Set(required.map(r=>r.id))
  let best=encode(selected)
  if(best.total>budget)throw RangeError('Required evidence exceeds budget')
  // Greedy by caller priority. Recount the whole envelope after each change.
  for(const r of optional.sort((a,b)=>(b.priority??0)-(a.priority??0))){
    selected.add(r.id)
    if(selected.size===seen.size)break // full set already measured and rejected
    const candidate=encode(selected)
    if(candidate.total<=budget)best=candidate
    else selected.delete(r.id)
  }
  return best
}
module.exports={plan}
