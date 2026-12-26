'use strict'
const {ranges}=require('./evidence.cjs')
const {relations}=require('./relations.cjs')
const json=JSON.stringify
function smallest(choices,count){
  let best,score=Infinity
  const texts=choices.map(json)
  // Compare all candidates in the same unit. Avoid mixing token counts and bytes.
  const meter=count&&texts.some(s=>Buffer.byteLength(s)<=65536)
  for(let i=0;i<choices.length;i++){
    const bytes=Buffer.byteLength(texts[i])
    if(meter&&bytes>65536)continue
    const n=meter?count(texts[i]):bytes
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
function column(values,count,adaptive,depth=0){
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
  const base=smallest(choices,count)
  if(!adaptive)return base
  const direct=Buffer.byteLength(json(values))>65536?base:
    require('./vectors.cjs').vector(values,count??Buffer.byteLength,base)
  // Preserve nested object boundaries and fixed-width tuples (e.g. XYZ).
  // Stop after three levels and measure each candidate against the flat one.
  if(depth>=3||values.length<4)return direct
  const nonNull=values.filter(v=>v!==null)
  if(nonNull.length<4||!nonNull.every(v=>typeof v==='object'))return direct
  let nested
  if(nonNull.every(v=>!Array.isArray(v))){
    const table=pack(nonNull,count,true,depth+1)
    if(table.records)return direct
    nested={nested:table}
  }else{
    const width=nonNull[0].length
    if(!width||width>16||!nonNull.every(v=>Array.isArray(v)&&v.length===width))return direct
    nested={items:Array.from({length:width},(_,i)=>column(nonNull.map(v=>v[i]),count,true,depth+1))}
  }
  if(nonNull.length<values.length)
    nested.nonNull=ranges(values.flatMap((v,i)=>v===null?[]:[i+1]))
  return smallest([direct,nested],count)
}
function pack(rows,count,adaptive=false,depth=0){
  const keys=[...new Set(rows.flatMap(Object.keys))]
  if(keys.length>100||keys.length*rows.length>200000)return {records:rows}
  const columns=Object.create(null)
  for(const k of keys){
    const present=rows.map((x,i)=>Object.hasOwn(x,k)?i+1:0).filter(Boolean)
    const values=rows.map(x=>Object.hasOwn(x,k)?x[k]:null)
    if(k==='fullPath'&&rows.every(x=>typeof x.name==='string'&&typeof x.fullPath==='string'&&x.fullPath.endsWith('.'+x.name))){
      columns[k]={prefix:column(rows.map(x=>x.fullPath.slice(0,x.fullPath.length-x.name.length)),count,adaptive),append:'name'}
    }else if(k==='parentName'&&rows.every(x=>typeof x.fullPath==='string'&&typeof x.parentName==='string'&&x.fullPath.split('.').at(-2)===x.parentName)){
      columns[k]={fromPath:'penultimate dot segment'}
    }else columns[k]=column(values,count,adaptive,depth)
    if(present.length!==rows.length)columns[k].present=ranges(present)
  }
  const choices=[{records:rows},{columns}]
  if(adaptive&&keys.length&&rows.every(row=>Object.keys(row).length===keys.length))
    choices.push({keys,cells:rows.map(row=>keys.map(k=>row[k]))})
  return smallest(choices,count)
}
function expand(c,n){
  if(Object.hasOwn(c,'constant'))return Array(n).fill(c.constant)
  if(c.values)return c.values
  if(c.nested||c.items){
    const mask=c.nonNull?expand({byRow:[[c.nonNull,true]]},n):null
    const size=mask?mask.filter(Boolean).length:n
    let values
    if(c.nested)values=unpack({...c.nested,n:size})
    else{
      const items=c.items.map(item=>expand(item,size))
      values=Array.from({length:size},(_,i)=>items.map(col=>col[i]))
    }
    if(!mask)return values
    let j=0
    return Array.from({length:n},(_,i)=>mask[i]?values[j++]:null)
  }
  if(c.runs)return c.runs.flatMap(x=>typeof x==='string'?[x]:Array.from({length:x[2]},(_,i)=>x[0]+String(+x[1]+i).padStart(x[1].length,'0')))
  if(!c.byRow){
    const {present,...vector}=c
    return require('./vectors.cjs').expandVector(vector,n,4194304)
  }
  const out=Array(n)
  for(const [spec,value] of c.byRow)for(const span of spec.split(',')){
    const [a,b=a]=span.split('-').map(Number)
    for(let i=a;i<=b;i++)out[i-1]=value
  }
  return out
}
function unpack({columns,records,n,keys,cells}){
  if(records)return records
  if(cells)return cells.map(row=>Object.fromEntries(keys.map((k,i)=>[k,row[i]])))
  const rows=Array.from({length:n},()=>Object.create(null))
  for(const [k,c] of Object.entries(columns)){
    if(c.append==='name'||c.fromPath)continue
    const values=expand(c,n),mask=c.present?expand({byRow:[[c.present,true]]},n):null
    rows.forEach((r,i)=>{if(!mask||mask[i])r[k]=values[i]})
  }
  if(columns.fullPath?.append==='name')expand(columns.fullPath.prefix,n).forEach((v,i)=>rows[i].fullPath=v+rows[i].name)
  if(columns.parentName?.fromPath)for(const row of rows)row.parentName=row.fullPath.split('.').at(-2)
  return rows.map(r=>({...r}))
}
function table(d,a,count,adaptive=false){
  const {offset=0,limit=1000}=a
  if(!Number.isInteger(offset)||offset<0||offset>d.rows.length||!Number.isInteger(limit)||limit<1||limit>1000)
    throw Error('Invalid auto page')
  if(!d.safeNumbers)require('./records.cjs').validateScene(d)
  let rows=d.rows.slice(offset,offset+limit).map(s=>JSON.parse(s))
  for(;;){
    const page={id:d.id,n:rows.length,offset,total:d.rows.length,...pack(rows,count,adaptive)}
    if(d.note)page.warning=d.note
    if(d.type==='blender')page.header=d.header
    if(offset+rows.length<d.rows.length)page.next=offset+rows.length
    const text=json(page)
    const fitsBytes=Buffer.byteLength(text)<=65536
    if(fitsBytes&&(a.budgetTokens===undefined||count(text)<=a.budgetTokens)){
      if(!require('node:util').isDeepStrictEqual(rows,unpack(JSON.parse(text))))
        throw Error('Round-trip mismatch. Use raw.')
      return text
    }
    if(rows.length<=1)throw Error(fitsBytes?'Record and metadata exceed budgetTokens. Increase budget or request fields.':'Large record. Request fields or recall raw.')
    rows=rows.slice(0,Math.ceil(rows.length/2))
  }
}
async function auto(d,a,memory,count){
  const q=a.query??''
  if(!Array.isArray(q)&&(typeof q!=='string'||q.length>256))throw Error('Expected a short symbol name')
  if(d.type!=='lines'){
    if(a.fields){
      // Validate source numbers before projecting a subset as well.
      require('./records.cjs').validateScene(d)
      return require('./evidence.cjs').evidence(d,{...a,view:'group'})
    }
    if(q.length||a.prior)throw Error('Use fields for filtered records or receipts')
    return table(d,a,count)
  }
  const raw=()=>d.id+' raw\n'+d.raw
  const smaller=(candidate,measure)=>{
    if(d.bytes>65536||a.offset!==undefined||a.limit!==undefined)return candidate
    const original=raw(),cost=measure??Buffer.byteLength
    return cost(candidate)<cost(original)?candidate:original
  }
  if(/\.(jsonl|ndjson)$/i.test(d.label)||(/\.json$/i.test(d.label)&&d.raw.trimStart().startsWith('['))){
    const {objects,records}=require('./records.cjs')
    if(a.fields)return records(d,a)
    if(!q.length&&a.prior===undefined){
      if(d.bytes<384&&a.limit===undefined&&a.offset===undefined)return raw()
      let source
      // Invalid/non-object data can still be inspected as text. Never normalize it.
      try{source=objects(d)}catch(e){if(a.limit!==undefined||a.offset!==undefined)throw e}
      if(source){
        const measure=count??require('./context-governor.cjs').tokenCount
        return smaller(table(source,a,measure,true),measure)
      }
    }
  }
  const godot=require('./godot.cjs')
  if(godot.isScene(d)&&!q.length){
    if(a.fields)return require('./records.cjs').records(d,a)
    if(a.prior===undefined){
      if(d.bytes<384&&a.limit===undefined&&a.offset===undefined)return raw()
      const measure=count??require('./context-governor.cjs').tokenCount
      // Unusual syntax and very large embedded data fall through to the outline or the original text.
      try{godot.sections(d)}catch(e){if(d.bytes<=65536)return raw()}
      let packed
      try{packed=table(godot.scene(d),a,measure,true)}catch(e){if(a.limit!==undefined||a.offset!==undefined)throw e}
      if(packed)return smaller(packed,measure)
    }
  }
  if(a.fields||a.prior)throw Error('Fields and receipts require records')
  if(q.length){
    if(a.limit||a.offset)throw Error('Symbol lookup returns one exact definition')
    const luau=/\.luau?\b|script_read/i.test(d.label)
    if(Array.isArray(q)||(!luau&&!godot.isGodot(d)))return require('./symbol.cjs').inFile(d,q)
    let span=godot.isGodot(d)?godot.find(d,q):memory?.span(d,q)
    if(!span){
      const {edges,warnings}=await relations(d)
      const matches=edges.filter(r=>r[2]==='defines'&&r[3]===q)
      // A short name still finds Module.name, and several matches are listed with their rows.
      // After a partial parse the end is an estimate, which that reply marks with ~.
      if(warnings.length||matches.length!==1)return require('./symbol.cjs').inFile(d,q)
      span=[matches[0][0],matches[0][4]]
      memory?.saveSpan(d,q,...span)
    }
    const [start,end]=span,body=d.rows.slice(start-1,end).join('')
    if(Buffer.byteLength(body)>65536)return d.id+' recall rows '+start+'-'+end+' in parts'
    return d.id+' rows '+start+'-'+end+'\n'+body
  }
  const {digest,outline}=require('./outline.cjs')
  if(/\.log\b/i.test(d.label))return digest(d,a)
  if(d.bytes<384)return raw()
  const map=await outline(d,a)
  if(d.bytes>65536)return map
  return map.includes(' outline 0 symbols/')?raw():smaller(map,count)
}
module.exports={auto,pack,unpack,table}
