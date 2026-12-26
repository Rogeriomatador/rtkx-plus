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
async function start(args=[],root=path.join(require('node:os').homedir(),'.rtkx'),session=null,check){
  if(args.length>1)throw Error('Use dashboard [PROFILE]')
  const profile=args[0]??'local'
  if(!session)snapshot(profile,root)
  const store=session?require('./vault.cjs').vault(null):require('./vault.cjs').open(profile,root)
  const prefix='/'+require('node:crypto').randomBytes(18).toString('hex')+'/'
  const load=()=>{
    const notes=store.load().map(({title,type,body,project,created,updated,by,files,rev})=>({title,type,body,project,created,updated,by,files:files.map(f=>f.path),rev,stale:check?.({project,files})??[]}))
    return {revision:store.revision,notes,skipped:store.skipped,folder:store.dir||null}
  }
  const live=require('./make/live.cjs'),home=path.dirname(root)
  const routes=new Map([['criacao','text/html'],['criacao.js','text/javascript'],['criacao.css','text/css'],['criacao-painel.js','text/javascript'],['texturas.js','text/javascript'],['ao-vivo','application/json'],['ao-vivo-cena','application/json'],['context','application/json'],['models.js','text/javascript'],['vault.js','text/javascript'],['note','application/json'],['import','application/json'],['revision','application/json'],['vault','application/json'],['skills','application/json'],['space.js','text/javascript'],['','text/html'],['app.js','text/javascript'],['style.css','text/css'],['usage','application/json']])
  const posts=new Set(['context','note','import'])
  const server=http.createServer(async(req,res)=>{
    const host='127.0.0.1:'+server.address().port
    const [address,ask='']=req.url.split('?'),key=address.startsWith(prefix)?address.slice(prefix.length):null,want=/^id=([0-9a-f]{0,12})$/.exec(ask)?.[1]??''
    const known=ask===''||key==='ao-vivo'||key==='ao-vivo-cena'
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
    const write=posts.has(key)&&req.method==='POST'&&req.headers.origin==='http://'+host&&req.headers['content-type']==='application/json'
    if(!known||(posts.has(key)&&!write)||(req.method!=='GET'&&!write)||req.headers.host!==host||!routes.has(key)||
      (req.headers.origin&&req.headers.origin!=='http://'+host)||req.headers['sec-fetch-site']==='cross-site'&&!(key===''&&req.headers['sec-fetch-mode']==='navigate')){
      res.writeHead(404);res.end();return
    }
    try{
      if(write){
        const chunks=[]
        let n=0
        for await(const c of req){
          if((n+=c.length)>4718592){res.writeHead(413);res.end();return}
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
        res.setHeader('Content-Type','application/json')
        try{
          let done
          if(key==='import')done=store.importChat(input?.title,input?.text)
          else if(input?.remove===true)store.remove(input.previous,input.rev)
          else done={title:store.save({title:input?.title,type:input?.type,body:input?.body},{previous:input?.previous,rev:input?.rev}).title}
          res.end(JSON.stringify({done,vault:load()}))
        }catch(e){
          // Validation text only. File system errors may contain local paths.
          res.writeHead(e.conflict||e.exists?409:400);res.end(JSON.stringify({error:e.code?'Não foi possível salvar':e.message}))
        }
        return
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
      const body=key==='ao-vivo'?JSON.stringify(live.state(home,want)):key==='ao-vivo-cena'?live.scene(home,want):key==='revision'?JSON.stringify(store.revision):key==='vault'?JSON.stringify(load()):key==='usage'?JSON.stringify(session?sessionUsage(session()):snapshot(profile,root)):fs.readFileSync(key==='texturas.js'?path.join(__dirname,'make','surface.cjs'):path.join(__dirname,'dashboard',key==='criacao'?'criacao.html':key||'index.html'))
      res.setHeader('Content-Type',routes.get(key)+'; charset=utf-8')
      res.end(body)
    }catch{res.writeHead(503);res.end('Profile unavailable')}
  })
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
  return {server,url:'http://127.0.0.1:'+server.address().port+prefix}
}
module.exports={start,snapshot,sessionUsage}
