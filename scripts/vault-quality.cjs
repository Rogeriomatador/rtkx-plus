'use strict'
// Synthetic retrieval check: does the excerpt contain the answer? Fixed seed, no network.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {tokenCount:count}=require('../token-counter.cjs')
const facts=[
  ['Ana','O contrato com a gráfica vence em 14 de agosto','quando vence o contrato da gráfica','14 de agosto',['contrato gráfica prazo','gráfica vencimento'],'contrato da grafca'],
  ['Bruno','Meu carro novo é um Fiat azul','qual a cor do carro do Bruno','azul',['automóvel Bruno','veículo Bruno carro'],'cor do caro do Bruno'],
  ['Carla','A senha do cadeado fica com o porteiro Júlio','quem guarda a senha do cadeado','Júlio',['cadeado porteiro','quem cadeado'],'cadeadu porteiro'],
  ['Davi','Reservei o hotel Aurora para a viagem de julho','qual hotel foi reservado para julho','Aurora',['hospedagem julho hotel','pousada hotel'],'hotell julho'],
  ['Ana','O médico pediu para cortar o sal','o que o médico pediu','sal',['doutor recomendação médico','consulta médico'],'medicu pediu'],
  ['Bruno','O servidor cai quando passa de 80 jogadores','com quantos jogadores o servidor cai','80',['queda servidor limite','crash servidor'],'servdor cai'],
  ['Carla','O aluguel subiu para 1.900 reais','quanto está o aluguel','1.900',['valor moradia aluguel','preço aluguel'],'alugel valor'],
  ['Davi','O gato da vizinha se chama Pipoca','nome do gato da vizinha','Pipoca',['felino vizinha gato','animal vizinha'],'gato da visinha'],
  ['Ana','Prefiro reunião às terças de manhã','quando a Ana prefere reunião','terças',['encontro reunião preferência Ana','agenda reunião Ana'],'reuniao preferencia da Ana'],
  ['Bruno','O chefe do gelo perde metade da vida com fogo','fraqueza do chefe do gelo','fogo',['boss gelo chefe','ponto fraco gelo'],'chefe do jelo gelo']]
const noise=['Vi o relatório da reunião e falta revisar','O valor do pedido mudou de novo','Quando você chega para o jantar','A viagem do mês que vem está de pé','Passei no mercado e comprei pão','O jogo novo tem muitos jogadores hoje','Preciso falar com o médico depois','O contrato do outro fornecedor está pronto','Vou chamar a vizinha para o café','A cor da parede ficou boa','O chefe pediu o relatório','Meu gato dormiu o dia todo']
function build(open,root){
  const v=open('quality',root),names=['Ana','Bruno','Carla','Davi']
  for(let k=0;k<12;k++){
    const lines=[]
    for(let i=0;i<250;i++){
      const f=facts.findIndex((_,j)=>j%12===k&&i===60+j*13)
      lines.push(`[${String(1+(i/10|0)).padStart(2,'0')}/0${1+k%9}/2026, ${String(8+i%12).padStart(2,'0')}:${String(i*7%60).padStart(2,'0')}:00] ${f>=0?facts[f][0]:names[(i+k)%4]}: ${f>=0?facts[f][1]:noise[(i*5+k*3)%12]+(i%3?'':' '+i)}`)
    }
    v.importChat('Conversa '+(k+1),lines.join('\n'))
  }
  return v
}
function run(open,budget=400){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-vq-')),out={}
  try{
    const v=build(open,root)
    for(const [kind,pick] of [['direta',f=>f[2]],['alternativas',f=>f[4]],['digitacao',f=>f[5]]]){
      let ok=0,tokens=0,ms=performance.now()
      for(const f of facts){const r=v.search(pick(f),{budget});ok+=r.text.split('\n').some(l=>l.includes(f[1]));tokens+=count(r.text)}
      out[kind]={acertos:ok+'/'+facts.length,tokensPorBusca:Math.round(tokens/facts.length),msPorBusca:Math.round((performance.now()-ms)/facts.length)}
    }
    return out
  }finally{fs.rmSync(root,{recursive:true,force:true})}
}
module.exports={run}
if(require.main===module)console.log(JSON.stringify({sintetico:true,b400:run(require('../vault.cjs').open),b150:run(require('../vault.cjs').open,150)},null,1))
