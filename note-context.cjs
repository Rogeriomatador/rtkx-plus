'use strict'
const {tokenCount}=require('./token-counter.cjs')
function noteContext(notes,{title,budget=800,depth=1,backlinks=false,priority=''}={}){
  if(typeof priority!=='string'||priority.length>100||!Number.isInteger(budget)||budget<16||budget>32768||![0,1,2,3].includes(depth)||typeof backlinks!=='boolean')
    throw Error('Parâmetros inválidos')
  const byName=new Map(notes.map(n=>[n.title.toLowerCase(),n]))
  const root=notes.find(n=>n.title===title)
  if(!root)throw Error('Selecione uma nota')
  const out=new Map(),incoming=new Map()
  for(const n of notes){
    const links=new Set()
    for(const [,label] of n.body.matchAll(/\[\[([^\]\n]+)\]\]/gu)){
      const other=byName.get(label.trim().toLowerCase())
      if(!other)continue
      links.add(other)
      if(!incoming.has(other))incoming.set(other,new Set())
      incoming.get(other).add(n)
    }
    out.set(n,links)
  }
  const queue=[[root,0]],seen=new Set([root])
  for(const [n,d] of queue){
    if(d>=depth)continue
    const neighbors=[...out.get(n)]
    if(backlinks)neighbors.push(...incoming.get(n)||[])
    for(const child of neighbors)if(!seen.has(child)){
      seen.add(child);queue.push([child,d+1])
    }
  }
  // Preserve the seed and all candidates. Prioritize literal matches without sending a query anywhere.
  const term=priority.trim().toLowerCase()
  if(term){
    const rank=new Map(queue.map(([n])=>[n,n===root?3:n.title.toLowerCase().includes(term)?2:n.body.toLowerCase().includes(term)?1:0]))
    queue.sort(([a],[b])=>rank.get(b)-rank.get(a))
  }
  const format=n=>'## '+n.title+'\n'+n.body
  const baseline=tokenCount(notes.map(format).join('\n\n'))
  const included=[],over=[],outside=notes.filter(n=>!seen.has(n)).map(n=>n.title)
  let text='',tokens=0
  for(const [n] of queue){
    const candidate=text?text+'\n\n'+format(n):format(n)
    const size=tokenCount(candidate)
    if(size>budget||(!text&&n!==root)){over.push(n.title);continue}
    included.push(n.title);text=candidate;tokens=size
  }
  return {baseline,tokens,text,included,over,outside}
}
module.exports={noteContext}
