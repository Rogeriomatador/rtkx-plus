'use strict'
// Local control plane, not an executor. Only a trusted operator may write this
// database. A recommendation cannot add tools, change permissions, or run code.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto')
const {workspace}=require('./workspace.cjs'),{auditStrategies,validateStrategies}=require('./strategy-audit.cjs')
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(x)
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
const fields=['instructions','definitions','input','requests','responses','output']
const cost=r=>fields.reduce((n,k)=>n+r.tokens[k],0)
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k))
const requireOk=(v,msg)=>{if(!v)throw Error(msg)}
const phases=['cold','warm'],terminal=['rejected','rolled-back']
const LEASE_MS=7*24*60*60*1000 // stale evidence cannot recommend indefinitely
const scopeKey=s=>JSON.stringify([s.agent,s.category,s.phase])
function validateScope(s){requireOk(exact(s,['agent','category','phase'])&&id(s.agent)&&id(s.category)&&phases.includes(s.phase),'Invalid learning scope');return s}
function ids(xs,min=30,max=256){requireOk(Array.isArray(xs)&&xs.length>=min&&xs.length<=max&&xs.every(id)&&new Set(xs).size===xs.length,'Invalid or duplicate task IDs');return xs}
function config(p){
  requireOk(exact(p,['id','scope','baseline','candidate','baselineBuild','candidateBuild','maxExtra','discovery','holdoutTasks','trialTasks'])&&id(p.id)&&id(p.baseline)&&id(p.candidate)&&p.baseline!==p.candidate&&sha(p.baselineBuild)&&sha(p.candidateBuild)&&Number.isSafeInteger(p.maxExtra)&&p.maxExtra>=0&&p.maxExtra<=10000,'Invalid frozen experiment')
  validateScope(p.scope);ids(p.holdoutTasks);ids(p.trialTasks)
  return p
}
function evaluate(p,input,expected){
  requireOk(exact(input,['source','encoding','observations'])&&input.source==='operator-attested-measured'&&input.encoding==='o200k_base','Only operator-attested measured o200k_base observations; simulation bytes are not eligible')
  const rows=input.observations
  requireOk(Array.isArray(rows)&&rows.length>=2&&rows.length<=512,'Invalid paired sample size')
  const audit=auditStrategies({encoding:input.encoding,observations:rows},p.baseline)
  requireOk(rows.every(r=>r.category===p.scope.category&&r.phase===p.scope.phase&&[p.baseline,p.candidate].includes(r.strategy)),'Observation outside frozen scope or strategy')
  const tasks=[...new Set(rows.map(r=>r.task))];ids(tasks,expected?30:1)
  requireOk(rows.length===tasks.length*2&&audit.comparisons.length===1&&audit.comparisons[0].unpaired===0,'Every task must have exactly one pair')
  if(expected)requireOk(tasks.length===expected.length&&tasks.every(t=>expected.includes(t)),'Tasks differ from preregistered partition')
  const pairs=new Map()
  for(const r of rows){if(!pairs.has(r.task))pairs.set(r.task,{});pairs.get(r.task)[r.strategy===p.baseline?'a':'b']=r}
  const extras=[...pairs.values()].map(({a,b})=>cost(b)-cost(a)).sort((a,b)=>a-b)
  const worstExtra=Math.max(0,extras.at(-1)),p95Extra=extras[Math.ceil(extras.length*0.95)-1]
  const summary={...audit.comparisons[0],worstExtra,p95Extra,digest:hash(input)}
  return {tasks,summary,rows}
}
function openLearning(dbFile,root){
  const ws=workspace(root),parent=fs.realpathSync(path.dirname(path.resolve(dbFile))),file=path.join(parent,path.basename(dbFile)),rel=path.relative(ws.root,file)
  requireOk(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel),'Learning DB must be outside project root')
  if(!fs.existsSync(file))fs.closeSync(fs.openSync(file,'wx',0o600))
  const st=fs.lstatSync(file);requireOk(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1,'Expected private regular learning DB')
  const {DatabaseSync}=require('node:sqlite'),db=new DatabaseSync(file)
  const txn=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
  try{db.exec('PRAGMA busy_timeout=2000; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;');txn(()=>{
    db.exec(`CREATE TABLE IF NOT EXISTS learning_meta(id INTEGER PRIMARY KEY CHECK(id=1),version INTEGER NOT NULL,root TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS experiments(id TEXT PRIMARY KEY,scope TEXT NOT NULL,state TEXT NOT NULL,data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS used_tasks(task TEXT PRIMARY KEY,experiment TEXT NOT NULL REFERENCES experiments(id));
      CREATE TABLE IF NOT EXISTS learning_events(seq INTEGER PRIMARY KEY,experiment TEXT NOT NULL REFERENCES experiments(id),kind TEXT NOT NULL,data TEXT NOT NULL);`)
    db.prepare('INSERT OR IGNORE INTO learning_meta VALUES(1,1,?)').run(ws.root)
    const m=db.prepare('SELECT * FROM learning_meta WHERE id=1').get();requireOk(m.version===1&&m.root===ws.root,'Learning DB belongs to different project or version')
  })}catch(e){db.close();throw e}
  const get=key=>{requireOk(id(key),'Invalid experiment ID');const r=db.prepare('SELECT * FROM experiments WHERE id=?').get(key);requireOk(r,'Unknown experiment');return {...JSON.parse(r.data),state:r.state}}
  const event=(p,kind,data)=>{requireOk(db.prepare('SELECT count(*) n FROM learning_events').get().n<4096,'Learning event limit reached; archive offline');db.prepare('INSERT INTO learning_events(experiment,kind,data) VALUES(?,?,?)').run(p.id,kind,JSON.stringify(data))}
  const reserve=(p,tasks)=>{requireOk(db.prepare('SELECT count(*) n FROM used_tasks').get().n+tasks.length<=32768,'Learning task limit reached');for(const task of tasks){requireOk(!db.prepare('SELECT 1 FROM used_tasks WHERE task=?').get(task),'Task ID already used or reserved');db.prepare('INSERT INTO used_tasks VALUES(?,?)').run(task,p.id)}}
  function update(p,state,kind,detail){const {state:old,...data}=p;db.prepare('UPDATE experiments SET state=?,data=? WHERE id=?').run(state,JSON.stringify(data),p.id);event(p,kind,detail);return {...data,state}}
  function freeze(input){const p=config(input),d=evaluate(p,p.discovery),all=[...d.tasks,...p.holdoutTasks,...p.trialTasks];requireOk(d.tasks.length>=30&&new Set(all).size===all.length,'Partitions overlap or too few discovery tasks');return txn(()=>{
    requireOk(db.prepare('SELECT count(*) n FROM experiments').get().n<64,'Experiment limit reached')
    requireOk(!db.prepare("SELECT 1 FROM experiments WHERE scope=? AND state NOT IN ('rejected','rolled-back')").get(scopeKey(p.scope)),'Existing experiment for this scope')
    // Keep bounded numeric measurements only; raw prompts/arguments not accepted.
    const state=d.summary.decision==='candidate-for-independent-validation'&&d.summary.worstExtra<=p.maxExtra?'frozen':'rejected'
    db.prepare('INSERT INTO experiments VALUES(?,?,?,?)').run(p.id,scopeKey(p.scope),state,JSON.stringify({...p,discoverySummary:d.summary}))
    reserve(p,all);event(p,'freeze',{state,digest:hash(p)});return {id:p.id,state,discovery:d.summary}
  })}
  function holdout(key,input){return txn(()=>{const p=get(key);requireOk(p.state==='frozen','Experiment is not frozen');const h=evaluate(p,input,p.holdoutTasks)
    const gate=validateStrategies({encoding:'o200k_base',discovery:p.discovery.observations,holdout:h.rows},p.baseline).comparisons[0]
    const state=gate?.decision==='eligible-for-manual-trial'&&h.summary.worstExtra<=p.maxExtra?'eligible':'rejected'
    // Discard individual discovery measurements once gate has finished.
    delete p.discovery;p.holdoutSummary=h.summary;p.gate=gate;return update(p,state,'holdout',{state,summary:h.summary})})}
  function start(key){return txn(()=>{const p=get(key);requireOk(p.state==='eligible','Not eligible for trial');return update(p,'trial','start',{})})}
  function trial(key,input){return txn(()=>{const p=get(key);requireOk(p.state==='trial','Not in trial');const t=evaluate(p,input,p.trialTasks);p.trialSummary=t.summary
    const state=t.summary.decision==='candidate-for-independent-validation'&&t.summary.worstExtra<=p.maxExtra&&t.summary.p95Extra<=0?'review':'rejected';return update(p,state,'trial-result',{state,summary:t.summary})})}
  function promote(key){return txn(()=>{const p=get(key);requireOk(p.state==='review','No completed eligible trial');p.validUntil=Date.now()+LEASE_MS;return update(p,'active','promote',{validUntil:p.validUntil})})}
  function monitor(key,input){return txn(()=>{const p=get(key);requireOk(p.state==='active','Not active');const m=evaluate(p,input);reserve(p,m.tasks)
    const s=m.summary,stop=s.baselineFailures||s.candidateFailures||s.worstExtra>p.maxExtra||s.after>s.before
    p.lastMonitor=s;if(!stop)p.validUntil=Date.now()+LEASE_MS;return update(p,stop?'rolled-back':'active','monitor',{stop:Boolean(stop),summary:s})})}
  function rollback(key){return txn(()=>{const p=get(key);requireOk(!terminal.includes(p.state),'Experiment already closed');return update(p,'rolled-back','operator-rollback',{})})}
  function recommend(input){requireOk(exact(input,['scope','baseline','baselineBuild','candidateBuild'])&&id(input.baseline)&&sha(input.baselineBuild)&&sha(input.candidateBuild),'Invalid recommendation request');validateScope(input.scope)
    const r=db.prepare("SELECT id FROM experiments WHERE scope=? AND state='active'").get(scopeKey(input.scope)),p=r?get(r.id):null
    // An exhausted ledger must not leave a policy active without room for audit.
    const capacity=db.prepare('SELECT count(*) n FROM learning_events').get().n<4096&&db.prepare('SELECT count(*) n FROM used_tasks').get().n<32768
    const match=p&&capacity&&p.validUntil>Date.now()&&p.baseline===input.baseline&&p.baselineBuild===input.baselineBuild&&p.candidateBuild===input.candidateBuild
    return {strategy:match?p.candidate:input.baseline,experiment:match?p.id:null,reason:match?'operator-promoted':'baseline-fallback',warning:'Advisory only. Caller must check actual builds and retain all permissions.'}}
  const status=key=>{const p=get(key);delete p.discovery;return p}
  return {freeze,holdout,start,trial,promote,monitor,rollback,recommend,status,close:()=>db.close()}
}
module.exports={openLearning}
