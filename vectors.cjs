'use strict'
// Optional column representations. Length lives in the enclosing page.
// All references are 0-based. Validate the expanded size before materializing text.
const {isDeepStrictEqual}=require('node:util')
const own=(o,k)=>Object.hasOwn(o,k)
function cycleLength(ids){
  // Longest proper border gives the shortest repeating period, even with a partial tail.
  const border=new Uint32Array(ids.length)
  for(let i=1;i<ids.length;i++){
    let j=border[i-1]
    while(j&&ids[i]!==ids[j])j=border[j-1]
    if(ids[i]===ids[j])j++
    border[i]=j
  }
  return ids.length-border.at(-1)
}
function affixes(strings){
  const first=strings[0]
  let a=first.length,b=first.length
  for(const s of strings){
    let i=0
    while(i<a&&first[i]===s[i])i++
    a=i
    i=0
    while(i<b&&i<s.length&&first[first.length-1-i]===s[s.length-1-i])i++
    b=i
  }
  for(const s of strings)b=Math.min(b,s.length-a)
  if(!first.slice(0,a).isWellFormed())a--
  if(!first.slice(first.length-b).isWellFormed())b--
  if(a+b<2)return
  return {prefix:first.slice(0,a),suffix:first.slice(first.length-b),parts:strings.map(s=>s.slice(a,s.length-b))}
}
function vector(values,count,initial={values}){
  const n=values.length
  if(n<2||n>4096)return initial
  const codes=[],dict=[],index=new Map()
  for(const value of values){
    const key=JSON.stringify(value)
    if(!index.has(key)){index.set(key,dict.length);dict.push(value)}
    codes.push(index.get(key))
  }
  const choices=[]
  if(dict.length===1)choices.push({constant:values[0]})
  else{
    if(dict.length<n){
      const period=cycleLength(codes)
      if(period<=n/2)choices.push({cycle:values.slice(0,period)})
      choices.push({dict,codes})
    }
    if(values.every(Number.isSafeInteger)){
      const start=values[0],step=values[1]-start
      if(Number.isSafeInteger(step)&&Number.isSafeInteger((n-1)*step)&&values.every((v,i)=>v===start+i*step))
        choices.push({start,step})
    }
    if(values.every(x=>typeof x==='string'&&x.isWellFormed())){
      const parts=affixes(values)
      if(parts)choices.push(parts)
    }
  }
  if(!choices.length)return initial
  let best=initial,cost=count(JSON.stringify(initial))
  for(const choice of choices){
    const size=count(JSON.stringify(choice))
    if(size>=cost)continue
    const restored=expandVector(choice,n)
    if(isDeepStrictEqual(restored,values)){best=choice;cost=size}
  }
  return best
}
function expandVector(c,n,maxBytes=Infinity){
  if(!c||typeof c!=='object'||Array.isArray(c)||!Number.isSafeInteger(n)||n<1||n>4096)
    throw Error('Invalid vector')
  const keys=Object.keys(c)
  const exact=(...names)=>keys.length===names.length&&names.every(k=>own(c,k))
  const integer=Number.isSafeInteger
  const array=Array.isArray
  let get
  if(exact('values')&&array(c.values)&&c.values.length===n)get=i=>c.values[i]
  else if(exact('constant'))get=()=>c.constant
  else if(exact('cycle')&&array(c.cycle)&&c.cycle.length>0&&c.cycle.length<=n)get=i=>c.cycle[i%c.cycle.length]
  else if(exact('dict','codes')&&array(c.dict)&&c.dict.length&&c.dict.length<=n&&array(c.codes)&&
    c.codes.length===n&&c.codes.every(i=>integer(i)&&i>=0&&i<c.dict.length))get=i=>c.dict[c.codes[i]]
  else if(exact('start','step')&&integer(c.start)&&integer(c.step)&&integer((n-1)*c.step)&&integer(c.start+(n-1)*c.step))
    get=i=>c.start+i*c.step
  else if(exact('prefix','suffix','parts')&&typeof c.prefix==='string'&&typeof c.suffix==='string'&&
    array(c.parts)&&c.parts.length===n&&c.parts.every(v=>typeof v==='string')){
    if((Buffer.byteLength(c.prefix)+Buffer.byteLength(c.suffix))*n>maxBytes)throw Error('Expanded vector too large')
    get=i=>c.prefix+c.parts[i]+c.suffix
  }else throw Error('Invalid vector encoding')
  const values=[]
  let used=0
  for(let i=0;i<n;i++){
    const value=get(i)
    if(maxBytes!==Infinity){
      used+=Buffer.byteLength(typeof value==='string'?value:JSON.stringify(value))
      if(used>maxBytes)throw Error('Expanded vector too large')
    }
    values.push(value)
  }
  return values
}
module.exports={vector,expandVector}
