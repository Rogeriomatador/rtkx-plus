'use strict'
// Oracle tasks define required source files BEFORE comparing strategies. This
// measures transport, not an actual agent's inference or task-answer quality.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {performance}=require('node:perf_hooks'),{workspace}=require('../workspace.cjs')
const {loadParser,render}=require('../dependency-context.cjs'),{createRangeBatch,restoreRangeBatch,guide}=require('../range-batch.cjs')
const tokens=process.argv.includes('--tokens'),count=tokens?require('../token-counter.cjs').tokenCount:Buffer.byteLength,ts=loadParser(),observations=[]
const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-dependency-bench-'))
const payload=(n,key)=>Array.from({length:n},(_,i)=>`// ${key} rule ${i}: validação de contrato e limites 🚀\n`).join('')
const scenarios=[
 {id:'single',files:{'main.js':payload(4,'entry')},need:['main.js']},
 {id:'diamond',files:{'main.js':"require('./a'); require('./b');\n"+payload(12,'main'),'a.js':"require('./shared');\n"+payload(30,'a'),'b.js':"require('./shared');\n"+payload(30,'b'),'shared.js':payload(30,'shared'),'unrelated.js':payload(80,'unrelated')},need:['main.js','a.js','b.js','shared.js']},
 {id:'wide',files:{'main.js':Array.from({length:7},(_,i)=>`require('./f${i}');\n`).join(''),...Object.fromEntries(Array.from({length:7},(_,i)=>['f'+i+'.js',payload(80,'f'+i)]))},need:['main.js',...Array.from({length:7},(_,i)=>'f'+i+'.js')]},
 {id:'overfetch',files:{'main.js':"require('./necessary'); require('./unused');\n",'necessary.js':payload(16,'needed'),'unused.js':payload(400,'unused')},need:['main.js','necessary.js']},
 {id:'dynamic',files:{'main.js':"require(process.env.MODULE);\n"+payload(20,'entry'),'late.js':payload(60,'runtime')},need:['main.js','late.js']},
 {id:'too-large',files:{'main.js':"require('./big');\n",'big.js':payload(1500,'big')},need:['main.js','big.js']},
]
const hints={direct:'range-batch: exact physical path:range reads; for known files batch up to eight. '+guide,reactive:'Follow necessary imports using exact range reads; '+guide,compile:'context-compile: static candidates, exact full source or plan; unresolved edges require independent inspection. '+guide,plan:'dependency-plan: candidate paths and line counts; independently select required paths, then exact ranges. '+guide}
function run(s,mode){
  const dir=fs.mkdtempSync(path.join(root,'case-'));const ws=workspace(dir),current={...s.files};for(const [f,t] of Object.entries(current))fs.writeFileSync(path.join(dir,f),t)
  let id=0,retained=new Map();const range=createRangeBatch({count,receiptFactory:()=> (++id).toString(16).padStart(32,'0')});const phases=[]
  for(const phase of ['cold','warm','edited','lost']){
    if(phase==='edited'){const f=s.need.at(-1);current[f]=current[f].replace(/rule/,'RULE');fs.writeFileSync(path.join(dir,f),current[f])}
    if(phase==='lost')retained.clear()
    const m={phase,request:0,response:0,instructions:phase==='cold'||phase==='lost'?count(hints[mode]):0,sourceBytes:0,calls:0,overfetch:0,fallbacks:0};const delivered=new Map();const start=performance.now()
    function ask(args,handle){m.calls++;m.request+=count(JSON.stringify({name:'rtkx',arguments:{op:'capture',...args}}));const text=handle();m.response+=count(text);return JSON.parse(text)}
    function read(files){
      // Group exact ranges only while response fits the 64 KiB limit. The oracle
      // chooses chunks of 500 lines for the long file; no failed request hidden.
      const groups=[];let group=[];for(const f of files){const n=current[f].match(/[^\n]*\n|[^\n]+$/g).length;if(n>500){if(group.length){groups.push(group);group=[]}for(let a=1;a<=n;a+=500)groups.push([`${f}:${a}:${Math.min(a+499,n)}`])}else{group.push(`${f}:1:${n}`);if(group.length===8){groups.push(group);group=[]}}}if(group.length)groups.push(group)
      for(const query of groups){const key=JSON.stringify(query),prev=retained.get(key),args={view:'range-batch',query,since:prev?.receipt??'new'};const p=ask(args,()=>range.render(ws,args,()=>count(JSON.stringify(args))-count(JSON.stringify({view:'range-batch',query})),{observeSource:(raw,b)=>m.sourceBytes+=b}));const result=restoreRangeBatch(p,p.base?prev:undefined);retained.set(key,result);for(const [f,h,rs] of result.files)for(const [a,b,text] of rs)delivered.set(f,(delivered.get(f)||'')+text)}
    }
    if(mode==='direct')read(s.need)
    else if(mode==='reactive')for(const f of s.need)read([f])
    else{
      const args={view:mode==='compile'?'context-compile':'dependency-plan',query:'main.js'}
      const p=ask(args,()=>render(ws,args,{ts,count,observeSource:(raw,b)=>m.sourceBytes+=b}))
      if(p.mode==='full')for(const f of p.files){delivered.set(f.file,f.text);if(!s.need.includes(f.file))m.overfetch+=count(f.text)}
      // The oracle explicitly supplies missed dependencies and required paths;
      // real agents may incur extra discovery calls, not modeled here.
      const missing=s.need.filter(f=>!delivered.has(f));if(missing.length){m.fallbacks++;read(missing)}
    }
    for(const f of s.need)assert.equal(delivered.get(f),current[f],s.id+' '+mode+' '+phase+' '+f)
    m.elapsedMs=performance.now()-start;m.total=m.request+m.response+m.instructions;phases.push(m)
  }
  fs.rmSync(dir,{recursive:true,force:true});return {scenario:s.id,mode,phases}
}
try{for(const s of scenarios)for(const mode of Object.keys(hints))observations.push(run(s,mode))}finally{fs.rmSync(root,{recursive:true,force:true})}
console.log(JSON.stringify({unit:tokens?'o200k_base tokens':'UTF-8 bytes, not tokens',node:process.version,parser:ts.version,scope:'Local handlers; four phases per strategy; exact source recovery asserted against oracle. Includes named requests, response text, fixed strategy instructions once per cold/lost context. Excludes common tool list, network, model reasoning/answers and unmodeled discovery of dynamic targets. The selected counter measures transport and controls range delta; the compiler retains its byte cap. sourceBytes always measures file IO bytes. Warm=retained exact range receipt, edited=one source edit, lost=client cache cleared. Compile has no retained cache.',observations},null,2))
