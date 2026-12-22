'use strict'
// Reader for the local vault. Note text is only ever inserted as text, never as HTML.
const KINDS={nota:['Notas','#dbd7fb'],pessoa:['Pessoas','#ffc27d'],conversa:['Conversas','#65ffce'],decisao:['Decisões','#ff9fc4']}
const linkPattern=/\[\[([^\]\n|]+)(?:\|([^\]\n]*))?\]\]/gu
function noteLinks(note){return new Set([...note.body.matchAll(linkPattern)].map(m=>m[1].trim().toLowerCase()))}
function chatRows(body){
  const rows=[]
  for(const line of body.split('\n')){
    const m=/^- (?:(\d\d:\d\d) )?(?:\*\*([^*\n]+):\*\* )?(.*)$/.exec(line)
    if(line.startsWith('## '))rows.push({day:line.slice(3)})
    else if(m)rows.push({time:m[1]||'',who:m[2]||'',text:m[3]})
    else if(rows.length&&!rows.at(-1).day&&line.startsWith('  '))rows.at(-1).text+='\n'+line.slice(2)
    else if(line.trim())rows.push({text:line,who:'',time:''})
  }
  return rows
}
function vaultView({box,notes,open,edit}){
  let kind='',query='',current='',limit=300
  const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
  const fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  const button=(text,fn,cls)=>{const b=el('button',cls,text);b.type='button';b.onclick=fn;return b}
  function rich(parent,text){
    let at=0
    for(const m of text.matchAll(/\[\[([^\]\n|]+)(?:\|([^\]\n]*))?\]\]|\*\*([^*\n]+)\*\*/gu)){
      parent.append(text.slice(at,m.index));at=m.index+m[0].length
      if(m[3])parent.append(el('b','',m[3]))
      else{
        const name=m[1].trim(),target=notes().find(n=>n.title.toLowerCase()===name.toLowerCase())
        parent.append(button(m[2]||name,()=>target?show(target.title):edit(null,name),'wiki'+(target?'':' missing')))
      }
    }
    parent.append(text.slice(at))
    return parent
  }
  const list=box.querySelector('#noteList'),page=box.querySelector('#notePage'),chips=box.querySelector('#kinds')
  function draw(){
    const all=notes(),q=fold(query)
    chips.replaceChildren(...[['','Tudo'],...Object.entries(KINDS).map(([k,v])=>[k,v[0]])].map(([k,label])=>{
      const b=button(label+' '+all.filter(n=>!k||n.type===k).length,()=>{kind=k;draw()})
      b.setAttribute('aria-pressed',String(kind===k));return b
    }))
    const found=all.filter(n=>(!kind||n.type===kind)&&(!q||fold(n.title+'\n'+n.body).includes(q)))
      .sort((a,b)=>(b.updated||'').localeCompare(a.updated||'')||a.title.localeCompare(b.title))
    list.replaceChildren(...found.slice(0,300).map(n=>{
      const b=button('',()=>show(n.title)),dot=el('i')
      dot.style.backgroundColor=KINDS[n.type][1]
      const line=q&&n.body.split('\n').find(l=>fold(l).includes(q))||n.body.split('\n').find(l=>l.trim())||'Sem texto ainda'
      b.append(dot,el('b','',n.title),el('small','',[KINDS[n.type][0],n.updated].filter(Boolean).join(' · ')),el('span','',line.replace(/\*\*|\[\[|\]\]|^- /g,'').slice(0,110)))
      b.classList.toggle('active',n.title===current);return b
    }))
    if(!found.length)list.append(el('p','',all.length?'Nada encontrado.':'Seu cofre está vazio. Crie uma nota ou importe uma conversa.'))
    if(found.length>300)list.append(el('p','','Mostrando 300 de '+found.length+'. Refine a busca.'))
    body()
  }
  function body(){
    const n=notes().find(n=>n.title===current)
    box.classList.toggle('reading',!!n)
    if(!n){page.replaceChildren(el('p','empty','Escolha uma nota para ler.'));return}
    const top=el('div','noteHead')
    top.append(button('‹ Voltar',()=>{current='';draw()},'back'),el('h1','',n.title))
    const meta=[KINDS[n.type][0],n.updated&&'atualizada em '+n.updated,n.by&&'por '+(n.by==='ia'?'IA':'você'),n.project&&'projeto '+n.project].filter(Boolean).join(' · ')
    const acts=el('div','noteActs')
    acts.append(button('Editar',()=>edit(n)),button('Ver no grafo',()=>open(n)))
    top.append(el('small','',meta),acts)
    const parts=[top]
    if(n.stale?.length)parts.push(el('p','stale','Pode estar desatualizada. Mudou desde a nota: '+n.stale.join(', ')))
    if(n.files.length)parts.push(el('p','','Arquivos: '+n.files.join(', ')))
    const text=el('div','noteText')
    if(n.type==='conversa'){
      const rows=chatRows(n.body),people=[...new Set(rows.map(r=>r.who).filter(Boolean))]
      for(const r of rows.slice(0,limit)){
        if(r.day){text.append(el('div','day',r.day.split('-').reverse().join('/')));continue}
        if(!r.who){text.append(rich(el('p','system'),r.text));continue}
        const b=el('div','bubble tone'+people.indexOf(r.who)%5+(people.length===2&&people[1]===r.who?' own':''))
        b.append(el('b','',r.who),rich(el('span'),r.text));if(r.time)b.append(el('small','',r.time))
        text.append(b)
      }
      if(rows.length>limit)text.append(button('Mostrar mais '+Math.min(300,rows.length-limit),()=>{limit+=300;body()},'primary'))
    }else for(const line of n.body.split('\n')){
      const h=/^(#{1,4}) (.+)$/.exec(line),li=/^\s*[-*] (.+)$/.exec(line)
      text.append(rich(el(h?'h3':li?'li':'p'),h?h[2]:li?li[1]:line))
    }
    parts.push(text)
    const back=notes().filter(x=>x!==n&&noteLinks(x).has(n.title.toLowerCase()))
    if(back.length){
      parts.push(el('h3','',(n.type==='pessoa'?'Aparece em':'Citada em')+' · '+back.length))
      const row=el('div','refs')
      for(const x of back.slice(0,60))row.append(button(x.title,()=>show(x.title)))
      parts.push(row)
    }
    page.replaceChildren(...parts)
  }
  function show(title){current=title;limit=300;draw();page.scrollTop=0}
  box.querySelector('#noteQuery').oninput=e=>{query=e.target.value.trim();draw()}
  return {draw,show}
}
