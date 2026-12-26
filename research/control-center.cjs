'use strict'
// Offline report. Only emit aggregate counters, never source, transcript or file paths.
const fs=require('node:fs'),assert=require('node:assert/strict')
const d=JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
assert.equal(d.unit,'o200k_base tokens')
const fields=['total','calls','retries','worseThanDirect','verified']
const pick=a=>a.map(r=>fields.map(k=>{assert(Number.isSafeInteger(r[k])&&r[k]>=0);return r[k]}))
const data=[d.summary,...d.partitions.map(p=>p.strategies)].map(a=>{
 assert.deepEqual(a.map(r=>r.strategy),['direct','receipt-fifo','receipt-scope','receipt-protected','adaptive-fifo','adaptive-protected'])
 return pick(a)
})
assert.deepEqual(d.partitions.map(p=>p.partition),['discovery','holdout','challenge','stress-a','stress-b','stress-c','cache-a','cache-b'])
for(let i=0;i<6;i++)for(let j=0;j<5;j++)assert.equal(data[0][i][j],data.slice(1).reduce((n,p)=>n+p[i][j],0))
// Only validated counters and fixed labels cross into the HTML report.
function sessions(filename){
 if(!filename)return ''
 const {rows}=JSON.parse(fs.readFileSync(filename,'utf8'))
 assert(Array.isArray(rows)&&rows.length>0&&rows.length<=1000)
 const tasks=new Map([['incident','Incidente'],['limits','Limites'],['mcp','MCP nativo'],['tool','Shell'],['prepared','MCP preparado']])
 const modes=new Map([['direct','Direta'],['plain','Pares'],['refs','Referências']])
 const fmt=n=>n.toLocaleString('pt-BR')
 const sum=k=>rows.reduce((v,r)=>v+r[k],0)
 const body=rows.map(r=>{
  assert(tasks.has(r.task)&&modes.has(r.mode))
  for(const k of ['input','cached','output','ms','prompt','localCalls','tools','known'])assert(Number.isSafeInteger(r[k])&&r[k]>=0)
  assert(r.input>=r.cached&&r.known===r.input+r.output)
  assert(typeof r.correct==='boolean'&&typeof r.complete==='boolean')
  assert(r.complete?r.total===r.known:r.total===null&&!r.correct)
  const state=!r.complete?'Incompleta':r.correct?'Correta':'Sem acerto'
  return '<tr>'+[tasks.get(r.task),modes.get(r.mode),state,...[r.prompt,r.input,r.cached,r.output,r.known,r.tools,r.localCalls,r.ms].map(fmt)].map(v=>'<td>'+v+'</td>').join('')+'</tr>'
 }).join('')
 const correct=rows.filter(r=>r.correct).length
 const missed=rows.filter(r=>!r.correct).reduce((n,r)=>n+r.known,0)
 return '<section id="sessions"><small>CODEX CLI · OBSERVAÇÕES LOCAIS</small><h2>'+correct+' de '+rows.length+' respostas corretas</h2><p>'+fmt(sum('known'))+' tokens informados · '+fmt(missed)+' em sessões sem acerto. O cache já está incluído na entrada.</p>'+
 '<div style="overflow:auto"><table><thead><tr><th>Tarefa</th><th>Formato</th><th>Resultado</th><th>Pedido local</th><th>Entrada</th><th>Cache</th><th>Saída</th><th>Conhecidos</th><th>Ferramentas¹</th><th>MCP local</th><th>ms</th></tr></thead><tbody>'+body+'</tbody></table></div>'+
 '<p>¹ Chamadas concluídas registradas pelo CLI, inclusive falhas. O shell bloqueado pode não emitir evento de ferramenta. Pedido local estimado em o200k_base. O tempo é do processo do agente. MCP preparado usa um cliente separado antes da sessão. Os ensaios são pontuais e não representam faturamento.</p></section>'
}
console.log(`<!doctype html><html lang="pt-BR"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>RTKX Plus · Laboratório 3D</title>
<style>
*{box-sizing:border-box}body{background:#0b1420;color:#eef6fc;font:16px system-ui;margin:5vw auto;padding:0 5%;max-width:1160px}
small,b{color:#64e3ca;letter-spacing:.1em}h1{font-size:clamp(26px,4vw,48px);margin:12px 0}p{color:#b2c8db;line-height:1.55}
select,button{background:#16283b;color:white;border:1px solid #466278;padding:9px;border-radius:6px;font:inherit}button{cursor:pointer}
#stage{perspective:950px;overflow:hidden;background:radial-gradient(ellipse at bottom,#193551,#0d1d30);border:1px solid #284256;border-radius:15px;margin:20px 0}
#plot{display:flex;height:285px;align-items:end;justify-content:space-evenly;padding-bottom:42px}
.bar{position:relative;transform:perspective(750px) rotateX(-12deg) rotateY(var(--angle));width:10%;background:var(--c);transform-style:preserve-3d;color:#0b1420;font-weight:bold;border:0;border-radius:0;padding:0}
.bar:after,.bar:before{content:"";position:absolute;background:var(--c);filter:brightness(.63)}
.bar:after{left:100%;top:0;height:100%;width:16px;transform-origin:left;transform:rotateY(90deg)}
.bar:before{bottom:100%;left:0;width:100%;height:16px;transform-origin:bottom;transform:rotateX(90deg);filter:brightness(1.2)}
table{width:100%;border-collapse:collapse;white-space:nowrap}td,th{text-align:right;border-bottom:1px solid #243c50;padding:11px}td:first-child,th:first-child{text-align:left}th{color:#93aec5}tr.active{background:#193748}label{display:inline-block;margin:5px 18px 5px 0}input{vertical-align:middle}
</style>
<small>RTKX PLUS &nbsp; / &nbsp; ETAPA 31 &nbsp; / &nbsp; LOCAL</small>
<h1>Custo por estratégia</h1><p>51 tarefas sintéticas da etapa 28 · o200k_base · dados locais congelados</p>
<label>Grupo <select id="group"></select></label><label>Giro <input type=range min=-26 max=26 value=-12 id="turn"></label>
<div id="stage"><div id="plot"></div></div>
<div id="detail" aria-live="polite"></div><div style="overflow:auto"><table><thead><tr><th>Estratégia</th><th>Tokens</th><th>Chamadas</th><th>Retentativas</th><th>Pior que direta¹</th><th>Passos verificados</th></tr></thead><tbody></tbody></table></div>
<p>¹ Quantidade de tarefas com custo maior que a leitura direta. Selecione uma barra para comparar. A altura representa tokens e a escala muda por grupo.</p>
<p>Inclui instruções, pedidos, respostas e recuperações simuladas. Exclui transporte, esquema MCP, histórico reenviado e raciocínio do agente. Nenhum agente ao vivo conectado.</p>
${sessions(process.argv[3])}
<script>
const data=${JSON.stringify(data)},labels=['Direta','Recibos FIFO','Por escopo','Protegida','Adaptativa FIFO','Adaptativa protegida']
const el=id=>document.getElementById(id),g=el('group'),plot=el('plot'),rot=el('turn'),table=document.querySelector('tbody')
;['Todos','Descoberta','Reserva','Desafio','Estresse A','Estresse B','Estresse C','Cache A','Cache B'].forEach((n,i)=>g.add(new Option(n,i)))
const fmt=n=>n.toLocaleString('pt-BR')
function show(index=5){
 const a=data[+g.value],max=Math.max(...a.map(r=>r[0]))
 plot.replaceChildren();table.replaceChildren()
 a.forEach((r,i)=>{
 const bar=document.createElement('button');bar.className='bar';bar.style.height=190*r[0]/max+'px'
 bar.style.setProperty('--c',i===index?'#64e3ca':'#83aee6');bar.title=labels[i]+' · '+fmt(r[0]);bar.setAttribute('aria-label',bar.title);bar.textContent=i+1
 bar.onclick=()=>{show(i);plot.children[i].focus()};plot.append(bar)
 const tr=table.insertRow();if(i===index)tr.className='active'
 ;[(i+1)+'  '+labels[i],...r.map(fmt)].forEach(v=>tr.insertCell().textContent=v)
 })
 const delta=a[index][0]-a[0][0]
 el('detail').textContent=labels[index]+'  ·  '+fmt(Math.abs(delta))+' tokens '+(delta>0?'acima':delta<0?'abaixo':'de diferença')+' da leitura direta'
}
rot.oninput=()=>plot.style.setProperty('--angle',rot.value+'deg')
g.onchange=()=>show();rot.oninput();show()
</script></html>`)
