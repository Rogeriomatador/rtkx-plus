'use strict'
// Real MCP by default. --local-bytes uses the same discovery/ranges functions,
// no SDK or tokenizer; it is an offline byte diagnostic, NOT a token estimate.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {writeFixture,cases,challengeCases}=require('./skill-adaptive-fixture.cjs')
const {workspace}=require('../workspace.cjs'),{findSkills}=require('../skill-index.cjs')
const {Context}=require('../context.cjs'),{checkView}=require('../view-reuse.cjs')
const bytesOnly=process.argv.includes('--local-bytes')
const direct=bytesOnly||process.argv.includes('--local-tokens')
const challenge=process.argv.includes('--challenge')
const count=bytesOnly?Buffer.byteLength:require('../token-counter.cjs').tokenCount
const strategies=[['baseline-5',{view:'skills'}],['one',{view:'skills',limit:1}],['three',{view:'skills',limit:3}],['ten',{view:'skills',limit:10}],['adaptive',{view:'skills-auto'}],['known-path',null]]
if(!bytesOnly)strategies.splice(4,0,['budget-160',{view:'skills',budgetTokens:160}])
async function connect(root){
  if(direct){
    const ws=workspace(root),ctx=new Context()
    return {close:async()=>{},ask:async req=>{
      const a=req.arguments
      if(a.view==='skills'||a.view==='skills-auto')return JSON.stringify(findSkills(ws,a,a.view==='skills-auto'))
      const file=ws.resolve(a.file),old=a.since?ctx.get(a.since):null
      const raw=fs.readFileSync(file,'utf8'),doc=ctx.put(raw,a.file,'file:'+file)
      assert.ok(!old||old.scope===doc.scope)
      const text=ctx.ranges(doc.id,a.query),equal=checkView(doc,old,a,text)
      const marker=JSON.stringify({id:doc.id,viewUnchanged:true,sourceChanged:old?.id!==doc.id})
      return old&&equal&&count(marker)<count(text)?marker:text
    }}
  }
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
  const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
  const c=new Client({name:'adaptive-skill-bench',version:'1'})
  await c.connect(new StdioClientTransport({command:process.execPath,args:[require.resolve('../rtkx.cjs'),'mcp','--tools','compact','--root',root]}))
  const definitions=(await c.listTools()).tools
  // Same observed listing with just the additional enum member removed. This
  // is a counterfactual definition cost, not a second server measurement.
  const oldDefinitions=structuredClone(definitions)
  for(const d of oldDefinitions){
    const views=d.inputSchema?.properties?.view?.enum
    if(views)d.inputSchema.properties.view.enum=views.filter(v=>v!=='skills-auto')
  }
  return {definitionTokens:count(JSON.stringify(definitions)),baselineDefinitionTokens:count(JSON.stringify(oldDefinitions)),close:()=>c.close(),ask:async req=>{
    const r=await c.callTool(req);assert.ok(!r.isError,r.content[0]?.text)
    return r.content[0].text
  }}
}
async function trial(root,task,strategy,options){
  const c=await connect(root),cache=new Map(),rows=[]
  try{
    // Cache is explicit client retention of an exact delivered view. The server
    // always rereads the source when since is supplied. Cold and warm are separate.
    for(const phase of ['cold','warm']){
      let request=0,response=0,calls=0,wrongReads=0,firstPage=false,unchanged=0
      async function ask(args){
        const req={name:'rtkx',arguments:{op:'capture',...args}},text=await c.ask(req)
        request+=count(JSON.stringify(req));response+=count(text);calls++
        return JSON.parse(text)
      }
      async function read(file){
        const raw=fs.readFileSync(path.join(root,file),'utf8'),n=raw.match(/[^\n]*\n|[^\n]+$/g).length
        const previous=phase==='warm'?cache.get(file):undefined
        const body=await ask({file,view:'ranges',query:'1:'+n,...(previous?{since:previous.id}:{})})
        if(body.viewUnchanged){assert.ok(previous);assert.equal(previous.raw,raw);unchanged++}
        else assert.deepEqual(body.ranges,[[1,n,raw]])
        cache.set(file,{id:body.id,raw})
      }
      const ws=workspace(root),ranked=[]
      let rankOffset=0
      do{
        const page=findSkills(ws,{query:task.query,limit:10,offset:rankOffset})
        ranked.push(...page.hits);rankOffset=page.nextOffset
      }while(rankOffset!==undefined)
      const rank=task.target?ranked.findIndex(h=>h.file===task.target)+1:null
      if(task.target)assert.ok(rank>0,task.id)
      if(options===null){
        if(!task.target)continue // no known path oracle for a negative case
        await read(task.target)
      }else{
        let offset=0,found=false,first=true
        do{
          const page=await ask({...options,query:task.query,...(offset?{offset}:{})})
          assert.ok(page.hits.length||page.nextOffset===undefined)
          const hit=page.hits.find(h=>h.file===task.target)
          if(first)firstPage=Boolean(hit)
          if(hit){await read(hit.file);found=true;break}
          // Stress-test the cost of acting on a wrong suggestion, then recovering.
          // Only one speculative body per task, not an oracle-free model evaluation.
          if(first&&page.hits.length&&task.target){await read(page.hits[0].file);wrongReads++}
          if(page.nextOffset!==undefined)assert.ok(page.nextOffset>offset)
          offset=page.nextOffset;first=false
        }while(offset!==undefined)
        assert.equal(found,Boolean(task.target),task.id)
      }
      rows.push({case:task.id,strategy,phase,rank,firstPage,wrongReads,unchanged,calls,request,response,total:request+response,verified:true})
    }
    return {rows,definitionTokens:c.definitionTokens,baselineDefinitionTokens:c.baselineDefinitionTokens}
  }finally{await c.close()}
}
async function main(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-skill-bench-')),rows=[]
  let definitionTokens,baselineDefinitionTokens
  try{
    writeFixture(root)
    for(const task of (challenge?challengeCases:cases))for(const [strategy,options] of strategies){
      if(options===null&&!task.target)continue
      const result=await trial(root,task,strategy,options)
      rows.push(...result.rows);definitionTokens=result.definitionTokens;baselineDefinitionTokens=result.baselineDefinitionTokens
    }
    const totals=[]
    for(const [strategy] of strategies)for(const phase of ['cold','warm']){
      const subset=rows.filter(r=>r.strategy===strategy&&r.phase===phase)
      const total={strategy,phase,cases:subset.length}
      for(const key of ['calls','request','response','total','wrongReads','unchanged'])total[key]=subset.reduce((n,r)=>n+r[key],0)
      total.firstPageHits=strategy==='known-path'?null:subset.filter(r=>r.firstPage).length
      total.targetCases=subset.filter(r=>r.rank!==null).length
      total.rankOne=subset.filter(r=>r.rank===1).length
      total.rankTopThree=subset.filter(r=>r.rank!==null&&r.rank<=3).length
      totals.push(total)
    }
    console.log(JSON.stringify({mode:bytesOnly?'offline-direct-bytes':direct?'offline-direct-o200k_base':'real-mcp-o200k_base',node:process.version,
      suite:challenge?'challenge':'exploratory',definitionTokens,baselineDefinitionTokens,scope:'name + serialized arguments + text response; excludes protocol framing, model and billing',
      selection:'fixture oracle, one wrong first-page read if target missing; warm uses since with retained exact body',totals,rows},null,2))
  }finally{fs.rmSync(root,{recursive:true,force:true})}
}
main().catch(e=>{console.error(e);process.exitCode=1})
