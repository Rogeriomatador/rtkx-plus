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
const caseNames={'packet-alternating':'Linhas alternadas repetidas','packet-exceptions':'Repetições com exceções','packet-numbered':'Lista numerada','packet-columns':'Tabela em colunas','packet-irregular':'Texto irregular','packet-short':'Resposta curta',
  'search-adjacent':'Busca · trechos vizinhos','search-distributed':'Busca · trechos espalhados','search-irregular':'Busca · texto irregular','search-empty':'Busca sem resultado',
  'records-tree':'Árvore do Studio','records-blender':'Cena do Blender','records-jobs':'Log de jobs em JSONL','records-single':'Um único registro',
  'compact-tools':'Definições de ferramentas','connect-prompt':'Prompt de conexão','ranges-fresh':'Intervalos · primeira leitura','ranges-cached':'Intervalos · releitura','ranges-single':'Um único intervalo',
  'recheck-outside':'Revalidar · edição fora do trecho','recheck-inside':'Revalidar · edição dentro do trecho','agents':'Instruções para a IA','skill':'Skill rtkx'}
const outcome=c=>c.candidateTokens<c.baselineTokens?'win':c.candidateTokens>c.baselineTokens?'loss':'tie'
function renderSavings(d,filter){
  const cases=d.cases.filter(c=>filter==='all'||outcome(c)===filter)
  const base=cases.reduce((n,c)=>n+c.baselineTokens,0),cand=cases.reduce((n,c)=>n+c.candidateTokens,0)
  const metrics=get('savingsMetrics')
  metrics.replaceChildren()
  stat(metrics,'Leitura direta',number(base),'raw')
  stat(metrics,'RTKX Plus',number(cand),'plus')
  stat(metrics,'Tarefas',number(cases.length),'')
  const rate=base?(100*(cand-base)/base).toLocaleString('pt-BR',{maximumFractionDigits:1,signDisplay:'exceptZero'})+'%':'0%'
  stat(metrics,'Variação em tokens',rate,cand>base?'over':'plus')
  const rows=get('savingsRows')
  rows.replaceChildren()
  const peak=Math.max(1,...cases.flatMap(c=>[c.baselineTokens,c.candidateTokens]))
  for(const c of [...cases].sort((a,b)=>(b.baselineTokens-b.candidateTokens)-(a.baselineTokens-a.candidateTokens))){
    const row=add(rows,'div','line'+(outcome(c)==='loss'?' loss':''))
    add(row,'span','',caseNames[c.id]||c.id)
    const track=add(row,'div','track')
    fill(track,c.baselineTokens,peak,'raw')
    fill(track,c.candidateTokens,peak,outcome(c)==='loss'?'over':'plus')
    add(row,'b','raw',number(c.baselineTokens))
    add(row,'b',outcome(c)==='loss'?'over':'plus',number(c.candidateTokens))
  }
}
const commands={sh:['npm','rtkx'],ps:['npm.cmd','rtkx.cmd']}
function setupInstall(){
  const box=get('install'),copy=get('copy'),text=box.textContent
  const choose=shell=>{
    const [npm,rtkx]=commands[shell]
    box.textContent=text.replace(/^npm /,npm+' ').replace(/\nrtkx /,'\n'+rtkx+' ')
    for(const b of document.querySelectorAll('[data-shell]'))b.setAttribute('aria-pressed',String(b.dataset.shell===shell))
  }
  for(const b of document.querySelectorAll('[data-shell]'))b.onclick=()=>choose(b.dataset.shell)
  if(/Windows/.test(navigator.userAgent))choose('ps')
  copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(box.textContent);copy.textContent='Copiado'}
    catch{getSelection().selectAllChildren(box);copy.textContent='Selecionado'}
    setTimeout(()=>copy.textContent='Copiar',2000)
  }
}
function setupSymbols(d){
  const pick=get('symbolCase'),box=get('symbolBars')
  add(pick,'option','','nove definições somadas').value='total'
  for(const [i,r] of d.rows.entries())add(pick,'option','',r.name+' em '+r.file).value=i
  const show=()=>{
    const r=pick.value==='total'?d.total:d.rows[pick.value],peak=Math.max(r.whole,r.grepRead,r.symbol)
    box.replaceChildren()
    for(const [label,n,cls] of [['Arquivo inteiro',r.whole,'raw'],['grep e o trecho exato',r.grepRead,'raw'],['RTKX, pelo nome',r.symbol,r.symbol>r.grepRead?'over':'plus']]){
      const row=add(box,'div','bar')
      add(row,'span','',label);add(row,'b',cls,number(n))
      fill(add(box,'div','track'),n,peak,cls)
    }
  }
  pick.onchange=show
  show()
}
const momentNames={'first message':'Primeira mensagem','message after connecting':'Mensagem depois de conectar','after /compact':'Depois de resumir a conversa (/compact)',subagent:'Dentro de um subagente'}
const schemas={no:'ferramenta escondida','after ToolSearch':'ferramenta achada pela busca',session:'ferramenta carregada'}
function setupMoments([before,after]){
  const body=get('moments')
  for(const [key,label] of Object.entries(momentNames)){
    const row=add(body,'tr')
    add(row,'th','',label).scope='row'
    for(const v of [before,after]){
      const m=v.moments[key],good=m.schema==='session'&&m.rule
      add(row,'td',good?'plus':'over',(good?'✓ ':'✕ ')+schemas[m.schema]+(m.rule?', com a regra':', sem a regra'))
    }
  }
  const row=add(body,'tr')
  add(row,'th','','Pedidos ao modelo para conectar').scope='row'
  for(const v of [before,after])add(row,'td','',String(v.requestsToConnect))
}
async function load(name){
  const response=await fetch('data/'+name+'.json')
  if(!response.ok)throw Error(response.status)
  return response.json()
}
async function init(){
  setupInstall()
  const [symbols,session]=await Promise.all(['symbol','session'].map(load))
  setupSymbols(symbols)
  setupMoments(session)
  const [d,n,h,v,latest,adaptive]=await Promise.all(['benchmark','native','community','versions','compare06','adaptive07'].map(load))
  get('outcome').onchange=()=>renderSavings(adaptive,get('outcome').value)
  renderSavings(adaptive,'all')
  render(d,'cost')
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
