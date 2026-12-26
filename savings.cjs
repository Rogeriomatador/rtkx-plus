'use strict'
// Savings report from a local usage profile. Aggregate counters only: never paths, queries or text.
const path=require('node:path')
const {snapshot}=require('./dashboard.cjs')
const pct=(n,d)=>d>0?Math.round(1000*n/d)/10:null
function summarize(data,days){
  const now=Date.now(),day=i=>new Date(now-i*86400000).toISOString().slice(0,10)
  const start=days&&day(days-1),end=day(0)
  const rows=days?data.rows.filter(r=>r.day>=start&&r.day<=end):data.rows
  const sum=k=>rows.reduce((s,r)=>s+r[k],0)
  const t=days?{calls:sum('calls'),requestTokens:sum('req'),replyTokens:sum('reply'),sourceTokens:sum('source')}:data.totals
  const calls=t.calls||0,requests=t.requestTokens||0,replies=t.replyTokens||0,sources=t.sourceTokens||0
  const used=requests+replies,datedCalls=sum('calls')
  const ops=new Map()
  for(const r of rows){
    const a=ops.get(r.op)||{op:r.op,calls:0,tokens:0,sources:0}
    a.calls+=r.calls;a.tokens+=r.req+r.reply;a.sources+=r.source
    ops.set(r.op,a)
  }
  const opsUsed=[...ops.values()].reduce((s,a)=>s+a.tokens,0)
  const top=[...ops.values()].sort((a,b)=>b.tokens-a.tokens).map(a=>({...a,share:pct(a.tokens,opsUsed),perCall:a.calls?Math.round(a.tokens/a.calls):0}))
  // Older profiles keep totals without dated rows; shares then cover only the dated part.
  return {profile:data.profile,days:days||null,encoding:'o200k_base',calls,datedCalls,requests,replies,used,sources,
    saved:sources-used,savedPercent:pct(sources-used,sources),operations:top,operationsCover:opsUsed}
}
function render(s,limit=5){
  const period=s.days?'last '+s.days+' days UTC':'all history'
  const head='rtkx savings '+s.profile+' | '+period+' | '+s.encoding
  if(!s.sources&&!s.used&&!s.datedCalls)return head+'\n'+(s.days?'no dated measurements in this period':'no metered calls yet')+'. Start the MCP with --memory '+s.profile+' --meter o200k_base\n'
  const coverage=s.calls!==s.datedCalls?' ('+s.datedCalls+' dated and metered; other calls may be unmetered)':''
  const lines=[head,
    !s.sources?'no source baseline for comparison':s.saved>=0?'saved '+s.saved+' tokens ('+s.savedPercent+'% of sources)':'extra '+(-s.saved)+' tokens over reading the sources',
    'used '+s.used+' = requests '+s.requests+' + replies '+s.replies+' | sources '+s.sources+' | calls '+s.calls+coverage]
  if(s.budget){
    const {limit,remaining,over}=s.budget
    lines.push('budget '+limit+' tokens | '+(over?'over by '+over:remaining+' remaining')+' | advisory only')
  }
  if(s.operations.length)lines.push((s.operationsCover<s.used?'top (dated '+s.operationsCover+' of '+s.used+'): ':'top: ')+s.operations.slice(0,limit).map(o=>o.op+' '+o.tokens+' ('+(o.share===null?'n/a':o.share+'%')+', '+o.calls+' calls, '+o.perCall+'/call)').join('; '))
  if(s.nativeReads)lines.push('large native reads outside rtkx: '+s.nativeReads.reads+', about '+s.nativeReads.tokens+' tokens (all profiles)')
  lines.push('local estimate: sources count every capture, rereads included; not a bill')
  return lines.join('\n')+'\n'
}
function command(args,root=path.join(require('node:os').homedir(),'.rtkx')){
  const json=args.includes('--json'),rest=args.filter(a=>a!=='--json')
  const index=rest.indexOf('--budget')
  let limit
  if(index>=0){
    const value=rest.splice(index,2)[1]
    limit=Number(value)
    if(!/^[1-9]\d*$/.test(value)||!Number.isSafeInteger(limit)||rest.includes('--budget'))
      throw Error('--budget requires one positive integer token limit')
  }
  if(rest.length>2||rest.some(a=>a.startsWith('--')))throw Error('Use savings [PROFILE] [DAYS] [--budget N] [--json]')
  const [profile='local',daysText]=rest
  const days=daysText===undefined?0:Number(daysText)
  if(!Number.isSafeInteger(days)||days<1&&daysText!==undefined||days>3660)throw Error('DAYS: 1..3660')
  const s=summarize(snapshot(profile,root),days)
  if(limit){
    const measured=Boolean(s.datedCalls||s.used||s.sources)
    s.budget={limit,measured,remaining:measured?Math.max(0,limit-s.used):null,
      over:measured?Math.max(0,s.used-limit):null}
  }
  // Counted by the optional Claude Code reminder. What RTKX did not see belongs beside what it saved.
  const outside=require('./hook.cjs').totals({home:path.dirname(root),days})
  if(outside.reads)s.nativeReads=outside
  return json?JSON.stringify(s)+'\n':render(s)
}
module.exports={summarize,render,command}
