'use strict'
// Exact synthetic physical-line tasks, distinct from the unit fixtures. A local
// simulation of MCP payloads; no model, provider cache, billing or transport.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {performance}=require('node:perf_hooks'),{workspace}=require('../workspace.cjs'),{Context,parseRanges}=require('../context.cjs'),{checkView}=require('../view-reuse.cjs')
const {createRangeBatch,restoreRangeBatch,guide}=require('../range-batch.cjs')
const byteMode=process.argv.includes('--local-bytes'),count=byteMode?Buffer.byteLength:require('../token-counter.cjs').tokenCount
const req=a=>count(JSON.stringify({name:'rtkx',arguments:a}))
const batchGuide='range-batch: query array of path:inclusive-ranges, e.g. src/a.js:1:20,30. files rows are [path,sourceHash,[[start,end,text]]]. Physical lines; overlapping ranges merged. Verify revision SHA256 of JSON.stringify(files).'
const directGuide='Send since only with retained previous exact view and same arguments. Reuse viewUnchanged; otherwise use full new response.'
const observations=[]
for(const scenario of ['small','wide','one-edit','sparse-edits','shifted-lines','all-edit','outside-range','lost-context','corrupt-cache','disjoint-ranges']){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-range-bench-'))
  try{
    const n=scenario==='small'?1:6,len=scenario==='small'?1:45,ws=workspace(root),sources=new Map()
    for(let i=0;i<n;i++){
      const file=`file-${i}.txt`,rows=Array.from({length:len+3},(_,j)=>scenario==='small'?`row ${j}\n`:`function rule_${i}_${j}() { return { allowed: true, threshold: ${j}, message: "revisão de contrato ${i}.${j}" }; }\r\n`)
      sources.set(file,rows);fs.writeFileSync(path.join(root,file),rows.join(''))
    }
    const ranges=scenario==='disjoint-ranges'?'1:12,20:35':`1:${len}`,query=[...sources.keys()].map(f=>f+':'+ranges)
    const expected=()=>[...sources].map(([f,rows])=>[f,parseRanges(ranges).map(([a,b])=>[a,b,rows.slice(a-1,b).join('')])])
    const strategies=['direct','direct-reuse','batch','batch-delta']
    const states=new Map(strategies.map(s=>[s,{ctx:new Context(),server:createRangeBatch({count}),old:new Map(),page:null}]))
    for(const phase of ['cold','warm']){
      if(phase==='warm'){
        const change=(i,j)=>{const [file,rows]=[...sources][i];rows[j]=`UPDATED ${i}.${j} — new contract 🚀\r\n`;fs.writeFileSync(path.join(root,file),rows.join(''))}
        if(scenario==='one-edit')change(2,20)
        if(scenario==='sparse-edits'){change(2,1);change(2,42);change(4,3);change(4,39)}
        if(scenario==='shifted-lines'){const [file,rows]=[...sources][2];rows.splice(2,0,'inserted contract 🚀\r\n');rows.splice(38,1);fs.writeFileSync(path.join(root,file),rows.join(''))}
        if(scenario==='all-edit')for(let i=0;i<n;i++)for(let j=0;j<len;j++)change(i,j)
        if(scenario==='outside-range')change(2,len+1)
        if(scenario==='disjoint-ranges'){change(2,15);change(3,22)}
        if(scenario==='lost-context')for(const s of states.values()){s.old.clear();s.page=null}
        // A detected client-side corruption invalidates ordinary cached views too;
        // delta decoder can independently catch corruption and retry.
        if(scenario==='corrupt-cache'){
          states.get('direct-reuse').old.clear()
          states.get('batch-delta').page.files[0][2][0][2]+='corruption'
        }
      }
      for(const strategy of strategies){
        const state=states.get(strategy),meter={requests:0,responses:0,calls:0,instructions:0,recoveryCalls:0},start=performance.now();let actual=[]
        const send=(a,text)=>{meter.requests+=req(a);meter.responses+=count(text);meter.calls++}
        if(strategy.startsWith('direct')){
          if(phase==='cold'&&strategy==='direct-reuse')meter.instructions=count(directGuide)
          for(const [file,rows] of sources){
            const prior=state.old.get(file),since=strategy==='direct-reuse'?prior?.id:undefined
            const args={op:'capture',file,view:'ranges',query:ranges,...(since?{since}:{})}
            const doc=state.ctx.put(rows.join(''),file,'file:'+path.join(root,file)),exact=state.ctx.ranges(doc.id,ranges)
            const same=checkView(doc,since?state.ctx.get(since):null,args,exact)
            let text=exact,data=JSON.parse(exact).ranges
            if(same){const marker=JSON.stringify({id:doc.id,viewUnchanged:true,sourceChanged:since!==doc.id});if(count(marker)<count(exact)){text=marker;data=prior.data}}
            send(args,text);state.old.set(file,{id:doc.id,data});actual.push([file,data])
          }
        }else{
          const base={op:'capture',view:'range-batch',query},args={...base,...(strategy==='batch-delta'?{since:state.page?.receipt??'new'}:{})}
          if(phase==='cold')meter.instructions=count(strategy==='batch-delta'?guide:batchGuide)
          const text=state.server.render(ws,args,()=>Math.max(0,req(args)-req(base)));send(args,text)
          let restored
          try{restored=restoreRangeBatch(JSON.parse(text),state.page)}catch(e){
            const retry=state.server.render(ws,base);send(base,retry);meter.recoveryCalls++;restored=restoreRangeBatch(JSON.parse(retry))
          }
          state.page=restored;actual=restored.files.map(([f,,r])=>[f,r])
          for(const [file,digest] of restored.files)assert.equal(digest,require('node:crypto').createHash('sha256').update(sources.get(file).join('')).digest('hex'))
        }
        assert.deepEqual(actual,expected())
        observations.push({scenario,phase,strategy,...meter,total:meter.requests+meter.responses+meter.instructions,elapsedMs:Math.round((performance.now()-start)*1000)/1000,exact:true})
      }
    }
  }finally{fs.rmSync(root,{recursive:true,force:true})}
}
console.log(JSON.stringify({unit:byteMode?'utf8-bytes (not tokens)':'o200k_base',scope:'Local simulated compact MCP. Counts name+arguments, response, new guide once, cache recovery. Oracle paths known. Existing direct ranges merged per file. Corrupt direct cache is assumed detected before call, favoring baseline. Excludes tool-list schema, transport, prompt, model reasoning/output and billing; timing single sample.',observations},null,2))
