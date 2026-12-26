'use strict'
// Synthetic and reproducible. Compares pasting the material with asking the vault, including requests and setup.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {open}=require('../vault.cjs'),{tokenCount:count}=require('../token-counter.cjs')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-vb-'))
try{
  const v=open('bench',root),names=['Ana','Bruno','Carla','Davi']
  const topics=['a reunião da equipe','o relatório mensal','a festa da escola','o conserto do carro','a viagem de férias','o treino da semana']
  const facts=[['Projeto','O prazo de entrega ficou para 18 de maio','qual o prazo de entrega?','18 de maio'],['Família','O dentista da Lia é o doutor Renato','quem é o dentista da Lia?','Renato'],
    ['Loja','O fornecedor aceita devolução em 45 dias','prazo de devolução do fornecedor','45 dias'],['Jogo','O chefe final terá três fases','quantas fases tem o chefe final?','três fases'],['Obra','A cor da sala será verde oliva','cor da sala','verde oliva']]
  const raw={}
  for(const [k,[title,fact]] of facts.entries()){
    const lines=[]
    for(let i=0;i<400;i++)lines.push(`[${String(1+i/20|0).padStart(2,'0')}/03/2026, ${String(8+i%12).padStart(2,'0')}:${String(i*7%60).padStart(2,'0')}:00] ${names[(i+k)%4]}: ${i===137+k*31?fact:'Sobre '+topics[(i+k)%6]+', falamos depois '+i}`)
    raw[title]=lines.join('\n');v.importChat(title,raw[title])
  }
  let correct=0,ask=0,paste=0
  for(const [title,,q,answer] of facts){
    const r=v.search(q),n=count(JSON.stringify({name:'rtkx',arguments:{op:'vault',query:q}}))+r.tokens
    correct+=r.text.includes(answer);ask+=n;paste+=count(raw[title])
  }
  let small=open('small',root);small.save({title:'Ana',type:'pessoa',body:'Prefere ligação à tarde.'})
  const s=small.search('ana'),q=count(JSON.stringify({name:'rtkx',arguments:{op:'vault',query:'ana'}}))
  console.log(JSON.stringify({conversations:facts.length,messages:2000,answersFound:correct+'/'+facts.length,pasteTokens:paste,vaultTokens:ask,savedPercent:+(100*(1-ask/paste)).toFixed(1),smallNote:{paste:count('Prefere ligação à tarde.'),vault:s.tokens+q}},null,2))
}finally{fs.rmSync(root,{recursive:true,force:true})}
