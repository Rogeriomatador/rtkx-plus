'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process')
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const home=os.homedir(),base=path.join(process.env.LOCALAPPDATA || path.join(home,'AppData','Local'),'RTKX-Plus'),zip=path.join(__dirname,'app.zip')
const names={desktop:'Claude Desktop',claude:'Claude Code',codex:'Codex',cursor:'Cursor',gemini:'Gemini CLI'}
const found=()=>Object.entries({desktop:path.join(process.env.APPDATA||path.join(home,'AppData','Roaming'),'Claude'),claude:process.env.CLAUDE_CONFIG_DIR||path.join(home,'.claude'),codex:process.env.CODEX_HOME||path.join(home,'.codex'),cursor:path.join(home,'.cursor'),gemini:path.join(home,'.gemini')}).filter(([,p])=>fs.existsSync(p)).map(([k])=>k)
function run(file,args,cwd){
 const r=spawnSync(file,args,{cwd,stdio:'inherit',timeout:120000,env:{...process.env,RTKX_NO_UPDATE_CHECK:'1'}})
 if(r.error||r.status!==0)throw Error(r.error?.message||'Step failed: '+path.basename(file)+' ('+r.status+'). Read the error above.')
}
function existing(c){
 if(!fs.existsSync(c.file))return null
 const text=fs.readFileSync(c.file,'utf8').replace(/^\uFEFF/,'')
 if(!c.toml)return JSON.parse(text||'{}').mcpServers?.rtkx??null
 const lines=text.split(/\r?\n/),i=lines.findIndex(l=>/^\s*\[\s*mcp_servers\s*\.\s*(?:rtkx|"rtkx"|'rtkx')\s*\]\s*(?:#.*)?$/.test(l))
 if(i<0)return null
 let j=i+1;while(j<lines.length&&!/^\s*\[/.test(lines[j]))j++
 return {text:lines.slice(i+1,j).join('\n')}
}
function normalized(v){return String(v).replace(/[\\/]+/g,'/').toLowerCase()}
function matches(config,cli){return Boolean(config&&(Array.isArray(config.args)?config.args.some(a=>normalized(a)===normalized(cli)):normalized(config.text||'').includes(normalized(cli))))}
function isRtkx(config){return config&&/rtkx\.cjs/i.test(JSON.stringify(config))}
async function main(){
 let target=process.argv[2]||'menu',command=process.argv[3]||'install'
 if(target==='list'){console.log('Detectados: '+(found().join(', ')||'nenhum'));return}
 if(target==='menu'){
  console.log('RTKX Plus 0.9.3 | Windows x64')
  Object.entries(names).forEach(([k,n],i)=>console.log(i+1,n,found().includes(k)?'(detectado)':''))
  const rl=require('node:readline/promises').createInterface({input:process.stdin,output:process.stdout})
  try{target=Object.keys(names)[Number(await rl.question('1-5 (0 cancela): '))-1];if(target)command=(await rl.question('Atualizar RTKX anterior, se existir? [s/N] ')).toLowerCase()==='s'?'upgrade':'install'}finally{rl.close()}
  if(!target)return
 }
 if(target==='auto'){const f=found();if(f.length!==1)throw Error('Detectados: '+(f.join(', ')||'nenhum')+'. Escolha um cliente explicitamente.');target=f[0]}
 if(!Object.hasOwn(names,target)||!['install','upgrade','check','remove'].includes(command))throw Error('Use setup.cjs list ou setup.cjs CLIENTE install|upgrade|check|remove')
 const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'manifest.json'),'utf8'))
 if(manifest.version!=='0.9.3'||hash(zip)!==manifest.appSha256||hash(process.execPath)!==manifest.nodeSha256)throw Error('Pacote alterado ou incompleto. Baixe novamente da release oficial.')
 fs.mkdirSync(base,{recursive:true})
 const dir=path.join(base,'V9-'+manifest.appSha256.slice(0,12)),node=path.join(dir,'node.exe'),cli=path.join(dir,'rtkx.cjs')
 if(!fs.existsSync(dir)){
  if(['remove','check'].includes(command))throw Error('Esta versao ainda nao esta instalada.')
  const tmp=fs.mkdtempSync(path.join(base,'instalar-'))
  try{
   run(path.join(process.env.SystemRoot,'System32','tar.exe'),['-xf',zip,'-C',tmp],tmp)
   fs.copyFileSync(process.execPath,path.join(tmp,'node.exe'))
   fs.copyFileSync(path.join(__dirname,'NODE-LICENSE.txt'),path.join(tmp,'NODE-LICENSE.txt'))
   if(hash(path.join(tmp,'rtkx.cjs'))!==manifest.cliSha256||JSON.parse(fs.readFileSync(path.join(tmp,'package.json'))).version!==manifest.version)throw Error('Extracao invalida.')
   run(path.join(tmp,'node.exe'),['rtkx.cjs','--version'],tmp)
   fs.renameSync(tmp,dir)
  }finally{if(fs.existsSync(tmp))fs.rmSync(tmp,{recursive:true,force:true})}
 }
 if(hash(cli)!==manifest.cliSha256||hash(node)!==manifest.nodeSha256)throw Error('Instalacao local alterada; preserve-a e reinstale em pasta limpa.')
 const c=require(path.join(dir,'install.cjs')).clients(home)[target],before=existing(c),same=matches(before,cli)
 if(before&&!same&&(command!=='upgrade'||!isRtkx(before)))throw Error('Cadastro anterior preservado. Use upgrade explicitamente apenas para RTKX. Arquivo: '+c.file)
 if(command==='remove'){if(same)run(node,[cli,'uninstall',target],dir);return}
 if(command==='check'&&!same)throw Error('Cadastro desta versao nao encontrado.')
 if(command!=='check'){
  run(node,[cli,'install',target,'--no-helpers','--dry-run'],dir)
  run(node,[cli,'install',target,'--no-helpers'],dir)
 }
 if(!matches(existing(c),cli))throw Error('Cadastro nao confirmado: '+c.file)
 run(node,[cli,'connect','--tools','lean','--root',dir],dir)
 console.log('OK: '+names[target]+' cadastrado, MCP 0.9.3 respondeu localmente. Reinicie o aplicativo e confirme a conexao. Studio e uma integracao separada.')
}
if(require.main===module)main().catch(e=>{console.error('RTKX: '+e.message);process.exitCode=1})
module.exports={existing,matches,isRtkx}
