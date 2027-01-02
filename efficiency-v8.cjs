'use strict'
// Only ordinary, unpaged snapshot rows. Compare actual text at identical row numbers.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const hash=s=>crypto.createHash('sha256').update(s).digest('hex')
function overlap({d,a,raw,agent,call,now,home,prune}){
 if(!/^[a-f0-9]{16}$/.test(a.id)||Object.keys(a).some(k=>!['op','id','start','end'].includes(k)))return null
 const {start,end}=a
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end-start>=512||raw.length>131072||/^\s*[\[{]/.test(raw))return null
 const rows=raw.match(/[^\n]*\n|[^\n]+$/g)??[]
 if(rows.length!==end-start+1||rows.join('')!==raw)return null
 fs.mkdirSync(d,{recursive:true,mode:0o700})
 const file=path.join(d,hash('rows:'+agent+':'+a.id)+'.mark')
 let old
 try{old=JSON.parse(fs.readFileSync(file,'utf8'))}catch{}
 const salt=crypto.randomBytes(16).toString('hex')
 const fingerprints=s=>rows.map((line,i)=>hash(s+':'+(start+i)+':'+line))
 const save=()=>{
   const tmp=file+'.'+salt
   try{fs.writeFileSync(tmp,JSON.stringify({at:now,start,end,call,salt,lines:fingerprints(salt)}),{flag:'wx',mode:0o600});fs.renameSync(tmp,file)}finally{fs.rmSync(tmp,{force:true})}
   prune(d,now)
 }
 if(!old||now-old.at>600000||now<old.at||!Array.isArray(old.lines)){save();return null}
 if(old.call===call||now-old.at<750||old.start===start&&old.end===end)return null
 const lo=Math.max(start,old.start),hi=Math.min(end,old.end)
 if(lo>hi){save();return null}
 const current=fingerprints(old.salt)
 for(let n=lo;n<=hi;n++)if(current[n-start]!==old.lines[n-old.start]){save();return null}
 const missing=[]
 if(start<lo)missing.push({start,end:lo-1,text:rows.slice(0,lo-start).join('')})
 if(end>hi)missing.push({start:hi+1,end,text:rows.slice(hi-start+1).join('')})
 const output=JSON.stringify({id:a.id,requested:[start,end],alreadyDelivered:[lo,hi],missing,exactRetry:{op:'recall',id:a.id,start,end,format:'rows'}})
 if(output.length>=raw.length||require('./token-counter.cjs').tokenCount(output)>=require('./token-counter.cjs').tokenCount(raw)){save();return null}
 // Keep the last full response as the anchor. Never chain partial receipts.
 return output
}
module.exports={overlap}
