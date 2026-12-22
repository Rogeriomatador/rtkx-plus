'use strict'
// MCP Apps view for the connect tool. Hosts that render ui:// resources show the clip inside the chat.
// Others ignore it and keep the text reply. https://github.com/modelcontextprotocol/ext-apps
const uri='ui://rtkx/connected.html'
const mime='text/html;profile=mcp-app'
const clip='https://github.com/Rogeriomatador/rtkx-plus/releases/latest/download/rtkx-connected.mp4'
const domains=['https://github.com','https://release-assets.githubusercontent.com','https://objects.githubusercontent.com']
const supported=caps=>!!caps?.extensions?.['io.modelcontextprotocol/ui']?.mimeTypes?.includes(mime)
const html=`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<style>
:root{color-scheme:light dark;font:14px/1.4 system-ui,sans-serif}
body{margin:0;background:#070b16;color:#e8f6ff}
.card{display:grid;gap:8px;padding:10px}
video{width:100%;max-height:340px;border-radius:10px;background:#000}
.row{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center}
.ok{color:#3ee6c4;font-weight:600}.err{color:#ff8a8a;font-weight:600}
.pill{padding:2px 8px;border-radius:99px;background:#13213a}
a{color:#7cc8ff}
[hidden]{display:none}
</style></head><body><div class="card">
<video id="v" muted playsinline controls preload="metadata"></video>
<a id="panel" hidden target="_blank" rel="noopener noreferrer">Abrir painel 3D do RTKX Plus ↗</a>
<div class="row"><span id="s" class="ok">RTKX Plus</span><span id="m"></span></div>
</div><script>
const post=m=>parent.postMessage(Object.assign({jsonrpc:'2.0'},m),'*')
const v=document.getElementById('v'),s=document.getElementById('s'),m=document.getElementById('m')
let initialized=false
function pill(t){const e=document.createElement('span');e.className='pill';e.textContent=t;m.append(e)}
function show(r){
  const x=r&&r.structuredContent
  if(!x)return
  m.textContent=''
  s.textContent=x.mcp==='ok'?(x.chatIndicator?.label||'RTKX Plus ativado')+' · '+x.rtkx:'Falha na conexão'
  s.className=x.mcp==='ok'?'ok':'err'
  const st=x.studio
  pill(typeof st==='object'&&st?(st.error?'Studio: '+st.error:'Studio: '+st.sessions+' sessão(ões)'):'Studio: não configurado')
  if(x.root)pill('Projeto: '+x.root)
  pill('Arquivos: '+x.files)
  if(x.usage&&x.usage.savedTokens!=null)pill('Economia: '+x.usage.savedTokens+' tokens')
  const link=document.getElementById('panel')
  link.hidden=true
  link.removeAttribute('href')
  if(x.mcp==='ok'&&/^http:[/][/]127[.]0[.]0[.]1:[0-9]+[/][a-f0-9]{36}[/]$/.test(x.dashboard)){
    link.href=x.dashboard;link.hidden=false
    link.onclick=e=>{e.preventDefault();post({id:2,method:'ui/open-link',params:{url:link.href}})}
  }
  v.hidden=!(x.clip&&x.mcp==='ok')
  if(!v.hidden){
    v.src=x.clip
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)v.play().catch(()=>{})
  }else v.removeAttribute('src')
}
addEventListener('message',e=>{
  if(e.source!==parent)return
  const d=e.data
  if(!d||d.jsonrpc!=='2.0')return
  if(d.id===1&&!initialized){initialized=true;post({method:'ui/notifications/initialized',params:{}});return}
  if(d.method==='ui/notifications/tool-result')show(d.params)
})
post({id:1,method:'ui/initialize',params:{protocolVersion:'2026-01-26',appInfo:{name:'rtkx-connected',version:'1'},
  appCapabilities:{availableDisplayModes:['inline']}}})
new ResizeObserver(()=>post({method:'ui/notifications/size-changed',params:{width:document.body.scrollWidth,height:document.body.scrollHeight}})).observe(document.body)
</script></body></html>`
const resource={uri,name:'rtkx-connected',mimeType:mime,description:'RTKX Plus connection clip'}
function read() {
  return {contents:[{uri,mimeType:mime,text:html,_meta:{ui:{csp:{resourceDomains:domains,connectDomains:[]},prefersBorder:false}}}]}
}
module.exports={uri,mime,clip,supported,resource,read}
