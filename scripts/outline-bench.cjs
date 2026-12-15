'use strict'
// Measures a common task: find one function in a file and read it exactly.
// Baseline sends the whole file. RTKX sends the outline, then recalls the chosen rows.
// Usage: node scripts/outline-bench.cjs FILE SYMBOL [FILE SYMBOL ...]
const fs=require('node:fs')
const path=require('node:path')
const {Context}=require('../context.cjs')
const {outline,digest}=require('../outline.cjs')
const enc=require('js-tiktoken').getEncoding('o200k_base')
const count=s=>enc.encode(s,[],[]).length
async function main(args){
  const rows=[]
  for(let i=0;i<args.length;i+=2){
    const file=args[i],symbol=args[i+1]
    const raw=fs.readFileSync(file,'utf8')
    const ctx=new Context()
    const d=ctx.put(raw,file)
    let view,request
    if(symbol==='@digest'){
      view=digest(d)
      request=JSON.stringify({name:'rtkx',arguments:{op:'capture',file:path.basename(file),view:'digest'}})
      rows.push({file:path.basename(file),task:'digest',full:count(raw),rtkx:count(request)+count(view)})
      continue
    }
    view=await outline(d,{limit:400})
    const line=view.split('\n').find(s=>s.includes(symbol))
    if(!line)throw Error('Symbol not in outline: '+symbol)
    const [start,end]=line.trim().split(' ')[0].replace('~','').split('-').map(Number)
    const body=ctx.show(d.id,start,end)
    if(!body.includes(symbol))throw Error('Recalled rows do not contain '+symbol)
    request=JSON.stringify({name:'rtkx',arguments:{op:'capture',file:path.basename(file),view:'outline'}})+
      JSON.stringify({name:'rtkx',arguments:{op:'recall',id:d.id,start,end}})
    rows.push({file:path.basename(file),task:symbol,full:count(raw),rtkx:count(request)+count(view)+count(body)})
  }
  const full=rows.reduce((n,r)=>n+r.full,0),used=rows.reduce((n,r)=>n+r.rtkx,0)
  for(const r of rows)r.saved=((1-r.rtkx/r.full)*100).toFixed(1)+'%'
  console.table(rows)
  console.log(JSON.stringify({encoding:'o200k_base',full,rtkx:used,saved:((1-used/full)*100).toFixed(1)+'%'}))
}
main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1})
