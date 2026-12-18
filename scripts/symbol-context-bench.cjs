'use strict'
// Measure exact source delivery, not model task accuracy. Required physical
// ranges are fixed by the fixture generator before running any strategy.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {performance}=require('node:perf_hooks'),{workspace}=require('../workspace.cjs'),{loadParser}=require('../dependency-context.cjs'),{render}=require('../symbol-context.cjs'),{createRangeBatch,restoreRangeBatch,guide}=require('../range-batch.cjs')
const ts=loadParser(),tokenMode=process.argv.includes('--tokens'),count=tokenMode?require('../token-counter.cjs').tokenCount:Buffer.byteLength
const unit=tokenMode?'o200k_base tokens':'UTF-8 bytes, not tokens',file='main.ts',observations=[]
const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-symbol-bench-'))
const lines=s=>s.match(/[^\n]*\n|[^\n]+$/g)||[]
const fn=(name,n,body='return 1;')=>`function ${name}(){\n`+Array.from({length:n},(_,i)=>`  // ${name}: regra ${i}, contrato de validação 🚀\n`).join('')+`  ${body}\n}\n`
function fixture(id,parts,query,required){let at=1;const spans=[];for(const [name,text] of parts){const n=lines(text).length;if(required.includes(name))spans.push([at,at+n-1]);at+=n}return {id,text:parts.map(p=>p[1]).join(''),query,spans}}
const scenarios=[
 fixture('small',[['target',fn('target',1)],['unused',fn('unused',1)]],['target'],['target']),
 fixture('narrow',[['target',fn('target',8)],...Array.from({length:20},(_,i)=>['unused'+i,fn('unused'+i,16)])],['target'],['target']),
 fixture('wide',Array.from({length:6},(_,i)=>['part'+i,fn('part'+i,20)]),Array.from({length:6},(_,i)=>'part'+i),Array.from({length:6},(_,i)=>'part'+i)),
 fixture('hidden-effect',[['init','initialize();\n'],['helper',fn('helper',5)],['target',fn('target',8,'return helper();')],['unused',fn('unused',60)]],['target'],['init','helper','target']),
 fixture('ambiguous',[['overload','function target(x: number): number;\n'],['target','function target(x: any){return x;}\n'],['unused',fn('unused',20)]],['target'],['overload','target']),
 fixture('missing',[['actual',fn('actual',10)],['unused',fn('unused',40)]],['target'],['actual'])
]
const hints={full:'Read all physical lines. '+guide,known:'Read known exact ranges. '+guide,plan:'symbol-plan: top-level exact names to candidate physical ranges; inspect ambiguity, side effects and unresolved identifiers. Verify full-file SHA-256 against exact range-batch; refresh on mismatch. '+guide,symbol:'symbol-context: exact selected top-level declarations or plan; candidate references are incomplete, review side effects and missing names. Verify source hash before reuse. '+guide}
function run(s,mode){
 const dir=fs.mkdtempSync(path.join(root,'case-')),ws=workspace(dir);let text=s.text,retained=new Map(),seq=0
 fs.writeFileSync(path.join(dir,file),text);const batch=createRangeBatch({count,receiptFactory:()=> (++seq).toString(16).padStart(32,'0')});const phases=[]
 for(const phase of ['cold','warm','edited','lost']){
  if(phase==='edited'){text=text.replace('return','throw Error("changed"); // return');fs.writeFileSync(path.join(dir,file),text)}
  if(phase==='lost')retained.clear()
  const expected=lines(text),needed=new Set(s.spans.flatMap(([a,b])=>Array.from({length:b-a+1},(_,i)=>a+i))),delivered=new Map()
  const m={phase,calls:0,request:0,response:0,instructions:phase==='cold'||phase==='lost'?count(hints[mode]):0,sourceBytes:0,extraSourceBytes:0,fallbacks:0};const start=performance.now()
  function ask(args,handle){m.calls++;m.request+=count(JSON.stringify({name:'rtkx',arguments:{op:'capture',...args}}));const raw=handle();m.response+=count(raw);return JSON.parse(raw)}
  function accept(rs){for(const [a,b,raw] of rs){const arr=lines(raw);assert.equal(arr.length,b-a+1);for(let i=a;i<=b;i++){assert.equal(arr[i-a],expected[i-1]);delivered.set(i,arr[i-a])}}}
  function read(spans,expectedHash){
   if(!spans.length)return
   const query=[file+':'+spans.map(r=>r.join(':')).join(',')],key=JSON.stringify(query),prev=retained.get(key),args={view:'range-batch',query,since:prev?.receipt??'new'}
   const result=ask(args,()=>batch.render(ws,args,()=>Math.max(0,count(JSON.stringify(args))-count(JSON.stringify({view:'range-batch',query}))),{observeSource:(raw,b)=>m.sourceBytes+=b}));const restored=restoreRangeBatch(result,result.base?prev:undefined);retained.set(key,restored)
   if(expectedHash)assert.equal(restored.files[0][1],expectedHash);accept(restored.files[0][2])
  }
  if(mode==='full')read([[1,expected.length]])
  else if(mode==='known')read(s.spans)
  else{
   const args={view:mode==='plan'?'symbol-plan':'symbol-context',file,query:s.query}
   const p=ask(args,()=>render(ws,args,{ts,count,observeSource:(raw,b)=>m.sourceBytes+=b}))
   if(p.mode==='exact')accept(p.contents)
   else if(p.ranges.length&&!p.parseErrors)read(p.ranges,p.sha256)
   // Oracle identifies missing task requirements. This is optimistic: actual
   // agents may need further discovery and may fail to identify hidden effects.
   const missing=[...needed].filter(i=>!delivered.has(i)),ranges=[]
   for(const i of missing){const last=ranges.at(-1);if(last&&i===last[1]+1)last[1]=i;else ranges.push([i,i])}
   if(ranges.length){m.fallbacks++;read(ranges,p.sha256)}
  }
  for(const i of needed)assert.equal(delivered.get(i),expected[i-1],s.id+' '+mode+' '+phase+' line '+i)
  for(const [i,v] of delivered)if(!needed.has(i))m.extraSourceBytes+=Buffer.byteLength(v)
  m.elapsedMs=performance.now()-start;m.total=m.request+m.response+m.instructions;phases.push(m)
 }
 fs.rmSync(dir,{recursive:true,force:true});return {scenario:s.id,mode,phases}
}
try{for(const s of scenarios)for(const mode of Object.keys(hints))observations.push(run(s,mode))}finally{fs.rmSync(root,{recursive:true,force:true})}
console.log(JSON.stringify({unit,node:process.version,parser:ts.version,scope:'Local handlers with exact physical source assertions. Counts named requests, responses, fixed strategy instructions cold/lost; excludes common/extra catalog, protocol, reasoning and model outputs. Oracle gives required ranges and missing targets; no actual agent. All strategies except symbol-context direct use retained Range Batch receipts for repeated range reads. Edited changes one physical line; lost clears client receipts. No network.',observations},null,2))
