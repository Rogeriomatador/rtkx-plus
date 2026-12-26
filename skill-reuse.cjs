'use strict'
// Receipts are session-scoped, signed, and bind the *delivered page*, not mtime.
// The source is rescanned every time. A receipt is a client assertion of retention,
// not evidence that an AI still has the prior text in its active context.
const {createHmac,randomBytes}=require('node:crypto')
const {findSkills}=require('./skill-index.cjs')
function createSkillReuse({count=text=>require('./token-counter.cjs').tokenCount(text),key=randomBytes(32)}={}){
  const stats={checks:0,reused:0,full:0,misses:0,savedPayloadUnits:0}
  function query(ws,{query='',limit=5,offset=0,budgetTokens,since}={},requestCost=()=>0){
    if(since!==undefined&&(typeof since!=='string'||!/^[a-f0-9]{32}$/.test(since)))throw Error('Invalid skill receipt')
    if(budgetTokens!==undefined&&(!Number.isInteger(budgetTokens)||budgetTokens<64||budgetTokens>16384))throw Error('Skill budgetTokens: 64..16384')
    const page=findSkills(ws,{query,limit,offset})
    let text,receipt
    const render=()=>{
      const body=JSON.stringify(page)
      receipt=createHmac('sha256',key).update(JSON.stringify(['skills-v1',ws.root,query,limit,offset,budgetTokens,body])).digest('hex').slice(0,32)
      return JSON.stringify({...page,receipt})
    }
    text=render()
    // Recompute offsets when removing results. Never drop the only matching row.
    while(budgetTokens!==undefined&&count(text)>budgetTokens){
      if(page.hits.length<=1)throw Error('Skill page exceeds budgetTokens. Increase the budget.')
      page.hits.pop();page.nextOffset=offset+page.hits.length;text=render()
    }
    if(since!==undefined){
      stats.checks++
      if(since===receipt){
        const marker=JSON.stringify({receipt,unchanged:true})
        // Only return a marker if it is cheaper than an ordinary full-page
        // request + reply, including the request overhead reported by the caller.
        const ordinary={...page},fullOrdinary=JSON.stringify(ordinary)
        const savings=count(fullOrdinary)-count(marker)-requestCost()
        if(savings>0&&(budgetTokens===undefined||count(marker)<=budgetTokens)){
          stats.reused++;stats.savedPayloadUnits+=savings;return marker
        }
      }else stats.misses++
    }
    stats.full++
    return text
  }
  return {query,stats:()=>({...stats})}
}
module.exports={createSkillReuse}
