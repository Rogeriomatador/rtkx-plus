'use strict'
// Savings report from a local usage profile. Aggregate counters only: never paths, queries or text.
const path=require('node:path')
const {snapshot}=require('./dashboard.cjs')
const pct=(n,d)=>d>0?Math.round(1000*n/d)/10:null
function summarize(data,days){
  const day=i=>new Date(Date.now()-i*86400000).toISOString().slice(0,10)
  const rows=days?data.rows.filter(r=>r.day>=day(days-1)):data.rows
  const sum=k=>rows.reduce((s,r)=>s+r[k],0)
  const t=days?{calls:sum('calls'),requestTokens:sum('req'),replyTokens:sum('reply'),sourceTokens:sum('source')}:data.totals
  const calls=t.calls||0,requests=t.requestTokens||0,replies=t.replyTokens||0,sources=t.sourceTokens||0
  const used=requests+replies
  const ops=new Map()
  for(const r of rows){
    const a=ops.get(r.op)||{op:r.op,calls:0,tokens:0,sources:0}
    a.calls+=r.calls;a.tokens+=r.req+r.reply;a.sources+=r.source
    ops.set(r.op,a)
  }
  const opsUsed=[...ops.values()].reduce((s,a)=>s+a.tokens,0)
  const top=[...ops.values()].sort((a,b)=>b.tokens-a.tokens).map(a=>({...a,share:pct(a.tokens,opsUsed),perCall:a.calls?Math.round(a.tokens/a.calls):0}))
  // Older profiles keep totals without dated rows; shares then cover only the dated part.
  return {profile:data.profile,days:days||null,encoding:'o200k_base',calls,requests,replies,used,sources,
    saved:sources-used,savedPercent:pct(sources-used,sources),operations:top,operationsCover:opsUsed}
}
function render(s,limit=5){
  const period=s.days?'last '+s.days+' days UTC':'all history'
  const head='rtkx savings '+s.profile+' | '+period+' | '+s.encoding
  if(!s.sources&&!s.used)return head+'\nno metered calls yet. Start the MCP with --memory '+s.profile+' --meter o200k_base\n'
  const lines=[head,
    s.saved>=0?'saved '+s.saved+' tokens ('+s.savedPercent+'% of sources)':'extra '+(-s.saved)+' tokens over reading the sources',
    'used '+s.used+' = requests '+s.requests+' + replies '+s.replies+' | sources '+s.sources+' | calls '+s.calls]
  if(s.operations.length)lines.push((s.operationsCover<s.used?'top (dated '+s.operationsCover+' of '+s.used+'): ':'top: ')+s.operations.slice(0,limit).map(o=>o.op+' '+o.tokens+' ('+o.share+'%, '+o.calls+' calls, '+o.perCall+'/call)').join('; '))
  lines.push('local estimate: sources count every capture, rereads included; not a bill')
  return lines.join('\n')+'\n'
}
function command(args,root=path.join(require('node:os').homedir(),'.rtkx')){
  const json=args.includes('--json'),rest=args.filter(a=>a!=='--json')
  if(rest.length>2)throw Error('Use savings [PROFILE] [DAYS] [--json]')
  const [profile='local',daysText]=rest
  const days=daysText===undefined?0:Number(daysText)
  if(!Number.isSafeInteger(days)||days<1&&daysText!==undefined||days>3660)throw Error('DAYS: 1..3660')
  const s=summarize(snapshot(profile,root),days)
  return json?JSON.stringify(s)+'\n':render(s)
}
module.exports={summarize,render,command}
