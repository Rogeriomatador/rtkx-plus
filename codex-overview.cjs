'use strict'
// Economy profile for broad automatic overviews; exact lookups and diagnostics are untouched.
const {tokenCount}=require('./token-counter.cjs'),{validateBudget}=require('./context-governor.cjs')
const {auto}=require('./auto.cjs'),{makePage}=require('./codex-recall-page.cjs')
const code=/\.(?:lua|luau|js|jsx|cjs|mjs|ts|tsx|py|gd|cs|cpp|c|h|rs|go|java|json|jsonl|ndjson)$|script_read$/i
async function overview(ctx,d,a,budget,memory){
 if(budget===undefined||a.query!==undefined||a.limit!==undefined||a.prior!==undefined||a.since!==undefined||a.fields!==undefined||a.take!==undefined||a.audit!==undefined||d.bytes<=6144||/\.log\b/i.test(d.label)||d.type==='lines'&&!code.test(d.label))return null
 validateBudget(budget)
 // Source remains in its snapshot. For broad initial inspections, request a small
 // page from the existing structured view rather than build a huge result and truncate it.
 let limit=Math.max(1,Math.min(80,Math.floor(budget/16))),text
 const table=d.type!=='lines'||/\.(?:json|jsonl|ndjson)$/i.test(d.label)
 for(;;){
  text=await auto(d,{...a,limit,...(table?{budgetTokens:budget}:{})},memory,tokenCount)
  if(text.length<=65536&&tokenCount(text)<=budget)return text
  if(d.type==='lines'&&text.startsWith(d.id+' raw\n')){if(!a.offset)return makePage(ctx,d,{start:1,end:d.rows.length,budgetTokens:budget});break}
  if(limit<=1)break
  limit=Math.max(1,Math.floor(limit/2))
 }
 if(d.type==='lines'&&!a.offset&&text.startsWith(d.id+' raw\n'))return makePage(ctx,d,{start:1,end:d.rows.length,budgetTokens:budget})
 throw Error('Automatic overview exceeds budget; snapshot '+d.id+' retained. Request explicit fields, a symbol, a smaller limit or recall page.')
}
module.exports={overview}
