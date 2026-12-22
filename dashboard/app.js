'use strict'
const $=id=>document.getElementById(id),fmt=n=>n.toLocaleString('pt-BR')
const icons={folder:'M2 5h8l3 3h9v12H2Z',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',panel:'M2 4H22V20H2ZM9 4V20',calendar:'M3 5H21V21H3ZM3 10H21M8 2V7M16 2V7',edit:'M13 4H4V20H20V12M10 14l1-4 8-8 3 3-8 8Z',orbit:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M2 18Q-3 13 21 6Q27 11 2 18Z',graph:'M8 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M20 11a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0M8 7L16 10M7 8L9 17M11 18L17 13',bars:'M4 20V12M12 20V3M20 20V8',refresh:'M20 10a8 8 0 1 0-1 7M20 4V10H14',target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1V7M12 17V23M1 12H7M17 12H23',expand:'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15',sliders:'M3 6H21M3 12H21M3 18H21M7 3V9M16 9V15M10 15V21'}
for(const b of document.querySelectorAll('[data-icon]')){
  b.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[b.dataset.icon]+'"/></svg>')
  if(b.title)b.setAttribute('aria-label',b.title)
}
const view=spaceView(select),mobile=()=>matchMedia('(max-width:760px)').matches
let initial,data,opened,exportData,focus='total',mode='galaxy',vault={revision:0,notes:[]},skills=[],editing,toast,busy=false
const nodes=new Map(),edges=[],closed=new Set()
function btn(text,fn){
  const b=document.createElement('button'),s=document.createElement('span')
  b.type='button';s.textContent=text;b.append(s);b.onclick=fn;return b
}
function say(text){
  clearTimeout(toast);$('notice').textContent=text;$('notice').hidden=false
  toast=setTimeout(()=>$('notice').hidden=true,4000)
}
function tab(id){
  $('cofre').hidden=id!=='notes'
  if(id!=='galaxy')tour(false)
  $('report').hidden=id!=='usage'
  $('config').hidden=true
  if(id==='notes')reader.draw()
  if(id!=='usage'&&id!=='notes'){mode=id;view.mode(id)}
  for(const name of ['usage','notes','network','galaxy'])$(name).classList.toggle('active',name===id)
  $('shapes').hidden=id!=='galaxy'
  $('palette').hidden=id!=='galaxy'||$('shape').value==='galaxy'
  $('label').textContent=mode==='galaxy'?$('shape').selectedOptions[0].textContent.toUpperCase():'GRAFO DE RELAÇÕES'
}
for(const id of ['usage','notes','network','galaxy'])$(id).onclick=()=>tab(id)
$('toggle').onclick=()=>tab(mode==='galaxy'?'network':'galaxy')
function sidebar(show){
  $('left').hidden=!show
  $('left').classList.toggle('open',show)
}
$('mobile').onclick=$('explore').onclick=()=>sidebar(!$('left').offsetWidth)
$('collapse').onclick=()=>sidebar(false)
$('find').onclick=()=>{if(!$('cofre').hidden){$('noteQuery').focus();return}sidebar(true);$('query').focus()}
$('inspect').onclick=()=>{$('right').hidden=!$('right').hidden}
$('close').onclick=()=>$('right').hidden=true
$('settings').onclick=$('tune').onclick=()=>{if(!$('report').hidden||!$('cofre').hidden)tab(mode);$('config').hidden=!$('config').hidden}
$('expand').onclick=()=>document.body.classList.toggle('focus')
document.onkeydown=e=>{
  if(document.querySelector('dialog[open]'))return
  if((e.ctrlKey||e.metaKey)&&e.key==='k'){e.preventDefault();$('find').click()}
  if(e.key==='Escape'){if(localGraph){localGraph=false;renderGraph()}$('config').hidden=$('right').hidden=true;document.body.classList.remove('focus');if(mobile())sidebar(false)}
}
function select(id,open=true){
  const n=nodes.get(id)
  if(!n)return
  focus=id;view.select(id)
  if(open&&localGraph)renderGraph()
  if(open){
    if(mobile())sidebar(false)
    document.body.classList.remove('focus')
    $('right').hidden=false
  }
  $('kind').textContent=n.group.toUpperCase()
  $('selected').textContent=n.label;$('value').textContent=n.value;$('explain').textContent=n.desc
  for(const b of $('tree').querySelectorAll('button'))b.classList.toggle('active',b.dataset.id===id)
  const links=$('links');links.replaceChildren()
  links.append(btn(localGraph?'Mostrar grafo completo':'Ver grafo local',()=>{localGraph=!localGraph;tab('network');renderGraph();select(id,false)}))
  if(n.group==='Pendentes')links.append(btn('Criar esta nota',()=>edit(null,n.label)))
  if(n.note){
    const pack=btn('Preparar contexto para IA',()=>openPack(n.note))
    pack.className='primary'
    links.append(btn('Ler no cofre',()=>{tab('notes');reader.show(n.note.title)}),pack,btn('Editar nota',()=>edit(n.note)))
  }
  else if(n.group==='Skills')links.append(btn('Criar nota vinculada',()=>edit(null,'','[['+n.label+']]')))
  for(const incoming of [false,true]){
    const group=edges.filter(e=>e[+incoming]===id).map(e=>nodes.get(e[+!incoming])).filter(Boolean)
    if(!group.length)continue
    const head=document.createElement('h3');head.textContent=(incoming?'Referências':'Conexões')+' · '+group.length;links.append(head)
    for(const a of group.slice(0,40))links.append(btn(a.label,()=>select(a.id)))
  }
}
let localGraph=false
function renderGraph(){
  const keep=new Set([focus])
  for(const [a,b] of edges)if(a===focus||b===focus){keep.add(a);keep.add(b)}
  const visible=[...nodes.values()].filter(n=>!localGraph||keep.has(n.id))
  const lines=localGraph?edges.filter(([a,b])=>keep.has(a)&&keep.has(b)):edges
  $('stats').textContent=(localGraph?'Local · ':'')+visible.length+' nós · '+lines.length+' vínculos'
  view.update(visible,lines)
}
function tree(){
  const q=$('query').value.trim().toLowerCase(),box=$('tree')
  const scroll=box.scrollTop;box.replaceChildren()
  for(const group of ['Visão geral','Operações','Modos','Skills','Pessoas','Conversas','Decisões','Notas','Tags','Pendentes','Chamadas']){
    const list=[...nodes.values()].filter(n=>n.group===group&&(!q||(n.label+' '+(n.note?.body||'')).toLowerCase().includes(q)))
    if(!list.length&&group!=='Notas')continue
    const section=document.createElement('details'),title=document.createElement('summary')
    section.open=!!q||!closed.has(group)&&group!=='Chamadas'
    section.ontoggle=()=>{if(!q){if(section.open)closed.delete(group);else closed.add(group)}}
    title.textContent=group+'  ·  '+list.length;section.append(title)
    for(const n of list){
      const b=btn(n.label,()=>select(n.id))
      b.dataset.id=n.id;b.title=n.label;b.classList.toggle('active',focus===n.id)
      const dot=document.createElement('i');dot.style.backgroundColor=n.color||'#bbbcc8';b.prepend(dot)
      if(n.count!=null){const count=document.createElement('b');count.textContent=fmt(n.count);b.append(count)}
      section.append(b)
    }
    if(group==='Notas')section.append(btn('＋ Nova nota',()=>edit()))
    box.append(section)
  }
  box.scrollTop=scroll
}
$('query').oninput=tree
function draw(){
  if(!data)return
  const days=Number($('period').value),live=days===-1
  const day=i=>new Date(Date.now()-i*86400000).toISOString().slice(0,10)
  const key=r=>[r.day,r.op,r.mode].join('/')
  const prev=new Map(initial.rows.map(r=>[key(r),r]))
  const diff=(a,b,keys)=>Object.fromEntries(keys.map(k=>[k,(a[k]||0)-(b?.[k]||0)]))
  const rows=live?data.rows.map(r=>({...r,...diff(r,prev.get(key(r)),['calls','req','reply','source'])})).filter(r=>r.calls>0):data.rows.filter(r=>!days||r.day>=day(days-1))
  const sum=k=>rows.reduce((s,r)=>s+r[k],0)
  const t=live?diff(data.totals,initial.totals,['calls','requestTokens','replyTokens','sourceTokens']):days?{calls:sum('calls'),requestTokens:sum('req'),replyTokens:sum('reply'),sourceTokens:sum('source')}:data.totals
  const {calls=0,requestTokens:req=0,replyTokens:reply=0,sourceTokens:src=0}=t,total=req+reply
  // Savings lead the page: sources the model would read minus what RTKX actually sent and received.
  const saved=src-total,share=src>0?Math.round(1000*saved/src)/10:null
  exportData={profile:data.profile,days,since:live?opened:null,totals:t,saved,savedPercent:share,rows}
  $('profile').textContent='◈  '+data.profile+'  /  Local'
  $('flags').textContent=data.temporary?'Notas e contadores expiram ao desconectar o MCP':'--memory '+data.profile+' --meter o200k_base'
  $('headline').textContent=src?fmt(Math.abs(saved))+(saved>=0?' tokens economizados':' tokens a mais'):fmt(total)+' tokens'
  $('sub').textContent=(src?(saved>=0?fmt(share)+'% abaixo das fontes · ':'acima das fontes · ')+fmt(total)+' usados · ':'')+fmt(calls)+' chamadas · '+vault.notes.length+' notas'
  nodes.clear();edges.length=0
  function add(id,label,value,desc,orbit,radius,parent,group='Visão geral',extra={}){
    const n={id,label,value,desc,orbit,radius,group,...extra}
    nodes.set(id,n)
    if(parent)edges.push([parent,id])
    return n
  }
  const tokens=n=>fmt(n)+' tokens'
  add('total','Consumo MCP',tokens(total),'Pedidos e respostas textuais do perfil no período.',0,15)
  add('req','Pedidos',tokens(req),'Nome e argumentos das ferramentas.',112,7,'total')
  add('reply','Respostas',tokens(reply),'Texto retornado pelas ferramentas.',205,10,'total')
  add('source','Fontes',tokens(src),'Cada captura conta, inclusive releituras.',370,9,'total')
  add('net','Economia',tokens(saved)+(share===null?'':' · '+fmt(share)+'%'),'Fontes capturadas menos pedidos e respostas. Estimativa local; não equivale à fatura.',251,7,'source')
  add('calls','Chamadas',fmt(calls),'Cada ponto representa uma chamada ou um lote quando há mais de 480 chamadas. A posição é ilustrativa.',153,9,'total')
  // Experimental counters describe the complete temporary MCP session, not the selected period.
  if(data.temporary&&data.experimental){
    const x=data.experimental,root='experimental'
    add(root,'Experimentos de contexto','Sessão MCP completa','Métricas agregadas e temporárias; não são economia comprovada da tarefa nem da fatura.',280,8,'total')
    if(x.skills){
      const s=x.skills
      add('exp:skills','Reuso de skills',fmt(s.reused||0)+' / '+fmt(s.checks||0),'Páginas de metadados reutilizadas / verificações com recibo. O corpo da skill ainda precisa ser lido.',350,6,root,'Operações')
      add('exp:miss','Recibos divergentes',fmt(s.misses||0),'Mudança de página, parâmetros ou sessão; resposta integral fornecida.',400,4,'exp:skills','Modos')
      add('exp:margin','Ganho marginal',tokens(s.savedPayloadUnits||0),'Diferença de pedidos e respostas nas verificações reutilizadas. Exclui custo inicial, instruções, definições, falhas e faturamento.',415,4,'exp:skills','Modos')
    }
    if(x.bundles){
      const b=x.bundles
      add('exp:bundle','Contexto por dependências',fmt(b.calls||0)+' consultas','Manifestos explícitos; não é análise semântica automática.',290,6,root,'Operações')
      add('exp:delta','Reuso de evidências',fmt(b.reusedNodes||0)+' nós','Nós de contexto revalidados e omitidos da resposta delta; '+fmt(b.delta||0)+' respostas delta. Não é economia em tokens.',330,5,'exp:bundle','Modos')
      add('exp:pages','Páginas de contexto',fmt(b.partial||0),'Páginas parciais; concluir a leitura antes de usar. '+fmt(b.misses||0)+' consultas sem reuso.',400,4,'exp:bundle','Modos')
    }
    if(x.ranges){
      const r=x.ranges
      add('exp:ranges','Leituras em lote',fmt(r.calls||0)+' consultas','Intervalos físicos exatos; sem manifesto. '+fmt(r.delta||0)+' respostas delta.',310,7,root,'Operações')
      add('exp:patches','Reuso por linhas',fmt(r.patchedRanges||0)+' alterações','Intervalos com alterações parciais e '+fmt(r.reusedRanges||0)+' intervalos reutilizados integralmente. Não é economia comprovada.',385,5,'exp:ranges','Modos')
    }
    if(x.prediction){
      const p=x.prediction
      add('exp:prediction','Índice preditivo',fmt(p.indexHits||0)+' reusos','Índices locais revalidados; '+fmt(p.stale||0)+' invalidados. Não reduz tokens por si só.',70,8,root,'Operações')
    }
    if(x.catalogs){
      const c=x.catalogs
      add('exp:catalogs','Grupos de esquemas',fmt(c.dictionaryPages||0)+' / '+fmt(c.pages||0),'Páginas com dicionário / páginas experimentais. '+fmt(c.definitions||0)+' definições retornadas (inclui repetições).',350,6,root,'Operações')
    }
  }
  const ops=new Map(),daily=new Map(),dailySource=new Map()
  for(const r of rows){
    const n=r.req+r.reply
    daily.set(r.day,(daily.get(r.day)||0)+n)
    dailySource.set(r.day,(dailySource.get(r.day)||0)+r.source)
    const a=ops.get(r.op)||{tokens:0,calls:0,modes:new Map()}
    a.tokens+=n;a.calls+=r.calls;a.modes.set(r.mode,(a.modes.get(r.mode)||0)+n);ops.set(r.op,a)
  }
  const groups=[]
  for(const [op,a] of ops){
    const id='op:'+op
    add(id,op,tokens(a.tokens),fmt(a.calls)+' chamadas',325,8,'calls','Operações',{count:a.calls})
    groups.push([id,a.calls,op])
    for(const [m,n] of a.modes)add(id+':'+m,op+' / '+m,tokens(n),'Modo de consulta da operação '+op,390,4,id,'Modos')
  }
  if(calls>sum('calls'))groups.push(['calls',calls-sum('calls'),'Sem categoria'])
  if($('skills').checked)for(const name of skills)add('skill:'+name,name,'Instalada','Skill encontrada em ~/.claude/skills ou ~/.codex/skills. A instalação não comprova execução nem consumo de tokens.',440,6,null,'Skills',{color:'#c5b4ea'})
  for(const note of vault.notes)add('note:'+note.title,note.title,note.updated||'Nota local',note.body.length>600?note.body.slice(0,600)+'…':note.body,350,6,null,KINDS[note.type][0],{note,color:KINDS[note.type][1]})
  const seen=new Set()
  const named=new Map([...nodes.values()].map(n=>[n.label.toLowerCase(),n.id]))
  for(const note of vault.notes){
    const from='note:'+note.title
    for(const m of note.body.matchAll(/\[\[([^\]\n|]+)(?:\|[^\]\n]*)?\]\]|(?:^|\s)#([\p{L}\p{N}_-]+)/gu)){
      let id=m[2]?'tag:'+m[2]:named.get(m[1].trim().toLowerCase())
      if(m[2]&&!nodes.has(id))add(id,'#'+m[2],'Tag','Notas que usam esta tag.',410,5,null,'Tags')
      if(!id&&m[1]?.trim()&&m[1].trim().length<=80){
        id='missing:'+m[1].trim().toLowerCase()
        if(!nodes.has(id))add(id,m[1].trim(),'Link pendente','Esta nota ainda não existe.',380,4,null,'Pendentes',{color:'#a3a3a8'})
      }
      const pair=JSON.stringify([from,id])
      if(id&&from!==id&&!seen.has(pair)){edges.push([from,id]);seen.add(pair)}
    }
  }
  const step=Math.max(1,Math.ceil(calls/480))
  if($('dots').checked)for(const [hub,count,name] of groups){
    const angle=[...hub].reduce((h,c)=>(h*31+c.charCodeAt(0))%997,0)*.0063
    for(let i=0;i<count;i+=step){
      const index=i/step,n=Math.min(step,count-i)
      add(hub+'@'+i,name+' · '+(i+1)+(n>1?'–'+(i+n):''),fmt(n)+(n>1?' chamadas':' chamada'),'Ponto gerado pela contagem agregada. Sem horário, texto ou custo individual registrado.',[75,112,153,205,251,325,370,417][index%8],1.4+index%5*.43,hub,'Chamadas',{star:true,hub,index,phase:index*2.39996+angle})
    }
  }
  if(!nodes.has(focus))focus='total'
  renderGraph();tree();select(focus,false)
  $('cards').replaceChildren()
  for(const id of ['net','total','source','req','reply','calls']){
    const n=nodes.get(id),b=btn(n.label,()=>select(id)),v=document.createElement('strong')
    if(id==='net')b.className=saved>=0?'win':'loss'
    v.textContent=n.value;b.append(v);$('cards').append(b)
  }
  // Where the tokens go: the heaviest operation is the first place to look for savings.
  $('ops').replaceChildren()
  const used=[...ops.values()].reduce((s,a)=>s+a.tokens,0)
  for(const [op,a] of [...ops].sort((x,y)=>y[1].tokens-x[1].tokens)){
    const row=btn('',()=>select('op:'+op)),name=document.createElement('b'),bar=document.createElement('i'),fill=document.createElement('span'),info=document.createElement('small')
    const part=used?a.tokens/used:0
    name.textContent=op
    fill.style.width=Math.max(1,100*part).toFixed(1)+'%'
    bar.append(fill)
    info.textContent=fmt(a.tokens)+' tokens · '+fmt(Math.round(100*part))+'% · '+fmt(a.calls)+' chamadas · '+fmt(a.calls?Math.round(a.tokens/a.calls):0)+' por chamada'
    row.append(name,bar,info)
    $('ops').append(row)
  }
  $('opsNote').textContent=ops.size?'Respostas grandes vêm de intervalos longos. Peça só o trecho que vai usar.':'Sem chamadas datadas no período.'
  $('trend').replaceChildren()
  $('note').textContent=live?'Variação desde '+new Date(opened).toLocaleString('pt-BR'):rows.length?'Selecione uma barra para ver o dia.':'Histórico anterior sem datas. O detalhamento exige o MCP desta versão.'
  if(rows.length){
    const max=Math.max(1,...daily.values())
    for(let i=(days>0?days:30)-1;i>=0;i--){
      const date=day(i),n=daily.get(date)||0,s=dailySource.get(date)||0,b=btn('',()=>$('note').textContent=b.title)
      b.title=date+' · '+tokens(n)+' usados'+(s?' · '+fmt(s-n)+' economizados':'');b.setAttribute('aria-label',b.title)
      b.style.height=(4+75*n/max)+'px';$('trend').append(b)
    }
  }
}
async function get(route){
  const res=await fetch(route,{cache:'no-store'})
  if(!res.ok)throw Error(route)
  return res.json()
}
function edit(note,title='',body=''){
  editing=note;$('title').value=note?.title??title;$('body').value=note?.body??body;$('type').value=note?.type??'nota'
  $('remove').hidden=!note;$('message').textContent='[[Nome]] conecta notas, operações e skills. #tag agrupa notas.'
  $('editor').showModal()
}
$('new').onclick=()=>edit()
$('daily').onclick=()=>{
  const date=new Date().toISOString().slice(0,10)
  edit(vault.notes.find(n=>n.title===date),date,'#diário\n')
}
$('cancel').onclick=()=>$('editor').close()
const reader=vaultView({box:$('cofre'),notes:()=>vault.notes,edit,open:n=>{tab('network');select('note:'+n.title)}})
async function post(route,data){
  const res=await fetch(route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  const out=await res.json().catch(()=>({}))
  if(!res.ok)throw Error(out.error||'Não foi possível salvar.')
  setVault(out.vault)
  return out.done
}
function setVault(next){
  vault=next
  $('folder').textContent=vault.folder?'Arquivos em '+vault.folder+(vault.skipped?' · '+vault.skipped+' ignorados (título repetido ou grande demais)':''):'Sessão temporária: o cofre some ao desconectar.'
  draw()
  if(!$('cofre').hidden)reader.draw()
}
async function saveNote(remove){
  const inVault=!$('cofre').hidden
  try{
    const done=await post('note',{...(editing?{previous:editing.title,rev:editing.rev}:{}),...(remove?{remove}:{title:$('title').value,type:$('type').value,body:$('body').value})})
    $('editor').close()
    if(!remove){if(inVault)reader.show(done.title);else{tab(mode);select('note:'+done.title)}}
  }catch(e){$('message').textContent=e.message}
}
$('addNote').onclick=()=>edit()
$('addChat').onclick=()=>{$('chatForm').reset();$('chatMessage').textContent='';$('chat').showModal()}
$('chatCancel').onclick=()=>$('chat').close()
$('chatFile').onchange=async()=>{
  const file=$('chatFile').files[0]
  if(!file)return
  if(file.size>2097152){$('chatMessage').textContent='O arquivo excede 2 MiB. Divida a conversa.';return}
  $('chatText').value=await file.text()
  if(!$('chatTitle').value)$('chatTitle').value=file.name.replace(/\.txt$/i,'').replace(/[\[\]|]/g,' ').slice(0,80)
}
$('chatForm').onsubmit=async e=>{
  e.preventDefault()
  try{
    const done=await post('import',{title:$('chatTitle').value,text:$('chatText').value})
    $('chat').close();tab('notes');reader.show(done.title)
    say(fmt(done.messages)+' mensagens de '+done.people.length+' pessoas')
  }catch(e){$('chatMessage').textContent=e.message}
}
$('form').onsubmit=e=>{e.preventDefault();saveNote(false)}
$('remove').onclick=()=>{if(confirm('Mover esta nota para a .lixeira do cofre?'))saveNote(true)}
async function refresh(){
  if(busy)return
  busy=true
  try{
    const next=await get('usage')
    // Notes saved by the AI or edited in Obsidian appear without reloading the page.
    if(await get('revision')!==vault.revision)setVault(await get('vault'))
    if(!initial||Object.keys(initial.totals).some(k=>(next.totals[k]||0)<initial.totals[k])){
      initial=next;opened=new Date().toISOString()
    }
    const names=await get('skills').catch(()=>skills)
    const skillsChanged=JSON.stringify(names)!==JSON.stringify(skills)
    skills=names
    const changed=skillsChanged||JSON.stringify(data)!==JSON.stringify(next)
    const delta=(next.totals.calls||0)-(data?.totals.calls||0)
    if(data&&delta>0)say('+'+delta+' chamada'+(delta>1?'s':'')+' no perfil')
    data=next
    if(changed)draw()
    $('status').textContent='●  Local · '+new Date().toLocaleTimeString('pt-BR')
  }catch(e){$('status').textContent='Dados indisponíveis';console.error(e)}
  finally{busy=false}
}
$('period').onchange=$('skills').onchange=$('dots').onchange=draw
$('refresh').onclick=refresh
$('save').onclick=()=>{
  if(!exportData)return
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(exportData,null,2)],{type:'application/json'}))
  a.download='rtkx-uso.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
async function load(){
  try{setVault(await get('vault'))}catch{say('Não foi possível carregar as notas.')}
  await refresh()
  setInterval(()=>{if(!document.hidden)refresh()},3000)
}
load()
$('shape').onchange=()=>{tab('galaxy');$('caption').animate?.([{opacity:.4,transform:'translateY(5px)'},{opacity:1,transform:'none'}],matchMedia('(prefers-reduced-motion: reduce)').matches?0:350)}
function stepShape(delta){
  const s=$('shape'),list=[...s.options].filter(o=>!o.disabled)
  s.value=list[(list.indexOf(s.selectedOptions[0])+delta+list.length)%list.length].value
  s.onchange()
}
let tourTimer
function tour(active){
  clearInterval(tourTimer)
  if(active&&$('play').getAttribute('aria-pressed')!=='true')$('play').click()
  if(active&&Number($('speed').value)===0)$('speed').value=1
  $('tour').setAttribute('aria-pressed',String(active))
  $('tour').textContent=active?'Ⅱ':'▷'
  $('tour').title=active?'Parar passeio':'Alternar modelos a cada 9 segundos'
  if(active)tourTimer=setInterval(()=>{
    if(!document.hidden&&!$('shapes').hidden&&$('config').hidden&&!document.querySelector('dialog[open]')&&$('play').getAttribute('aria-pressed')==='true'&&Number($('speed').value)>0)stepShape(1)
  },9000)
}
$('tour').onclick=()=>tour($('tour').getAttribute('aria-pressed')!=='true')
$('space').addEventListener('pointerdown',()=>tour(false))
$('play').addEventListener('click',()=>tour(false))
$('prevShape').onclick=()=>stepShape(-1)
$('nextShape').onclick=()=>stepShape(1)
const colors=[...document.querySelectorAll('[data-tint]')]
function paint(){
  for(const b of colors)b.setAttribute('aria-pressed',String(b.dataset.tint===$('tint').value))
}
for(const b of colors){
  b.setAttribute('aria-label',b.title)
  b.onclick=()=>{$('tint').value=b.dataset.tint;paint()}
}
$('tint').oninput=paint
$('palette').hidden=true
paint()
$('import').onclick=()=>$('designer').showModal()
$('quit').onclick=()=>$('designer').close()
$('file').onchange=async()=>{
  const file=$('file').files[0]
  if(!file)return
  try{
    if(file.size>131072)throw Error('O arquivo excede 128 KiB.')
    view.install(readShape(await file.text()))
    $('shape').lastElementChild.disabled=false
    $('shape').value='custom';$('shape').onchange()
    $('designer').close();$('error').textContent=''
  }catch{$('error').textContent='Arquivo inválido. Confira o formato, as coordenadas e o tamanho.'}
  finally{$('file').value=''}
}
$('sample').onclick=()=>{
  const paths=[]
  for(const side of [-1,1])for(const radius of [1,.72,.44]){
    const path=[]
    for(let i=0;i<=95;i++){
      const t=i/95*Math.PI*2
      path.push([side*radius*(.44+.44*Math.cos(t))*(1+.22*Math.sin(t)),-radius*Math.sin(t)*(.71+.19*Math.sin(t)),.2*Math.cos(2*t)])
    }
    paths.push(path)
  }
  paths.push([[0,-.6,0],[0,.6,0]])
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,paths})],{type:'application/json'}))
  a.download='borboleta.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
async function copy(id,b){
  try{await navigator.clipboard.writeText($(id).value);b.textContent='Copiado'}
  catch{$(id).select();b.textContent='Use Ctrl+C'}
}
$('copyPrompt').onclick=()=>copy('promptText',$('copyPrompt'))
$('copyText').onclick=()=>copy('preview',$('copyText'))
let sourceNote,requestNo=0
function resetPack(){
  requestNo++
  $('counts').textContent=$('omitted').textContent=$('preview').value=''
  $('copyText').disabled=true;$('copyText').textContent='Copiar contexto'
}
function openPack(note){
  sourceNote=note;$('priority').value=''
  $('origin').textContent=note.title
  $('pack').showModal()
  $('build').click()
}
$('leave').onclick=()=>$('pack').close()
for(const id of ['budget','depth','back','priority'])$(id).oninput=resetPack
$('build').onclick=async()=>{
  resetPack()
  if(!$('budget').reportValidity())return
  const seq=requestNo
  $('counts').textContent='Medindo…'
  try{
    const res=await fetch('context',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
      revision:vault.revision,title:sourceNote.title,budget:Number($('budget').value),depth:Number($('depth').value),backlinks:$('back').checked,priority:$('priority').value
    })})
    if(!res.ok)throw Error(res.status===409?'As notas mudaram. Recarregue a página.':'Confira o orçamento e o perfil.')
    const d=await res.json()
    if(seq!==requestNo)return
    $('counts').textContent=d.text?fmt(d.baseline)+' → '+fmt(d.tokens)+' tokens · '+d.included.length+' de '+vault.notes.length+' notas':'Nota principal acima do teto. Aumente o orçamento.'
    $('preview').value=d.text
    $('omitted').textContent=[d.over.length?'Sem espaço ou sem a nota principal: '+d.over.join(', '):'',d.outside.length?'Fora do alcance: '+d.outside.join(', '):''].filter(Boolean).join('\n')
    $('copyText').disabled=!d.text
  }catch(e){if(seq===requestNo)$('counts').textContent=e.message}
}
