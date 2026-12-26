'use strict'
// Local payload benchmark. Default real tokenizer; bytes are explicitly separate.
// The oracle baseline knows the correct file paths/ranges already. A reviewed
// manifest is assumed available; separate authoring/read costs are not free.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {performance}=require('node:perf_hooks')
const {workspace}=require('../workspace.cjs'),{Context}=require('../context.cjs'),{checkView}=require('../view-reuse.cjs')
const {createContextBundle,restoreBundle,mergeBundlePages}=require('../context-bundle.cjs')
const byteMode=process.argv.includes('--local-bytes'),count=byteMode?Buffer.byteLength:require('../token-counter.cjs').tokenCount
const request=a=>count(JSON.stringify({name:'rtkx',arguments:a}))
const bundleGuide='Use context-bundle with reviewed manifest file and target query. Follow nextOffset with prior revision until all required nodes arrive. Do not use incomplete data.'
const reuseGuide='Send since:new only if repeat use is expected. Send a previous receipt only with its complete retained bundle; restore nodes by order from new nodes and unchanged IDs, verify reuseHash, or request full again.'
const legacyGuide='Send since only with retained previous exact view and same arguments. Reuse viewUnchanged; otherwise use full new response.'
const results=[]
for(const scenario of ['small','wide','one-change','all-change','forgotten','range-outside-change','tight-pages']){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-bundle-bench-'))
  try{
    const n=scenario==='small'?1:8,lines=scenario==='small'?1:14,ws=workspace(root),nodes=[]
    const write=(i,change=false,extra=false)=>{
      const raw=Array.from({length:lines},(_,j)=>`// ${i}.${j} ${change?'UPDATED':'STABLE'}: ${scenario==='small'?'ok':'preserve exact validation contracts, constraints, and return value; revisão e limites'}`).join('\n')+'\n'+(extra?'outside selected range\n':'')
      fs.writeFileSync(path.join(root,`source-${i}.txt`),raw)
    }
    for(let i=0;i<n;i++){write(i);nodes.push({id:'n'+i,file:`source-${i}.txt`,start:1,end:lines,requires:i?['n'+(i-1)]:[]})}
    const manifest=JSON.stringify({version:1,nodes});fs.writeFileSync(path.join(root,'plan.json'),manifest)
    const expected=()=>nodes.map(x=>fs.readFileSync(path.join(root,x.file),'utf8').split(/(?<=\n)/).slice(0,lines).join(''))
    const strategies=['direct','direct-reuse','bundle','bundle-reuse'],states=new Map(strategies.map(s=>[s,{ctx:new Context(),server:createContextBundle({count}),old:new Map(),page:null}]))
    for(const phase of ['cold','warm']){
      if(phase==='warm'){
        if(scenario==='one-change')write(2,true)
        if(scenario==='all-change')for(let i=0;i<n;i++)write(i,true)
        if(scenario==='range-outside-change')write(2,false,true)
        if(scenario==='forgotten')for(const s of states.values()){s.old.clear();s.page=null}
      }
      for(const strategy of strategies){
        const state=states.get(strategy),meter={requests:0,responses:0,calls:0,instructions:0},start=performance.now(),restored=[]
        const send=(args,text)=>{meter.requests+=request(args);meter.responses+=count(text);meter.calls++}
        if(strategy.startsWith('direct')){
          if(phase==='cold'&&strategy==='direct-reuse')meter.instructions=count(legacyGuide)
          for(const node of nodes){
            const previous=state.old.get(node.id),since=strategy==='direct-reuse'?previous?.id:undefined
            const args={op:'capture',file:node.file,view:'ranges',query:`${node.start}:${node.end}`,...(since?{since}:{})}
            const file=path.join(root,node.file),raw=fs.readFileSync(file,'utf8'),doc=state.ctx.put(raw,node.file,'file:'+file)
            const exact=state.ctx.ranges(doc.id,args.query),same=checkView(doc,since?state.ctx.get(since):null,args,exact)
            let text=exact,body=JSON.parse(exact).ranges[0][2]
            if(same){const marker=JSON.stringify({id:doc.id,viewUnchanged:true,sourceChanged:since!==doc.id});if(count(marker)<count(exact)){text=marker;body=previous.body}}
            send(args,text);restored.push(body);state.old.set(node.id,{id:doc.id,body})
          }
        }else{
          if(phase==='cold')meter.instructions=count(bundleGuide)+(strategy==='bundle-reuse'?count(reuseGuide):0)
          const base={op:'capture',file:'plan.json',view:'context-bundle',query:'n'+(n-1),...(scenario==='tight-pages'?{budgetTokens:byteMode?2000:550}:{})}
          const args={...base,...(strategy==='bundle-reuse'?{since:state.page?.receipt??'new'}:{})}
          const response=state.server.render(ws,args,()=>Math.max(0,request(args)-request(base)));send(args,response)
          let page=JSON.parse(response),full
          if(page.complete){full=restoreBundle(page,state.page);state.page={...page,nodes:full}}
          else{
            const pages=[page]
            while(page.nextOffset!==undefined){const next={...base,offset:page.nextOffset,prior:page.revision};const text=state.server.render(ws,next);send(next,text);page=JSON.parse(text);pages.push(page)}
            full=mergeBundlePages(pages);state.page=null
          }
          restored.push(...full.map(r=>r.text));assert.deepEqual(full.map(r=>r.id),nodes.map(n=>n.id));assert.deepEqual(full.map(r=>r.requires),nodes.map(n=>n.requires))
        }
        assert.deepEqual(restored,expected())
        results.push({scenario,phase,strategy,...meter,total:meter.requests+meter.responses+meter.instructions,elapsedMs:Math.round((performance.now()-start)*1000)/1000,manifestUnits:count(manifest),exact:true})
      }
    }
  }finally{fs.rmSync(root,{recursive:true,force:true})}
}
console.log(JSON.stringify({unit:byteMode?'utf8-bytes (not tokens)':'o200k_base',scope:'Local simulated compact MCP; request+response+strategy guidance. Oracle knows paths; manifest prepared separately (units reported, not charged). Exact selected line content checked. Excludes tools/list, transport, model reasoning/output, billing. Time is a single sample, not p95.',results},null,2))
