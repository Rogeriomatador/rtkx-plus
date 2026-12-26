'use strict'
// Builds the public site demo from fictional notes with the real vault search and token counter.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {open}=require('../vault.cjs'),{tokenCount:count}=require('../token-counter.cjs')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-demo-'))
try{
  const v=open('demo',root)
  const chat=(title,day,rows)=>v.importChat(title,rows.map(([time,who,text])=>`[${day}, ${time}:00] ${who}: ${text}`).join('\n'))
  chat('Lançamento do jogo','12/03/2026',[['14:02','Ana','Fechei a arte da capa, mandei no drive'],['14:05','Bruno','Ficou linda! Falta o trailer'],['14:06','Ana','O trailer eu termino na quarta'],['14:11','Bruno','Então lançamos dia 27, sexta, às 18h'],['14:12','Ana','Combinado'],['14:20','Bruno','O preço fica em 25 reais, com 10% na primeira semana'],['14:23','Ana','Boa. Aviso o pessoal do servidor'],['14:31','Bruno','Eu cuido da página da loja']])
  chat('Aniversário da Lia','02/04/2026',[['09:10','Carla','A festa da Lia vai ser no sábado'],['09:12','Ana','Que horas?'],['09:13','Carla','Às 16h, no salão do prédio'],['09:15','Ana','Levo o bolo. Ela ainda é alérgica a amendoim?'],['09:16','Carla','Sim, nada com amendoim'],['09:20','Ana','Anotado, faço de cenoura']])
  const person=(title,body)=>{const n=v.get(title);v.save({title,type:'pessoa',body},{previous:title,rev:n.rev})}
  person('Ana','Artista do jogo. Prefere mensagens curtas e responde melhor à tarde.')
  person('Bruno','Programador. Cuida da página da loja e dos lançamentos.')
  person('Carla','Irmã da [[Ana]] e mãe da Lia.')
  v.save({title:'Motor do jogo',type:'decisao',body:'Escolhemos **Godot 4**.\n\n- exporta para celular\n- cenas em texto, fáceis de comparar\n\nMotivo discutido em [[Lançamento do jogo]].'},{by:'ia'})
  const notes=v.load().map(({title,type,body,by})=>({title,type,body,by}))
  const all=count(notes.map(n=>'# '+n.title+'\n'+n.body).join('\n\n'))
  const questions=['Que dia lançamos o jogo?','Qual o preço do jogo?','A Lia tem alergia?','Por que Godot?'].map(q=>{
    const r=v.search(q,{budget:160})
    return {q,text:r.text.replace(/, \d{4}-\d\d-\d\d\)/g,')'),tokens:r.tokens+count(JSON.stringify({name:'rtkx',arguments:{op:'vault',query:q,budgetTokens:160}}))}
  })
  fs.writeFileSync(path.join(__dirname,'../docs/data/vault-demo.json'),JSON.stringify({fictional:true,encoding:'o200k_base',allNotesTokens:all,notes,questions},null,2)+'\n')
  for(const x of questions)console.log(x.tokens+'/'+all+' '+x.q+'\n'+x.text+'\n')
}finally{fs.rmSync(root,{recursive:true,force:true})}
