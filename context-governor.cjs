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
function fitSearch(result,budget,count=tokenCount){
  if(!Number.isInteger(budget)||budget<64||budget>32768)throw Error('budgetTokens: 64..32768')
  const {hits,...scan}=result
  if(!Array.isArray(hits)||hits.length>100)throw Error('Invalid search results')
  const {isDeepStrictEqual}=require('node:util')
  // At most 101 prefixes, each containing at most 100 hits.
  // Search order is deterministic; no assumption that token counts are monotonic.
  for(let n=hits.length;n>=0;n--){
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
    const groups=[]
    for(const hit of prefix){
      if(groups.at(-1)?.[0]!==hit.file)groups.push([hit.file,[]])
      groups.at(-1)[1].push([hit.line,hit.preview])
    }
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
  }
  throw Error('Budget too small for scan metadata; increase budgetTokens')
}
module.exports={fitSearch,unpackSearch,tokenCount}
