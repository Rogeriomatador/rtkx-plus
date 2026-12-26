'use strict'
// What is being built, for the page on this computer. The commands leave the last scene here, and the page also follows
// the recipe file itself, so it grows with every edit. Nothing goes to the model and nothing leaves the computer.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto')
const KEEP=8,MAX=30e6
const folder=home=>path.join(home,'.rtkx','live'),id=file=>createHash('sha256').update(path.resolve(file)).digest('hex').slice(0,12)
const light=s=>{if(!s)return undefined;const {lines,knobs,...r}=s,n=x=>Math.round(x*1e3)/1e3;void lines;void knobs;return {...r,parts:s.parts.map(({flat,solids,paint,...p})=>({...p,p:p.p.map(n),...(p.size&&{size:p.size.map(n)}),...(p.v&&{v:p.v.map(n)})}))}}
// Any trouble here is silent: the page is a help, never a reason for a command to fail.
function note(home,file,{state,scene,score,error}){
  try{
    const dir=folder(home),k=id(file),now=Date.now();fs.mkdirSync(dir,{recursive:true,mode:0o700})
    const put=(f,s)=>{const t=path.join(dir,f+'.'+process.pid+'.tmp');fs.writeFileSync(t,s,{mode:0o600});fs.renameSync(t,path.join(dir,f))}
    if(scene){const s=JSON.stringify(light(scene));if(s.length<MAX)put(k+'.scene.json',s)}
    put(k+'.json',JSON.stringify({file:path.resolve(file),name:scene?.name??path.basename(file).replace(/\.\w+$/,''),state,score,error,at:now}))
    const old=fs.readdirSync(dir).filter(f=>/^[0-9a-f]{12}\.json$/.test(f)).map(f=>[f,fs.statSync(path.join(dir,f)).mtimeMs]).sort((a,b)=>b[1]-a[1]).slice(KEEP);for(const [f] of old)for(const x of [f,f.replace('.json','.scene.json')])fs.rmSync(path.join(dir,x),{force:true})
  }catch{}
}
// The newest one, unless the page asks for another.
function state(home,want){
  const dir=folder(home);let list=[];try{list=fs.readdirSync(dir).filter(f=>/^[0-9a-f]{12}\.json$/.test(f)).map(f=>{try{return {id:f.slice(0,12),...JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'))}}catch{return null}}).filter(Boolean).sort((a,b)=>b.at-a.at)}catch{}
  const one=list.find(x=>x.id===want)??list[0];if(!one)return {list:[]}
  follow(home,one.file)
  let rev=0;try{rev=Math.round(fs.statSync(path.join(dir,one.id+'.scene.json')).mtimeMs)}catch{}
  return {list:list.map(({id,name,at})=>({id,name,at})),id:one.id,name:one.name,state:busy.has(one.file)?'draw':one.state,score:one.score,error:one.error,at:one.at,rev}
}
const scene=(home,k)=>/^[0-9a-f]{12}$/.test(k)?fs.readFileSync(path.join(folder(home),k+'.scene.json')):Buffer.from('null')
// The recipe changed on disk: run it again here, in the same closed process as the commands.
const seen=new Map(),busy=new Set()
function follow(home,file){
  let at;try{at=fs.statSync(file).mtimeMs}catch{return}
  const was=seen.get(file);seen.set(file,at);if(was===undefined||was===at||busy.has(file))return
  busy.add(file)
  setTimeout(()=>{try{const make=require('../make.cjs'),code=fs.readFileSync(file,'utf8'),r=make.child({action:'scene',file,code},make.named(code,path.dirname(file)),{timeout:30000});note(home,file,{state:'done',scene:r.scene})}catch(e){note(home,file,{state:'error',error:e.message.slice(0,300)})}finally{busy.delete(file)}},30).unref()
}
async function command(file,{log,home,open}){
  if(file){const f=path.resolve(file);if(!fs.existsSync(f))throw Error('File not found: '+file);const make=require('../make.cjs'),code=fs.readFileSync(f,'utf8');note(home,f,{state:'done',scene:make.child({action:'scene',file:f,code},make.named(code,path.dirname(f))).scene})}
  const {url}=await require('../dashboard.cjs').start(['local'],path.join(home,'.rtkx')),page=url+'criacao'
  log(page+'\nIt follows the recipe by itself. Leave it running, Ctrl+C ends it')
  if(open){const [cmd,args]=process.platform==='win32'?['rundll32.exe',['url.dll,FileProtocolHandler',page]]:process.platform==='darwin'?['open',[page]]:['xdg-open',[page]];require('node:child_process').execFile(cmd,args,{windowsHide:true},()=>{})}
}
module.exports={note,state,scene,command,folder,id}
