'use strict'
const digest=s=>require('node:crypto').createHash('sha256').update(s).digest('hex').slice(0,16)
const size=Buffer.byteLength
const {symbolic}=require('./outline.cjs')
const fold=s=>s.normalize('NFKC').toLowerCase()
const terms=s=>new Set(fold(s).match(/[\p{L}\p{N}_]+/gu)||[])
const cut=(s,n)=>s.length<=n?s:s.slice(0,n).replace(/[\uD800-\uDBFF]$/,'')+'…'
function parse(raw) {
  const text=raw.replace(/^RTKX_BLENDER_REPORT /,'')
  const prefix=text.match(/^Note: [^\n]{1,500}\n\s*(?=\[)/)?.[0]||''
  let json
  try { json=JSON.parse(text.slice(prefix.length)) } catch {}
  if(Array.isArray(json) && json.every(x=>typeof x?.fullPath==='string'))
    return {type:'tree',note:prefix.trim(),header:{},rows:json.map(x=>JSON.stringify(x))}
  if(Array.isArray(json?.objects_shown)) {
    const {objects_shown,...header}=json
    return {type:'blender',note:'upstream omitted='+String(header.objects_omitted??'unknown'),header,
      rows:objects_shown.map(x=>JSON.stringify(x))}
  }
  return {type:'lines',note:'',header:{},rows:raw.match(/[^\n]*\n|[^\n]+$/g)||[]}
}
function brief(type,row) {
  if(type==='lines') return row.trim()
  const x=JSON.parse(row)
  if(type==='tree') return x.fullPath+' '+x.className
  return [x.name,x.type,x.mesh && x.mesh.faces+'f',x.materials?.join(','),x.modifiers?.join(',')].filter(Boolean).join(' ')
}
function build(raw,label,scope,id) {
  if(typeof raw!=='string'||size(raw)>4194304||raw.includes('\0')) throw Error('Expected UTF-8 text up to 4 MiB')
  const {type,note,header,rows}=parse(raw)
  if(rows.length>100000) throw Error('Limit 100000 records')
  const index=new Map(), symbols=[]
  let entries=0
  rows.forEach((row,i)=>{
    if(type==='lines'&&symbolic(row.replace(/^\s*\d+\s*[:|→]\s*/,'').trim())) symbols.push(i)
    for(const key of terms(row)) {
      if(++entries>400000) throw Error('Index too large. Split input.')
      if(!index.has(key)) index.set(key,[])
      index.get(key).push(i)
    }
  })
  return {id,scope,label,type,note,header,rows,index,symbols,raw,bytes:size(raw)}
}
function mergeRanges(windows){
  const ranges=[]
  for(const [start,end] of windows.sort((a,b)=>a[0]-b[0])){
    const last=ranges.at(-1)
    if(last&&start<=last[1]+1)last[1]=Math.max(last[1],end)
    else ranges.push([start,end])
  }
  return ranges
}
function parseRanges(query){
  const bad=()=>{throw Error('Use 1..32 inclusive ranges in query, e.g. 1:3,7,10:12')}
  if(typeof query!=='string'||query.length>512)bad()
  const specs=query.split(',')
  if(specs.length>32)bad()
  return mergeRanges(specs.map(spec=>{
    if(!/^[1-9]\d{0,5}(:[1-9]\d{0,5})?$/.test(spec))bad()
    const [a,b=a]=spec.split(':').map(Number)
    if(b<a||b>100000)bad()
    return [a,b]
  }))
}
class Context {
  docs=new Map()
  votes=new Map()
  constructor(memory){this.memory=memory}
  put(raw,label,scope=label) {
    const id=digest(scope+'\0'+raw)
    const d=this.docs.get(id)??build(raw,label,scope,id)
    this.docs.delete(d.id)
    // Keep the 12 most recent snapshots and at most 32 MiB of source text.
    let total=d.bytes
    for(const x of this.docs.values())total+=x.bytes
    while(this.docs.size&&(this.docs.size>=12||total>33554432)){
      const old=this.docs.values().next().value
      total-=old.bytes
      this.drop(old.id)
    }
    this.docs.set(d.id,d)
    return d
  }
  id(raw,scope){return digest(scope+'\0'+raw)}
  get(id) {
    const d=this.docs.get(id)
    if(!d) throw Error('Snapshot missing or expired. Capture again.')
    return d
  }
  drop(id) {
    this.docs.delete(id)
    for(const k of this.votes.keys()) if(k.startsWith(id+'/')) this.votes.delete(k)
  }
  feedback(id,row,query,value) {
    const d=this.get(id)
    if(!Number.isInteger(row)||!d.rows[row-1]||![1,-1].includes(value)||typeof query!=='string'||!query.trim()||query.length>256) throw Error('Expected row, query and vote +/-1')
    query=fold(query.trim())
    this.memory?.vote(d,row-1,query,value)
    if(this.votes.size>=500) this.votes.delete(this.votes.keys().next().value)
    this.votes.set(id+'/'+fold(query)+'/'+row,value)
    return this.memory?'Local preference updated.':'Feedback saved for this snapshot and query in this session.'
  }
  show(id,start=1,end=start) {
    const d=this.get(id)
    if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>d.rows.length) throw Error('Invalid inclusive range')
    return d.rows.slice(start-1,end).join(d.type==='lines'?'':'\n')
  }
  ranges(id,query){
    const windows=parseRanges(query)
    const d=this.get(id)
    if(windows.at(-1)[1]>d.rows.length)throw Error('Invalid inclusive range, rows: '+d.rows.length)
    const ranges=windows.map(([a,b])=>[a,b,this.show(id,a,b)])
    const reply=JSON.stringify({id,ranges,...d.type==='lines'?{}:{type:d.type,warning:
      'Normalized records. Recall raw for original.'+(d.note?' '+d.note:'')}})
    if(size(reply)>65536)throw Error('Ranges exceed 64 KiB. Request fewer rows or recall separately.')
    return reply
  }
  batch(id,queries,take,prior) {
    if(!Array.isArray(queries)||!queries.length||queries.length>8||!Number.isInteger(take)||take<1||take>100)
      throw Error('Use 1..8 literal queries and take 1..100')
    const d=this.get(id), windows=[],located=[]
    const symbols=new Set(d.symbols)
    for(const query of queries) {
      if(typeof query!=='string'||query.length>256||!query.trim())throw Error('Invalid anchor')
      const q=fold(query.trim())
      let best=-Infinity,row=0
      d.rows.forEach((s,i)=>{
        if(!fold(s).includes(q))return
        const vote=this.votes.get(id+'/'+q+'/'+(i+1))
        const score=(symbols.has(i)?3:0)+(vote===undefined?(this.memory?.weight(d,i,q)||0):vote*8)
        if(score>best){best=score;row=i+1}
      })
      located.push(row||null)
      if(row)windows.push([row,Math.min(d.rows.length,row+take-1)])
    }
    const ranges=mergeRanges(windows)
    let head=id+' '+d.rows.length+' rows '+d.note+' anchors='+JSON.stringify(located)
    let requested=ranges
    if(prior!==undefined){
      if(typeof prior!=='string'||!d.sent?.has(prior))throw Error('Range not sent for this snapshot. Omit prior.')
      const [lo,hi]=prior.split('-').map(Number)
      requested=[]
      const reused=[]
      for(const [a,b] of ranges){
        if(b<lo||hi<a){requested.push([a,b]);continue}
        if(a<lo)requested.push([a,lo-1])
        reused.push([Math.max(a,lo),Math.min(b,hi)])
        if(b>hi)requested.push([hi+1,b])
      }
      head+=' reuse='+JSON.stringify(reused)
    }
    const body=requested.map(([a,b])=>'['+a+':'+b+']\n'+this.show(id,a,b)).join('\n')
    return size(body)>65536?head+' exceeds 64 KiB; recall each range':head+'\n'+body
  }
  search(id,query='',limit=5,offset=0,take=0,prior) {
    if(Array.isArray(query)) return this.batch(id,query,take||1,prior)
    if(!Number.isInteger(take)||take<0||take>500||take&&!id) throw Error('Pass one snapshot id and take 1..500')
    if(typeof query!=='string'||query.length>256||!Number.isInteger(limit)||limit<1||limit>25||!Number.isInteger(offset)||offset<0) throw Error('Invalid query or page')
    query=fold(query.trim())
    const words=terms(query)
    const docs=id?[this.get(id)]:[...this.docs.values()]
    const hits=[]
    const headers=docs.map(d=>{
      const scores=new Map()
      if(query) {
        for(const key of words) {
          const found=d.index.get(key)||[]
          for(const i of found) scores.set(i,(scores.get(i)||0)+Math.log1p(d.rows.length/found.length))
        }
        d.rows.forEach((s,i)=>{
          if(fold(s).includes(query)) scores.set(i,(scores.get(i)||0)+30)
        })
      } else {
        d.rows.forEach((s,i)=>scores.set(i,0))
      }
      const symbols=new Set(d.symbols)
      for(const [i,base] of scores) {
        const vote=this.votes.get(d.id+'/'+query+'/'+(i+1))
        const learned=!query?0:vote===undefined?(this.memory?.weight(d,i,query)||0):vote*8
        hits.push({d,i,score:base+(symbols.has(i)?3:0)+learned})
      }
      return [d.id,cut(JSON.stringify(d.label),90),d.type,d.rows.length+' rows',d.note,
        d.type==='blender'?cut(JSON.stringify(d.header),400):''].filter(Boolean).join(' ')
    })
    hits.sort((a,b)=>b.score-a.score||a.i-b.i)
    if(take){
      const hit=hits[offset],d=docs[0]
      const head=d.id+' '+d.rows.length+' rows'+(d.note?' '+d.note:'')
      if(!hit) return head+' no result at offset '+offset+' of '+hits.length
      const start=hit.i+1,end=Math.min(d.rows.length,hit.i+take)
      const part=this.show(d.id,start,end)
      const title=head+' hit '+(offset+1)+'/'+hits.length+' rows '+start+'-'+end
      if(size(part)>65536)return title+' exceeds 64 KiB; recall a narrower range or raw'
      const sent=d.sent??=new Set()
      if(sent.size>=32)sent.delete(sent.values().next().value)
      sent.add(start+'-'+end)
      return title+'\n'+part
    }
    const page=hits.slice(offset,offset+limit)
    return [...headers,'preview '+page.length+'/'+hits.length+' hits offset='+offset,...page.map(({d,i})=>
      (docs.length>1?d.id+' ':'')+(i+1)+' '+cut(brief(d.type,d.rows[i]),160))].join('\n')
  }
}
module.exports={Context,parseRanges}
