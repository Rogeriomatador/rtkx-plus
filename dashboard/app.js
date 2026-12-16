'use strict'
const $=id=>document.getElementById(id),fmt=n=>n.toLocaleString('pt-BR')
const map=$('map'),purple='#b492ff',aqua='#57dac6',blue='#73afff',gold='#ffbd81'
let data,exportData,focus='total',zoom=1,x=0,y=0,pan,layer,nodes
function button(label,fn){
  const b=document.createElement('button')
  b.textContent=label;b.onclick=fn
  return b
}
function svg(tag,attrs,parent){
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag)
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v)
  parent.append(el);return el
}
function transform(){if(layer)layer.setAttribute('transform','translate('+(400+x)+' '+(202+y)+') scale('+zoom+') translate(-400 -202)')}
function scale(n){zoom=Math.max(.55,Math.min(4,zoom*n));transform()}
$('plus').onclick=()=>scale(1.25)
$('minus').onclick=()=>scale(.8)
$('home').onclick=()=>{zoom=1;x=y=0;transform()}
map.onwheel=e=>{e.preventDefault();scale(e.deltaY>0?.9:1.1)}
map.onpointerdown=e=>{if(e.target.closest('[role=button]'))return;map.setPointerCapture(e.pointerId);pan=[e.clientX,e.clientY,x,y]}
map.onpointermove=e=>{if(!pan)return;const k=map.getScreenCTM().a;x=pan[2]+(e.clientX-pan[0])/k;y=pan[3]+(e.clientY-pan[1])/k;transform()}
map.onlostpointercapture=()=>pan=null
function select(id){
  focus=id
  const n=nodes.get(id)
  $('selected').textContent=n.label
  $('value').textContent=fmt(n.value)+(id==='calls'?' chamadas':' tokens')
  $('explain').textContent=n.desc
  $('links').replaceChildren()
  for(const a of nodes.values()){
    a.ring.setAttribute('opacity',a===n?1:0)
    if(a.parent!==id&&a.id!==n.parent)continue
    const b=button(a.label,()=>select(a.id)),num=document.createElement('b')
    num.textContent=fmt(a.value);b.append(num);$('links').append(b)
  }
}
let initial,opened
function difference(now,old,keys){
  return Object.fromEntries(keys.map(k=>[k,(now[k]||0)-(old?.[k]||0)]))
}
function draw(){
  const live=$('period').value==='-1'
  const days=live?0:Number($('period').value)
  const day=i=>new Date(Date.now()-i*86400000).toISOString().slice(0,10)
  const key=r=>[r.day,r.op,r.mode].join('/')
  const prev=new Map(initial.rows.map(r=>[key(r),r]))
  const rows=live?data.rows.map(r=>({...r,...difference(r,prev.get(key(r)),['calls','req','reply','source'])})).filter(r=>r.calls>0):data.rows.filter(r=>!days||r.day>=day(days-1))
  const sum=k=>rows.reduce((s,r)=>s+r[k],0)
  const t=live?difference(data.totals,initial.totals,['calls','requestTokens','replyTokens','sourceTokens']):days?{calls:sum('calls'),requestTokens:sum('req'),replyTokens:sum('reply'),sourceTokens:sum('source')}:data.totals
  exportData={profile:data.profile,days,since:live?opened:null,totals:t,rows}
  const {calls=0,requestTokens:req=0,replyTokens:reply=0,sourceTokens:src=0}=t,total=req+reply
  $('profile').textContent='PERFIL  /  '+data.profile
  $('flags').textContent='--memory '+data.profile+' --meter o200k_base'
  $('cards').replaceChildren();map.replaceChildren();layer=svg('g',{},map);transform()
  nodes=new Map()
  function add(id,label,value,cx,cy,color,parent,desc,r=11){
    nodes.set(id,{id,label,value,cx,cy,color,parent,desc,r})
  }
  add('total','Consumo MCP',total,400,198,purple,null,'Pedidos e respostas textuais do RTKX. Explore os componentes abaixo. As operações oferecem outra divisão do mesmo consumo.',27)
  add('req','Pedidos',req,243,97,blue,'total','Nome e argumentos serializados das ferramentas.',14)
  add('reply','Respostas',reply,545,88,aqua,'total','Texto devolvido pelas ferramentas, incluindo avisos e erros.',20)
  add('calls','Chamadas',calls,132,200,gold,'total','Quantidade de chamadas registradas. Selecione uma operação para conferir seus tokens.',16)
  add('source','Fontes',src,663,199,blue,'total','Tokens das fontes capturadas, incluindo releituras. Esta referência não cobre todas as operações.',18)
  add('net','Saldo',src-total,565,315,src>=total?aqua:gold,'source','Fontes menos consumo. A diferença pode ser negativa e não equivale ao desconto na fatura.',13)
  const ops=new Map(),daily=new Map()
  for(const r of rows){
    const n=r.req+r.reply
    daily.set(r.day,(daily.get(r.day)||0)+n)
    const a=ops.get(r.op)||{tokens:0,calls:0,modes:new Map()}
    a.tokens+=n;a.calls+=r.calls;a.modes.set(r.mode,(a.modes.get(r.mode)||0)+n);ops.set(r.op,a)
  }
  const rest=total-sum('req')-sum('reply')
  if(rest>0)add('old','Sem categoria',rest,260,310,'#868ba9','calls','Consumo acumulado antes do detalhamento por operação. Não é possível recuperar as datas ou categorias anteriores.',13)
  const sorted=[...ops].sort((a,b)=>b[1].tokens-a[1].tokens)
  sorted.forEach(([op,a],i)=>{
    const id='op-'+op
    const label=op==='project_find'?'project_find':op
    add(id,label,a.tokens,80+(i%5)*150,450+Math.floor(i/5)*100,purple,'calls',fmt(a.calls)+' chamadas. '+[...a.modes].map(([m,n])=>m+' · '+fmt(n)).join(' / '),7+10*Math.sqrt(a.tokens/(total||1)))
  })
  map.setAttribute('viewBox','0 0 800 '+(405+Math.ceil(sorted.length/5)*100))
  for(const a of nodes.values()){
    if(!a.parent)continue
    const b=nodes.get(a.parent)
    svg('path',{d:'M'+b.cx+' '+b.cy+' Q'+((a.cx+b.cx)/2)+' '+(a.cy-35)+' '+a.cx+' '+a.cy,fill:'none',stroke:a.color,'stroke-opacity':.46,'stroke-width':1.7,'stroke-dasharray':['source','net','calls'].includes(a.id)?'5 6':'none'},layer)
  }
  for(const a of nodes.values()){
    const g=svg('g',{transform:'translate('+a.cx+' '+a.cy+')',role:'button',tabindex:0,'aria-label':a.label+' '+fmt(a.value)},layer)
    svg('circle',{r:a.r*1.85,fill:a.color,opacity:.09},g)
    a.ring=svg('circle',{r:a.r+8,stroke:a.color,fill:'none'},g)
    svg('circle',{r:a.r,fill:a.color},g)
    const label=svg('text',{y:a.r+26,'text-anchor':'middle'},g)
    label.textContent=a.label
    svg('title',{},g).textContent=a.label+' · '+fmt(a.value)
    g.onclick=()=>select(a.id)
    g.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();select(a.id)}}
  }
  for(const id of ['total','req','reply','net']){
    const a=nodes.get(id),b=button(a.label,()=>select(id)),v=document.createElement('strong')
    v.textContent=fmt(a.value);if(id==='net'&&a.value<0)v.style.color=gold
    b.append(v,id==='total'?fmt(calls)+' chamadas':id==='net'?'Fontes − consumo':'tokens')
    $('cards').append(b)
  }
  select(nodes.has(focus)?focus:'total')
  $('trend').replaceChildren()
  $('note').textContent=rows.length?'Selecione uma barra para conferir o consumo do dia.':'Ainda não há detalhe diário para o período. Inicie o MCP desta versão com medição e perfil.'
  if(rows.length){
    const max=Math.max(1,...daily.values())
    for(let i=(days||30)-1;i>=0;i--){
      const date=day(i),n=daily.get(date)||0
      const b=button('',()=>$('note').textContent=b.title)
      b.title=date+' · '+fmt(n)+' tokens';b.setAttribute('aria-label',b.title)
      b.style.height=(4+75*n/max)+'px';$('trend').append(b)
    }
  }
  if(live)$('note').textContent='Variação desde '+new Date(opened).toLocaleString('pt-BR')+'. Recarregar a página reinicia a referência.'
  if(rest>0)$('note').textContent+=' '+fmt(rest)+' tokens sem data ou categoria.'
}
let busy=false
async function refresh(){
  if(busy)return
  busy=true
  try{
    const response=await fetch('usage',{cache:'no-store'})
    if(!response.ok)throw Error()
    const next=await response.json()
    if(!initial||Object.keys(initial.totals).some(k=>(next.totals[k]||0)<initial.totals[k])){
      initial=next
      opened=new Date().toISOString()
    }
    const changed=JSON.stringify(data)!==JSON.stringify(next)
    data=next
    if(changed)draw()
    $('status').textContent='●  Local · '+new Date().toLocaleTimeString('pt-BR')
  }catch{$('status').textContent='Sem conexão · dados desatualizados'}
  finally{busy=false}
}
$('period').onchange=()=>{if(data)draw()}
$('refresh').onclick=refresh
$('save').onclick=()=>{
  if(!exportData)return
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(exportData,null,2)],{type:'application/json'}))
  a.download='rtkx-uso.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
refresh();setInterval(()=>{if(!document.hidden)refresh()},10000)
