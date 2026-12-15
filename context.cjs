'use strict'
const {digest}=require('./rtkx.cjs')
const size=Buffer.byteLength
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
function build(raw,label) {
  if(typeof raw!=='string'||size(raw)>4194304||raw.includes('\0')) throw Error('Expected UTF-8 text up to 4 MiB')
  const {type,note,header,rows}=parse(raw)
  if(rows.length>100000) throw Error('Limit 100000 records')
  const index=new Map(), symbols=[]
  let entries=0
  rows.forEach((row,i)=>{
    if(/^\s*(?:\d+\s*[:|→]?\s*)?(?:(?:local|export|async|pub)\s+)*(?:function\s+[\w.:]+|[\w.:]+\s*=\s*function\b|def\s|class\s|type\s|#{1,5}\s)/.test(row)) symbols.push(i)
    for(const key of terms(row)) {
      if(++entries>400000) throw Error('Index too large. Split input.')
      if(!index.has(key)) index.set(key,[])
      index.get(key).push(i)
    }
  })
  return {id:digest(label+'\0'+raw),label,type,note,header,rows,index,symbols,raw}
}
class Context {
  docs=new Map()
  votes=new Map()
  put(raw,label) {
    const d=build(raw,label)
    this.docs.delete(d.id)
    if(this.docs.size>=6) this.drop(this.docs.keys().next().value)
    this.docs.set(d.id,d)
    return d
  }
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
    if(!Number.isInteger(row)||!d.rows[row-1]||![1,-1].includes(value)||!query?.trim()) throw Error('Expected row, query and vote +/-1')
    if(this.votes.size>=500) this.votes.delete(this.votes.keys().next().value)
    this.votes.set(id+'/'+fold(query)+'/'+row,value)
    return 'Feedback saved for this snapshot and query in this session.'
  }
  show(id,start=1,end=start) {
    const d=this.get(id)
    if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>d.rows.length) throw Error('Invalid inclusive range')
    return d.rows.slice(start-1,end).join(d.type==='lines'?'':'\n')
  }
  search(id,query='',limit=5,offset=0) {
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
        const vote=this.votes.get(d.id+'/'+query+'/'+(i+1))||0
        hits.push({d,i,score:base+(symbols.has(i)?3:0)+vote*1000})
      }
      return [d.id,cut(JSON.stringify(d.label),90),d.type,d.rows.length+' rows',d.note,
        d.type==='blender'?cut(JSON.stringify(d.header),400):''].filter(Boolean).join(' ')
    })
    hits.sort((a,b)=>b.score-a.score||a.i-b.i)
    const page=hits.slice(offset,offset+limit)
    return [...headers,'preview '+page.length+'/'+hits.length+' hits offset='+offset,...page.map(({d,i})=>
      (docs.length>1?d.id+' ':'')+(i+1)+' '+cut(brief(d.type,d.rows[i]),160))].join('\n')
  }
}
module.exports={Context}
