'use strict'
// Where the full text of a folded Studio read waits until a body is opened. Private files of this user, on this computer.
// The hook writes and the MCP server reads: they are different processes, so every write is one small independent file.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{createHash}=require('node:crypto')
const KEEP=80,DAYS=3,ID=/^F[0-9a-f]{6}$/
const dir=home=>path.join(home??os.homedir(),'.rtkx','folds')
const hash=(s,n)=>createHash('sha256').update(s).digest('hex').slice(0,n)
const session=s=>hash(String(s??''),12)
function put(text,{home,now=Date.now()}={}){
  const base=dir(home),id='F'+hash(text,6)
  fs.mkdirSync(base,{recursive:true,mode:0o700})
  fs.writeFileSync(path.join(base,id+'.txt'),text,{mode:0o600})
  // Old texts leave by age and by number.
  const old=fs.readdirSync(base).filter(f=>f.endsWith('.txt')).map(f=>{try{return [f,fs.statSync(path.join(base,f)).mtimeMs]}catch{return [f,0]}}).sort((a,b)=>b[1]-a[1])
  for(const [i,[f,at]] of old.entries())if(i>=KEEP||now-at>DAYS*86400000)fs.rmSync(path.join(base,f),{force:true})
  return id
}
function get(id,{home}={}){
  if(!ID.test(id))return null
  try{return fs.readFileSync(path.join(dir(home),id+'.txt'),'utf8')}catch{throw Error('This fold is no longer kept. Read the script again')}
}
// The same text asked twice in one context comes back whole. A compaction forgets the first time.
function seen(key,id,{home}={}){
  const file=path.join(dir(home),session(key.session)+'-'+session(key.agent)+'-'+id+'.seen')
  if(fs.existsSync(file))return true
  fs.mkdirSync(dir(home),{recursive:true,mode:0o700})
  fs.writeFileSync(file,'',{mode:0o600})
  return false
}
function forget(key,{home,now=Date.now()}={}){
  let list=[]
  try{list=fs.readdirSync(dir(home))}catch{}
  for(const f of list)if(f.endsWith('.seen')){
    const file=path.join(dir(home),f)
    let old=false
    try{old=now-fs.statSync(file).mtimeMs>DAYS*86400000}catch{}
    if(old||f.startsWith(session(key.session)+'-'))fs.rmSync(file,{force:true})
  }
}
// Whether some context on this computer still has the short view of this text.
function shown(id,{home}={}){
  try{return fs.readdirSync(dir(home)).some(f=>f.endsWith('-'+id+'.seen'))}catch{return false}
}
// A closed body that is opened again at once costs a step and saves nothing. Rows closed and rows opened, per text.
const past=home=>path.join(dir(home),'opened.txt')
function mark(word,id,rows,{home}={}){
  fs.mkdirSync(dir(home),{recursive:true,mode:0o700})
  fs.appendFileSync(past(home),word+' '+id+' '+rows+'\n',{mode:0o600})
}
// True while closing pays on this computer: of the last 8 texts, less than 60% of the closed rows came back. When it does not
// pay, one text in six is still closed, so a change of habit is noticed.
function pays({home}={}){
  let rows=[]
  try{rows=fs.readFileSync(past(home),'utf8').trim().split('\n').slice(-400).map(r=>r.split(' '))}catch{return true}
  const by=new Map();let whole=0
  for(const [w,id,n] of rows){
    if(w==='closed'){by.delete(id);by.set(id,{closed:+n,opened:0});whole=0}
    else if(w==='opened'&&by.has(id))by.get(id).opened+=+n
    else if(w==='whole')whole++
  }
  const last=[...by.values()].slice(-8),closed=last.reduce((n,x)=>n+x.closed,0),opened=last.reduce((n,x)=>n+Math.min(x.opened,x.closed),0)
  return last.length<3||opened<closed*.6||whole>=5
}
// Characters before and after, one short line per fold. Appending keeps parallel hooks from losing each other's count.
function count(before,after,{home,now=Date.now()}={}){
  fs.mkdirSync(dir(home),{recursive:true,mode:0o700})
  fs.appendFileSync(path.join(dir(home),new Date(now).toISOString().slice(0,10)+'.log'),before+' '+after+'\n',{mode:0o600})
}
function totals({home,days=0,now=Date.now()}={}){
  const from=days?new Date(now-(days-1)*86400000).toISOString().slice(0,10):'',t={folds:0,before:0,after:0}
  let list=[]
  try{list=fs.readdirSync(dir(home))}catch{}
  for(const f of list)if(/^\d{4}-\d\d-\d\d\.log$/.test(f)&&f.slice(0,10)>=from)for(const row of fs.readFileSync(path.join(dir(home),f),'utf8').split('\n')){
    const m=/^(\d+) (\d+)$/.exec(row)
    if(m){t.folds++;t.before+=+m[1];t.after+=+m[2]}
  }
  return t
}
module.exports={put,get,seen,shown,mark,pays,forget,count,totals,ID,dir}
