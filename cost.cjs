'use strict'
// rtkx cost: what a conversation of Claude Code really used, with the cache and the opening in the count, and which part of it
// passed through RTKX. Reads the files that Claude Code keeps on this computer. Only numbers and names of tools are shown.
const fs=require('node:fs'),path=require('node:path')
const T=require('./transcript.cjs')
const say=n=>Math.round(n).toLocaleString('pt-BR'),pc=n=>n.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+'%'
const NAMES={opening:'abertura da conversa e volta depois de cada resumo',written:'texto e código que a IA escreveu',rtkx:'respostas do RTKX',picture:'imagens',person:'suas mensagens e os resumos'}
const LISTS={skills:'skills',tools:'nomes de ferramentas',agents:'agentes',connectors:'instruções de conectores',notes:'notas do projeto'}
function render(r,{at,limit=8}={}){
  const out=['rtkx cost | '+(at?new Date(at).toLocaleDateString('pt-BR')+' | ':'')+r.model+' | '+r.steps+' passos, '+r.summaries+' resumo'+(r.summaries===1?'':'s'),
    'novos '+say(r.newTokens)+' | relidos do cache '+say(r.reread)+' | escritos pela IA '+say(r.written),
    'Peso de cada parte, com o preço de cada tipo de token:']
  const top=r.parts.filter(p=>p.percent>=.5).slice(0,limit),rest=100-top.reduce((n,p)=>n+p.percent,0)
  for(const p of top)out.push(pc(p.percent).padStart(7)+'  '+(NAMES[p.name]??p.name))
  if(rest>=.5)out.push(pc(rest).padStart(7)+'  resto')
  const lists=Object.entries(r.opening).filter(([,n])=>n>=500).sort((a,b)=>b[1]-a[1])
  out.push('Abriu com '+say(r.openedWith)+' tokens antes do primeiro passo'+(lists.length?': '+lists.map(([n,t])=>(n==='skills'&&r.skills?r.skills.count+' skills':LISTS[n])+' '+say(t)).join(', ')+', o resto é do próprio Claude Code':'')+'.')
  const idle=(r.skills?.by??[]).filter(g=>g.plugin&&!r.skillsUsed.some(u=>u.startsWith(g.plugin+':'))&&g.tokens>=300)
  if(idle.length)out.push('Plugins com skills que esta conversa não usou: '+idle.slice(0,5).map(g=>g.plugin+' ('+g.skills+' skills, '+say(g.tokens)+')').join(', ')+'. Desligar em /plugin os que este projeto não usa deixa cada conversa mais leve.')
  if(r.readAgain.length)out.push('Scripts pedidos inteiros mais de uma vez: '+r.readAgain.slice(0,8).map(x=>x.name+(x.times>2?' ('+x.times+' vezes)':'')).join(', ')+'.')
  if(r.saved)out.push('O RTKX evitou cerca de '+say(r.saved.tokens)+' tokens novos no mesmo período: '+pc(r.saved.percent)+' do que seriam os tokens novos.')
  out.push('Estimativa feita neste computador, pelos preços públicos de cada tipo de token. Não é a sua fatura nem o limite do seu plano.')
  return out.join('\n')+'\n'
}
// Several conversations as one: sums, and shares by weight.
function join(list){
  if(list.length===1)return list[0]
  const add=k=>list.reduce((n,r)=>n+r[k],0),weight=add('weight'),parts={},opening={},plugins={},again={}
  for(const r of list){
    for(const p of r.parts)parts[p.name]=(parts[p.name]??0)+p.percent*r.weight/weight
    for(const [n,t] of Object.entries(r.opening))opening[n]=(opening[n]??0)+t/list.length
    for(const g of r.skills?.by??[]){const x=plugins[g.plugin];if(!x||g.tokens>x.tokens)plugins[g.plugin]=g}
    for(const x of r.readAgain)again[x.name]=(again[x.name]??0)+x.times
  }
  return {model:list.length+' conversas',steps:add('steps'),summaries:add('summaries'),newTokens:add('newTokens'),reread:add('reread'),written:add('written'),openedWith:Math.round(add('openedWith')/list.length),opening,
    skills:list[0].skills&&{count:Math.max(...list.map(r=>r.skills?.count??0)),by:Object.values(plugins).sort((a,b)=>b.tokens-a.tokens)},skillsUsed:list.flatMap(r=>r.skillsUsed),
    parts:Object.entries(parts).map(([name,percent])=>({name,percent:Math.round(percent*10)/10})).sort((a,b)=>b.percent-a.percent),readAgain:Object.entries(again).map(([name,times])=>({name,times})),weight,tokenizer:list.reduce((n,r)=>n+r.tokenizer*r.weight,0)/weight}
}
function startupReport(file,cwd,home,json){
  const list=file?[{file:path.resolve(file)}]:T.newest({home,project:cwd}).slice(0,2)
  const current=list.length?T.startup(list[0].file):null
  if(!current)return json?'null\n':'Sem primeira chamada registrada neste projeto.\n'
  // Explicit files do not imply permission to inspect other conversations.
  const prev=list.length>1?T.opening(list[1].file,undefined,true):null
  const result={...current,previous:prev,delta:prev?current.usage.tokens-prev.tokens:null}
  if(json)return JSON.stringify(result)+'\n'
  const u=current.usage
  const out=['rtkx cost --startup | primeira chamada: '+say(u.tokens)+' tokens',
    'cache lido '+say(u.read)+' | cache gravado '+say(u.write)+' | direto '+say(u.direct),
    'Texto visível (tokenizador local): '+Object.entries(current.visible).sort((a,b)=>b[1]-a[1]).map(([n,v])=>n+' '+say(v)).join(', '),
    'Skills: '+say(u.skills)+' | simulação nome-only: '+say(current.simulatedSavings)+' tokens a menos (estimativa local)']
  for(const g of current.groups.filter(g=>g.simulatedSavings>0).slice(0,8))
    out.push(g.group+' | '+g.described+'/'+g.skills+' descritas | ~'+say(g.simulatedSavings)+' tokens')
  if(prev)out.push('Primeira chamada anterior: '+say(prev.tokens)+' | diferença '+(result.delta>0?'+':'')+say(result.delta)+' (sem atribuir causa).')
  if(current.limited)out.push('Alguns blocos excederam o limite da análise de texto.')
  out.push('Revise skills por projeto; não desative integrações necessárias. Estimativa não é cobrança.')
  return out.join('\n')+'\n'
}
async function command(args,{home,cwd=process.cwd(),root}={}){
  const json=args.includes('--json'),startup=args.includes('--startup'),rest=args.filter(a=>a!=='--json'&&a!=='--startup'),pick=name=>{const i=rest.indexOf(name);return i<0?undefined:rest.splice(i,2)[1]}
  const daysText=pick('--days'),days=daysText===undefined?0:Number(daysText),file=pick('--file')
  if(rest.length||daysText!==undefined&&(!Number.isSafeInteger(days)||days<1||days>90))throw Error('Use cost [--days 1..90] [--file CONVERSA.jsonl] [--json]')
  if(startup){if(daysText!==undefined||args.includes('--days')||args.includes('--file')&&!file)throw Error('Use cost --startup [--file CONVERSA.jsonl] [--json]');return startupReport(file,cwd,home,json)}
  const list=file?[{file:path.resolve(file),at:fs.statSync(file).mtimeMs}]:days?T.newest({home,days}).slice(0,60):(T.newest({home,project:cwd}).slice(0,1).length?T.newest({home,project:cwd}):T.newest({home})).slice(0,1)
  if(!list.length)return json?'null\n':'Nenhuma conversa do Claude Code encontrada em '+T.folder(home)+(days?' nos últimos '+days+' dias':'')+'\n'
  const count=require('./token-counter.cjs').tokenCount,all=[]
  for(const f of list){const r=await T.read(f.file,{count});if(r)all.push(r)}
  if(!all.length)return json?'null\n':'A conversa mais nova ainda não tem nenhuma resposta da IA.\n'
  const r=join(all)
  // The usage profile keeps days, not conversations: the two are compared only over the same days.
  if(days)try{
    const s=JSON.parse(require('./savings.cjs').command(['local',String(days),'--json'],root)),f=require('./fold-store.cjs').totals({home,days}),saved=Math.max(0,s.saved)*r.tokenizer+Math.max(0,f.before-f.after)/3.4*r.tokenizer
    if(saved>0)r.saved={tokens:Math.round(saved),percent:Math.round(1000*saved/(saved+r.newTokens))/10}
  }catch{}
  return json?JSON.stringify(r)+'\n':render(r,{at:list[0].at})
}
// For the connection reply: this conversation in a few numbers, or null.
async function brief(project,{home,now=Date.now()}={}){
  const f=T.newest({home,project})[0]
  if(!f||now-f.at>900000)return null
  const r=await T.read(f.file)
  return r&&{steps:r.steps,openedWith:r.openedWith,newTokens:r.newTokens,rereadTokens:r.reread,summaries:r.summaries,rtkxPercentOfCost:r.parts.find(p=>p.name==='rtkx')?.percent??0}
}
module.exports={command,render,join,brief}
