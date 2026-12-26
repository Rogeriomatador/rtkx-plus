'use strict'
// The village of the site, built piece by piece when the visitor asks. Same drawing code as the private panel.
{
  const el=id=>document.getElementById(id),go=el('criarVer'),box=el('criarPalco');let stage
  const load=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=no;document.head.append(s)})
  go?.addEventListener('click',async()=>{
    if(stage)return stage.replay()
    go.disabled=true;go.textContent='Carregando'
    try{
      const [r]=await Promise.all([fetch('data/vila.json?v=0803'),load('texturas.js?v=0803'),load('criar.js?v=0803')]);if(!r.ok)throw 0
      const scene=await r.json();el('criarFoto').hidden=true;box.hidden=false;stage=palco(box);if(!stage)throw 0
      stage.show(scene);go.textContent='Montar de novo'
    }catch{el('criarFoto').hidden=false;box.hidden=true;go.textContent='Este navegador não abriu a cena 3D'}
    go.disabled=false
  })
}
