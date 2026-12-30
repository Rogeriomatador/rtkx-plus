'use strict'
// Things that the person approved, kept with their exact code, so that another conversation or another game starts from them and
// not from a blank page. Nothing enters by itself: the person says that it is good, and only then it is added.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const NAME=/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/,MAX=400000,dir=home=>path.join(home??os.homedir(),'.rtkx','pieces')
const plain=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
function read(name,{home}={}){
  if(!NAME.test(name))throw Error('A name has 3 to 40 letters, numbers or hyphens, such as blue-ring')
  try{return JSON.parse(fs.readFileSync(path.join(dir(home),name,'piece.json'),'utf8'))}catch{throw Error('There is no piece '+name+'. See: rtkx piece')}
}
function list({home}={}){
  let names=[];try{names=fs.readdirSync(dir(home))}catch{}
  return names.flatMap(n=>{try{return [read(n,{home})]}catch{return []}}).sort((a,b)=>b.at-a.at)
}
const span=s=>{const m=/^(.+?):(\d+)-(\d+)$/.exec(s);return m?{at:m[1],a:+m[2],b:+m[3]}:{at:s}}
const cut=(text,s)=>{if(!s.a)return text;const r=text.split(/\r?\n/);if(s.a<1||s.b<s.a||s.b>r.length)throw Error(s.at+' has '+r.length+' rows');return r.slice(s.a-1,s.b).join('\n')+'\n'}
// A Luau string that holds any text.
const long=t=>{let n=1;while(t.includes(']'+'='.repeat(n)+']'))n++;const e='='.repeat(n);return '['+e+'[\n'+t+']'+e+']'}
const steps=p=>{const s=p.replace(/^game\./,'').split('.').filter(Boolean);if(!s.length||s.some(x=>/[\\"\n]/.test(x)))throw Error('Give the full path, such as ServerScriptService.Shop');return s}
const walk=(s,name='o')=>'local '+name+' = game\nfor _, n in {'+s.map(x=>JSON.stringify(x)).join(', ')+'} do '+name+' = '+name+':FindFirstChild(n) or error("not found: " .. n, 0) end\n'
async function fromStudio(s,open){
  const st=await open()
  try{
    const kind=(await st.luau(walk(steps(s.at))+'if not o:IsA("LuaSourceContainer") then error(o.ClassName .. " is not a script", 0) end\nreturn o.ClassName')).trim()
    if(!/^(?:Local|Module)?Script$/.test(kind))throw Error('Studio: '+kind.slice(0,200))
    const r=await st.call('script_read',{datamodel_type:'Edit',target_file:'game.'+steps(s.at).join('.'),should_read_entire_file:true}),t=(r.content??[]).map(x=>x.text??'').join('\n'),code=require('./studio-code.cjs').script(t)
    if(r.isError||!code||code.first!==1)throw Error('Studio did not give the whole script '+s.at)
    return {kind,text:code.text}
  }finally{await st.close()}
}
async function add(name,{from=[],studio=[],about='',home,cwd=process.cwd(),now=Date.now(),open}={}){
  if(!NAME.test(name))throw Error('A name has 3 to 40 letters, numbers or hyphens, such as blue-ring')
  if(!from.length&&!studio.length)throw Error('Say where it is: --from FILE or --studio Full.Path')
  about=about.replace(/\s+/g,' ').trim();if(about.length<5||about.length>200)throw Error('Say in 5 to 200 letters what it is: --about "WORDS"')
  const parts=[]
  for(const f of from){const s=span(f),p=path.resolve(cwd,s.at);if(fs.statSync(p).size>MAX)throw Error(s.at+' is too large');parts.push({name:path.basename(p),text:cut(fs.readFileSync(p,'utf8'),s)})}
  for(const f of studio){const s=span(f),r=await fromStudio(s,open??(()=>require('./make/studio.cjs').open()));parts.push({name:steps(s.at).at(-1),kind:r.kind,text:cut(r.text,s)})}
  if(new Set(parts.map(p=>p.name)).size!==parts.length)throw Error('Two parts have the same name')
  if(parts.reduce((n,p)=>n+p.text.length,0)>MAX)throw Error('This is too large for one piece')
  const base=path.join(dir(home),name),old=fs.existsSync(path.join(base,'piece.json'))
  fs.mkdirSync(base,{recursive:true,mode:0o700})
  if(old)fs.copyFileSync(path.join(base,'piece.json'),path.join(base,'before.json'))
  const piece={name,about,at:now,parts};fs.writeFileSync(path.join(base,'piece.json'),JSON.stringify(piece),{mode:0o600});return {...piece,replaced:old}
}
async function use(name,{to,into,home,cwd=process.cwd(),open}={}){
  const p=read(name,{home})
  if(to){
    const base=path.resolve(cwd,to),out=p.parts.map(x=>({f:path.join(base,path.basename(x.name)+(x.kind&&!/\.\w+$/.test(x.name)?{Script:'.server.luau',LocalScript:'.client.luau',ModuleScript:'.luau'}[x.kind]:'')),text:x.text}))
    for(const x of out)if(fs.existsSync(x.f))throw Error(x.f+' already exists. Nothing was written')
    fs.mkdirSync(base,{recursive:true});for(const x of out)fs.writeFileSync(x.f,x.text,{flag:'wx'})
    return out.map(x=>path.relative(cwd,x.f)||x.f)
  }
  if(!into)throw Error('Say where: --to FOLDER or --into Full.Path of the parent in Studio')
  const st=await (open??(()=>require('./make/studio.cjs').open()))(),items=p.parts.map(x=>({name:x.name.replace(/(?:\.(?:server|client))?\.luau?$/,''),kind:x.kind??(/\.server\.luau?$/.test(x.name)?'Script':/\.client\.luau?$/.test(x.name)?'LocalScript':'ModuleScript'),text:x.text}))
  if(p.parts.some(x=>!x.kind&&!/\.luau?$/.test(x.name))){await st.close();throw Error('This piece is not Roblox code. Use --to FOLDER')}
  try{
    // All or nothing, never over something that is there, and one Ctrl+Z takes it back.
    const said=await st.luau(walk(steps(into))+'for _, n in {'+items.map(x=>JSON.stringify(x.name)).join(', ')+'} do if o:FindFirstChild(n) then error("already there: " .. n, 0) end end\n'+
      'local h = game:GetService("ChangeHistoryService")\nlocal r = h:TryBeginRecording("RTKX piece '+name+'")\n'+items.map(x=>'do local s = Instance.new("'+x.kind+'") s.Name = '+JSON.stringify(x.name)+' s.Source = '+long(x.text)+' s.Parent = o end\n').join('')+'if r then h:FinishRecording(r, Enum.FinishRecordingOperation.Commit) end\nreturn "placed"')
    if(!/placed/.test(said))throw Error('Studio: '+said.slice(0,300))
    return items.map(x=>into.replace(/^game\./,'')+'.'+x.name)
  }finally{await st.close()}
}
function find(words,{home}={}){
  const w=[...new Set(plain(words).match(/[a-z0-9]{3,}/g)??[])]
  return list({home}).map(p=>{const t=plain(p.name+' '+p.about);return {p,n:w.filter(x=>t.includes(x)).length}}).filter(x=>x.n).sort((a,b)=>b.n-a.n).map(x=>x.p)
}
// One line for a new conversation or a worker, only when there is something kept.
function line({home}={}){
  const all=list({home});if(!all.length)return null
  return 'RTKX pieces that the person approved: '+all.slice(0,10).map(p=>p.name+' ('+p.about.slice(0,60)+')').join('; ')+(all.length>10?'; and '+(all.length-10)+' more: rtkx piece':'')+'. When one fits, do not write it again: rtkx piece use NAME --into Full.Path (Studio) or --to FOLDER, then change only what differs.'
}
const size=p=>p.parts.reduce((n,x)=>n+x.text.split('\n').length,0)
async function command(argv,o={}){
  const [word='list',...rest]=argv,flags={from:[],studio:[]};let name=null
  for(let i=0;i<rest.length;i++){
    const k=rest[i].slice(2)
    if(!rest[i].startsWith('--')){if(name!==null)throw Error('rtkx piece '+word+': one name at a time');name=rest[i];continue}
    if(!['from','studio','about','to','into'].includes(k)||rest[i+1]===undefined)throw Error('Unknown option '+rest[i])
    if(Array.isArray(flags[k]))flags[k].push(rest[++i]);else flags[k]=rest[++i]
  }
  if(word==='list'){const l=list(o);return l.length?l.map(p=>p.name+' · '+p.about+' · '+p.parts.map(x=>x.name).join(', ')+' · '+size(p)+' linhas · '+new Date(p.at).toISOString().slice(0,10)).join('\n')+'\n':'Nenhuma peça guardada. Quando algo ficar bom, peça: guarde isto como peça.\n'}
  if(!name)throw Error('rtkx piece add|find|show|use|drop NAME')
  if(word==='add'){const p=await add(name,{...o,...flags});return (p.replaced?'Peça trocada: ':'Peça guardada: ')+p.name+' · '+size(p)+' linhas\n'}
  if(word==='find'){const l=find(name,o);return l.length?l.slice(0,5).map(p=>p.name+' · '+p.about).join('\n')+'\n':'Nenhuma peça combina.\n'}
  if(word==='show')return read(name,o).parts.map(x=>'-- '+x.name+'\n'+x.text).join('\n')
  if(word==='use')return 'Colocado: '+(await use(name,{...o,...flags})).join(', ')+(flags.into?'. Ctrl+Z no Studio desfaz.':'')+'\n'
  if(word==='drop'){read(name,o);fs.rmSync(path.join(dir(o.home),name),{recursive:true,force:true});return 'Peça removida: '+name+'\n'}
  throw Error('rtkx piece [list|add|find|show|use|drop]')
}
module.exports={add,use,find,list,read,line,command}
