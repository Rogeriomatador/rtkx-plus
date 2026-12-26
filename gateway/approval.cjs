'use strict'
const http=require('node:http')
const {randomBytes}=require('node:crypto')
// Separate operator channel. Never return the URL/secret in a tool result.
const esc=s=>String(s).replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/gu,c=>c==='\n'?'\n':'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0')).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
function scopePage(scope,base){
  if(!scope)return ''
  const hidden='<input type="hidden" name="revision" value="'+scope.revision+'">'
  const form=body=>'<form method="POST" action="'+base+'">'+hidden+body+'</form>'
  return '<section><h2>Escopo da sessão</h2><p>Escolha um perfil ou selecione capacidades. A seleção não aprova alterações. Trocar o escopo revoga pedidos ainda não executados.</p><p>Perfil atual: '+esc(scope.profile??'personalizado / nenhum')+'</p>'+scope.profiles.map(p=>form('<p><strong>'+esc(p.title)+'</strong> — '+esc(p.description)+' ('+esc(p.options.join(', '))+')</p><button name="profile" value="'+esc(p.id)+'">Selecionar perfil</button>')).join('')+form(scope.options.map(o=>'<p><label><input type="checkbox" name="option" value="'+esc(o.id)+'"'+(scope.selected.includes(o.id)?' checked':'')+'> '+esc(o.title)+'</label> — '+esc(o.description)+'</p>').join('')+'<button name="scope" value="apply">Aplicar seleção (vazia = revogar tudo)</button>')+'</section>'
}
function actionPage(p){return '<p>'+esc(p.option+' / '+p.action)+' — '+esc(p.description)+'</p><p>Servidor: '+esc(p.server)+' / '+esc(p.tool)+'</p><h3>Argumentos exatos</h3><pre>'+esc(JSON.stringify(p.arguments,null,2))+'</pre><h3>Processo local revisado</h3><pre>'+esc(JSON.stringify(p.launch.slice(1),null,2))+'</pre>'}
function runningPage(rows,base){return rows.map(p=>'<article><h2>Plano em execução</h2><p>'+esc(p.steps.map(s=>s.index+' '+s.option+'/'+s.action+': '+s.state).join(' | '))+'</p><p>Parar impede novos envios, inclusive durante a descoberta do catálogo. Não cancela a ferramenta já enviada, nem desfaz alterações ou efeitos da inicialização do servidor.</p>'+(p.stopRequested?'<p>Parada solicitada.</p>':'<form method="POST" action="'+base+'"><input type="hidden" name="id" value="'+esc(p.id)+'"><input type="hidden" name="digest" value="'+esc(p.digest)+'"><button name="decision" value="stop">Parar após etapa atual</button></form>')+'</article>').join('')}
function diagnosticPage(diagnostics,base){
  if(!diagnostics)return ''
  const s=diagnostics.snapshot(),d=s.detail
  return '<section><h2>Diagnóstico local</h2><p>Métricas de sessão, sem conteúdo bruto. Repetição não prova desperdício. A janela detalhada dura até cinco minutos; parar descarta suas comparações.</p><p>'+ (d.active?'Diagnóstico ativo: '+Math.ceil(d.remainingMs/1000)+' s':'Somente métricas')+'</p><form method="POST" action="'+base+'"><input type="hidden" name="diagRevision" value="'+s.revision+'"><button name="diagnostics" value="'+(d.active?'stop':'start')+'">'+(d.active?'Parar diagnóstico':'Ativar diagnóstico temporário')+'</button></form><a href="'+base+'/metrics" download="rtkx-metrics.json">Exportar somente métricas</a><pre>'+esc(JSON.stringify(s,null,2))+'</pre></section>'
}
function page(rows,base,scope,running=[],diagnostics,firewall){
  return '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>RTKX | Aprovações locais</title><style>body{font:16px system-ui;max-width:800px;margin:32px auto;padding:0 16px;background:#101823;color:#edf4ff}article{border:1px solid #50627a;padding:16px;margin:16px 0;border-radius:8px}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#202d3d;padding:12px}button,a{padding:10px;margin:4px;color:#101823;background:#c8e5ff;border-radius:6px;display:inline-block}button[value=deny]{background:#ffc9c9}</style><h1>RTKX Gateway</h1><p>Autorize somente ações que reconhece. A aprovação vale para estes argumentos, uma vez, por até cinco minutos. O agente ainda precisa solicitar a execução.</p><a href="'+base+'">Atualizar</a>'+scopePage(scope,base)+runningPage(running,base)+diagnosticPage(diagnostics,base)+(firewall?'<section><h2>Context Firewall</h2><p>Contadores locais; bloqueios não comprovam economia. Instruções suspeitas são apenas sinalizadas.</p><pre>'+esc(JSON.stringify(firewall.stats(),null,2))+'</pre></section>':'')+ (rows.length?rows.map(p=>'<article><h2>'+esc(p.steps?'Plano — '+p.steps.length+' etapas':p.option+' / '+p.action)+'</h2><p>Expira: '+esc(new Date(p.expires).toLocaleString('pt-BR'))+'</p>'+(p.steps?'<p>Ordem fixa. Para na primeira falha; alterações concluídas podem persistir.</p>'+p.steps.map((step,i)=>'<h3>Etapa '+(i+1)+'</h3>'+actionPage(step)).join(''):actionPage(p))+'<form method="POST" action="'+base+'"><input type="hidden" name="id" value="'+esc(p.id)+'"><input type="hidden" name="digest" value="'+esc(p.digest)+'"><button name="decision" value="deny">Recusar</button><button name="decision" value="allow">'+(p.steps?'Aprovar plano exato':'Aprovar uma vez')+'</button></form></article>').join(''):'<p>Nenhuma solicitação pendente.</p>')+'</html>'
}
async function startApproval(session,diagnostics,firewall){
  const base='/'+randomBytes(32).toString('hex')
  let origin
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'")
    res.setHeader('X-Content-Type-Options','nosniff')
    const end=(code,msg)=>{res.writeHead(code,{'Content-Type':'text/plain; charset=utf-8'});res.end(msg)}
    if(req.headers.host!==origin?.slice(7))return end(404,'Not found')
    if(diagnostics&&req.url===base+'/metrics'&&req.method==='GET'){
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Content-Disposition':'attachment; filename="rtkx-metrics.json"'});return res.end(JSON.stringify(diagnostics.exportMetrics()))
    }
    if(req.url!==base)return end(404,'Not found')
    if(req.method==='GET'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(page(session.review(),base,session.scope?.(),session.runningPlans?.(),diagnostics,firewall))}
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/x-www-form-urlencoded')return end(403,'Forbidden')
    try{
      let data='';for await(const chunk of req){data+=chunk;if(data.length>1024)return end(413,'Too large')}
      const fields=new URLSearchParams(data),id=fields.get('id'),digest=fields.get('digest'),decision=fields.get('decision')
      if(fields.has('diagnostics')){
        const raw=fields.get('diagRevision'),action=fields.get('diagnostics')
        if(!diagnostics||[...fields.keys()].length!==2||!/^\d{1,15}$/.test(raw??'')||!['start','stop'].includes(action))return end(400,'Invalid diagnostics request')
        diagnostics[action==='start'?'start':'end'](Number(raw))
        res.writeHead(303,{Location:base});return res.end()
      }
      if(fields.has('revision')){
        const raw=fields.get('revision'),revision=Number(raw),keys=[...fields.keys()]
        if(!/^\d{1,15}$/.test(raw)||!Number.isSafeInteger(revision)||fields.getAll('revision').length!==1)return end(400,'Invalid revision')
        if(fields.has('profile')&&keys.length===2)session.setScope(revision,undefined,fields.get('profile'))
        else if(fields.get('scope')==='apply'&&fields.getAll('scope').length===1&&keys.every(k=>['revision','scope','option'].includes(k)))session.setScope(revision,fields.getAll('option'))
        else return end(400,'Invalid scope')
        res.writeHead(303,{Location:base});return res.end()
      }
      if([...fields.keys()].length!==3||!['allow','deny','stop'].includes(decision))return end(400,'Invalid decision')
      if(decision==='stop'){if(!session.stopPlan)return end(400,'Hybrid disabled');session.stopPlan(id,digest)}
      else session.decide(id,digest,decision==='allow')
      res.writeHead(303,{Location:base});res.end()
    }catch{return end(409,'Request expired or already decided')}
  })
  server.requestTimeout=10000;server.headersTimeout=5000;server.maxConnections=8
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)})
  origin='http://127.0.0.1:'+server.address().port
  return {url:origin+base,close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()})}
}
module.exports={startApproval}
