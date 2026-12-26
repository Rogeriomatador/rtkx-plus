'use strict'
// Optional, session-local speculation. No new reads, no source text, no permission
// decisions. A hit is usable ONLY after the ordinary reader verifies fresh bytes.
function createPredictiveIndex({mode='adaptive',now=()=>Date.now(),ttlMs=30000,maxBytes=512*1024,maxStates=32}={}){
  if(!['adaptive','reactive'].includes(mode)||!Number.isSafeInteger(ttlMs)||ttlMs<1||ttlMs>300000||
    !Number.isSafeInteger(maxBytes)||maxBytes<4||maxBytes>512*1024||!Number.isSafeInteger(maxStates)||maxStates<1||maxStates>32)throw Error('Invalid predictive index options')
  const transitions=new Map();let root,previous,pending,lastAt
  const totals={requests:0,prepared:0,predictions:0,correct:0,wrong:0,expired:0,indexHits:0,indexMisses:0,stale:0,built:0,aborted:0}
  function reset(){transitions.clear();previous=undefined;pending=undefined;lastAt=undefined}
  function begin(scope,groups){
    const time=now();if(scope!==root){reset();root=scope}
    if(lastAt!==undefined&&(time<lastAt||time-lastAt>=ttlMs)){if(pending)totals.expired++;reset()}
    // Indexes depend on the file, not the selected ranges or order. Learn the
    // smallest useful feature: the set of files, rather than entire queries.
    const files=groups.map(([file])=>file).sort(),key=JSON.stringify(files);let ready=pending;pending=undefined
    const eligible=ready?.entries
    const learned=transitions.get(key)
    // Two consecutive successful observed transitions. This is not a calibrated probability.
    const target=mode==='reactive'?{key,files}:learned?.streak>=2?learned:undefined
    const wanted=new Set(target?.files||[]),entries=new Map();let bytes=0,closed=false
    totals.requests++;lastAt=time
    if(ready&&mode==='adaptive'){if(ready.key===key)totals.correct++;else totals.wrong++}
    function save(file,src,index){
      if(!wanted.has(file)||entries.has(file)||bytes+index.byteLength>maxBytes)return
      entries.set(file,{digest:src.digest,index});bytes+=index.byteLength
    }
    return {
      lookup(file,src){
        const item=eligible?.get(file)
        if(!item){totals.indexMisses++;return undefined}
        if(item.digest!==src.digest){totals.stale++;totals.indexMisses++;return undefined}
        totals.indexHits++;save(file,src,item.index);return item.index
      },
      observe(file,src,rows){
        if(!wanted.has(file)||entries.has(file)||(rows.length+1)*4+bytes>maxBytes)return
        // UTF-16 code-unit offsets match JS string.slice, including BOM/CRLF/astral Unicode.
        const index=new Uint32Array(rows.length+1)
        for(let i=0;i<rows.length;i++)index[i+1]=index[i]+rows[i].length
        if(index.at(-1)!==src.text.length)throw Error('Invalid prepared offsets')
        totals.built++;save(file,src,index)
      },
      commit(){
        if(closed)return;closed=true
        if(mode==='adaptive'&&previous!==undefined){
          const old=transitions.get(previous);transitions.delete(previous)
          transitions.set(previous,{key,files,streak:old?.key===key?Math.min(2,old.streak+1):1})
          while(transitions.size>maxStates)transitions.delete(transitions.keys().next().value)
        }
        previous=key;lastAt=now()
        if(target&&entries.size){pending={key:target.key,entries,bytes};totals.prepared++;if(mode==='adaptive')totals.predictions++}
      },
      abort(){if(closed)return;closed=true;totals.aborted++;reset()}
    }
  }
  return {begin,clear:reset,stats:()=>({...totals,states:transitions.size,pendingBytes:pending?.bytes||0})}
}
module.exports={createPredictiveIndex}
