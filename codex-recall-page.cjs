'use strict'
// Exact, opt-in snapshot paging. Never truncates a row or normalizes its text.
const {tokenCount}=require('./token-counter.cjs')
const {validateBudget}=require('./context-governor.cjs')
const MAX_ROWS=128
function bounds(d,start=1,end=start){if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>d.rows.length)throw Error('Invalid inclusive range');return{start,end}}
function makePage(ctx,d,{start=1,end=start,budgetTokens=1200}={}){
 bounds(d,start,end);validateBudget(budgetTokens)
 const max=Math.min(end,start+MAX_ROWS-1)
 const render=stop=>JSON.stringify({id:d.id,start,end:stop,requestedEnd:end,...stop<end?{nextStart:stop+1}: {},complete:stop===end,...d.type==='lines'?{}:{type:d.type,warning:'Normalized records. Use format raw for original.'},text:ctx.show(d.id,start,stop)})
 let low=start,high=max,best=render(start)
 if(tokenCount(best)>budgetTokens)throw Error('Single row plus page metadata exceeds budget. Use explicit recall format rows or a larger budgetTokens.')
 while(low<high){const mid=Math.ceil((low+high)/2),text=render(mid);if(tokenCount(text)<=budgetTokens){low=mid;best=text}else high=mid-1}
 return best
}
function maybePage(ctx,d,a,budget){
 if(a.format==='page')return makePage(ctx,d,{...a,budgetTokens:a.budgetTokens??budget??1200})
 // Legacy explicit raw/header/ranges/rows remain exact. Default range only is paged
 // in the opt-in profile, and a deliberately requested single row remains intact.
 if(budget===undefined||a.format!==undefined)return null
 const {start,end}=bounds(d,a.start,a.end)
 if(start===end)return null
 if(end-start<MAX_ROWS){const s=ctx.show(d.id,start,end);if(s.length<=65536&&tokenCount(s)<=budget)return null}
 return makePage(ctx,d,{start,end,budgetTokens:budget})
}
module.exports={makePage,maybePage}
