'use strict'
// Receipts exist only in this MCP process, for the live document instance.
// A response withheld by the context firewall must never create a receipt.
const {tokenCount}=require('./token-counter.cjs')
const {validateBudget}=require('./context-governor.cjs')
const {makePage}=require('./codex-recall-page.cjs')
const sent=new WeakMap(),pending=new WeakMap()

function stage(reply,d,start,end){
 if(d.type==='lines')pending.set(reply,{d,start,end})
 return reply
}
function delivered(reply){
 const range=pending.get(reply)
 if(!range)return
 pending.delete(reply)
 const {d,start,end}=range,key=start+'-'+end
 const ranges=sent.get(d)??new Set()
 ranges.delete(key)
 if(ranges.size>=32)ranges.delete(ranges.values().next().value)
 ranges.add(key)
 sent.set(d,ranges)
}

function extend(ctx,d,{start=1,end=start,prior,budgetTokens=1200}){
 if(prior==='auto')return autoPage(ctx,d,{start,end,budgetTokens})
 validateBudget(budgetTokens)
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>d.rows.length)
  throw Error('Invalid inclusive range')
 if(d.type!=='lines'||typeof prior!=='string'||!sent.get(d)?.has(prior))
  throw Error('Unknown or expired prior for this snapshot. Retry without prior.')
 const [a,b]=prior.split('-').map(Number)
 const lo=Math.max(start,a),hi=Math.min(end,b)
 if(lo>hi)throw Error('No overlap. Retry without prior.')
 // Bound new rows and memory just like a page. Always provide an exact continuation.
 const render=stop=>{
  const ranges=[]
  if(start<lo)ranges.push([start,lo-1,ctx.show(d.id,start,lo-1)])
  if(stop>hi)ranges.push([hi+1,stop,ctx.show(d.id,hi+1,stop)])
  return JSON.stringify({id:d.id,start,end:stop,requestedEnd:end,complete:stop===end,
   ...stop<end?{nextStart:stop+1}:{},reused:[lo,hi],ranges})
 }
 const full=()=>makePage(ctx,d,{start,end,budgetTokens})
 if(lo-start>128)return full()
 let left=hi,right=Math.min(end,hi+128-(lo-start)),best=render(hi)
 if(tokenCount(best)>budgetTokens)return full()
 while(left<right){
  const mid=Math.ceil((left+right)/2),candidate=render(mid)
  if(tokenCount(candidate)<=budgetTokens){best=candidate;left=mid}else right=mid-1
 }
 // Prefer the ordinary page when the extra metadata costs more than the overlap.
 if(end-start<128&&ctx.show(d.id,start,end).length<=65536){
  let plain
  try{plain=full()}catch(e){if(!/Single row/.test(e.message))throw e}
  if(plain&&JSON.parse(plain).end>=left&&tokenCount(plain)<=tokenCount(best)+tokenCount(JSON.stringify({prior})))return plain
 }
 return best
}
// Only reuse rows this client has already received for this exact live snapshot.
// The caller opts in when it still has those replies in context.
function autoPage(ctx,d,{start=1,end=start,budgetTokens=1200}){
 validateBudget(budgetTokens)
 const plain=()=>makePage(ctx,d,{start,end,budgetTokens})
 if(d.type!=='lines'||!sent.has(d))return plain()
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>d.rows.length)
  throw Error('Invalid inclusive range')
 const spans=[]
 for(const [a,b] of [...sent.get(d)].map(s=>s.split('-').map(Number)).sort((x,y)=>x[0]-y[0])){
  const lo=Math.max(start,a),hi=Math.min(end,b)
  if(lo>hi)continue
  const last=spans.at(-1)
  if(last&&lo<=last[1]+1)last[1]=Math.max(last[1],hi)
  else spans.push([lo,hi])
 }
 if(!spans.length)return plain()
 // Bound work by NEW rows, even if the cached interval is very large.
 let cursor=start,remaining=128
 for(const [lo,hi] of spans){
  if(lo-cursor>remaining)break
  remaining-=lo-cursor
  cursor=hi+1
 }
 const max=Math.min(end,cursor+remaining-1)
 if(max<spans[0][0])return plain()
 function render(stop){
  let at=start
  const ranges=[],known=[]
  for(const [lo,hi] of spans){
   if(lo>stop)break
   if(at<lo)ranges.push([at,lo-1,ctx.show(d.id,at,lo-1)])
   known.push([lo,Math.min(hi,stop)])
   at=hi+1
  }
  if(at<=stop)ranges.push([at,stop,ctx.show(d.id,at,stop)])
  return JSON.stringify({id:d.id,start,end:stop,requestedEnd:end,complete:stop===end,
   ...(stop<end?{nextStart:stop+1}:{}),known,ranges})
 }
 let left=spans[0][1],right=max,best=render(left)
 if(tokenCount(best)>budgetTokens)return plain()
 while(left<right){
  const mid=Math.ceil((left+right)/2),candidate=render(mid)
  if(tokenCount(candidate)<=budgetTokens){best=candidate;left=mid}else right=mid-1
 }
 if(end-start<128&&ctx.show(d.id,start,end).length<=65536){
  try{
   const full=plain()
   if(JSON.parse(full).end>=left&&tokenCount(full)<=tokenCount(best)+6)return full
  }catch(e){if(!/Single row/.test(e.message))throw e}
 }
 return best
}
module.exports={stage,delivered,extend,autoPage}
