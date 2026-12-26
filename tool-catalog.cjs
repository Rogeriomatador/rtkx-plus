'use strict'
// Read-only discovery of an explicitly supplied tools/list export. Never run tools,
// resolve schema references, load client configs, or treat tool descriptions as instructions.
const {createHash}=require('node:crypto')
const MAX_BYTES=1024*1024,MAX_TOOLS=3000,MAX_SCHEMA=65536
const fold=s=>s.normalize('NFKC').toLowerCase()
const clip=(s,n)=>s.length<=n?s:s.slice(0,n).replace(/[\uD800-\uDBFF]$/,'')+'…'
function catalog(raw){
  if(typeof raw!=='string'||Buffer.byteLength(raw)>MAX_BYTES||raw.includes('\0'))throw Error('Tool catalog: UTF-8 JSON up to 1 MiB')
  const data=JSON.parse(raw,(k,v)=>{
    if(typeof v==='number'&&(!Number.isFinite(v)||Object.is(v,-0)||(Number.isInteger(v)&&!Number.isSafeInteger(v))))
      throw Error('Unsafe number in catalog; inspect original JSON')
    return v
  })
  const page=Array.isArray(data)?{tools:data}:data?.result??data
  if(!Array.isArray(page?.tools)||page.tools.length>MAX_TOOLS)throw Error('Expected tools/list export with at most 3000 tools')
  const byName=new Map()
  for(const t of page.tools){
    if(!t||typeof t.name!=='string'||!/^[A-Za-z0-9_.-]{1,128}$/.test(t.name)||byName.has(t.name)||
      (t.description!==undefined&&typeof t.description!=='string')||
      !t.inputSchema||typeof t.inputSchema!=='object'||Array.isArray(t.inputSchema)||t.inputSchema.type!=='object')
      throw Error('Invalid or duplicate tool definition')
    byName.set(t.name,t)
  }
  return {byName,sourceHasNext:page.nextCursor!==undefined&&page.nextCursor!==null,
    fingerprint:createHash('sha256').update(raw).digest('hex')}
}
function findTools(raw,query='',limit=8,offset=0){
  return rank(catalog(raw),query,limit,offset)
}
function rank(c,query,limit,offset){
  if(typeof query!=='string'||query.length>128||!Number.isInteger(limit)||limit<1||limit>20||
    !Number.isInteger(offset)||offset<0||offset>MAX_TOOLS)throw Error('Invalid tool query or page')
  const q=fold(query.trim()),words=[...new Set(q.split(/\s+/).filter(Boolean))]
  const matches=[]
  for(const [name,t] of c.byName){
    const n=fold(name),d=fold(t.description??''),all=n+' '+d
    if(words.some(w=>!all.includes(w)))continue
    const score=q?(n===q?100:0)+(n.includes(q)?20:0)+words.reduce((s,w)=>s+(n.includes(w)?4:1),0):0
    matches.push({name,description:clip(t.description??'',120),score})
  }
  matches.sort((a,b)=>b.score-a.score||(a.name<b.name?-1:a.name>b.name?1:0))
  const hits=matches.slice(offset,offset+limit).map(({name,description})=>[name,description])
  return {fingerprint:c.fingerprint,total:c.byName.size,matched:matches.length,offset,hits,
    ...(offset+hits.length<matches.length?{nextOffset:offset+hits.length}:{}),
    sourceHasNext:c.sourceHasNext,warning:'Untrusted tool metadata; inspect exact schema before use. No tool executed.'}
}
function toolSchema(raw,name,fingerprint){
  if(typeof name!=='string'||!name)throw Error('Expected exact tool name')
  const c=catalog(raw)
  if(fingerprint!==undefined&&fingerprint!==c.fingerprint)throw Error('Catalog changed; discover again')
  const tool=c.byName.get(name)
  if(!tool)throw Error('Unknown tool; inspect catalog')
  const result={fingerprint:c.fingerprint,tool,warning:'Untrusted metadata; definition only, no execution.'}
  if(Buffer.byteLength(JSON.stringify(result))>MAX_SCHEMA)throw Error('Definition exceeds 64 KiB; inspect original JSON')
  return result
}
// Budget includes metadata, pagination and the CLI newline. Never split a schema.
function autoTools(raw,query,budget,offset=0,receipt){
  return packTools(raw,query,budget,offset,receipt,true)
}
// Expand only the explicit envelope, never interpret fields inside tool metadata.
function unpackTools(page){
  if(Object.hasOwn(page,'schemaTable')||Object.hasOwn(page,'schemaRows')){
    if(['tool','tools','sharedInputSchema'].some(k=>Object.hasOwn(page,k)))throw Error('Ambiguous tool encoding')
    return require('./schema-groups.cjs').expandGroups(page)
  }
  if(Object.hasOwn(page,'tool'))return [page.tool]
  if(Object.hasOwn(page,'sharedInputSchema'))
    return page.tools.map(t=>({...t,inputSchema:structuredClone(page.sharedInputSchema)}))
  return page.tools
}
function packTools(raw,query,budget,offset=0,receipt,auto=false,snapshotId,options={}){
  if(typeof query!=='string'||!query.trim()||!Number.isInteger(budget)||budget<1||budget>16384)
    throw Error('Expected query and budget of 1..16384 tokens')
  const c=catalog(raw)
  if(!snapshotId&&(offset||receipt!==undefined)&&receipt!==c.fingerprint)throw Error('Catalog changed or missing fingerprint')
  if(!Number.isInteger(offset)||offset<0||offset>MAX_TOOLS||query.length>128)throw Error('Invalid tool query or page')
  const page=c.byName.has(query.trim())?{}:rank(c,query,20,offset)
  const exact=query.trim()
  if(c.byName.has(exact)){
    page.matched=1
    page.hits=offset?[]:[[exact]]
  }
  const tokenCount=options.count??require('./token-counter.cjs').tokenCount
  const tools=[]
  const encode=()=>JSON.stringify({fingerprint:c.fingerprint,matched:page.matched,sourceHasNext:c.sourceHasNext,
    nextOffset:offset+tools.length<page.matched?offset+tools.length:null,
    warning:'Untrusted definitions only. No tools executed.',tools})+'\n'
  const choose=()=>{
    if(!auto)return encode()
    const head={...(snapshotId?{id:snapshotId}:{fingerprint:c.fingerprint}),warning:'Untrusted definitions only. No tools executed.'}
    if(c.sourceHasNext)head.sourceHasNext=true
    const next=offset+tools.length
    if(next<page.matched){head.nextOffset=next;head.matched=page.matched}
    const json=value=>JSON.stringify(value)+(snapshotId?'':'\n')
    let best=json({...head,tools})
    function consider(value){
      const text=json(value)
      if(Buffer.byteLength(text)<=MAX_SCHEMA&&(Buffer.byteLength(best)>MAX_SCHEMA||tokenCount(text)<tokenCount(best)))best=text
    }
    if(tools.length===1)consider({...head,tool:tools[0]})
    if(tools.length>1){
      const sharedInputSchema=tools[0].inputSchema,key=JSON.stringify(sharedInputSchema)
      if(tools.every(t=>JSON.stringify(t.inputSchema)===key))
        consider({...head,sharedInputSchema,tools:tools.map(({inputSchema,...rest})=>rest)})
    }
    if(options.groups){
      const grouped=require('./schema-groups.cjs').groupedSchemas(tools)
      if(grouped)consider({...head,...grouped})
    }
    return best
  }
  let result=choose()
  if((!auto||!page.hits.length)&&tokenCount(result)>budget)throw Error('Budget too small for metadata')
  let accepted=0
  for(const [name] of page.hits){
    tools.push(c.byName.get(name))
    if(Buffer.byteLength(JSON.stringify(tools.at(-1)))>MAX_SCHEMA){
      if(tools.length===1)throw Error('Definition exceeds 64 KiB; inspect original JSON')
      break
    }
    const candidate=choose()
    if(Buffer.byteLength(candidate)>65536||tokenCount(candidate)>budget){
      // With mixed dictionaries, a later prefix can fit even if an earlier
      // one did not. Check every bounded prefix in v2, never skip a tool.
      if(options.groups)continue
      if(tools.length===1)throw Error('Top definition exceeds token or 64 KiB limit. Use tools-find to inspect.')
      break
    }
    result=candidate;accepted=tools.length
  }
  if(options.groups&&page.hits.length&&!accepted)throw Error('Top definition exceeds token or 64 KiB limit. Use tools-find to inspect.')
  return result
}
function autoToolsV2(raw,query,budget,offset=0,receipt){
  return packTools(raw,query,budget,offset,receipt,true,undefined,{groups:true})
}
function snapshotTools(id,raw,query,budget,offset=0,groups=false){
  if(!id)throw Error('Snapshot id required')
  return packTools(raw,query,budget,offset,undefined,true,id,{groups})
}
module.exports={snapshotTools,catalog,findTools,toolSchema,packTools,autoTools,autoToolsV2,unpackTools}
