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
async function start(args=[],root=path.join(require('node:os').homedir(),'.rtkx')){
  if(args.length>1)throw Error('Use dashboard [PROFILE]')
  const profile=args[0]??'local'
  snapshot(profile,root)
  const prefix='/'+require('node:crypto').randomBytes(18).toString('hex')+'/'
  const routes=new Map([['','text/html'],['app.js','text/javascript'],['style.css','text/css'],['usage','application/json']])
  const server=http.createServer((req,res)=>{
    const host='127.0.0.1:'+server.address().port
    const key=req.url.startsWith(prefix)?req.url.slice(prefix.length):null
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
    if(req.method!=='GET'||req.headers.host!==host||!routes.has(key)||
      (req.headers.origin&&req.headers.origin!=='http://'+host)||req.headers['sec-fetch-site']==='cross-site'){
      res.writeHead(404);res.end();return
    }
    try{
      const body=key==='usage'?JSON.stringify(snapshot(profile,root)):fs.readFileSync(path.join(__dirname,'dashboard',key||'index.html'))
      res.setHeader('Content-Type',routes.get(key)+'; charset=utf-8')
      res.end(body)
    }catch{res.writeHead(503);res.end('Profile unavailable')}
  })
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
  return {server,url:'http://127.0.0.1:'+server.address().port+prefix}
}
module.exports={start,snapshot}
