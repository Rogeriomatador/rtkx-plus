'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {plan}=require('./evidence-budget.cjs')
const enc=require('js-tiktoken').getEncoding('o200k_base'),count=s=>enc.encode(s,[],[]).length
const decode=w=>{const p=JSON.parse(w);return p.rows.map(([id,t])=>[id,typeof t==='number'?p.texts[t]:t])}
const text='日本語 🚀 revisão <|endoftext|>\r\n'.repeat(24)
const rows=[{id:'a',text},{id:'b',text:'0'},{id:'c',text}]
test('references pay for guide and preserve exact values and identities',()=>{
 const plain=plan(rows,{budget:50000}),best=plan(rows,{budget:50000,allowReferences:true})
 assert.ok(best.tokens<plain.tokens)
 assert.deepEqual(decode(best.wire),decode(plain.wire))
 assert.equal(best.tokens,count(best.wire))
 assert.equal(JSON.parse(plain.wire).texts,undefined)
})
test('history and reserve count at the exact boundary, mandatory content never truncated',()=>{
 const opts={budget:50000,history:['tools','error','retry','memory'],reserve:50}
 const p=plan(rows,opts)
 assert.equal(p.total,count(p.wire)+opts.history.map(count).reduce((a,b)=>a+b)+50)
 assert.deepEqual(plan(rows,{...opts,budget:p.total}),p)
 assert.throws(()=>plan(rows,{...opts,budget:p.total-1}),/Required/)
})
test('priority governs admission while source ordering and deferred IDs survive',()=>{
 const r=[{id:'low',text,required:false},{id:'x',text:'required'},{id:'high',text,required:false,priority:2}]
 const p=plan(r,{budget:count(JSON.stringify({rows:[['x','required'],['high',text]],deferred:['low']}))})
 assert.deepEqual(decode(p.wire),[['x','required'],['high',text]])
 assert.deepEqual(JSON.parse(p.wire).deferred,['low'])
})
test('invalid batches fail closed',()=>{
 for(const r of [[rows[0],rows[0]],[{id:'x',text:1}],[{id:'x',text:'x'.repeat(131073)}],Array(33).fill(rows[0])])
  assert.throws(()=>plan(r,{budget:123}))
 assert.throws(()=>plan([],{budget:Infinity}))
})
test('independent seeded round trips and tokenizer parity',()=>{
 let seed=36973
 const rnd=()=>seed=(Math.imul(seed,1664525)+1013904223)>>>0
 for(let i=0;i<80;i++){
  const r=Array.from({length:rnd()%15},(_,id)=>({id:String(id),text:['','0','__proto__','á\n','🧪','"\\','é','abc'.repeat(80)][rnd()%8]}))
  const p=plan(r,{budget:50000,allowReferences:true})
  assert.equal(p.tokens,count(p.wire))
  assert.ok(p.tokens<=plan(r,{budget:50000}).tokens)
  assert.deepEqual(decode(p.wire),r.map(x=>[x.id,x.text]))
 }
})

test('adaptive admission keeps more combined priority than greedy under the same exact budget',()=>{
 const r=[{id:'must',text:'required'},{id:'large',text:' alpha'.repeat(48),required:false,priority:8},
 {id:'small1',text:' beta'.repeat(18),required:false,priority:5},{id:'small2',text:' gamma'.repeat(18),required:false,priority:5}]
 const wire=(ids)=>JSON.stringify({rows:r.filter(x=>ids.includes(x.id)).map(x=>[x.id,x.text]),deferred:r.filter(x=>!ids.includes(x.id)).map(x=>x.id)})
 const budget=Math.max(count(wire(['must','large'])),count(wire(['must','small1','small2'])))
 const greedy=plan(r,{budget}),adaptive=plan(r,{budget,strategy:'adaptive'})
 assert.deepEqual(decode(greedy.wire).map(x=>x[0]),['must','large'])
 assert.deepEqual(decode(adaptive.wire),r.filter(x=>x.id!=='large').map(x=>[x.id,x.text]))
 assert.equal(adaptive.tokens,count(adaptive.wire));assert.ok(adaptive.total<=budget)
 assert.equal(plan(r,{budget,strategy:'adaptive'}).wire,adaptive.wire)
 assert.throws(()=>plan(r,{budget,strategy:'unknown'}),/Invalid budget strategy/)
})
test('adaptive search uses bounded greedy fallback for larger batches',()=>{
 const r=[{id:'must',text:'required'},...Array.from({length:9},(_,i)=>({id:String(i),text:' text'.repeat(24),required:false,priority:i}))]
 const opts={budget:100,allowReferences:false}
 assert.deepEqual(plan(r,{...opts,strategy:'adaptive'}),plan(r,opts))
 assert.throws(()=>plan(r,{budget:1,strategy:'adaptive'}),/Required/)
})
