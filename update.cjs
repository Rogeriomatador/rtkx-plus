'use strict'
// Tell the person when a newer release exists, and install it only when asked.
// The check is one GET to GitHub, at most once a day. It sends no project data and can be turned off.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {createHash,randomUUID}=require('node:crypto'),{spawnSync}=require('node:child_process')
const repo='Rogeriomatador/rtkx-plus',name='rtkx-plus-local',day=86400000,MAX=20*1024*1024
const current=require('./package.json').version
const pattern=/^(\d{1,4})\.(\d{1,4})\.(\d{1,4})(?:-([a-z]{1,12})\.(\d{1,4}))?$/
function parse(v){
  const m=typeof v==='string'&&v.match(pattern)
  return m?{core:m.slice(1,4).map(Number),label:m[4]??null,n:Number(m[5]??0)}:null
}
// Semantic version order: 0.7.0-beta.9 < 0.7.0-beta.10 < 0.7.0.
function compare(a,b){
  const x=parse(a),y=parse(b)
  if(!x||!y)throw Error('Versão inválida')
  for(let i=0;i<3;i++)if(x.core[i]!==y.core[i])return x.core[i]-y.core[i]
  if(x.label===y.label)return x.n-y.n
  if(!x.label||!y.label)return x.label?-1:1
  return x.label<y.label?-1:1
}
// Stable users only hear about stable releases. Beta users hear about both.
function newest(releases,installed=current){
  const beta=!!parse(installed)?.label
  let best=null
  for(const r of Array.isArray(releases)?releases:[]){
    const v=typeof r?.tag_name==='string'&&r.tag_name.startsWith('v')?r.tag_name.slice(1):null,p=parse(v)
    if(!p||r.draft||(!beta&&(p.label||r.prerelease)))continue
    if(!best||compare(v,best)>0)best=v
  }
  return best
}
const file=home=>path.join(home,'.rtkx','update.json')
function read(home){
  try{const d=JSON.parse(fs.readFileSync(file(home),'utf8'));return d&&typeof d==='object'&&!Array.isArray(d)?d:{}}catch{return {}}
}
function write(home,data){
  const target=file(home),temp=target+'.'+randomUUID()
  fs.mkdirSync(path.dirname(target),{recursive:true,mode:0o700})
  try{fs.writeFileSync(temp,JSON.stringify(data)+'\n',{mode:0o600,flag:'wx'});fs.renameSync(temp,target)}
  catch(e){fs.rmSync(temp,{force:true});throw e}
}
function disabled(home,env=process.env){
  return !!(env.RTKX_NO_UPDATE_CHECK||env.NO_UPDATE_NOTIFIER||env.CI)||read(home).off===true
}
async function list(get=fetch,timeout=5000){
  const res=await get('https://api.github.com/repos/'+repo+'/releases?per_page=30',{
    headers:{accept:'application/vnd.github+json','user-agent':name},signal:AbortSignal.timeout(timeout)})
  if(res.status===403||res.status===429)throw Error('O GitHub limitou as consultas deste computador (60 por hora). Tente mais tarde')
  if(!res.ok)throw Error('GitHub respondeu '+res.status)
  return res.json()
}
// Never throws and never delays connect by more than `wait`. A slow answer is used next time.
async function notice({home=os.homedir(),env=process.env,get=fetch,now=Date.now(),wait=1500,installed=current,checkout=fs.existsSync(path.join(__dirname,'.git'))}={}){
  try{
    if(checkout||disabled(home,env))return null
    let state=read(home)
    const age=now-state.checked
    if(!(age>=0&&age<day)||state.installed!==installed){
      const refresh=list(get).then(r=>newest(r,installed),()=>null).then(latest=>{
        // Failures also wait a day: an offline computer is not asked again on every connection.
        const next={...read(home),checked:now,installed,latest}
        try{write(home,next)}catch{}
        return next
      })
      let timer
      state=await Promise.race([refresh,new Promise(r=>{timer=setTimeout(r,wait,null)})])
      clearTimeout(timer)
    }
    return state?.latest&&compare(state.latest,installed)>0?{installed,latest:state.latest,run:'rtkx update'}:null
  }catch{return null}
}
async function download(url,max,get){
  const res=await get(url,{headers:{'user-agent':name},signal:AbortSignal.timeout(120000)})
  if(!res.ok)throw Error('Download falhou ('+res.status+'): '+url)
  const chunks=[]
  let size=0
  for await(const c of res.body){
    size+=c.length
    if(size>max)throw Error('Arquivo maior que o esperado')
    chunks.push(c)
  }
  return Buffer.concat(chunks)
}
const asset=v=>name+'-'+v+'.tgz'
// The checksum detects a damaged or swapped download. It comes from the same release, so it is not a signature.
async function fetchPackage(version,dir,get=fetch){
  if(!parse(version))throw Error('Versão inválida')
  const url='https://github.com/'+repo+'/releases/download/v'+version+'/'+asset(version)
  const sums=(await download(url+'.sha256',4096,get)).toString('utf8').trim().split(/\s+/)
  if(!/^[0-9a-f]{64}$/i.test(sums[0])||sums[1]?.replace(/^\*/,'')!==asset(version))throw Error('SHA-256 ausente ou em formato inesperado')
  const data=await download(url,MAX,get)
  if(createHash('sha256').update(data).digest('hex')!==sums[0].toLowerCase())throw Error('SHA-256 diferente. Nada foi instalado')
  const target=path.join(dir,asset(version))
  fs.writeFileSync(target,data,{flag:'wx'})
  return target
}
// Run npm through node itself: Windows cannot start npm.cmd without a shell.
function npm(args,options={}){
  const bin=path.dirname(process.execPath)
  const cli=[path.join(bin,'node_modules','npm','bin','npm-cli.js'),path.join(bin,'..','lib','node_modules','npm','bin','npm-cli.js')].find(f=>fs.existsSync(f))
  if(!cli&&process.platform==='win32')throw Error('npm não encontrado ao lado do Node.js')
  return spawnSync(cli?process.execPath:'npm',[...(cli?[cli]:[]),...args],{encoding:'utf8',windowsHide:true,shell:false,...options})
}
const manual=v=>'npm install -g --ignore-scripts https://github.com/'+repo+'/releases/download/v'+v+'/'+asset(v)
function globalInstall(run=npm){
  const r=run(['root','-g'])
  if(r.status!==0)return false
  try{return fs.realpathSync(path.join(r.stdout.trim(),name))===fs.realpathSync(__dirname)}catch{return false}
}
async function command(argv,{home=os.homedir(),get=fetch,run=npm,log=console.log,isGlobal=globalInstall,installed=current,verify}={}){
  const [flag,value,...rest]=argv
  if(rest.length||(value!==undefined&&flag!=='--to')||(flag!==undefined&&!['--check','--on','--off','--to'].includes(flag)))
    throw Error('rtkx update [--check | --to VERSÃO | --on | --off]')
  if(flag==='--on'||flag==='--off'){
    write(home,{...read(home),off:flag==='--off'})
    return log('Aviso de versão nova '+(flag==='--off'?'desligado':'ligado')+'.')
  }
  const target=flag==='--to'?value:newest(await list(get,15000),installed)
  if(flag==='--to'&&!parse(target))throw Error('Versão inválida. Exemplo: rtkx update --to 0.7.0-beta.7')
  if(flag!=='--to'&&(!target||compare(target,installed)<=0))return log('RTKX Plus '+installed+' já é a versão mais nova do seu canal.')
  if(flag==='--check')return log('Versão instalada: '+installed+'. Versão nova: '+target+'. Para atualizar: rtkx update')
  if(!isGlobal(run))throw Error('Esta cópia não é a instalação global do npm. Atualize com:\n'+manual(target))
  // Read now: these files are gone once an older version is in place.
  const back=compare(target,installed)<0&&compare(target,'0.8.0-beta.1')<0?require('./install.cjs').stepBack({home}):null
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-update-'))
  try{
    const pack=await fetchPackage(target,dir,get)
    log('SHA-256 conferido. Instalando '+target+'...')
    // Outside the package folder, so Windows can replace it.
    const r=run(['install','-g','--ignore-scripts',pack],{cwd:home})
    if(r.status!==0)throw Error('O npm não concluiu a instalação. Feche os programas que usam o RTKX e tente de novo, ou rode:\n'+manual(target)+'\n'+String(r.stderr??r.error?.message??'').trim().slice(-800))
    verify??=()=>spawnSync(process.execPath,[path.join(__dirname,'rtkx.cjs'),'--version'],{encoding:'utf8',cwd:home,windowsHide:true}).stdout?.trim()
    const got=verify()
    if(got!==target)throw Error('A instalação terminou, mas a versão ativa é '+(got||'desconhecida')+'. Rode:\n'+manual(target))
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
  try{write(home,{...read(home),checked:0})}catch{}
  if(back){try{back()}catch{}delete require.cache[require.resolve('./install.cjs')]}
  // Loaded only now, so it is the installer of the version that was just installed.
  try{const names=require('./install.cjs').refreshSkills?.({home});if(names?.length)log('Skill atualizada: '+names.join(', '))}catch{}
  log('RTKX Plus '+target+' instalado. Feche e abra o cliente de IA.\nPara voltar: rtkx update --to '+installed)
}
module.exports={parse,compare,newest,notice,fetchPackage,command,disabled,read,write}
