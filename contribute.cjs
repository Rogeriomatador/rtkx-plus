'use strict'
const fs=require('node:fs')
const {spawnSync}=require('node:child_process')
const keys=['id','tags','question','method','check','source']
function validate(card){
  if(!card||typeof card!=='object'||Object.keys(card).sort().join()!==keys.slice().sort().join())
    throw Error('Expected exactly '+keys.join(', '))
  for(const key of keys){
    const s=card[key]
    if(typeof s!=='string'||!s.trim()||s.length>500||/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(s))
      throw Error('Expected single-line text in '+key)
  }
  if(!/^[a-z0-9][a-z0-9-]{2,48}$/.test(card.id)||!card.question.endsWith('?'))throw Error('Check id and question')
  const url=new URL(card.source)
  if(url.protocol!=='https:'||url.username||url.password||url.port||
     !['create.roblox.com','docs.blender.org','nodejs.org','developer.mozilla.org','docs.python.org','docs.godotengine.org'].includes(url.hostname))
    throw Error('Use an approved documentation source')
  return Object.fromEntries(keys.map(k=>[k,card[k]]))
}
function proposal(card){
  const data=validate(card)
  if(require('./guides.json').some(c=>c.id===data.id))throw Error('Duplicate guide id')
  return ['Guia · '+data.id,'Proposta para revisão da comunidade\n\n~~~json\n'+JSON.stringify(data,null,2).replaceAll('~','\\u007e')+'\n~~~']
}
function contribute([file,flag,...rest]){
  if(!file||(flag&&flag!=='--submit')||rest.length||fs.statSync(file).size>16384)throw Error('Use rtkx contribute CARD.json [--submit]')
  const [title,body]=proposal(JSON.parse(fs.readFileSync(file,'utf8')))
  if(!flag)return console.log(title+'\n'+body+'\n\nPrévia local. Revise os dados antes de publicar com --submit.')
  publishIssue(title,body)
}
function publishIssue(title,body){
  const r=spawnSync('gh',['issue','create','--repo','Rogeriomatador/rtkx-plus','--title',title,'--body-file','-'],
    {input:body,stdio:['pipe','inherit','inherit'],shell:false,windowsHide:true})
  if(r.error)throw r.error
  if(r.status!==0)throw Error('GitHub CLI failed')
}
module.exports={contribute,validate,proposal,publishIssue}
