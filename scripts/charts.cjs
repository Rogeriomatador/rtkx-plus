'use strict'
const fs=require('node:fs')
const assert=require('node:assert/strict')
const dark='#07121f',teal='#5ff5cd',white='#f2f7ff',muted='#a2b7cf',blue='#8cb3ff'
const fmt=n=>n.toLocaleString('pt-BR')
const pct=(raw,cost)=>((1-cost/raw)*100).toFixed(1).replace('.',',')+'%'
const rect=(x,y,w,h,fill,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'"/>'
const text=(x,y,str,size=18,color=white,weight=500,anchor='start')=>'<text x="'+x+'" y="'+y+'" fill="'+color+'" font-size="'+size+'" font-weight="'+weight+'" text-anchor="'+anchor+'">'+str+'</text>'
const tag=(x,y,str,color=teal)=>'<g letter-spacing="2">'+text(x,y,str,14,color,700)+'</g>'
function write(name,height,title,body){
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1120 '+height+'" width="1120" height="'+height+'" role="img" font-family="Inter,Segoe UI,Arial,sans-serif"><title>'+title+'</title>'+
    '<defs><linearGradient id="glow" x2="1" y2=".25"><stop stop-color="#0b1b2b"/><stop offset="1" stop-color="#092939"/></linearGradient><linearGradient id="flux"><stop stop-color="#638af6"/><stop offset="1" stop-color="#69f6cb"/></linearGradient></defs>'+
    rect(0,0,1120,height,dark,24)+body+'</svg>\n'
  fs.writeFileSync('docs/'+name+'.svg',svg)
}
function hero(){
  let b=rect(0,0,1120,260,'url(#glow)',24)
  for(let i=0;i<28;i++){
    const y=20+i*8
    const color=i%3===0?teal:blue
    b+='<path d="M 535 '+y+' C 685 '+(y-85*Math.sin(i*.23))+' 764 '+(235-y)+' 856 130 S 1002 '+(i%4*64+5)+' 1160 '+(y+26)+'" fill="none" stroke="'+color+'" opacity=".24"/>'
    if(i%2===0)b+='<circle cx="'+(535+i%5*4)+'" cy="'+y+'" r="2" fill="'+color+'"/>'
  }
  b+='<g transform="translate(767 46) skewX(-12)"><path d="M20 0h59l108 168h-59z" fill="url(#flux)"/><path d="M128 0h59l-52 81-30-46zM20 168l52-81 30 46-23 35z" fill="#ecfff9"/></g>'
  b+=tag(48,52,'LOCAL    /    MCP    /    v0.4.0')+text(44,146,'RTKX',84,white,750)+text(290,146,'Plus',84,teal,650)
  b+=text(48,202,'Da pergunta à linha exata.',26,muted)
  write('cover',260,'RTKX Plus • Da pergunta à linha exata',b)
}
function benchmarks(){
  for(const {version,total,...parts} of require('../docs/data/versions.json'))
    assert.equal(Object.values(parts).reduce((a,b)=>a+b,0),total,version)
  const d=require('../docs/data/benchmark.json')
  const n=require('../docs/data/native.json')
  const sum=key=>d.tasks.reduce((s,t)=>s+t[key],0)
  assert.equal(d.total,d.overhead+sum('cost'))
  assert.equal(d.totalRaw,sum('raw'))
  assert.equal(d.withFullRecall,d.total+sum('fullRecall'))
  const labels={scene:'Blender · materiais e faces',local:'Luau · importações',tree:'Studio · classes na árvore',studio:'Studio · importações'}
  let b=tag(42,44,'01    /    RTKX PLUS     +     MCP')+text(42,96,'Leitura seletiva',37,white,700)
  b+=text(42,135,'Quatro consultas verificadas  ·  o200k_base',21,muted)
  b+=text(1078,89,'−'+pct(d.totalRaw,d.total),52,teal,700,'end')+text(1078,130,fmt(d.totalRaw)+' → '+fmt(d.total)+' tokens',24,white,600,'end')
  b+=rect(42,167,1036,1,'#27415a')+tag(42,201,'PERGUNTA',muted)+tag(403,201,'FONTE INTEGRAL',blue)+tag(823,201,'FONTE',blue)+tag(970,201,'CONSULTA')
  const max=Math.max(...d.tasks.map(x=>x.raw))
  d.tasks.forEach(({label,raw,cost},i)=>{
    const y=239+i*58
    b+=text(42,y+6,labels[label],21,white,600)+rect(403,y-10,355,10,'#192b43',4)+rect(403,y-10,355*raw/max,10,blue,4)
    b+=rect(403,y+4,355*cost/max,10,teal,1)+text(891,y+7,fmt(raw),22,blue,600,'end')+text(1078,y+7,fmt(cost),22,teal,650,'end')
  })
  b+=rect(36,452,1048,58,'#102739',12)+text(54,489,'Ferramentas, instruções, conexão e descoberta',20,muted)
  b+=text(1067,489,'+ '+fmt(d.overhead),22,teal,700,'end')
  b+=text(42,557,'Se a IA também recuperar as quatro fontes completas, o total sobe para '+fmt(d.withFullRecall)+' tokens.',20,white)
  b+=text(42,594,'Amostra de recuperação de dados. A conversa e o raciocínio do modelo ficam fora da conta.',18,muted)
  write('benchmark',626,'Tokens de quatro consultas via MCP',b)
  let c=tag(42,42,'02    /    TERMINAL     •     MESMO ARQUIVO LUAU')+text(42,92,'Quais módulos o script importa?',32,white,700)
  c+=text(42,130,fmt(n.raw)+' tokens na fonte  ·  '+n.imports+' importações encontradas em cada comando  ·  apenas saída',20,muted)
  const groups=[['RTK original',blue,[['read -m 40',n.rtkPreview],['rg -n',n.rtkSearch]]],
    ['RTKX Plus',teal,[['graph … requires',n.rtkxGraph],['imports',n.rtkxImports]]]]
  const peak=Math.max(...groups.flatMap(g=>g[2].map(a=>a[1].tokens)))
  groups.forEach(([label,color,rows],i)=>{
    const x=42+i*542
    c+=text(x,192,label,24,color,700)
    rows.forEach(([name,result],j)=>{
      assert.equal(result.found,n.imports)
      const y=238+j*78
      c+=text(x,y,name,20)+text(x+483,y,result.tokens+' tokens',20,color,600,'end')
      c+=rect(x,y+15,483,12,'#1c3047',6)+rect(x,y+15,result.tokens*483/peak,12,color,6)
    })
  })
  c+=text(42,401,'Escala comum. A prévia e o grafo trazem contexto adicional. A busca literal pode incluir comentários.',18,muted)
  write('terminal',434,'RTK original e RTKX Plus medidos separadamente',c)
}
function community(){
  const history=require('../docs/data/community.json')
  const d=history.at(-1)
  let c=tag(42,44,'03    /    COMUNIDADE')+text(1078,45,'GitHub   ·   '+d.day+' UTC',18,muted,500,'end')
  const metrics=[['users','Uso declarado'],['downloads','Pacotes baixados'],['stars','Estrelas'],['forks','Forks'],['contributors','Colaboradores']]
  metrics.forEach(([key,label],i)=>{
    const x=42+i*213
    c+=text(x,124,fmt(d[key]),44,i===0?teal:white,700)+text(x,160,label,19,muted)
    const last=history.slice(-30),peak=Math.max(1,...last.map(v=>v[key]))
    c+=rect(x,219,174,1,'#38536a')
    last.forEach((v,j)=>{
      const height=38*v[key]/peak
      if(height)c+=rect(x+6*j,219-height,4,height,i===0?teal:blue,1)
    })
  })
  c+=text(42,266,'Até 30 registros diários. A reação em #1 indica uso voluntário. Downloads podem incluir repetições.',18,muted)
  write('community',296,'Contagens públicas do GitHub',c)
}
if(process.argv[2]!=='community'){hero();benchmarks()}
community()
