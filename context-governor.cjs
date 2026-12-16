'use strict'
// A reply-only budget. Compare actual token counts in one encoding, never bytes vs tokens.
// Only the returned prefix may be incomplete; its source order and every retained hit are preserved.
let encoding
function tokenCount(text){
  encoding??=require('js-tiktoken').getEncoding('o200k_base')
  return encoding.encode(text,[],[]).length
}
function unpackSearch(page){
  if(Array.isArray(page.hits))return page.hits
  if(page.format!=='by_file'||!Array.isArray(page.groups))throw Error('Unknown search encoding')
  return page.groups.flatMap(([file,rows])=>rows.map(([line,preview])=>({file,line,preview})))
}
function groupHits(hits){
  const groups=[]
  for(const hit of hits){
    if(groups.at(-1)?.[0]!==hit.file)groups.push([hit.file,[]])
    groups.at(-1)[1].push([hit.line,hit.preview])
  }
  return groups
}
// o200k_base starts a new numeric piece after ":" or "[". The text between
// two such cuts within the payload is identical in every longer prefix,
// regardless of changes to metadata or closing brackets. Its token count
// is a lower bound, unlike the count of a whole, potentially shorter page.
function payloadFloor(rows){
  const json=JSON.stringify(rows)
  const cuts=/[:\[](?=[0-9])/g
  let first,last
  while(cuts.exec(json)){
    first??=cuts.lastIndex
    last=cuts.lastIndex
  }
  return first===last?0:tokenCount(json.slice(first,last))
}
function prefixCap(hits,budget){
  let low=0,high=hits.length+1
  // Probe short prefixes first: a tiny budget should not tokenize a whole project page.
  let mid=4
  while(high-low>1){
    const rows=hits.slice(0,mid)
    if(payloadFloor(groupHits(rows))>budget&&payloadFloor(rows)>budget)high=mid
    else low=mid
    mid=Math.min(mid*2,Math.floor((low+high)/2))
  }
  return low
}
function validateBudget(budget){
  if(!Number.isInteger(budget)||budget<64||budget>32768)throw Error('budgetTokens: 64..32768')
}
function fitSearch(result,budget,count=tokenCount){
  validateBudget(budget)
  const {hits,...scan}=result
  if(!Array.isArray(hits)||hits.length>100)throw Error('Invalid search results')
  const {isDeepStrictEqual}=require('node:util')
  // Preview length only chooses the order of work, never eligibility. Try
  // the full page first for roomy budgets. Other counters use exhaustive search.
  const canPrune=count===tokenCount&&hits.length>=8
  const tight=canPrune&&hits.reduce((sum,h)=>sum+h.preview.length,0)>6*budget
  let n=tight?prefixCap(hits,budget):hits.length
  for(;n>=0;n--){
    const prefix=hits.slice(0,n)
    const omitted=hits.length-n
    const meta={...scan,complete:scan.complete&&!omitted,omittedByBudget:omitted}
    if(omitted){
      meta.reason=scan.reason?scan.reason+'; reply token budget':'reply token budget'
      if(Number.isInteger(scan.offset)){
        delete meta.nextOffset
        if(n>0&&scan.offset+n<=1000000)meta.nextOffset=scan.offset+n
        else meta.reason+='; increase budget or narrow query'
      }
    }
    const groups=groupHits(prefix)
    const candidates=[{...meta,hits:prefix},{...meta,format:'by_file',groups}]
    let best,baselineTokens
    for(const page of candidates){
      const text=JSON.stringify(page)
      if(!isDeepStrictEqual(unpackSearch(JSON.parse(text)),prefix))continue
      const tokens=count(text)
      if(!Number.isSafeInteger(tokens)||tokens<0)throw Error('Invalid token count')
      if(!page.format)baselineTokens=tokens
      if(tokens<=budget&&(!best||tokens<best.tokens))
        best={text,tokens,format:page.format??'hits',omitted}
    }
    if(best)return {...best,baselineTokens,savedFormatTokens:baselineTokens-best.tokens}
    // Avoid extra probes for near misses that need only one or two fewer hits.
    if(canPrune&&!tight&&omitted===2)n=Math.min(n,prefixCap(hits,budget)+1)
  }
  throw Error('Budget too small for scan metadata; increase budgetTokens')
}
module.exports={fitSearch,unpackSearch,tokenCount,validateBudget}
