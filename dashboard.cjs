'use strict'
const fs=require('node:fs'),path=require('node:path'),http=require('node:http')
const {DatabaseSync}=require('node:sqlite')
function snapshot(profile,root){
  if(!/^[a-zA-Z0-9_-]{1,48}$/.test(profile))throw Error('Invalid profile')
  const file=path.join(root,'votes-'+profile+'.sqlite')
  const data={profile,totals:{},rows:[]}
  if(!fs.existsSync(file))return data
  if(fs.lstatSync(file).isSymbolicLink())throw Error('Unexpected profile link')
  const db=new DatabaseSync(file,{readOnly:true})
  try{
    db.exec('PRAGMA busy_timeout=1500; BEGIN')
    const tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(r=>r.name)
    if(tables.includes('usage'))data.totals=Object.fromEntries(db.prepare("SELECT k,n FROM usage WHERE k IN ('calls','requestTokens','replyTokens','sourceTokens')").all().map(r=>[r.k,r.n]))
    if(tables.includes('daily'))data.rows=db.prepare('SELECT day,op,mode,calls,req,reply,source FROM daily ORDER BY day DESC').all()
    return data
  }finally{db.close()}
}
function sessionUsage({calls,requestTokens,replyTokens,sourceTokens,skillReuse,toolGroups,contextBundle,rangeBatch}){
  const data={profile:'Sessão temporária',temporary:true,totals:{calls,requestTokens,replyTokens,sourceTokens},rows:[]}
  // Only whitelisted non-negative aggregate counters; never include receipts, paths or queries.
  const pick=(value,keys)=>Object.fromEntries(keys.filter(k=>Number.isSafeInteger(value[k])&&value[k]>=0).map(k=>[k,value[k]]))
  if(skillReuse||toolGroups||contextBundle||rangeBatch)data.experimental={
    ...(skillReuse?{skills:pick(skillReuse,['checks','reused','full','misses','savedPayloadUnits'])}:{}),
    ...(toolGroups?{catalogs:pick(toolGroups,['pages','dictionaryPages','definitions'])}:{}),
    ...(contextBundle?{bundles:pick(contextBundle,['calls','full','delta','partial','misses','reusedNodes','returnedNodes'])}:{}),
    ...(rangeBatch?{ranges:pick(rangeBatch,['calls','full','delta','misses','reusedRanges','patchedRanges'])}:{}),
    ...(rangeBatch?.prediction?{prediction:pick(rangeBatch.prediction,['requests','prepared','predictions','correct','wrong','expired','indexHits','indexMisses','stale','built','aborted','states','pendingBytes'])}:{})}
  return data
}
async function start(args=[],root=path.join(require('node:os').homedir(),'.rtkx'),session=null){
  if(args.length>1)throw Error('Use dashboard [PROFILE]')
  const profile=args[0]??'local'
  if(!session)snapshot(profile,root)
  let ephemeral={revision:0,notes:[]}
  const prefix='/'+require('node:crypto').randomBytes(18).toString('hex')+'/'
  const vault=path.join(root,'notes-'+profile+'.json')
  const load=()=>session?ephemeral:fs.existsSync(vault)?JSON.parse(fs.readFileSync(vault,'utf8')):{revision:0,notes:[]}
  const routes=new Map([['context','application/json'],['models.js','text/javascript'],['vault','application/json'],['skills','application/json'],['space.js','text/javascript'],['','text/html'],['app.js','text/javascript'],['style.css','text/css'],['usage','application/json']])
  const server=http.createServer(async(req,res)=>{
    const host='127.0.0.1:'+server.address().port
    const key=req.url.startsWith(prefix)?req.url.slice(prefix.length):null
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
    const write=(key==='vault'||key==='context')&&req.method==='POST'&&req.headers.origin==='http://'+host&&req.headers['content-type']==='application/json'
    if((key==='context'&&!write)||(req.method!=='GET'&&!write)||req.headers.host!==host||!routes.has(key)||
      (req.headers.origin&&req.headers.origin!=='http://'+host)||req.headers['sec-fetch-site']==='cross-site'&&!(key===''&&req.headers['sec-fetch-mode']==='navigate')){
      res.writeHead(404);res.end();return
    }
    try{
      if(write){
        const chunks=[]
        let n=0
        for await(const c of req){
          if((n+=c.length)>524288){res.writeHead(413);res.end();return}
          chunks.push(c)
        }
        let input
        try{input=JSON.parse(Buffer.concat(chunks).toString())}catch{}
        if(key==='context'){
          const current=load()
          if(input?.revision!==current.revision){res.writeHead(409);res.end();return}
          try{
            const result=require('./note-context.cjs').noteContext(current.notes,input)
            res.setHeader('Content-Type','application/json')
            res.end(JSON.stringify(result))
          }catch{res.writeHead(400);res.end()}
          return
        }
        const notes=input?.notes
        if(!Array.isArray(notes)||notes.length>300||notes.some(a=>typeof a?.title!=='string'||!a.title.trim()||a.title.length>80||
          typeof a.body!=='string'||a.body.length>30000)||new Set(notes.map(a=>a.title.trim().toLowerCase())).size!==notes.length){
          res.writeHead(400);res.end();return
        }
        const old=load()
        if(input.revision!==old.revision){res.writeHead(409);res.end();return}
        if(session){
          ephemeral={revision:old.revision+1,notes:notes.map(({title,body})=>({title:title.trim(),body}))}
          res.setHeader('Content-Type','application/json')
          res.end(JSON.stringify(ephemeral));return
        }
        fs.mkdirSync(root,{recursive:true,mode:0o700})
        const temp=vault+'.'+require('node:crypto').randomUUID()
        fs.writeFileSync(temp,JSON.stringify({revision:old.revision+1,notes:notes.map(({title,body})=>({title:title.trim(),body}))}),{mode:0o600,flag:'wx'})
        fs.renameSync(temp,vault)
      }
      if(key==='skills'){
        // Names only, from Claude Code and Codex skill folders; contents are never served.
        const names=new Set()
        for(const app of ['.claude','.codex']){
          const folder=path.join(require('node:os').homedir(),app,'skills')
          if(fs.existsSync(folder))for(const d of fs.readdirSync(folder,{withFileTypes:true}))
            if(d.isDirectory()&&!d.name.startsWith('.')&&fs.existsSync(path.join(folder,d.name,'SKILL.md')))names.add(d.name)
        }
        res.setHeader('Content-Type','application/json')
        res.end(JSON.stringify([...names].sort()));return
      }
      const body=key==='vault'?JSON.stringify(load()):key==='usage'?JSON.stringify(session?sessionUsage(session()):snapshot(profile,root)):fs.readFileSync(path.join(__dirname,'dashboard',key||'index.html'))
      res.setHeader('Content-Type',routes.get(key)+'; charset=utf-8')
      res.end(body)
    }catch{res.writeHead(503);res.end('Profile unavailable')}
  })
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
  return {server,url:'http://127.0.0.1:'+server.address().port+prefix}
}
module.exports={start,snapshot,sessionUsage}
