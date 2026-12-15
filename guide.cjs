'use strict'
const cards=require('./guides.json')
const words=s=>new Set(s.normalize('NFKD').toLowerCase().match(/[a-z0-9]+/g)?.filter(k=>k.length>1&&!['de','da','para','do','the','como','em','com','no','na'].includes(k))||[])
function guide(query,limit=2) {
  if(!Number.isInteger(limit)||limit<1||limit>8||typeof query!=='string'||query.length>256) throw Error('Expected query and limit 1..8')
  const requested=words(query)
  const data=cards.map(c=>({c,keys:words(c.tags+' '+c.id)}))
  const ranked=data.map(({c,keys})=>{
    let score=0
    for(const w of requested) if(keys.has(w)) score+=1/data.filter(d=>d.keys.has(w)).length
    return {c,score}
  }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score)
  return ranked.slice(0,limit).map(({c})=>[c.id,c.question,c.method,c.check,c.source].join('\n')).join('\n\n')||
    'No matching guide. Check the current project and official documentation.'
}
module.exports={guide}
