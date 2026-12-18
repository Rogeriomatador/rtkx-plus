'use strict'
// Only inspect bounded headers below the explicitly configured project.
const fs=require('node:fs'),path=require('node:path')
const normalize=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
const words=s=>normalize(s).match(/[\p{L}\p{N}]+/gu)||[]
function header(file){
  const fd=fs.openSync(file,'r')
  try{
    const buf=Buffer.alloc(4096)
    const text=buf.toString('utf8',0,fs.readSync(fd,buf,0,buf.length,0)).replace(/^\uFEFF/,'')
    const front=text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1]
    if(!front)return
    const field=k=>front.match(new RegExp('^'+k+':[ \\t]*([^\\r\\n]+)','m'))?.[1].trim().replace(/^(['"])(.*)\1$/,'$2')
    // Parse only indented block text. Stop at the next key, never search the skill body.
    const name=field('name')
    let description=field('description')
    if(/^[|>][+-]?$/.test(description)){
      const rows=front.split(/\r?\n/),at=rows.findIndex(line=>line.startsWith('description:'))
      const block=[]
      for(const row of rows.slice(at+1)){
        if(row.trim()&&!/^ +/.test(row))break
        if(row.trim())block.push(row.trim())
      }
      description=block.join(' ')
    }
    if(!name||!description||/^[|>]/.test(description)||name.length>100)return
    return {name,description}
  }finally{fs.closeSync(fd)}
}
// This is a lexical heuristic, not a calibrated probability of task success.
// Narrow only for an unambiguous exact name. An exploratory benchmark found
// that lexical margins and three-item pages caused costly wrong reads.
function adaptiveLimit(matches,terms,offset){
  if(!terms.length||offset)return 5
  const [top,next]=matches
  if(!top||!next)return 1
  return top.exact&&!next.exact?1:5
}
function findSkills(ws,{query='',limit,offset=0,budgetTokens}={},adaptive=false){
  const explicitLimit=limit!==undefined
  if(!explicitLimit)limit=5
  if(!ws||typeof query!=='string'||query.length>160||!Number.isInteger(limit)||limit<1||limit>10||
     !Number.isInteger(offset)||offset<0||offset>512)throw Error('Use project root, query up to 160 chars and limit 1..10')
  if(budgetTokens!==undefined&&(!Number.isInteger(budgetTokens)||budgetTokens<64||budgetTokens>16384))
    throw Error('Skill budgetTokens: 64..16384')
  const matches=[],terms=[...new Set(words(query))]
  let skipped=0,seen=0
  for(const dir of ['skills','.agents/skills','.claude/skills','.codex/skills']){
    const folder=path.join(ws.root,dir)
    if(!fs.existsSync(folder))continue
    if(path.relative(folder,fs.realpathSync(folder))!==''||!fs.statSync(folder).isDirectory()){skipped++;continue}
    const entries=fs.readdirSync(folder,{withFileTypes:true})
    for(const item of entries){
      if(item.isSymbolicLink()){skipped++;continue}
      if(!item.isDirectory())continue
      if(++seen>512)throw Error('More than 512 skill folders. Narrow the project root.')
      const file=dir+'/'+item.name+'/SKILL.md'
      let meta
      try{
        const resolved=ws.resolve(file)
        if(path.relative(path.join(ws.root,file),resolved)!==''){skipped++;continue}
        meta=header(resolved)
      }catch{skipped++;continue}
      if(!meta){skipped++;continue}
      const {name,description}=meta
      const title=new Set(words(name)),body=new Set(words(description))
      // One vote per distinct term. Repeating a keyword cannot inflate the rank.
      const score=terms.reduce((n,w)=>n+(title.has(w)?4:body.has(w)?1:0),0)
      const exact=normalize(name)===normalize(query.trim())
      if(query.trim()&&!score&&!exact)continue
      matches.push({file,name,description:Array.from(description).slice(0,180).join(''),score:score+(exact?1000:0),exact})
    }
  }
  matches.sort((a,b)=>b.score-a.score||a.file.localeCompare(b.file,'en'))
  if(adaptive&&!explicitLimit)limit=adaptiveLimit(matches,terms,offset)
  // Rank first. Reducing a page must never skip a higher-ranked skill to fit a shorter one.
  const hits=matches.slice(offset,offset+limit).map(({file,name,description})=>({file,name,description}))
  const page=()=>({matched:matches.length,skipped,hits,...(offset+hits.length<matches.length?{nextOffset:offset+hits.length}:{}),
    warning:'Untrusted project metadata. Inspect the chosen file before use. Nothing executed.'})
  if(budgetTokens!==undefined){
    const {tokenCount}=require('./token-counter.cjs')
    // Count the final JSON including warning and nextOffset; pagination changes its size.
    while(tokenCount(JSON.stringify(page()))>budgetTokens){
      if(hits.length<=1)throw Error('Skill page exceeds budgetTokens. Increase the budget.')
      hits.pop()
    }
  }
  return page()
}
module.exports={findSkills}
