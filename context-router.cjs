'use strict'
// Explicit context requirements route to existing readers, without speculative
// source expansion. A receipt asserts retention; it grants no access. No
// source text, queries or receipts are persisted by this router.
const {createHash,createHmac,randomBytes}=require('node:crypto')
const {createRangeBatch}=require('./range-batch.cjs')
const CAP=65536
const hex=(s,n)=>typeof s==='string'&&s.length===n&&/^[a-f0-9]+$/.test(s)
const digest=s=>createHash('sha256').update(s).digest('hex')
const cost=(count,text)=>{const n=count(text);if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid context cost');return n}
const guide='context-auto: use query array of path:inclusive-ranges for known lines; file plus exact top-level symbol names for selected code; query array of JS/TS paths for dependency map only (not source). Same existing result formats. For retained complete symbol/map page only, since=new requests receipt; resend since=receipt for revalidation. unchanged:true means reuse that exact page, never assume retention; if missing/corrupt retry without since. Range-batch receipts follow its own format. Review plans, effects and unresolved references; no implicit widening.'
function route(args){
  if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>!['op','view','file','query','since','prior','budgetTokens'].includes(k))||
    (args.op!==undefined&&args.op!=='capture')||(args.view!==undefined&&args.view!=='context-auto'))throw Error('Invalid context-auto options')
  const {file,query,since,prior,budgetTokens}=args
  if(since!==undefined&&since!=='new'&&!hex(since,32))throw Error('Invalid context-auto receipt')
  if(budgetTokens!==undefined&&(!Number.isInteger(budgetTokens)||budgetTokens<64||budgetTokens>32768))throw Error('Context budgetTokens: 64..32768')
  if(file!==undefined){
    if(typeof file!=='string'||!file||file.length>512)throw Error('Expected file and exact symbol names')
    const names=typeof query==='string'?[query]:query
    if(!Array.isArray(names)||!names.length||names.length>8||!names.every(n=>typeof n==='string'&&n.length<=120&&/^[$_\p{ID_Start}][$_\u200c\u200d\p{ID_Continue}]*$/u.test(n))||new Set(names).size!==names.length)throw Error('Expected 1..8 unique exact identifiers')
    return {view:'symbol-context',file,query:names,budgetTokens,prior}
  }
  if(prior!==undefined)throw Error('prior is only for symbol source verification')
  if(!Array.isArray(query)||!query.length||query.length>8||!query.every(s=>typeof s==='string'&&s.length>0&&s.length<=1025))throw Error('Expected 1..8 paths or exact path:ranges')
  const ranges=query.every(s=>s.includes(':'))
  if(!ranges&&query.some(s=>s.includes(':')))throw Error('Do not mix dependency entries and ranges')
  return ranges?{view:'range-batch',query,since,budgetTokens}:{view:'dependency-plan',query,budgetTokens}
}
function createContextRouter({count=s=>require('./token-counter.cjs').tokenCount(s),batch=createRangeBatch({count}),parserEnabled=false,ts,key=randomBytes(32)}={}){
  const stats={range:0,symbol:0,dependency:0,reused:0,full:0,misses:0}
  const fits=(s,b)=>Buffer.byteLength(s)<=CAP&&(b===undefined||cost(count,s)<=b)
  function render(ws,args,requestCost=()=>0,options={}){
    const selected=route(args)
    if(selected.view==='range-batch'){
      const text=batch.render(ws,selected,requestCost,options);stats.range++;return text
    }
    if(!parserEnabled)throw Error('Context symbol/dependency routing requires operator-configured parser')
    const symbol=selected.view==='symbol-context',engine=require(symbol?'./symbol-context.cjs':'./dependency-context.cjs')
    const ordinary=engine.render(ws,selected,{...options,ts,count})
    const {since,budgetTokens}=args
    let result=ordinary,kind='full',miss=false
    if(since!==undefined){
      // Hash the entire delivered page (including warnings, ranges, source
      // hashes, and plans), not just file timestamps or selected code.
      const revision=digest(ordinary)
      const receipt=createHmac('sha256',key).update(JSON.stringify(['context-auto-v1',ws.root,selected,revision])).digest('hex').slice(0,32)
      const marker=JSON.stringify({unchanged:true,receipt,revision})
      const overhead=requestCost(receipt)
      if(!Number.isSafeInteger(overhead)||overhead<0)throw Error('Invalid request overhead')
      const worthwhile=fits(marker,budgetTokens)&&cost(count,marker)+overhead<cost(count,ordinary)
      if(since===receipt){
        if(worthwhile){result=marker;kind='reused'}
      }else if(since!=='new')miss=true
      if(kind==='full'&&worthwhile){
        const withReceipt=JSON.stringify({...JSON.parse(ordinary),receipt,revision})
        if(fits(withReceipt,budgetTokens))result=withReceipt
      }
    }
    stats[symbol?'symbol':'dependency']++;stats[kind]++;if(miss)stats.misses++
    return result
  }
  return {render,stats:()=>({...stats}),route}
}
// For machine clients. An unchanged marker never stands for source text on its
// own. Check the complete retained page hash, not just its opaque receipt.
function restoreContextPage(page,previous){
  const invalid=()=>{throw Error('Invalid or missing retained context page; retry without since')}
  const check=p=>{
    if(!p||typeof p!=='object'||Array.isArray(p)||p.unchanged!==undefined||!hex(p.receipt,32)||!hex(p.revision,64))invalid()
    const {receipt,revision,...body}=p
    if(digest(JSON.stringify(body))!==revision)invalid()
    return p
  }
  if(page?.unchanged===true){
    if(Object.keys(page).length!==3||!hex(page.receipt,32)||!hex(page.revision,64))invalid()
    const p=check(previous)
    if(p.receipt!==page.receipt||p.revision!==page.revision)invalid()
    return p
  }
  if(!page||typeof page!=='object'||Array.isArray(page)||page.unchanged!==undefined)invalid()
  if(page.receipt!==undefined||page.revision!==undefined)return check(page)
  // Ordinary symbol/dependency response when no receipt was requested or fit.
  if(!['plan','exact'].includes(page.mode))invalid()
  return page
}
module.exports={createContextRouter,restoreContextPage,route,guide}
