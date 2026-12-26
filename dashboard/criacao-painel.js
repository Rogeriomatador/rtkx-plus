'use strict'
// The page of the panel: asks this computer twice a second what changed. The model is not involved.
{
  const el=id=>document.getElementById(id),stage=palco(el('stage')),said={photo:'medindo a foto',draw:'desenhando',fit:'aproximando da foto',build:'preparando para o Roblox',studio:'enviando ao Studio',done:'pronto',error:'com erro'}
  let want='',rev=0,shown='',wait=600
  const row=(a,b)=>{const li=document.createElement('li'),s=document.createElement('span'),n=document.createElement('b');s.textContent=a;s.title=a;n.textContent=b;li.append(s,n);return li}
  function sides(s){
    const n=new Map();for(const p of s.parts){const g=(s.groups[p.g]||'Solto').split('/')[0];n.set(g,(n.get(g)??0)+1)}
    el('groups').replaceChildren(...[...n].slice(0,60).map(([g,c])=>row(g,c.toLocaleString('pt-BR'))))
    el('facts').textContent=s.parts.length.toLocaleString('pt-BR')+' peças, '+Object.keys(s.mats).length+' materiais'
  }
  async function look(){
    try{
      const r=await fetch('ao-vivo?id='+encodeURIComponent(want),{cache:'no-store'});if(!r.ok)throw 0
      const s=await r.json();el('empty').hidden=!!s.id;wait=600
      if(s.id){
        const busy=!['done','error'].includes(s.state);el('name').textContent=s.name;el('state').textContent=(said[s.state]??'')+(s.score!==undefined&&s.state==='done'?' · '+Math.round(s.score*100)+'% parecido com a foto':'');el('state').className=busy?'busy':''
        el('error').hidden=s.state!=='error';el('error').textContent=s.error??''
        const list=s.list.map(x=>x.id+x.name).join();if(list!==shown){shown=list;el('which').replaceChildren(...s.list.map(x=>{const o=document.createElement('option');o.value=x.id;o.textContent=x.name;return o}))}el('which').value=s.id;el('which').hidden=s.list.length<2
        const key=s.id+':'+s.rev;if(s.rev&&key!==rev){const q=await fetch('ao-vivo-cena?id='+s.id,{cache:'no-store'});if(q.ok){const scene=await q.json();if(scene){rev=key;stage?.show(scene);sides(scene)}}}
      }
    }catch{wait=2500;el('state').textContent='painel desligado'}
    setTimeout(look,document.hidden?3000:wait)
  }
  if(!stage){el('empty').hidden=false;el('empty').textContent='Este navegador não mostra 3D (WebGL 2).'}
  el('replay').onclick=()=>stage?.replay();el('spin').onclick=()=>el('spin').setAttribute('aria-pressed',String(stage?.spin()));el('home').onclick=()=>stage?.home();el('which').onchange=()=>{want=el('which').value;rev=0}
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)el('spin').setAttribute('aria-pressed','false')
  look()
}
