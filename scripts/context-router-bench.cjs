'use strict'
// Compare the same delivered page (metadata AND source) across routing modes.
// Synthetic clients use the real decoder and count all retries on lost context.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {performance}=require('node:perf_hooks'),{workspace}=require('../workspace.cjs'),{loadParser}=require('../dependency-context.cjs')
const {createContextRouter,restoreContextPage,route,guide}=require('../context-router.cjs'),{createRangeBatch,restoreRangeBatch,guide:batchGuide}=require('../range-batch.cjs')
const tokenMode=process.argv.includes('--tokens'),count=tokenMode?require('../token-counter.cjs').tokenCount:Buffer.byteLength
const ts=loadParser(),root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-route-bench-'))
const fn=(name,n)=>`export function ${name}(){\n`+Array.from({length:n},(_,i)=>`  // contrato ${i}, revisão de precisão 🚀\n`).join('')+'  return 1;\n}\n'
const scenarios=[
 {name:'small-symbol',files:{'a.ts':'export const a=1;\n'},args:{file:'a.ts',query:['a']}},
 {name:'large-symbol',files:{'a.ts':fn('target',180)+fn('unrelated',15)},args:{file:'a.ts',query:['target']}},
 {name:'ambiguous-symbol',files:{'a.ts':'function f(x:string):string;\nfunction f(x:any){return x;}\n'+fn('unused',20)},args:{file:'a.ts',query:['f']}},
 {name:'small-map',files:{'a.ts':'export const a=1;\n'},args:{query:['a.ts']}},
 {name:'wide-map',files:{'a.ts':Array.from({length:8},(_,i)=>`import {b${i}} from './b${i}';\n`).join('')+'export const a=1;\n',...Object.fromEntries(Array.from({length:8},(_,i)=>[`b${i}.ts`,`export const b${i}=1;\n`]))},args:{query:['a.ts']}},
 {name:'known-ranges',files:{'a.ts':fn('target',120)},args:{query:['a.ts:1:123']}}
]
const phases=['cold','warm','warm-again','edited','lost','corrupt']
const modes=['direct','routed','retained']
const instructions={
 'symbol-context':'symbol-context: file plus exact top-level names. Read selected physical lines; review plans, candidates, side effects and unresolved references.',
 'dependency-plan':'dependency-plan: query entry paths; map only, inspect issues and candidate edges. No complete task dependency guarantee.',
 'range-batch':batchGuide
}
const request=a=>JSON.stringify({name:'rtkx',arguments:{op:'capture',...a}})
const overhead=a=>receipt=>{const {since,...plain}=a;return Math.max(0,count(request({...plain,since:receipt??since}))-count(request(plain)))}
const stripped=p=>{const {receipt,revision,...body}=p;return body}
function run(s,mode){
 const dir=fs.mkdtempSync(path.join(root,'case-')),ws=workspace(dir);for(const [f,v] of Object.entries(s.files))fs.writeFileSync(path.join(dir,f),v)
 const chosen=route(s.args),isRange=chosen.view==='range-batch';let seq=0,previous
 const batch=createRangeBatch({count,receiptFactory:()=> (++seq).toString(16).padStart(32,'0')}),router=createContextRouter({count,batch,parserEnabled:true,ts,key:Buffer.alloc(32,9)})
 const engine=isRange?null:require(chosen.view==='symbol-context'?'../symbol-context.cjs':'../dependency-context.cjs'),results=[]
 for(const phase of phases){
  if(phase==='edited'){const f=Object.keys(s.files).at(-1),p=path.join(dir,f),text=fs.readFileSync(p,'utf8');fs.writeFileSync(p,text.replace('1','2'))}
  if(phase==='lost')previous=undefined
  const retained=isRange||mode==='retained',useRouter=mode!=='direct'
  // After loss do not claim prior retention. Corruption simulates an opaque
  // receipt surviving with a damaged body; decoder rejects and retries.
  let req={...s.args,view:useRouter?'context-auto':chosen.view,...(retained?{since:previous?.receipt??'new'}:{})}
  const metrics={phase,calls:0,request:0,response:0,instructions:phase==='cold'||phase==='lost'?count(useRouter?(isRange?guide+' '+batchGuide:guide):instructions[chosen.view]):0,sourceBytes:0,retries:0,reused:false}
  const start=performance.now(),observeSource=(raw,b)=>metrics.sourceBytes+=b
  function call(a){metrics.calls++;metrics.request+=count(request(a));const raw=useRouter?router.render(ws,a,overhead(a),{observeSource}):isRange?batch.render(ws,a,overhead(a),{observeSource}):engine.render(ws,a,{ts,count,observeSource});metrics.response+=count(raw);return JSON.parse(raw)}
  let p=call(req),decoded
  try{
   const base=phase==='corrupt'&&previous?{...previous,...(isRange?{files:[]}:{warning:'damaged'})}:previous
   decoded=isRange?restoreRangeBatch(p,p.base?base:undefined):restoreContextPage(p,base)
   metrics.reused=!!(p.base||p.unchanged)
  }catch(e){metrics.retries++;const {since,...fresh}=req;p=call(fresh);decoded=isRange?restoreRangeBatch(p):restoreContextPage(p)}
  // Independent direct read is the exact page oracle; not counted as an agent
  // call because it is test-only validation, identical for all strategies.
  metrics.elapsedMs=performance.now()-start
  if(isRange){const expected=restoreRangeBatch(JSON.parse(createRangeBatch({count}).render(ws,{query:s.args.query})));assert.deepEqual(decoded.files,expected.files);assert.equal(decoded.revision,expected.revision)}
  else {const expected=JSON.parse(engine.render(ws,chosen,{ts,count}));assert.deepEqual(stripped(decoded),expected)}
  previous=decoded.receipt?decoded:undefined
  metrics.total=metrics.request+metrics.response+metrics.instructions;results.push(metrics)
 }
 fs.rmSync(dir,{recursive:true,force:true});return {scenario:s.name,mode,results}
}
const observations=[]
try{for(const s of scenarios)for(const m of modes)observations.push(run(s,m))}finally{fs.rmSync(root,{recursive:true,force:true})}
console.log(JSON.stringify({unit:tokenMode?'o200k_base tokens':'UTF-8 bytes, not tokens',node:process.version,parser:ts.version,scope:'Local handlers, actual serialized named requests and responses, fixed strategy instructions on cold/lost; includes recovery calls. Excludes schema/catalog, protocol, model reasoning/output and oracle verification. Direct uses existing range cache, symbol/map direct without own receipts; routed stateless except range cache; retained opts into page receipts. Exact whole-page assertion; no model quality claims.',observations},null,2))
