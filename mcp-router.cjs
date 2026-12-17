'use strict'
// Federation of explicitly supplied local catalogs and launch configurations.
// No auto-discovery of credentials, implicit server choice, fallback or retry.
const path=require('node:path')
const {catalog,toolSchema}=require('./tool-catalog.cjs')
const {withServer,validateLaunch}=require('./mcp-discovery.cjs')
const {readBounded,callVerified}=require('./mcp-gateway.cjs')
const {encode}=require('./response-codec.cjs')
const keys=(v,names)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===names.length&&names.every(k=>Object.hasOwn(v,k))
const fold=s=>s.normalize('NFKC').toLowerCase()
const compare=(a,b)=>a<b?-1:a>b?1:0
function loadRoutes(file){
  const config=JSON.parse(readBounded(file,65536))
  if(!keys(config,['servers'])||!Array.isArray(config.servers)||config.servers.length<1||config.servers.length>4)
    throw Error('Expected manifest with 1..4 servers')
  const routes=new Map()
  for(const server of config.servers){
    if(!keys(server,['id','catalog','launch'])||typeof server.id!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/.test(server.id)||
      routes.has(server.id)||typeof server.catalog!=='string'||!server.catalog||server.catalog.includes('\0')||
      !Array.isArray(server.launch)||server.launch.length<1||server.launch.length>65||
      server.launch.some(s=>typeof s!=='string'||s.length>8192||s.includes('\0'))||!path.isAbsolute(server.launch[0]))
      throw Error('Invalid or duplicate server configuration')
    const raw=readBounded(path.resolve(path.dirname(file),server.catalog),1048576)
    const parsed=catalog(raw)
    routes.set(server.id,{raw,parsed,launch:['--',...server.launch]})
  }
  return routes
}
function findRoutes(routes,query='',limit=8,offset=0){
  if(typeof query!=='string'||query.length>128||!Number.isInteger(limit)||limit<1||limit>20||
    !Number.isInteger(offset)||offset<0||offset>12000)throw Error('Invalid route query or page')
  const q=fold(query.trim()),words=[...new Set(q.split(/\s+/).filter(Boolean))]
  const matches=[],sources=[]
  let total=0
  for(const [server,{parsed}] of routes){
    sources.push({server,tools:parsed.byName.size,fingerprint:parsed.fingerprint,sourceHasNext:parsed.sourceHasNext})
    total+=parsed.byName.size
    for(const [name,tool] of parsed.byName){
      const n=fold(name),route=server+'/'+n,d=fold(tool.description??'')
      if(words.some(w=>!(route+' '+d).includes(w)))continue
      const score=q?(route===q?200:0)+(n===q?100:0)+(route.includes(q)?20:0)+words.reduce((s,w)=>s+(route.includes(w)?4:1),0):0
      const description=tool.description??''
      matches.push({server,name,score,description:description.length>100?description.slice(0,100).replace(/[\uD800-\uDBFF]$/,'')+'…':description})
    }
  }
  matches.sort((a,b)=>b.score-a.score||compare(a.server,b.server)||compare(a.name,b.name))
  const hits=matches.slice(offset,offset+limit).map(x=>[x.server,x.name,x.description])
  return {total,matched:matches.length,offset,hits,sources,
    ...(offset+hits.length<matches.length?{nextOffset:offset+hits.length}:{}),
    warning:'Untrusted metadata. Select server AND exact tool; nothing executed.'}
}
function routeSchema(routes,server,name,fingerprint){
  const route=routes.get(server)
  if(!route)throw Error('Unknown server alias')
  return {server,...toolSchema(route.raw,name,fingerprint)}
}
function routePlan(raw,routes){
  const plan=JSON.parse(raw)
  if(!Array.isArray(plan)||plan.length<1||plan.length>8)throw Error('Expected 1..8 explicit routed calls')
  return plan.map((step,i)=>{
    if(!keys(step,['server','name','arguments'])||typeof step.server!=='string'||typeof step.name!=='string'||
      !step.arguments||typeof step.arguments!=='object'||Array.isArray(step.arguments))throw Error('Invalid routed call at step '+(i+1))
    const route=routes.get(step.server),expected=route?.parsed.byName.get(step.name)
    if(!expected)throw Error('Unknown server or tool at step '+(i+1))
    return {server:step.server,name:step.name,args:step.arguments,expected,launch:route.launch}
  })
}
async function routedBatch(argv,{compact=false,open=withServer,emit=r=>console.log(JSON.stringify(r))}={}){
  if(argv.length!==3||argv[2]!=='--execute')throw Error('Use mcp-route MANIFEST PLAN_JSON --execute')
  const routes=loadRoutes(argv[0]),steps=routePlan(readBounded(argv[1],65536),routes)
  // Preflight all used launch configurations before the first external action.
  for(const id of new Set(steps.map(s=>s.server)))validateLaunch(routes.get(id).launch)
  let completed=0,launches=0
  while(completed<steps.length){
    const first=steps[completed]
    let end=completed+1
    while(end<steps.length&&steps[end].server===first.server)end++
    launches++
    let stopped
    try{
      stopped=await open(first.launch,async(client,list,signal)=>{
        while(completed<end){
          signal?.throwIfAborted()
          const step=steps[completed]
          const result=await callVerified(client,list,step.expected,step.name,step.args,signal)
          signal?.throwIfAborted()
          const raw=JSON.stringify(result)
          let packed=raw
          if(compact)try{packed=encode(raw)}catch{}
          emit({type:'result',index:completed+1,server:step.server,name:step.name,
            representation:packed===raw?'original':'compact',result:JSON.parse(packed)})
          completed++
          if(result.isError)return true
        }
        return false
      })
    }catch(e){throw Error('Route stopped on '+first.server+'; '+completed+' prior replies emitted. No retry. '+e.message)}
    if(stopped){
      const summary={type:'summary',status:'stopped',completed,total:steps.length,launches,reason:'MCP tool error'}
      emit(summary);return summary
    }
  }
  const summary={type:'summary',status:'complete',completed,total:steps.length,launches}
  emit(summary);return summary
}
module.exports={loadRoutes,findRoutes,routeSchema,routePlan,routedBatch}
