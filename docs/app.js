'use strict'
const get=id=>document.getElementById(id)
const number=n=>n.toLocaleString('pt-BR')
function add(parent,tag,cls,text){
  const el=document.createElement(tag)
  if(cls)el.className=cls
  if(text!==undefined)el.textContent=text
  parent.append(el)
  return el
}
function stat(parent,label,value,cls){
  const block=add(parent,'div')
  add(block,'div','value '+cls,value)
  add(block,'div','label',label)
}
function fill(parent,v,peak,cls){
  const bar=add(parent,'div',cls)
  bar.style.width=(100*v/peak)+'%'
}
const labels={scene:'Blender · materiais e faces',local:'Luau · importações',tree:'Studio · classes',studio:'Studio · importações'}
function render(d,mode){
  const cost=t=>t.cost+(mode==='cost'?0:t[mode])
  const total=d.tasks.reduce((n,t)=>n+cost(t),d.overhead)
  const difference=total-d.totalRaw
  const rate=(100*difference/d.totalRaw).toLocaleString('pt-BR',{maximumFractionDigits:1,signDisplay:'always'})
  const metrics=get('metrics')
  metrics.replaceChildren()
  stat(metrics,'Fontes integrais',number(d.totalRaw),'raw')
  stat(metrics,'RTKX Plus',number(total),'plus')
  stat(metrics,'Custo inicial incluído',number(d.overhead),'')
  stat(metrics,'Variação em tokens',rate+'%',difference>0?'over':'plus')
  const rows=get('rows')
  rows.replaceChildren()
  const peak=Math.max(...d.tasks.flatMap(t=>[t.raw,cost(t)]))
  for(const task of d.tasks){
    const row=add(rows,'div','line')
    add(row,'span','',labels[task.label])
    const track=add(row,'div','track')
    fill(track,task.raw,peak,'raw')
    fill(track,cost(task),peak,'plus')
    add(row,'b','raw',number(task.raw))
    add(row,'b','plus',number(cost(task)))
  }
  get('note').textContent={
    cost:'As consultas conferiram 123 objetos, 200 registros da árvore e sete importações. As barras excluem o custo inicial comum.',
    recheck:'Inclui quatro novas leituras das fontes com o recibo anterior. As respostas continuaram iguais. A referência segue sendo uma leitura integral.',
    fullRecall:'Inclui quatro consultas seletivas seguidas da recuperação de todo o texto. Quando a tarefa exige tudo, a leitura direta pode custar menos.'
  }[mode]
  for(const button of document.querySelectorAll('[data-mode]'))button.setAttribute('aria-pressed',String(button.dataset.mode===mode))
}
async function load(name){
  const response=await fetch('data/'+name+'.json')
  if(!response.ok)throw Error(response.status)
  return response.json()
}
async function init(){
  const [d,n,h,v]=await Promise.all(['benchmark','native','community','versions'].map(load))
  render(d,'cost')
  const latest=await load('compare06')
  function showLatest(){
    const key=get('scenario').value,box=get('latest')
    const values=key==='legacy'?[3429,3358]:latest.map(x=>x[key])
    box.replaceChildren()
    add(box,'div','value plus','−'+((1-values[1]/values[0])*100).toFixed(1).replace('.',',')+'%')
    latest.forEach(({version},i)=>{
      const cls=i?'plus':'raw'
      const row=add(box,'div','bar')
      add(row,'span','',version)
      add(row,'b',cls,number(values[i])+' tokens')
      fill(add(box,'div','track'),values[i],Math.max(...values),cls)
    })
  }
  get('scenario').onchange=showLatest
  showLatest()
  function compare(){
    const key=get('task').value
    const amount=x=>key==='startup'?x.tools+x.instructions+x.discovery:x[key]
    const peak=Math.max(...v.map(amount))
    const box=get('comparison')
    box.replaceChildren()
    for(const x of v){
      const cls=x===v.at(-1)?'plus':'raw'
      const row=add(box,'div','bar')
      add(row,'span','',x.version)
      add(row,'b',cls,number(amount(x))+' tokens')
      fill(add(box,'div','track'),amount(x),peak,cls)
    }
  }
  get('task').onchange=compare
  compare()
  for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>render(d,b.dataset.mode)
  const peak=Math.max(n.rtkPreview.tokens,n.rtkSearch.tokens,n.rtkxGraph.tokens,n.rtkxImports.tokens)
  for(const [title,cls,list] of [['RTK original','raw',[['read -m 40',n.rtkPreview],['rg -n',n.rtkSearch]]],['RTKX Plus','plus',[['graph … requires',n.rtkxGraph],['imports',n.rtkxImports]]]]){
    const box=add(get('commands'),'div')
    add(box,'h3',cls,title)
    for(const [name,result] of list){
      const row=add(box,'div','bar')
      add(row,'code','',name)
      add(row,'b',cls,result.tokens+' tokens')
      fill(add(box,'div','track'),result.tokens,peak,cls)
    }
  }
  const last=h.at(-1)
  for(const [key,label] of Object.entries({users:'Uso declarado',downloads:'Downloads',stars:'Estrelas',forks:'Forks',contributors:'Colaboradores'}))
    stat(get('counts'),label,number(last[key]),key==='users'?'plus':'')
  get('asof').textContent='Última coleta em '+last.day+' UTC.'
}
init().catch(()=>get('metrics').textContent='Falha ao carregar as medições. Confira os arquivos JSON no GitHub.')
