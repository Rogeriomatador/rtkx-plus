'use strict'
// A deliberately synthetic simulator with distinct domains in each partition.
// Byte mode is a diagnostic and cannot be imported into the learning registry.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {findSkills}=require('../skill-index.cjs'),{workspace}=require('../workspace.cjs'),{Context}=require('../context.cjs'),{checkView}=require('../view-reuse.cjs')
const byteMode=process.argv.includes('--local-bytes'),count=byteMode?Buffer.byteLength:require('../token-counter.cjs').tokenCount
const variants={baseline:{limit:5},one:{limit:1},ten:{limit:10},adaptive:{adaptive:true}}
// The labels are fixed independently of the retrieval order. Holdout uses new
// domains and target positions, not a random reshuffle of discovery rows.
const domains={discovery:['deploy','audit','render','export','repair','index'],holdout:['migrate','compile','backup','inspect','import','profile']}
const kinds=['exact','ambiguous','misleading','accent','missing','multiword']
function makeCase(root,domain,kind,partition){
  const files=[]
  for(let i=0;i<12;i++){
    const dir=path.join(root,'skills',String(i).padStart(2,'0')+'-'+domain),name=i===0?domain:`${domain}-${i}`
    fs.mkdirSync(dir,{recursive:true})
    const description=i===11?'Revisão de segurança e autenticação.':`Tools for ${domain} ${i===9?'database migration':'service operations'} and check status.`
    const rel=path.relative(root,path.join(dir,'SKILL.md')).split(path.sep).join('/')
    const raw=`---\nname: ${name}\ndescription: ${description}\n---\n# ${name}\n${Array.from({length:4+i},(_,j)=>`Requirement ${j}: validate ${domain} configuration and record evidence ${i}-${j}.`).join('\n')}\n`
    fs.writeFileSync(path.join(root,rel),raw);files.push(rel)
  }
  const late=partition==='discovery'?7:10
  const query={exact:`${domain}-2`,ambiguous:domain,misleading:domain,accent:'autenticacao',missing:'nebulosa quasar',multiword:`${domain} database migration`}[kind]
  const target={exact:files[2],ambiguous:files[late],misleading:files[1],accent:files[11],missing:null,multiword:files[9]}[kind]
  // The class is based only on the actual query, not on the expected result.
  const cls=query.includes('-')?'specific':query.includes(' ')?'phrase':'short'
  return {id:`${partition}-${domain}-${kind}`,query,target,cls}
}
function run(ws,task,strategy,phase,cache,ctx){
  const spec=variants[strategy],meter={instructions:count('Find the relevant skill; inspect its full body before use. Continue pages if needed.'),input:count(JSON.stringify({query:task.query})),requests:0,responses:0,output:0,calls:0,wrongReads:0,reuses:0}
  function send(args,text){meter.requests+=count(JSON.stringify({name:'rtkx',arguments:{op:'capture',...args}}));meter.responses+=count(text);meter.calls++;return JSON.parse(text)}
  function read(file){const raw=fs.readFileSync(ws.resolve(file),'utf8'),n=raw.split('\n').length-1,old=cache.get(file),doc=ctx.put(raw,file,'file:'+ws.resolve(file)),args={file,view:'ranges',query:'1:'+n,...(old?{since:old.id}:{})};const full=ctx.ranges(doc.id,args.query),marker=JSON.stringify({id:doc.id,viewUnchanged:true,sourceChanged:old?.id!==doc.id});const same=checkView(doc,old?ctx.get(old.id):null,args,full),reuse=old&&same&&count(marker)<count(full);if(reuse)meter.reuses++;const reply=send(args,reuse?marker:full),actual=reply.viewUnchanged?old.raw:reply.ranges[0][2];assert.equal(actual,raw);cache.set(file,{id:doc.id,raw});return actual}
  let offset=0,first=true,found=null
  do{const args={view:spec.adaptive?'skills-auto':'skills',query:task.query,...(strategy!=='baseline'&&!spec.adaptive?{limit:spec.limit}:{}),...(offset?{offset}:{})};const page=send(args,JSON.stringify(findSkills(ws,args,spec.adaptive)));const hit=page.hits.find(h=>h.file===task.target)
    if(hit){read(hit.file);found=hit.file;break}
    if(first&&page.hits.length&&task.target){read(page.hits[0].file);meter.wrongReads++}
    assert.ok(page.nextOffset===undefined||page.nextOffset>offset);offset=page.nextOffset;first=false
  }while(offset!==undefined)
  assert.equal(found,task.target);if(phase==='warm'&&found)assert.ok(meter.reuses>0,'Expected verified retained view');meter.output=count(JSON.stringify({selected:found}))
  const total=['instructions','input','requests','responses','output'].reduce((n,k)=>n+meter[k],0)
  return {task:task.id,cls:task.cls,phase,strategy,pass:true,...meter,total}
}
const partitions={discovery:[],holdout:[]}
for(const [partition,ds] of Object.entries(domains))for(const domain of ds)for(const kind of kinds){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-learning-bench-'))
  try{const ws=workspace(root),task=makeCase(root,domain,kind,partition)
    for(const strategy of Object.keys(variants)){const cache=new Map(),ctx=new Context();for(const phase of ['cold','warm'])partitions[partition].push(run(ws,task,strategy,phase,cache,ctx))}
  }finally{fs.rmSync(root,{recursive:true,force:true})}
}
// Learn only on discovery, per visible query class and cache phase. Cost-only
// experiment: require all cases exact and no pairwise increase. This is not
// the registry's statistical gate and cannot promote any policy.
const policy={},summary=[]
for(const cls of ['specific','phrase','short'])for(const phase of ['cold','warm']){
  const key=cls+'/'+phase,d=partitions.discovery.filter(r=>r.cls===cls&&r.phase===phase),base=d.filter(r=>r.strategy==='baseline'),total=xs=>xs.reduce((n,r)=>n+r.total,0),baseBy=new Map(base.map(r=>[r.task,r.total]));let winner='baseline',best=total(base)
  for(const strategy of Object.keys(variants).filter(x=>x!=='baseline')){const candidate=d.filter(r=>r.strategy===strategy),n=total(candidate);if(candidate.length===base.length&&candidate.every(r=>r.pass&&r.total<=baseBy.get(r.task))&&n<best){best=n;winner=strategy}}
  policy[key]=winner
  const h=partitions.holdout.filter(r=>r.cls===cls&&r.phase===phase),hb=h.filter(r=>r.strategy==='baseline'),hc=h.filter(r=>r.strategy===winner),by=new Map(hb.map(r=>[r.task,r.total]));summary.push({cls,phase,chosen:winner,discoveryPairs:base.length,holdoutPairs:hb.length,discoveryBaseline:total(base),discoveryChosen:best,holdoutBaseline:total(hb),holdoutChosen:total(hc),holdoutRegressions:hc.filter(r=>r.total>by.get(r.task)).length,holdoutWorstExtra:Math.max(0,...hc.map(r=>r.total-by.get(r.task)))})
}
// Challenge after policy selection: an exact-looking name is not proof of intent.
// Do not retune the policy using these cases; retain them as known failure modes.
const challenge=[]
for(const domain of ['package','verify','convert','publish','review','archive']){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-learning-challenge-'))
  try{const ws=workspace(root),task=makeCase(root,domain,'exact','challenge');task.target=`skills/01-${domain}/SKILL.md`
    for(const strategy of [...new Set(['baseline',policy['specific/cold'],policy['specific/warm']])]){
      const cache=new Map(),ctx=new Context();for(const phase of ['cold','warm'])challenge.push(run(ws,task,strategy,phase,cache,ctx))
    }
  }finally{fs.rmSync(root,{recursive:true,force:true})}
}
const challengeSummary=['cold','warm'].map(phase=>{const rs=challenge.filter(r=>r.phase===phase),base=rs.filter(r=>r.strategy==='baseline'),chosen=rs.filter(r=>r.strategy===policy['specific/'+phase]),by=new Map(base.map(r=>[r.task,r.total]));return {phase,baseline:base.reduce((n,r)=>n+r.total,0),chosen:chosen.reduce((n,r)=>n+r.total,0),regressions:chosen.filter(r=>r.total>by.get(r.task)).length,pairs:base.length}})
console.log(JSON.stringify({unit:byteMode?'utf8-bytes (not tokens)':'o200k_base',source:'synthetic-local-simulation',scope:'Actual local skill ranking, full ranges, retained exact view and revalidation. Oracle target in every page; one wrong body read when first page misses. Counts logical request/response, fixed guide, query and simulated selected-path output; excludes actual model reasoning, tool schemas, transport, training and policy management costs. Not eligible for promotion, no model quality claim. Cold/warm phases are separate.',policy,summary,partitions,challenge,challengeSummary},null,2))
