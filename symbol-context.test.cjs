'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {workspace}=require('./workspace.cjs'),{render}=require('./symbol-context.cjs'),{createRangeBatch,restoreRangeBatch}=require('./range-batch.cjs')
const {createHash}=require('node:crypto')
const testParser=(name,fn)=>test(name,{skip:!process.env.RTKX_CONTEXT_PARSER&&'Optional parser not configured'},fn)
const hash=x=>createHash('sha256').update(x).digest('hex')
function fixture(t,source,file='a.ts'){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-symbol-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));fs.writeFileSync(path.join(root,file),source);return workspace(root)
}
const opts={count:Buffer.byteLength}
const ask=(ws,q,extra={})=>JSON.parse(render(ws,{file:'a.ts',query:q,view:'symbol-context',...extra},opts))
testParser('exact functions include comments, CRLF, Unicode, and missing final newline',t=>{
  const s='const unused = 0;\r\n\r\n/** café 🚀 */\r\nexport function run(){\r\n  return 42;\r\n}',ws=fixture(t,s),p=ask(ws,'run');assert.equal(p.mode,'exact');assert.deepEqual(p.contents,[[3,6,s.split('\r\n').slice(2).join('\r\n')]]);assert.equal(p.sha256,hash(s));assert.equal(p.selectionHash,hash(JSON.stringify(p.contents)))
})
testParser('classes are whole, same-file candidates and imports are explicit, not automatically transmitted',t=>{
  const s="import {api as call} from './api';\nconst config=1;\nclass Worker { run(){ return call(config); } }\ninit();\n",p=ask(fixture(t,s),'Worker');assert.deepEqual(p.contents,[[3,3,'class Worker { run(){ return call(config); } }\n']]);assert.deepEqual(p.candidates.map(r=>r[0]),[['call'],['config']]);assert.deepEqual(p.other,[[4,4,'other']]);assert.ok(p.warning.includes('not a complete'))
})
testParser('destructuring and multi-declaration statements remain intact and merge overlap',t=>{
  const s='const {a,b: alias}=source, c=2; const d=3;\nconst e=4;\n',p=ask(fixture(t,s),['a','alias','c','d']);assert.deepEqual(p.contents,[[1,1,s.split('\n')[0]+'\n']]);assert.equal(p.selected.length,2)
})
testParser('ambiguous overloads, missing names, syntax errors yield a plan only',t=>{
  const ws=fixture(t,'function f(a: string): string;\nfunction f(a: any){return a;}\n');const a=ask(ws,'f');assert.equal(a.mode,'plan');assert.deepEqual(a.ambiguous,['f']);assert.equal(a.selected.length,2);assert.equal(a.contents,undefined);const b=ask(ws,'absent');assert.deepEqual(b.missing,['absent']);fs.writeFileSync(path.join(ws.root,'a.ts'),'function f( {');const c=ask(ws,'f');assert.equal(c.mode,'plan');assert.ok(c.parseErrors)
})
testParser('budget fallback and hard bound never return silently truncated source',t=>{
  const ws=fixture(t,'function f(){\n'+ '// content\n'.repeat(200)+'}\n');const a=ask(ws,'f');const b=ask(ws,'f',{budgetTokens:1000});assert.equal(b.mode,'plan');assert.deepEqual(a.ranges,b.ranges);assert.throws(()=>ask(ws,'f',{budgetTokens:64}),/exceeds budget/)
})
testParser('plan ranges roundtrip with existing range batch and hash revalidation',t=>{
  const ws=fixture(t,'const a=1;\n\nfunction f(){return a;}\n');const p=ask(ws,['a','f'],{view:'symbol-plan'});const query=['a.ts:'+p.ranges.map(r=>r.join(':')).join(',')];const result=restoreRangeBatch(JSON.parse(createRangeBatch(opts).render(ws,{query})));assert.equal(result.files[0][1],p.sha256);assert.deepEqual(result.files[0][2],ask(ws,['a','f'],{prior:p.sha256}).contents);fs.writeFileSync(path.join(ws.root,'a.ts'),'const a=2;\n\nfunction f(){return a;}\n');assert.throws(()=>ask(ws,'f',{prior:p.sha256}),/source changed/)
})
testParser('LF physical mapping handles CR-only and U+2028 without wrong ranges',t=>{
  const s='const a=1;\u2028const b=2;\rconst c=3;\nconst d=4;';const ws=fixture(t,s);assert.deepEqual(ask(ws,'c').contents,[[1,1,s.split('\n')[0]+'\n']]);assert.deepEqual(ask(ws,'d').contents,[[2,2,'const d=4;']])
})
testParser('source restrictions reject traversal, secret paths, binary and aliases',t=>{
  const ws=fixture(t,'const a=1;');for(const f of ['../a.ts','node_modules/a.ts','.env','a.json','missing.ts'])assert.throws(()=>ask(ws,'a',{file:f}));fs.writeFileSync(path.join(ws.root,'bad.ts'),Buffer.from([255,254]));assert.throws(()=>ask(ws,'a',{file:'bad.ts'}),/UTF-8/);try{fs.symlinkSync(path.join(ws.root,'a.ts'),path.join(ws.root,'alias.ts'))}catch(e){if(['EPERM','EACCES','ENOSYS'].includes(e.code))return t.skip('symlinks unavailable');throw e}assert.throws(()=>ask(ws,'a',{file:'alias.ts'}),/symbolic/)
})
testParser('limits and exact identifiers reject invalid input, no parser execution of project source',t=>{
  const ws=fixture(t,"const café=1;\nthrow Error('not executed');\n");assert.equal(ask(ws,'café').mode,'exact');for(const q of ['',[],['café','café'],'caf','*']){if(q==='caf')assert.equal(ask(ws,q).mode,'plan');else assert.throws(()=>ask(ws,q))}fs.writeFileSync(path.join(ws.root,'a.ts'),Array.from({length:513},(_,i)=>`const a${i}=1;`).join('\n'));assert.throws(()=>ask(ws,'a1'),/512/)
})
testParser('CLI renders same plan and source',t=>{
  const ws=fixture(t,'export class A{}\n');const {run}=require('./rtkx.cjs');for(const cmd of ['symbol-plan','symbol-context'])assert.deepEqual(JSON.parse(run([cmd,ws.root,'a.ts','A'])),ask(ws,'A',{view:cmd}))
})
