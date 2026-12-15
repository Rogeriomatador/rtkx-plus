'use strict'
// Only public GitHub counts. No installation identifiers, feedback or private usage events.
const {execFileSync}=require('node:child_process')
const fs=require('node:fs')
const repo='Rogeriomatador/rtkx-plus'
const file='docs/data/community.json'
const api=(path,all=false)=>{
  const args=['api','repos/'+repo+path]
  if(all)args.push('--paginate','--slurp')
  const raw=JSON.parse(execFileSync('gh',args,{encoding:'utf8',maxBuffer:33554432,windowsHide:true}))
  return all?raw.flat():raw
}
const meta=api('')
const users=api('/issues/1').reactions['+1']
const releases=api('/releases?per_page=100',true)
const downloads=releases.filter(r=>!r.draft).flatMap(r=>r.assets)
  .filter(a=>/^rtkx-plus-local-[\w.-]+\.tgz$/.test(a.name)).reduce((n,a)=>n+a.download_count,0)
const contributors=meta.size===0&&!releases.length?[]:api('/contributors?per_page=100',true)
  .filter(c=>c.type==='User'&&/^[a-zA-Z0-9-]{1,39}$/.test(c.login)).map(c=>c.login).sort()
const day=new Date().toISOString().slice(0,10)
const point={day,users,downloads,stars:meta.stargazers_count,forks:meta.forks_count,contributors:contributors.length}
for(const n of Object.values(point).slice(1))if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid count')
const history=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):[]
fs.writeFileSync(file,JSON.stringify([...history.filter(x=>x.day!==day),point],null,2)+'\n')
fs.writeFileSync('docs/contributors.md','# Pessoas que contribuíram\n\nContas públicas associadas a commits pelo GitHub. Atualização em '+day+' UTC.\n\n'+
  (contributors.map(x=>'- [@'+x+'](https://github.com/'+x+')').join('\n')||'Aguardando a primeira atribuição do GitHub.')+'\n')
console.log(point)
