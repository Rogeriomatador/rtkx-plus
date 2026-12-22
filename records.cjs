'use strict'
const {tokenCount,validateBudget}=require('./context-governor.cjs')
const {evidence}=require('./evidence.cjs')
// Source snapshots are immutable. Release normalized rows with the snapshot.
// Keep at most 512 KiB of input and 10,000 rows per cached JSON/JSONL file.
const normalized=new WeakMap()

// Count keys in the input, before JSON.parse collapses duplicate names.
// The parser itself checks grammar; only unquoted colons can introduce members.
function members(raw){
  let quoted=false,n=0
  for(let i=0;i<raw.length;i++){
    if(quoted&&raw[i]==='\\')i++
    else if(raw[i]==='"')quoted=!quoted
    else if(!quoted&&raw[i]===':')n++
  }
  return n
}
function decimal(text){
  const [mantissa,power='0']=text.toLowerCase().split('e')
  const fraction=mantissa.split('.')[1]?.length??0
  const digits=mantissa.replace('.','').replace(/^-?0*/,'')
  if(!digits)return '0'
  const base=digits.replace(/0+$/,'')
  return base+'e'+(Number(power)-fraction+digits.length-base.length)
}
function parseRecordsJson(text){
  let keys=0
  const data=JSON.parse(text,(k,v,ctx)=>{
    if(typeof v==='number'&&(!Number.isFinite(v)||Object.is(v,-0)||
       (Number.isInteger(v)&&!Number.isSafeInteger(v))||
       (ctx.source!==String(v)&&(ctx.source.length>128||decimal(ctx.source)!==decimal(String(v))))))
      throw Error('Number may lose precision. Use raw.')
    if(v&&typeof v==='object'&&!Array.isArray(v))keys+=Object.keys(v).length
    return v
  })
  if(keys!==members(text))throw Error('Duplicate JSON key. Use raw.')
  return data
}
function validateScene(d){
  if(d.safeNumbers)return
  const data=parseRecordsJson(d.raw.replace(/^RTKX_BLENDER_REPORT /,'').replace(/^Note: [^\n]*\n\s*/,''))
  if(d.type==='blender'&&data.objects_shown.some(v=>!v||typeof v!=='object'||Array.isArray(v)))
    throw Error('Expected Blender objects. Use raw.')
  d.safeNumbers=true
}
function objects(d){
  if(d.type!=='lines'){
    validateScene(d)
    return d
  }
  if(require('./godot.cjs').isScene(d))return require('./godot.cjs').scene(d)
  if(normalized.has(d))return normalized.get(d)
  const source=d.raw.replace(/^\uFEFF/,'')
  let rows
  try{
    if(source.trimStart().startsWith('['))rows=parseRecordsJson(source)
    else{
      const lines=source.split(/\r?\n/)
      if(lines.at(-1)==='')lines.pop()
      if(!lines.length)throw Error('Expected JSON records')
      rows=lines.map(parseRecordsJson)
    }
  }catch(e){
    if(e instanceof SyntaxError)throw Error('Expected a JSON array or one object per line. Use raw.')
    throw e
  }
  if(!Array.isArray(rows)||rows.length>100000||rows.some(x=>!x||typeof x!=='object'||Array.isArray(x)))
    throw Error('Expected up to 100000 objects in a JSON array or JSONL file')
  // Only the view is record-oriented. Never mutate the physical source snapshot.
  const parsed={...d,type:'json',rows:rows.map(x=>JSON.stringify(x)),safeNumbers:true}
  if(d.bytes<=524288&&rows.length<=10000)normalized.set(d,parsed)
  return parsed
}
async function records(d,a={}){
  if(a.budgetTokens!==undefined){
    validateBudget(a.budgetTokens)
    if(a.fields!==undefined)throw Error('Use records budgetTokens without fields')
  }
  if(a.fields===undefined&&(a.query!==undefined||a.prior!==undefined))
    throw Error('Use records filters and receipts with fields')
  const source=objects(d)
  if(a.fields!==undefined)return evidence(source,{...a,view:'group'})
  return require('./auto.cjs').table(source,a,tokenCount,true)
}
module.exports={records,parseRecordsJson,validateScene,objects}
