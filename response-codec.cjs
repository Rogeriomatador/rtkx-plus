'use strict'
// Reversible encoding for ordinary text-only MCP results. No execution or network.
const {isDeepStrictEqual}=require('node:util')
const {tokenCount}=require('./context-governor.cjs')
const {vector,expandVector}=require('./vectors.cjs')
const ADAPTIVE='rtkx-result-v2'
const MAX=128*1024,ROWS=4096,FORMAT='rtkx-result-v1'
const size=Buffer.byteLength
function exactKeys(obj,keys){return obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k))}
function textResult(text){return {content:[{type:'text',text}]}}
function encode(raw,count=tokenCount,adaptive=false){
  if(typeof raw!=='string')throw Error('Expected JSON text')
  if(size(raw)>MAX)return raw
  let result
  try{result=JSON.parse(raw)}catch{return raw}
  // Refuse duplicate keys, noncanonical numbers, and extra outer metadata.
  if(!exactKeys(result,['content'])||
    !Array.isArray(result.content)||result.content.length!==1||
    !exactKeys(result.content[0],['type','text'])||result.content[0].type!=='text'||
    typeof result.content[0].text!=='string'||raw!==JSON.stringify(textResult(result.content[0].text)))return raw
  const text=result.content[0].text,candidates=[]
  const lines=text.match(/[^\n]*\n|[^\n]+$/g)||[]
  if(lines.length<=ROWS){
    const runs=[]
    for(const line of lines){
      const last=runs.at(-1)
      if(last&&last[1]===line)last[0]++
      else runs.push([1,line])
    }
    if(runs.length<lines.length)candidates.push({format:FORMAT,encoding:'line-runs',runs})
    if(adaptive&&lines.length>1)
      candidates.push({format:ADAPTIVE,encoding:'lines',n:lines.length,column:vector(lines,count)})
  }
  try{
    const rows=JSON.parse(text)
    if(Array.isArray(rows)&&rows.length>0&&rows.length<=1000&&JSON.stringify(rows)===text&&
      rows.every(r=>r&&typeof r==='object'&&!Array.isArray(r))){
      const keys=Object.keys(rows[0])
      // Uniform ordered keys only. Never equate missing and null.
      if(keys.length>0&&keys.length<=100&&rows.length*keys.length<=20000&&
        rows.every(r=>isDeepStrictEqual(Object.keys(r),keys))){
        candidates.push({format:FORMAT,encoding:'table',keys,rows:rows.map(r=>keys.map(k=>r[k]))})
        if(adaptive)candidates.push({format:ADAPTIVE,encoding:'columns',n:rows.length,keys,
          columns:keys.map(k=>vector(rows.map(r=>r[k]),count))})
      }
    }
  }catch{}
  if(!candidates.length)return raw
  let best=raw,bestTokens=count(raw)
  for(const c of candidates){
    const encoded=JSON.stringify(c)
    if(size(encoded)>MAX)continue
    try{
      if(expand(encoded)!==raw)continue
      const n=count(encoded)
      if(n<bestTokens){best=encoded;bestTokens=n}
    }catch{}
  }
  return best
}
function expand(raw){
  if(typeof raw!=='string'||size(raw)>MAX)throw Error('Encoded result exceeds 128 KiB')
  const p=JSON.parse(raw)
  if(p?.format!==FORMAT&&p?.format!==ADAPTIVE)return raw
  let text=''
  if(p.format===ADAPTIVE){
    if(p.encoding==='lines'&&exactKeys(p,['format','encoding','n','column'])){
      const lines=expandVector(p.column,p.n,MAX)
      if(!lines.every(x=>typeof x==='string'))throw Error('Invalid text lines')
      text=lines.join('')
    }else if(p.encoding==='columns'&&exactKeys(p,['format','encoding','n','keys','columns'])&&
      Number.isSafeInteger(p.n)&&p.n>=1&&p.n<=1000&&Array.isArray(p.keys)&&Array.isArray(p.columns)&&
      p.keys.length>0&&p.keys.length<=100&&p.keys.length*p.n<=20000&&p.keys.length===p.columns.length&&
      p.keys.every(k=>typeof k==='string')&&new Set(p.keys).size===p.keys.length){
      const rows=Array.from({length:p.n},()=>Object.create(null))
      let left=MAX-2-(p.n-1)-2*p.n
      for(const [j,k] of p.keys.entries()){
        left-=(size(JSON.stringify(k))+1+(j?1:0))*p.n
        if(left<0)throw Error('Expanded table exceeds 128 KiB')
        const values=expandVector(p.columns[j],p.n,left)
        for(let i=0;i<p.n;i++){
          left-=size(JSON.stringify(values[i]))
          if(left<0)throw Error('Expanded table exceeds 128 KiB')
          rows[i][k]=values[i]
        }
      }
      text=JSON.stringify(rows)
    }else throw Error('Invalid adaptive result')
  }else if(p.encoding==='line-runs'&&exactKeys(p,['format','encoding','runs'])&&Array.isArray(p.runs)&&p.runs.length<=ROWS){
    let n=0,bytes=0
    const parts=[]
    for(const run of p.runs){
      if(!Array.isArray(run)||run.length!==2||!Number.isSafeInteger(run[0])||run[0]<1||
        typeof run[1]!=='string'||(n+=run[0])>ROWS||(bytes+=size(run[1])*run[0])>MAX)
        throw Error('Invalid or oversized line run')
      parts.push(run[1].repeat(run[0]))
    }
    text=parts.join('')
  }else if(p.encoding==='table'&&exactKeys(p,['format','encoding','keys','rows'])&&Array.isArray(p.keys)&&
    p.keys.length>0&&p.keys.length<=100&&p.keys.every(k=>typeof k==='string')&&new Set(p.keys).size===p.keys.length&&
    Array.isArray(p.rows)&&p.rows.length<=1000&&p.rows.length*p.keys.length<=20000){
    const rows=[]
    let bytes=2
    for(const row of p.rows){
      if(!Array.isArray(row)||row.length!==p.keys.length)throw Error('Invalid table row')
      const obj=Object.fromEntries(p.keys.map((k,i)=>[k,row[i]]))
      const serialized=JSON.stringify(obj)
      bytes+=size(serialized)+1
      if(bytes>MAX)throw Error('Expanded table exceeds 128 KiB')
      rows.push(serialized)
    }
    text='['+rows.join(',')+']'
  }else throw Error('Unknown or invalid result encoding')
  const output=JSON.stringify(textResult(text))
  if(size(output)>MAX)throw Error('Expanded result exceeds 128 KiB')
  return output
}
module.exports={encode,expand,encodeAdaptive:(raw,count)=>encode(raw,count,true)}
