'use strict'
// Structural evidence contracts, not attestation or proof of model quality.
// A passing benchmark must also have exited successfully in the current run.
const fail=s=>{throw Error('Invalid benchmark evidence: '+s)}
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)
const integer=v=>Number.isSafeInteger(v)&&v>=0
function nums(r,keys){if(!obj(r)||keys.some(k=>!integer(r[k])))fail('missing or invalid integer metrics: '+keys.join(','))}
function eq(a,b){if(a!==b)fail('inconsistent metrics or verification')}
function sum(r,total,keys){nums(r,[total,...keys]);eq(r[total],keys.reduce((n,k)=>n+r[k],0))}
function rows(list,n,keys,check){
 if(!Array.isArray(list)||!n.includes(list.length))fail('unexpected observation count')
 const seen=new Set()
 for(const r of list){
  if(!obj(r)||keys.some(k=>!['string','number','boolean'].includes(typeof r[k])||r[k]===''))fail('missing case identity')
  const id=JSON.stringify(keys.map(k=>r[k]));if(seen.has(id))fail('duplicate observation');seen.add(id);check(r)
 }
}
const count=(n)=>[n], phase=(r,keys)=>sum(r,'total',keys)
const standard=r=>{phase(r,['requests','responses','instructions']);nums(r,['calls'])}
const singular=r=>{phase(r,['request','response','instructions']);nums(r,['calls'])}
function phases(list,expected){rows(list,count(expected.length),['phase'],r=>{if(!expected.includes(r.phase))fail('unknown phase');singular(r)})}
function validate(id,d,{bytes=false}={}){
 if(!obj(d))fail('expected object')
 // Byte replay is explicitly distinct and never accepted by the release matrix.
 const byteLabel=[d.unit,d.encoding,d.mode,d.reference].some(v=>typeof v==='string'&&/bytes/i.test(v))
 if(bytes?!byteLabel:byteLabel)fail('wrong measurement unit')
 if(!bytes&&!(d.encoding==='o200k_base'||['o200k_base','o200k_base tokens'].includes(d.unit)||['offline-direct-o200k_base','real-mcp-o200k_base'].includes(d.mode)))fail('missing exact tokenizer identity')
 const rr=(key,n,keys,fn)=>rows(d[key],count(n),keys,fn)
 switch(id){
 case 'counter': rr('cases',6,['name'],r=>{nums(r,['bytes','tokens','repeats']);if(!r.tokens||!r.repeats||!obj(r.samplesMs))fail('counter samples missing');for(const k of ['reference','counter'])if(!Array.isArray(r.samplesMs[k])||r.samplesMs[k].length!==5||r.samplesMs[k].some(v=>!Number.isFinite(v)||v<0))fail('invalid timing sample')});break
 case 'core': rr('cases',23,['id'],r=>{nums(r,['baselineTokens','candidateTokens']);eq(r.savedTokens,r.baselineTokens-r.candidateTokens)});break
 case 'skill-mcp': {if(!Array.isArray(d.rows)||d.rows.length!==3)fail('skill MCP coverage');const [p,...rs]=d.rows;nums(p,['all','firstPage','returned','matched','total']);if(p.returned>p.matched||p.total<p.firstPage)fail('invalid page cost');rows(rs,[2],['query'],r=>{sum(r,'discoverAndRead',['knownPath','discovery']);nums(r,['readBoth'])});break}
 case 'pack-mcp': rr('rows',3,['query'],r=>{for(const m of [r.before,r.after]){nums(m,['tokens','calls']);if(!m.calls||!Array.isArray(m.names)||!m.names.length||m.names.some(x=>typeof x!=='string'))fail('missing tool names')}eq(JSON.stringify(r.before.names),JSON.stringify(r.after.names))});break
 case 'skills': case 'skills-challenge': {
  const fixture=require('./skill-adaptive-fixture.cjs'),cases=id==='skills'?fixture.cases:fixture.challengeCases,strategies=['baseline-5','one','three','ten',...(!bytes?['budget-160']:[]),'adaptive','known-path'];
  eq(d.suite,id==='skills'?'exploratory':'challenge');const expected=new Set(cases.flatMap(c=>strategies.filter(s=>s!=='known-path'||c.target).flatMap(s=>['cold','warm'].map(p=>JSON.stringify([c.id,s,p])))))
  rows(d.rows,[expected.size],['case','strategy','phase'],r=>{if(!expected.has(JSON.stringify([r.case,r.strategy,r.phase])))fail('unexpected skill case');sum(r,'total',['request','response']);nums(r,['calls','wrongReads','unchanged']);eq(r.verified,true)})
  rr('totals',strategies.length*2,['strategy','phase'],r=>{const subset=d.rows.filter(x=>x.strategy===r.strategy&&x.phase===r.phase);if(!subset.length)fail('missing skill summary');eq(r.cases,subset.length);for(const k of ['calls','request','response','total','wrongReads','unchanged'])eq(r[k],subset.reduce((n,x)=>n+x[k],0))});break}
 case 'next-context': rr('catalog',16,['scenario','cap','strategy'],standard);rr('skills',20,['scenario','phase','strategy'],standard);break
 case 'bundle': rr('results',56,['scenario','phase','strategy'],r=>{standard(r);eq(r.exact,true)});break
 case 'range-batch': rr('observations',80,['scenario','phase','strategy'],r=>{standard(r);eq(r.exact,true)});break
 case 'learning': {
  const check=r=>{sum(r,'total',['instructions','input','requests','responses','output']);nums(r,['calls','wrongReads','reuses']);eq(r.pass,true)}
  if(!obj(d.partitions))fail('missing independent partitions');for(const k of ['discovery','holdout'])rows(d.partitions[k],[288],['task','strategy','phase'],check)
  rows(d.challenge,[12,24,36],['task','strategy','phase'],check);rr('summary',6,['cls','phase'],r=>nums(r,['discoveryPairs','holdoutPairs','discoveryBaseline','discoveryChosen','holdoutBaseline','holdoutChosen','holdoutRegressions','holdoutWorstExtra']));rr('challengeSummary',2,['phase'],r=>nums(r,['baseline','chosen','regressions','pairs']));break}
 case 'dependency': case 'symbol': rr('observations',24,['scenario','mode'],r=>phases(r.phases,['cold','warm','edited','lost']));break
 case 'router': rr('observations',18,['scenario','mode'],r=>phases(r.results,['cold','warm','warm-again','edited','lost','corrupt']));break
 case 'firewall': nums(d,['extraSessionInstructions','measuredCalls']);rr('rows',7,['scenario'],r=>{sum(r,'offTotal',['offResponse','request']);nums(r,['onResponse','onTotal','iterations','rounds']);eq(r.onTotal,r.onResponse+r.request+d.extraSessionInstructions);if(typeof r.blocked!=='boolean'||typeof r.suspicious!=='boolean')fail('missing firewall outcome');if(!r.blocked)eq(r.offResponse,r.onResponse)});eq(d.measuredCalls,d.rows.reduce((n,r)=>n+r.iterations*r.rounds*2,0));break
 case 'shared-evidence': rr('results',8,['scenario'],r=>{nums(r,['rangeBatchFresh','fresh','retained','transferBase','baseSize','lost']);eq(r.verified,true)});break
 case 'virtual': rr('results',24,['scenario','strategy'],r=>{sum(r,'total',['instruction','request','response']);nums(r,['calls','verified']);if(!r.verified)fail('no verified reads')});break
 case 'gateway': rr('rows',12,['catalogSize','reads'],r=>{sum(r,'directTotal',['directCatalog','directTraffic']);sum(r,'gatewayTotal',['gatewayCatalog','gatewayTraffic']);nums(r,['directCalls','gatewayCalls','upstreamLaunches'])});break
 case 'scope': rr('rows',9,['options','refreshes'],r=>{for(const m of [r.legacy,r.scoped])nums(m,['total','calls','initialMenu','refreshCost','upstream'])});break
 case 'plan': rr('rows',12,['steps','warm','poll'],r=>{for(const m of [r.legacy,r.individual,r.plan]){sum(m,'total',['traffic','catalogAndInstructions']);nums(m,['calls','approvals','upstream']);eq(m.upstream,r.steps)}});break
 case 'recovery': rr('rows',12,['case','cache'],r=>{sum(r,'hybridIncludingSetup',['hybridRecovery','checkpointSetup']);nums(r,['fullReload','targetedReload','directVerified']);eq(r.verified,true);nums(r.readCalls,['full','targeted','hybrid'])});break
 default: fail('unknown benchmark contract')
 }
 return {contract:id,unit:bytes?'bytes':'o200k_base',verifiedStructure:true}
}
module.exports={validate}
