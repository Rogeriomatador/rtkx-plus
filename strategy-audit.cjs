'use strict'
// Shadow policy only: explicit paired outcomes, never raw prompts, paths or agent text.
// A pass means an external verifier checked ALL required facts/constraints.
const fields=['instructions','definitions','input','requests','responses','output']
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(x)
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k))
const cost=x=>fields.reduce((n,k)=>n+x[k],0)
// One-sided sign test on non-ties; stable log recurrence for a bounded sample.
function signP(wins,losses){
  const n=wins+losses
  if(!n||wins<=losses)return 1
  // By symmetry, P(X >= wins) = P(X <= losses), X~Binomial(n, 1/2).
  let logTerm=-n*Math.log(2),logSum=logTerm
  for(let k=1;k<=losses;k++){
    logTerm+=Math.log(n-k+1)-Math.log(k)
    const m=Math.max(logSum,logTerm);logSum=m+Math.log(Math.exp(logSum-m)+Math.exp(logTerm-m))
  }
  return Math.exp(logSum)
}
function auditStrategies(input,baseline='baseline'){
  if(!exact(input,['encoding','observations'])||input.encoding!=='o200k_base')throw Error('Expected explicitly declared o200k_base observations')
  const rows=input.observations
  if(!id(baseline)||!Array.isArray(rows)||!rows.length||rows.length>10000)throw Error('Expected 1..10000 verified observations')
  const groups=new Map()
  for(const r of rows){
    if(!exact(r,['task','category','phase','strategy','verified','pass','tokens'])||![r.task,r.category,r.strategy].every(id)||
      !['cold','warm'].includes(r.phase)||r.verified!==true||typeof r.pass!=='boolean'||!exact(r.tokens,fields)||
      !fields.every(k=>Number.isSafeInteger(r.tokens[k])&&r.tokens[k]>=0&&r.tokens[k]<=100000000))throw Error('Invalid or unverified observation')
    const key=r.category+'/'+r.phase
    if(!groups.has(key))groups.set(key,new Map())
    const tasks=groups.get(key)
    if(!tasks.has(r.task))tasks.set(r.task,new Map())
    const strategies=tasks.get(r.task)
    if(strategies.has(r.strategy))throw Error('Duplicate task/strategy observation')
    strategies.set(r.strategy,r)
  }
  const comparisons=[]
  for(const [key,tasks] of groups){
    const [category,phase]=key.split('/'),names=new Set([...tasks.values()].flatMap(m=>[...m.keys()]))
    for(const candidate of [...names].filter(n=>n!==baseline).sort()){
      let paired=0,unpaired=0,qualityRegressions=0,baselineFailures=0,candidateFailures=0,wins=0,losses=0,ties=0,before=0,after=0
      for(const obs of tasks.values()){
        const a=obs.get(baseline),b=obs.get(candidate)
        if(!a||!b){unpaired++;continue}
        paired++;before+=cost(a.tokens);after+=cost(b.tokens)
        if(!a.pass)baselineFailures++
        if(!b.pass)candidateFailures++
        if(a.pass&&!b.pass)qualityRegressions++
        if(a.pass&&b.pass){if(cost(b.tokens)<cost(a.tokens))wins++;else if(cost(b.tokens)>cost(a.tokens))losses++;else ties++}
      }
      const p=signP(wins,losses),reason=[]
      if(paired<30)reason.push('insufficient pairs')
      if(unpaired)reason.push('incomplete pairs')
      if(baselineFailures||candidateFailures)reason.push('quality failures')
      if(after>=before)reason.push('no total token gain')
      if(p>0.05)reason.push('insufficient directional evidence')
      comparisons.push({category,phase,baseline,candidate,paired,unpaired,qualityRegressions,baselineFailures,candidateFailures,wins,losses,ties,before,after,signP:p,
        decision:reason.length?'retain-baseline':'candidate-for-independent-validation',reason})
    }
  }
  // Multiple comparisons are exploratory; the recommendation is never applied automatically.
  return {mode:'shadow',encoding:'o200k_base',comparisons,warning:'Exploratory paired evidence only; no automatic policy update. Independent validation required.'}
}
module.exports={auditStrategies,signP}

// Confirm only preselected discovery candidates on a disjoint holdout. This is a
// release gate, not a learning agent. IDs alone cannot prove semantic independence.
function validateStrategies(input,baseline='baseline'){
  if(!exact(input,['encoding','discovery','holdout'])||input.encoding!=='o200k_base')throw Error('Expected separate o200k_base discovery and holdout observations')
  const discovery=auditStrategies({encoding:input.encoding,observations:input.discovery},baseline)
  const holdout=auditStrategies({encoding:input.encoding,observations:input.holdout},baseline)
  const tasks=new Set(input.discovery.map(r=>r.task))
  if(input.holdout.some(r=>tasks.has(r.task)))throw Error('Discovery/holdout task IDs overlap')
  const selected=discovery.comparisons.filter(x=>x.decision==='candidate-for-independent-validation')
  const key=x=>[x.category,x.phase,x.candidate].join('/')
  const byKey=new Map(holdout.comparisons.map(x=>[key(x),x]))
  const threshold=0.05/Math.max(1,selected.length) // preselected family, including missing candidates
  const comparisons=selected.map(d=>{
    const h=byKey.get(key(d)),reasons=h?[...h.reason]:['holdout comparison missing']
    if(h&&h.signP>threshold)reasons.push('multiplicity-adjusted threshold not met')
    // Make the biggest pairwise cost regressions visible. This does not convert
    // exploratory estimates into expected future savings or permit automatic use.
    let worstExtra=0,p95Extra=null
    if(h){
      const rows=input.holdout.filter(r=>r.category===d.category&&r.phase===d.phase)
      const byTask=new Map()
      for(const r of rows){if(!byTask.has(r.task))byTask.set(r.task,new Map());byTask.get(r.task).set(r.strategy,r)}
      const extra=[...byTask.values()].filter(m=>m.has(baseline)&&m.has(d.candidate)).map(m=>cost(m.get(d.candidate).tokens)-cost(m.get(baseline).tokens)).sort((a,b)=>a-b)
      if(extra.length){worstExtra=Math.max(0,extra.at(-1));p95Extra=extra[Math.ceil(extra.length*0.95)-1]}
    }
    if(p95Extra!==null&&p95Extra>0)reasons.push('positive p95 extra cost')
    return {category:d.category,phase:d.phase,candidate:d.candidate,discovery:d,holdout:h??null,worstExtra,p95Extra,
      decision:reasons.length?'retain-baseline':'eligible-for-manual-trial',reasons}
  })
  return {mode:'holdout-gate',encoding:input.encoding,baseline,selected:comparisons.length,threshold,comparisons,
    warning:'IDs must represent genuinely independent tasks with frozen labels. No automatic policy update; audit source measurements and trial with monitoring.'}
}
module.exports.validateStrategies=validateStrategies
