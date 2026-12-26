'use strict'
const {createHash}=require('node:crypto')
const {relations,trace}=require('./relations.cjs')
const hash=value=>createHash('sha256').update(value).digest('hex').slice(0,20)
const string=JSON.stringify
function ranges(rows) {
  const spans=[]
  for(const i of rows){
    const tail=spans.at(-1)
    if(tail && tail[1]+1===i) tail[1]=i
    else if(tail?.[1]!==i) spans.push([i,i])
  }
  return spans.map(([a,b])=>a===b?''+a:a+'-'+b).join(',')
}
function field(item,key){
  let value=item
  for(const part of key.split('.')){
    if(!value || typeof value!=='object'|| !Object.hasOwn(value,part))return {missing:true}
    value=value[part]
  }
  // Keep a user object distinct from the missing-value marker.
  return value && typeof value==='object' && (Object.hasOwn(value,'missing')||Object.hasOwn(value,'literal'))
    ? {literal:value}:value
}
const FIRST=['className','ClassName','type','kind','fullPath','name','Name','path','parent']
function usual(d,n){
  const seen=new Map(),sample=d.rows.slice(0,200)
  for(const s of sample){
    const item=JSON.parse(s)
    if(item&&typeof item==='object'&&!Array.isArray(item))for(const [k,v] of Object.entries(item))
      if(/^[A-Za-z_]\w{0,79}$/.test(k)&&(v===null||typeof v!=='object'))seen.set(k,(seen.get(k)??0)+1)
  }
  const rank=k=>{const i=FIRST.indexOf(k);return i<0?FIRST.length:i}
  return [...seen].filter(([,c])=>c*2>=sample.length).sort((a,b)=>rank(a[0])-rank(b[0])||b[1]-a[1]).slice(0,n).map(([k])=>k)
}
function select(d,fields,q,group){
  if(require('./godot.cjs').isScene(d))d=require('./godot.cjs').scene(d)
  if(d.type==='lines')throw Error('Use graph on Luau or select a scene/tree')
  if(d.type==='tree'||d.type==='blender')require('./records.cjs').validateScene(d)
  // Without fields: the ones most rows have, so a first look at a tree is one call.
  if(fields===undefined)fields=usual(d,group?1:4)
  if(!Array.isArray(fields)||!fields.length||fields.length>10||
    fields.some(f=>typeof f!=='string'||!/^[A-Za-z_]\w*(\.[A-Za-z_]\w*){0,4}$/.test(f)||f.length>80))
    throw Error('Specify 1..10 field paths, such as fields ["ClassName","Name"]')
  const rows=[], groups=new Map()
  let selected=0
  d.rows.forEach((s,i)=>{
    if(q&&!s.toLowerCase().includes(q))return
    selected++
    const item=JSON.parse(s)
    const cells=fields.map(f=>field(item,f))
    if(!group){rows.push([i+1,...cells]);return}
    const key=string(cells)
    if(!groups.has(key))groups.set(key,{cells,refs:[]})
    groups.get(key).refs.push(i+1)
  })
  if(group)for(const {cells,refs} of groups.values())rows.push([ranges(refs),refs.length,...cells])
  return {columns:group?['rows','count',...fields]:['row',...fields],rows,selected}
}
// Encode only exact, inspectable values. The receipt covers every match including hidden pages.
// It cannot authorize a read. A new capture always reads its source again.
async function evidence(d,a){
  if(a.view==='outline')return require('./outline.cjs').outline(d,a)
  if(a.view==='digest')return require('./outline.cjs').digest(d,a)
  const {view,query='',limit=12,offset=0,prior}=a
  if(typeof query!=='string'||query.length>256||!Number.isInteger(limit)||limit<1||limit>100||
     !Number.isSafeInteger(offset)||offset<0)throw Error('Invalid evidence page')
  const q=query.toLowerCase().trim()
  let result
  if(view==='graph'||view==='trace'){
    const {edges,warnings,scope}=await relations(d)
    const rows=view==='trace'?trace(edges,query):edges.filter(row=>!q||[row[1],row[2],row[3]].some(s=>String(s).toLowerCase().includes(q)))
    result={columns:['row','from','relation','to','end?'],rows,warnings}
    if(d.type==='lines')result.scope=scope??'Luau syntax, not runtime'
    if(view==='trace')result.match='Exact names within snapshot. Aliases and collisions possible.'
  }else if(view==='select'||view==='group')result=select(d,a.fields,q,view==='group')
  else throw Error('Expected outline, digest, graph, trace, select or group')
  const {rows,...meta}=result
  const receipt=hash(string([d.scope,d.type,d.note,view,view==='trace'?query:q,meta,rows,limit,offset]))
  const head={id:d.id,receipt,sourceRows:d.rows.length,matches:rows.length}
  if(d.note)head.warning=d.note
  if(prior===receipt)return string({...head,viewUnchanged:true})
  const page=rows.slice(offset,offset+limit)
  const response={...head,...meta,offset,rows:page}
  while(Buffer.byteLength(string(response))>32768&&page.length>1)page.pop()
  if(Buffer.byteLength(string(response))>65536)throw Error('Single record too large. Narrow fields or recall raw.')
  if(offset+page.length<rows.length)response.next=offset+page.length
  return string(response)
}
module.exports={evidence,ranges}
