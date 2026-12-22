'use strict'
// Interactive demo. Fictional notes; excerpts and token counts were produced by the real vault search.
{
  const $=id=>document.getElementById(id),kinds={pessoa:'Pessoa',conversa:'Conversa',decisao:'Decisão',nota:'Nota'}
  const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
  fetch('data/vault-demo.json').then(r=>{if(!r.ok)throw 0;return r.json()}).then(d=>{
    function rich(box,text){
      for(const part of text.split(/(\[\[[^\]]+\]\]|\*\*[^*]+\*\*)/)){
        const name=part.startsWith('[[')?part.slice(2,-2):'',note=name&&d.notes.find(n=>n.title===name)
        if(note){const b=el('button','wiki',name);b.type='button';b.onclick=()=>show(note);box.append(b)}
        else box.append(part.startsWith('**')?el('b','',part.slice(2,-2)):name||part)
      }
      return box
    }
    function show(note){
      const page=$('demoPage');page.replaceChildren(el('h3','',note.title),el('small','',kinds[note.type]+(note.by==='ia'?' · escrita pela IA a pedido':'')))
      const people=[]
      for(const line of note.body.split('\n')){
        const m=/^- (\d\d:\d\d) \*\*([^*]+):\*\* (.*)$/.exec(line)
        if(m){
          if(!people.includes(m[2]))people.push(m[2])
          const b=el('div','bubble'+(people.indexOf(m[2])===1?' own':''));b.append(el('b','',m[2]),el('span','',m[3]),el('small','',m[1]));page.append(b)
        }else if(line.startsWith('## '))page.append(el('div','day',line.slice(3).split('-').reverse().join('/')))
        else if(line)page.append(rich(el('p'),line.replace(/^- /,'• ')))
      }
      const back=d.notes.filter(n=>n!==note&&n.body.includes('[['+note.title+']]'))
      if(back.length)page.append(rich(el('p','refs'),'Aparece em: '+back.map(n=>'[['+n.title+']]').join(' ')))
      for(const b of $('demoList').children)b.setAttribute('aria-pressed',String(b.dataset.title===note.title))
      page.scrollTop=0
    }
    for(const n of d.notes){const b=el('button','');b.type='button';b.dataset.title=n.title;b.append(el('b','',n.title),el('small','',kinds[n.type]));b.onclick=()=>show(n);$('demoList').append(b)}
    function ask(x){
      $('demoAnswer').textContent=x.text
      $('demoCost').textContent=x.tokens+' tokens com o cofre · '+d.allNotesTokens+' tokens colando todas as notas'
      for(const b of $('demoAsk').children)b.setAttribute('aria-pressed',String(b.textContent===x.q))
    }
    for(const x of d.questions){const b=el('button','',x.q);b.type='button';b.onclick=()=>ask(x);$('demoAsk').append(b)}
    show(d.notes.find(n=>n.type==='conversa'));ask(d.questions[0])
  }).catch(()=>{$('demoPage').textContent='Não foi possível carregar a demonstração.'})
}
