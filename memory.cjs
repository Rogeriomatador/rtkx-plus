'use strict'
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {createHmac, randomBytes} = require('node:crypto')

// Only explicit feedback is durable. No queries, filenames, code or tool payloads in the database.
function memory(profile, root=path.join(os.homedir(),'.rtkx')) {
  if (!/^[a-zA-Z0-9_-]{1,48}$/.test(profile)) throw Error('Invalid memory profile')
  fs.mkdirSync(root,{recursive:true,mode:0o700})
  const {DatabaseSync}=require('node:sqlite')
  const db=new DatabaseSync(path.join(root,'votes-'+profile+'.sqlite'))
  db.exec('PRAGMA busy_timeout=2000; CREATE TABLE IF NOT EXISTS meta(id INTEGER PRIMARY KEY,k TEXT); CREATE TABLE IF NOT EXISTS votes(k TEXT PRIMARY KEY,n INTEGER,at INTEGER)')
  db.prepare('INSERT OR IGNORE INTO meta VALUES(1,?)').run(randomBytes(32).toString('hex'))
  const key=db.prepare('SELECT k FROM meta WHERE id=1').get().k
  const hash=(...parts)=>createHmac('sha256',key).update(JSON.stringify(parts)).digest('hex')
  const prune=db.prepare('DELETE FROM votes WHERE at<? OR k IN (SELECT k FROM votes ORDER BY at DESC LIMIT -1 OFFSET 2048)')
  function refresh() {
    prune.run(Date.now()-90*86400000)
    return new Map(db.prepare('SELECT k,n FROM votes').all().map(x=>[x.k,x.n]))
  }
  let votes=refresh()
  const put=db.prepare('INSERT INTO votes VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET n=max(-4,min(4,n+excluded.n)),at=excluded.at')
  // Lifetime counters: numbers only, never queries, names or content.
  db.exec('CREATE TABLE IF NOT EXISTS usage(k TEXT PRIMARY KEY,n INTEGER)')
  db.exec('CREATE TABLE IF NOT EXISTS daily(day TEXT,op TEXT,mode TEXT,calls INTEGER,req INTEGER,reply INTEGER,source INTEGER,PRIMARY KEY(day,op,mode))')
  const daily=db.prepare('INSERT INTO daily VALUES(?,?,?,?,?,?,?) ON CONFLICT(day,op,mode) DO UPDATE SET calls=calls+excluded.calls,req=req+excluded.req,reply=reply+excluded.reply,source=source+excluded.source')
  const bump=db.prepare('INSERT INTO usage VALUES(?,?) ON CONFLICT(k) DO UPDATE SET n=n+excluded.n')
  // Only numeric row bounds. Include the complete source in the keyed digest.
  db.exec('CREATE TABLE IF NOT EXISTS spans(k TEXT PRIMARY KEY,a INTEGER,b INTEGER,at INTEGER)')
  const spanKey=(d,q)=>hash('luau-0.6',d.preferenceScope??d.scope,q,d.raw)
  const remember=(d,i,q)=>hash(d.preferenceScope??d.scope,q,d.rows[i].replace(/^\s*\d+→/,'').trim())
  return {
    span(d,q){
      const r=db.prepare('SELECT a,b FROM spans WHERE k=? AND at>?').get(spanKey(d,q),Date.now()-30*86400000)
      if(r&&r.a>=1&&r.b>=r.a&&r.b<=d.rows.length)return [r.a,r.b]
    },
    saveSpan(d,q,a,b){
      db.prepare('INSERT OR REPLACE INTO spans VALUES(?,?,?,?)').run(spanKey(d,q),a,b,Date.now())
      db.prepare('DELETE FROM spans WHERE at<? OR k IN (SELECT k FROM spans ORDER BY at DESC LIMIT -1 OFFSET 512)').run(Date.now()-30*86400000)
    },
    vote(d,i,q,n) {
      put.run(remember(d,i,q),n,Date.now())
      votes=refresh()
    },
    weight(d,i,q) {
      return votes.size ? (votes.get(remember(d,i,q))||0)*2 : 0
    },
    record(counts,op,mode) {
      db.exec('BEGIN IMMEDIATE')
      try{
        if(Number.isSafeInteger(counts.requestTokens)&&Number.isSafeInteger(counts.replyTokens)){
          const action=['capture','recall','search','studio','project_find','connect','guide','forget','feedback','vault','errors'].includes(op)?op:'other'
          const view=['auto','ranges','records','raw','rows','header','outline','digest','select','group','graph','trace','skills','skills-auto','skills-verified','context-bundle','range-batch','tools','tools-v2','schema','packed','result'].includes(mode)?mode:'default'
          daily.run(new Date().toISOString().slice(0,10),action,view,counts.calls||1,counts.requestTokens,counts.replyTokens,counts.sourceTokens||0)
        }
        for(const [k,n] of Object.entries(counts))if(/^[a-zA-Z_]{1,32}$/.test(k)&&Number.isSafeInteger(n)&&n)bump.run(k,n)
        db.exec('COMMIT')
      }catch(e){db.exec('ROLLBACK');throw e}
    },
    lifetime() {return Object.fromEntries(db.prepare('SELECT k,n FROM usage ORDER BY k').all().map(x=>[x.k,x.n]))},
    clear(){db.exec('DELETE FROM votes; DELETE FROM daily; DELETE FROM usage; DELETE FROM spans');votes.clear()},
    get count(){return votes.size},
    close(){db.close()}
  }
}
module.exports={memory}
