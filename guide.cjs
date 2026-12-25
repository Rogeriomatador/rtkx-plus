'use strict'
const cards=require('./guides.json')
const SKIP=new Set(['de','da','do','das','dos','para','the','como','em','com','no','na','um','uma','que','and','for','to','of','in','is','my','meu','minha','por','ao','os','as','se','fazer','criar','make'])
const {first:same}=require('./synonyms.cjs')
const ENGINES=['roblox','godot','blender']
const words=s=>new Set((s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/[a-z0-9]+/g)??[]).filter(k=>k.length>1&&!SKIP.has(k)).map(k=>same.get(k)??k))
// "explosoes" finds "explosao", "importado" finds "importar".
const near=(a,b)=>{const n=Math.min(a.length,b.length);return n>=6&&Math.abs(a.length-b.length)<=4&&a.slice(0,Math.max(6,n-3))===b.slice(0,Math.max(6,n-3))}
const data=cards.map(c=>({c,keys:words(c.tags+' '+c.id),text:words(c.question+' '+c.method)}))
function guide(query,limit=2) {
  if(query===undefined)return 'Query one of: '+cards.map(c=>c.id).join(', ')
  if(!Number.isInteger(limit)||limit<1||limit>8||typeof query!=='string'||query.length>256) throw Error('Expected query and limit 1..8')
  const requested=words(query),engines=ENGINES.filter(e=>requested.has(e)),exact=query.trim()
  const hit=(set,w)=>set.has(w)?1:[...set].some(k=>near(k,w))?.7:0
  const ranked=data.map(({c,keys,text})=>{
    const own=ENGINES.filter(e=>keys.has(e))
    // A card for another engine would be wrong advice.
    if(engines.length&&own.length&&!own.some(e=>engines.includes(e)))return {c,score:0}
    let score=c.id===exact?100:0
    for(const w of requested){
      const found=hit(keys,w)
      if(found)score+=found/data.filter(d=>d.keys.has(w)).length||found/data.length
      else if(hit(text,w))score+=.5/data.length
    }
    return {c,score}
  }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score)
  return ranked.slice(0,limit).map(({c})=>[c.id,c.question,c.method,c.check,c.source].join('\n')).join('\n\n')||
    'No matching guide. Check the current project and official documentation.'
}
module.exports={guide}
