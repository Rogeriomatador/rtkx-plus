'use strict'
const {ranges}=require('./evidence.cjs')
const {relations}=require('./relations.cjs')
const json=JSON.stringify
function smallest(choices,count){
  let best,score=Infinity
  const texts=choices.map(json)
  // Compare all candidates in the same unit. Avoid mixing token counts and bytes.
  const meter=count&&texts.every(s=>Buffer.byteLength(s)<=65536)
  for(let i=0;i<choices.length;i++){
    const n=meter?count(texts[i]):Buffer.byteLength(texts[i])
    if(n<score){score=n;best=choices[i]}
  }
  return best
}
// Numeric suffix runs retain width and punctuation, including leading zeros.
function sequence(values){
  const parts=values.map(x=>typeof x==='string'&&x.match(/^(.*?)(\d{1,12})$/))
  const runs=[]
  for(let i=0;i<values.length;){
    const m=parts[i]
    let j=i+1
    if(m)while(j<values.length&&values[j]===m[1]+String(+m[2]+j-i).padStart(m[2].length,'0'))j++
    if(j-i>=3)runs.push([m[1],m[2],j-i])
    else runs.push(...values.slice(i,j))
    i=j
  }
  return {runs}
}
function column(values,count){
  const groups=new Map()
  values.forEach((v,i)=>{
    const k=json(v)
    if(!groups.has(k))groups.set(k,{value:v,rows:[]})
    groups.get(k).rows.push(i+1)
  })
  if(groups.size===1)return {constant:values[0]}
  const choices=[{values}]
  if(groups.size<values.length)choices.push({byRow:[...groups.values()].map(g=>[ranges(g.rows),g.value])})
  if(values.every(x=>typeof x==='string'))choices.push(sequence(values))
  return smallest(choices,count)
}
function pack(rows,count){
  const keys=[...new Set(rows.flatMap(Object.keys))]
  if(keys.length>100||keys.length*rows.length>200000)return {records:rows}
  const columns=Object.create(null)
  for(const k of keys){
    const present=rows.map((x,i)=>Object.hasOwn(x,k)?i+1:0).filter(Boolean)
    const values=rows.map(x=>Object.hasOwn(x,k)?x[k]:null)
    if(k==='fullPath'&&rows.every(x=>typeof x.name==='string'&&typeof x.fullPath==='string'&&x.fullPath.endsWith('.'+x.name))){
      columns[k]={prefix:column(rows.map(x=>x.fullPath.slice(0,-x.name.length)),count),append:'name'}
    }else if(k==='parentName'&&rows.every(x=>typeof x.fullPath==='string'&&typeof x.parentName==='string'&&x.fullPath.split('.').at(-2)===x.parentName)){
      columns[k]={fromPath:'penultimate dot segment'}
    }else columns[k]=column(values,count)
    if(present.length!==rows.length)columns[k].present=ranges(present)
  }
  return smallest([{records:rows},{columns}],count)
}
function expand(c,n){
  if(Object.hasOwn(c,'constant'))return Array(n).fill(c.constant)
  if(c.values)return c.values
  if(c.runs)return c.runs.flatMap(x=>typeof x==='string'?[x]:Array.from({length:x[2]},(_,i)=>x[0]+String(+x[1]+i).padStart(x[1].length,'0')))
  const out=Array(n)
  for(const [spec,value] of c.byRow)for(const span of spec.split(',')){
    const [a,b=a]=span.split('-').map(Number)
    for(let i=a;i<=b;i++)out[i-1]=value
  }
  return out
}
function unpack({columns,records,n}){
  if(records)return records
  const rows=Array.from({length:n},()=>Object.create(null))
  for(const [k,c] of Object.entries(columns)){
    if(c.prefix||c.fromPath)continue
    const values=expand(c,n),mask=c.present?expand({byRow:[[c.present,true]]},n):null
    rows.forEach((r,i)=>{if(!mask||mask[i])r[k]=values[i]})
  }
  if(columns.fullPath?.prefix)expand(columns.fullPath.prefix,n).forEach((v,i)=>rows[i].fullPath=v+rows[i].name)
  if(columns.parentName?.fromPath)for(const row of rows)row.parentName=row.fullPath.split('.').at(-2)
  return rows.map(r=>({...r}))
}
function table(d,a,count){
  const {offset=0,limit=1000}=a
  if(!Number.isInteger(offset)||offset<0||offset>d.rows.length||!Number.isInteger(limit)||limit<1||limit>1000)
    throw Error('Invalid auto page')
  if(!d.safeNumbers){
    JSON.parse(d.raw.replace(/^RTKX_BLENDER_REPORT /,'').replace(/^Note: [^\n]*\n\s*/,''),(k,v,ctx)=>{
      if(typeof v==='number'&&(!Number.isFinite(v)||Object.is(v,-0)||(Number.isInteger(v)&&!Number.isSafeInteger(v))||
        (ctx.source!==json(v)&&ctx.source.replace(/[^\d]/g,'').length>15)))throw Error('Number may lose precision. Use raw.')
      return v
    })
    d.safeNumbers=true
  }
  let rows=d.rows.slice(offset,offset+limit).map(s=>JSON.parse(s))
  for(;;){
    const page={id:d.id,n:rows.length,offset,total:d.rows.length,...pack(rows,count)}
    if(d.note)page.warning=d.note
    if(d.type==='blender')page.header=d.header
    if(offset+rows.length<d.rows.length)page.next=offset+rows.length
    const text=json(page)
    if(Buffer.byteLength(text)<=65536){
      if(!require('node:util').isDeepStrictEqual(rows,unpack(JSON.parse(text))))
        throw Error('Round-trip mismatch. Use raw.')
      return text
    }
    if(rows.length<=1)throw Error('Large record. Request fields or recall raw.')
    rows=rows.slice(0,Math.ceil(rows.length/2))
  }
}
async function auto(d,a,memory,count){
  const q=a.query??''
  if(typeof q!=='string'||q.length>256)throw Error('Expected a short symbol name')
  if(d.type!=='lines'){
    if(a.fields){
      // Validate source numbers before projecting a subset as well.
      if(!d.safeNumbers)table(d,{limit:1},null)
      return require('./evidence.cjs').evidence(d,{...a,view:'group'})
    }
    if(q||a.prior)throw Error('Use fields for filtered records or receipts')
    return table(d,a,count)
  }
  if(a.fields||a.prior)throw Error('Fields and receipts require records')
  if(q){
    if(!/\.luau?\b|script_read/i.test(d.label))throw Error('Auto symbol lookup expects Luau')
    if(a.limit||a.offset)throw Error('Symbol lookup returns one exact definition')
    let span=memory?.span(d,q)
    if(!span){
      const {edges,warnings}=await relations(d)
      const matches=edges.filter(r=>r[2]==='defines'&&r[3]===q)
      if(warnings.length||matches.length!==1)throw Error('Missing, ambiguous or partial symbol. Inspect graph or raw.')
      span=[matches[0][0],matches[0][4]]
      memory?.saveSpan(d,q,...span)
    }
    const [start,end]=span,body=d.rows.slice(start-1,end).join('')
    if(Buffer.byteLength(body)>65536)return d.id+' recall rows '+start+'-'+end+' in parts'
    return d.id+' rows '+start+'-'+end+'\n'+body
  }
  const {digest,outline}=require('./outline.cjs')
  if(/\.log\b/i.test(d.label))return digest(d,a)
  if(d.bytes<384)return d.id+' raw\n'+d.raw
  const map=await outline(d,a)
  if(d.bytes>65536)return map
  return map.includes(' outline 0 symbols/')||Buffer.byteLength(map)>=d.bytes?d.id+' raw\n'+d.raw:map
}
module.exports={auto,pack,unpack}
