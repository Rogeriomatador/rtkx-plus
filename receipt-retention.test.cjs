'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {createReceiptRetention}=require('./receipt-retention.cjs'),{createRangeBatch,restoreRangeBatch}=require('./range-batch.cjs'),{workspace}=require('./workspace.cjs')
const {simulate}=require('./scripts/simulator-v2.cjs'),{run,cacheFixtures}=require('./scripts/receipt-retention-bench.cjs')
const count=s=>Buffer.byteLength(s)
test('scope replacement removes superseded keys and caps eight entries',()=>{
 for(const policy of ['scope-fifo','protected']){const c=createReceiptRetention(policy);c.set('a',1,'same');c.set('b',2,'same');assert.equal(c.has('a'),false);assert.equal(c.get('b'),2);for(let i=0;i<100;i++){c.set('x'+i,i,'s'+i);assert.ok(c.size<=8)}assert.equal(c.size,8);c.clear();assert.equal(c.size,0)}
 assert.throws(()=>createReceiptRetention('invalid'),/Unknown/)
})
test('protected cache retains repeated scopes across scans but allows phase changes',()=>{
 const c=createReceiptRetention('protected');for(let i=0;i<4;i++){c.set('h'+i,0);c.set('h'+i,1)}for(let i=0;i<20;i++)c.set('cold'+i,i)
 for(let i=0;i<4;i++)assert.equal(c.get('h'+i),1)
 for(let i=0;i<4;i++){c.set('new'+i,0);c.set('new'+i,1)}for(let i=0;i<20;i++)c.set('scan'+i,i)
 for(let i=0;i<4;i++){assert.equal(c.get('new'+i),1);assert.equal(c.has('h'+i),false)}
})
test('experimental receipt supersession falls back to complete verified source; default unchanged',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-retention-'));try{fs.writeFileSync(path.join(root,'a.js'),'long body '.repeat(400)+'\n');const ws=workspace(root),query=['a.js:1:1'];for(const retentionPolicy of [undefined,'scope-fifo','protected']){const b=createRangeBatch({count,retentionPolicy});const p=restoreRangeBatch(JSON.parse(b.render(ws,{query,since:'new'})));const q=JSON.parse(b.render(ws,{query,since:p.receipt}));assert.equal(q.base,p.receipt);assert.deepEqual(restoreRangeBatch(q,p).files,p.files);const r=JSON.parse(b.render(ws,{query,since:p.receipt}));if(retentionPolicy){assert.equal(r.base,undefined);assert.deepEqual(restoreRangeBatch(r).files,p.files)}else assert.equal(r.base,p.receipt)}}finally{fs.rmSync(root,{recursive:true,force:true})}
})
test('corruption and context loss still recover exact content under bounded policies',()=>{
 const tasks=cacheFixtures(),t=tasks.find(t=>t.id==='cache-a-hot-scan-hot');for(const retentionPolicy of ['scope-fifo','protected']){const r=simulate(t,'receipt',count,{retentionPolicy});assert.ok(r.rows.every(s=>s.verified));const loss=simulate(tasks.find(t=>t.id==='cache-a-mixed-scan'),'receipt',count,{retentionPolicy});assert.ok(loss.rows.find(s=>s.event==='loss').instructions>0);assert.ok(loss.rows.every(s=>s.verified))}
 const r=simulate(t,'receipt',count,{retentionPolicy:'protected'});assert.equal(r.rows.find(s=>s.event==='corrupt').retries,1)
})
test('expanded replay reconciles all costs and compares default with bounded policies',()=>{
 const r=run();assert.equal(r.taskCount,51);assert.equal(r.observations.length,306);for(const o of r.observations){assert.equal(o.verified,o.rows.length);assert.ok(o.rows.every(s=>s.verified&&s.total===s.instructions+s.request+s.response));assert.equal(o.total,o.rows.reduce((n,s)=>n+s.total,0))}for(const s of r.summary){const a=r.observations.filter(o=>o.strategy===s.strategy);assert.equal(s.total,a.reduce((n,o)=>n+o.total,0));assert.equal(s.verified,a.reduce((n,o)=>n+o.verified,0))}assert.match(r.unit,/not tokens/)
})
