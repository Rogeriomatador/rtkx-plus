'use strict'
// Research-only causal policy. No file reads, speculative execution, or future
// trace information. Previous verified response sizes are byte proxies, not
// provider token counts. Fixed thresholds are hypotheses, not trained weights.
function chooseV2(history,step,{hasReceipt=false,hasCatalog=false}={}){
 const scope=JSON.stringify(step.ranges)
 const paths=JSON.stringify([...new Set(step.ranges.map(r=>r[0]))])
 const lines=step.ranges.reduce((n,r)=>n+r[2]-r[1]+1,0)
 const recent=history.slice(-8)
 const previous=recent.findLast(h=>h.scope===scope)
 // Reuse only retained bases; a previously observed query is not a receipt.
 if(hasReceipt)return 'receipt'
 // Prime on large cold requests, or a repeat with a substantial verified body.
 if(lines>=24||(previous&&previous.bodyBytes>=512))return 'receipt'
 const same=recent.filter(h=>h.paths===paths)
 const longPaths=step.ranges.every(r=>r[0].length>=45)
 if(longPaths&&!previous&&(hasCatalog||new Set(same.map(h=>h.scope)).size>=3))return 'virtual'
 return 'direct'
}
const guide='Choose direct, receipt or virtual from current ranges, retained pages/catalog and previous verified sizes; prime large reads; recover explicitly after errors.'
module.exports={chooseV2,guide}
