'use strict'
// Offline before/after measurement, separate from shared quota and task quality.
const C=require('./codex-cost.cjs')
function compare(a,b){
 const rows=[a,b]
 const valid=rows.every(t=>t?.completeAccounting===true&&t.usage&&['input','cached','uncached','output'].every(k=>Number.isSafeInteger(t.usage[k])&&t.usage[k]>=0)&&t.usage.input-t.usage.cached===t.usage.uncached)
 const matching=valid&&rows.every(t=>!t.mixedSettings&&['model','effort'].every(k=>typeof t[k]==='string'&&t[k]&&t[k]!=='unknown'))&&a.model===b.model&&a.effort===b.effort
 const reasons=[]
 if(!valid)reasons.push('incomplete_or_invalid_usage')
 if(rows.some(t=>t?.mixedSettings))reasons.push('settings_changed')
 if(valid&&!matching)reasons.push('different_or_unknown_settings')
 if(rows.some(t=>t?.closed===false))reasons.push('turn_not_finished')
 if(rows.some(t=>!Number.isSafeInteger(t?.rounds)||t.rounds<1))reasons.push('no_valid_intervals')
 const comparable=reasons.length===0
 const show=t=>t?{closed:t.closed??null,mixedSettings:!!t.mixedSettings,model:t.model,effort:t.effort,input:t.usage?.input??null,cached:t.usage?.cached??null,uncached:t.usage?.uncached??null,output:t.usage?.output??null,peakContext:t.peakInput??null,rounds:t.rounds??null,execCalls:t.execCalls??null,subagents:t.subagents??null,rtkxCalls:t.rtkxCalls??null,sharedWindowPoints:t.primaryPoints??null,completeAccounting:t.completeAccounting}:null
 const x=show(a),y=show(b),metrics=['input','cached','uncached','output','peakContext','rounds','execCalls','subagents','rtkxCalls']
 const differences=comparable?Object.fromEntries(metrics.flatMap(k=>Number.isFinite(x[k])&&Number.isFinite(y[k])?[[k,{delta:y[k]-x[k],reductionPercent:x[k]>0?Math.round((x[k]-y[k])/x[k]*10000)/100:null}]]:[])):null
 return{comparable,reasons,sameModelAndEffort:!!matching,completeAccounting:!!valid,before:x,after:y,differences,qualityVerified:false,quotaSavings:null,warning:'Require finished turns with positive intervals and stable matching settings. Verify identical tasks, source revision, acceptance criteria and no other activity. Observed model token differences are not exclusive quota savings; no quality assertion is made.'}
}
async function command(args,opts){
 const f={};for(let i=0;i<args.length;i+=2){const k=args[i],v=args[i+1];if(!['--before','--after'].includes(k)||!v||f[k])throw Error('Use codex-compare --before SESSION_ID --after SESSION_ID');f[k]=v}
 if(!f['--before']||!f['--after']||f['--before']===f['--after'])throw Error('Specify two different session IDs')
 const a=C.choose(['--session',f['--before']],opts),b=C.choose(['--session',f['--after']],opts)
 if(!a.file||!b.file||a.file===b.file)throw Error('Two distinct local sessions are required')
 return JSON.stringify(compare((await C.read(a.file)).lastTurn,(await C.read(b.file)).lastTurn),null,2)+'\n'
}
module.exports={compare,command}
