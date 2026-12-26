'use strict'
// Synthetic recovery workload: exact byte equality of all required sources.
// Count serialized logical requests/replies, not transport or model billing.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {journal}=require('./task-journal.cjs'),{createHash}=require('node:crypto')
const hash=s=>createHash('sha256').update(s).digest('hex')
const bytes=process.argv.includes('--local-bytes'),count=bytes?s=>Buffer.byteLength(s):require('../token-counter.cjs').tokenCount
const cases=[{name:'small',n:1,lines:4,need:1,change:0},{name:'large-all',n:8,lines:120,need:8,change:0},{name:'large-subset',n:8,lines:120,need:2,change:0},{name:'one-edited',n:8,lines:120,need:4,change:1},{name:'all-edited',n:8,lines:120,need:8,change:8},{name:'many-small',n:16,lines:5,need:4,change:2}]
const rows=[]
for(const c of cases){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-task-bench-')),root=path.join(dir,'project'),db=path.join(dir,'task.sqlite');fs.mkdirSync(root)
  let j
  try{
    const files=Array.from({length:c.n},(_,i)=>`file-${i}.js`),required=files.slice(0,c.need),before=new Map()
    for(const [i,f] of files.entries()){const body=Array.from({length:c.lines},(_,k)=>`export const value_${i}_${k} = ${i*1000+k}; // evidence ${i}:${k}\n`).join('');before.set(f,body);fs.writeFileSync(path.join(root,f),body)}
    const input={goal:'Recover implementation task',decisions:['Keep the public API compatible'],next:['Review selected source files before testing'],files},notes={goal:input.goal,decisions:input.decisions,next:input.next}
    j=journal(db,root);const checkpoint=j.checkpoint('work',0,input)
    const setup=count(JSON.stringify({op:'checkpoint',id:'work',revision:0,input}))+count(JSON.stringify(checkpoint))
    j.close();j=undefined
    for(const f of files.slice(0,c.change))fs.appendFileSync(path.join(root,f),'// updated after checkpoint\n')
    j=journal(db,root);const recovered=j.recovery('work')
    assert.deepEqual({goal:recovered.goal,decisions:recovered.decisions,next:recovered.next},notes)
    const read=f=>fs.readFileSync(path.join(root,f),'utf8')
    const readCost=f=>count(JSON.stringify({op:'read',file:f}))+count(JSON.stringify({file:f,text:read(f)}))
    const handoff=count(JSON.stringify({op:'resume',id:'work'}))+count(JSON.stringify({...notes,files}))
    const recoverCost=count(JSON.stringify({op:'recover',id:'work'}))+count(JSON.stringify(recovered))
    for(const cache of ['lost','retained']){
      const selected=required.filter(f=>cache==='lost'||recovered.files.find(x=>x.file===f).state!=='unchanged')
      const actual=new Map(required.map(f=>[f,selected.includes(f)?read(f):before.get(f)]))
      for(const f of required)assert.equal(actual.get(f),read(f))
      // Direct cache reference with one verify call per required file and exact old digest.
      // The digest comparison is real; the wire protocol is a synthetic comparator.
      let directVerified=handoff
      for(const f of required){
        if(cache==='lost'){directVerified+=readCost(f);continue}
        const unchanged=hash(before.get(f))===hash(read(f))
        directVerified+=count(JSON.stringify({op:'verify',file:f,sha256:hash(before.get(f))}))+count(JSON.stringify({file:f,unchanged}))
        if(!unchanged)directVerified+=readCost(f)
      }
      const full=handoff+files.reduce((n,f)=>n+readCost(f),0),targeted=handoff+required.reduce((n,f)=>n+readCost(f),0),hybrid=recoverCost+selected.reduce((n,f)=>n+readCost(f),0)
      rows.push({case:c.name,cache,required:c.need,files:c.n,changed:c.change,fullReload:full,targetedReload:targeted,directVerified,hybridRecovery:hybrid,checkpointSetup:setup,hybridIncludingSetup:hybrid+setup,readCalls:{full:c.n,targeted:c.need,hybrid:selected.length},verified:true,dbBytes:fs.statSync(db).size})
    }
  }finally{j?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
console.log(JSON.stringify({unit:bytes?'utf8-bytes':'o200k_base',scope:'Synthetic logical requests and replies; excludes instructions, transport, initial common source reads, reasoning and final answer; retained cache requires prior exact content actually present. Baselines reload full or known-required files; directVerified uses a synthetic per-file hash check when prior content is retained; its pre-existing digest is assumed available.',rows},null,2))
