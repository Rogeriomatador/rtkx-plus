'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {Context}=require('./context.cjs'),reuse=require('./codex-reuse.cjs')
const {classify}=require('./codex-audit.cjs'),{makeReplay}=require('./codex-waste.cjs')
const {tokenCount}=require('./token-counter.cjs')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const raw=Array.from({length:100},(_,i)=>'line '+i+' alpha bravo charlie delta echo foxtrot golf hotel india juliet \u03bb\r\n').join('')
function fixture(){
 const c=new Context(),d=c.put(raw,'test.js')
 return {c,d,send:(a,b)=>reuse.delivered(reuse.stage({},d,a,b))}
}
function rebuild(p,prior,lo){
 if(!p.reused)return p.text
 const [a,b]=p.reused
 const parts=[...p.ranges,[a,b,prior.slice(a-lo,b-lo+1).join('')]].sort((x,y)=>x[0]-y[0])
 let at=p.start
 for(const [first,last] of parts){assert.equal(at,first);at=last+1}
 assert.equal(at,p.end+1)
 return parts.map(x=>x[2]).join('')
}
test('only delivered receipts work; no cross-snapshot, stale or evicted reuse',()=>{
 const {c,d,send}=fixture(),opts={start:1,end:60,prior:'5-45'}
 const pending=reuse.stage({},d,5,45)
 assert.throws(()=>reuse.extend(c,d,opts),/Unknown/)
 reuse.delivered(pending)
 assert.throws(()=>reuse.extend(c,c.put(raw+'changed','test.js'),opts),/Unknown/)
 assert.throws(()=>reuse.extend(c,d,{...opts,start:50}),/overlap/)
 for(let i=1;i<=32;i++)send(i,i+1)
 assert.throws(()=>reuse.extend(c,d,opts),/expired/)
})
test('all overlap directions, exact CRLF and continuation under budget',()=>{
 const {c,d,send}=fixture();send(15,65)
 for(const [start,end] of [[10,70],[15,65],[25,35],[15,100],[1,40],[1,100]]){
  const s=reuse.extend(c,d,{start,end,prior:'15-65',budgetTokens:220}),p=JSON.parse(s)
  assert(tokenCount(s)<=220)
  assert.equal(rebuild(p,d.rows.slice(14,65),15),c.show(d.id,start,p.end))
  assert.equal(p.nextStart,p.complete?undefined:p.end+1)
  assert.equal(p.requestedEnd,end)
 }
})
test('small overlap prefers regular page; huge previously sent row need not fit twice',()=>{
 const c=new Context(),d=c.put('a\nb\n'+' huge'.repeat(900)+'\nz','x.js')
 reuse.delivered(reuse.stage({},d,1,3))
 const page=(start,end)=>JSON.parse(reuse.extend(c,d,{start,end,prior:'1-3',budgetTokens:130}))
 assert.equal(page(1,2).text,'a\nb\n')
 assert.deepEqual(page(3,4).ranges,[[4,4,'z']])
})
test('RTKX operation attribution handles JSON and static calls and omits arbitrary op labels',()=>{
 const n='mcp__rtkx__rtkx'
 assert.equal(classify(n,'{"op":"project_find","query":"save"}').category,'pesquisa')
 assert.equal(classify('mcp__rtkx__search','{}').category,'pesquisa')
 assert.equal(classify(n,'{"op":"forget"}').category,'alteracao')
 assert.equal(classify('exec','await tools.'+n+'({op:"recall"})').operation,'recall')
 assert.equal(classify(n,'{"op":"capture","view":"auto"}').operation,'capture.auto')
 assert.equal(classify(n,'{"op":"PRIVATE"}').operation,'unknown')
 assert.equal(classify('exec','tools.'+n+'({op:"search",...x})').operation,'unknown')
})
test('shared three-line text counted once, never stored in report or added to exact repeats',()=>{
 const m=makeReplay({count:tokenCount})
 function submit(id,arg,output){
  m.push({type:'response_item',payload:{type:'function_call',call_id:id,name:'mcp__rtkx__rtkx',arguments:JSON.stringify({op:'recall',id:arg})}})
  m.push({type:'response_item',payload:{type:'function_call_output',call_id:id,output}})
 }
 const shared=raw.slice(0,raw.indexOf('line 5 '))
 submit('a',1,shared);submit('b',2,shared+'new');submit('c',2,shared+'new')
 const g=m.result().lastTurn.groups[0]
 assert.equal(g.overlapBytes,Buffer.byteLength(shared))
 assert.equal(g.repeatCount,1);assert.equal(g.repeatTextTokens,tokenCount(shared+'new'))
 assert(!JSON.stringify(g).includes('alpha'))
})
for(const compact of [false,true])test('MCP recall prior exact reassembly, strict modes and net savings, compact='+compact,async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-prior-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 fs.writeFileSync(path.join(root,'src.js'),raw)
 const client=new Client({name:'reuse-test',version:'1'})
 t.after(()=>client.close())
 await client.connect(new StdioClientTransport({command:process.execPath,args:[path.join(__dirname,'rtkx.cjs'),'mcp','--root',root,...compact?['--tools','compact']:[]]}))
 const ask=(op,a)=>compact?{name:'rtkx',arguments:{op,...a}}:{name:op,arguments:a}
 const call=async(op,a,error=false)=>{
  const r=await client.callTool(ask(op,a))
  assert.equal(!!r.isError,error,r.isError?r.content[0].text:'expected failure')
  return r.content[0].text
 }
 const id=(await call('capture',{file:'src.js',query:'line',take:1})).split(' ')[0]
 const a={id,start:8,end:70,format:'page',budgetTokens:2000},b={...a,prior:'12-65'}
 await call('recall',b,true)
 const first=await call('recall',{id,start:12,end:65,format:'rows'})
 const plain=await call('recall',a),small=await call('recall',b)
 const cost=(a,s)=>tokenCount(JSON.stringify(ask('recall',a)))+tokenCount(s)
 assert(cost(b,small)<cost(a,plain))
 assert.equal(rebuild(JSON.parse(small),first.match(/[^\n]*\n/g),12),JSON.parse(plain).text)
 await call('recall',{...b,format:'rows'},true)
 await call('recall',{...b,format:'raw'},true)
 assert.equal(await call('recall',{id,format:'raw'}),raw)
 console.log('overlap request+response',cost(a,plain),cost(b,small))
})
test('comparison rejects unfinished, mixed, empty and contradictory samples',()=>{
 const {compare}=require('./codex-compare.cjs')
 const a={model:'model',effort:'high',usage:{input:900,cached:500,uncached:400,output:70},rounds:2,closed:true,completeAccounting:true}
 assert(compare(a,a).comparable)
 for(const change of [{closed:false},{rounds:0},{mixedSettings:true},{effort:undefined},{usage:{...a.usage,cached:0}}]){
  assert.equal(compare(a,{...a,...change}).differences,null)
 }
})
test('meter detects mixed effort, mismatched completion and invalid cached deltas',()=>{
 const m=require('./codex-cost.cjs').makeMeter()
 function count(n,c){m.push({type:'event_msg',payload:{type:'token_count',info:{total_token_usage:{input_tokens:n,cached_input_tokens:c,output_tokens:2}}}})}
 count(1000,10)
 m.push({type:'event_msg',payload:{type:'task_started',turn_id:'turn'}})
 for(const effort of ['medium','high'])m.push({type:'turn_context',payload:{turn_id:'turn',model:'m',effort}})
 count(1020,100)
 m.push({type:'event_msg',payload:{type:'task_complete',turn_id:'other'}})
 const t=m.result().lastTurn
 assert.equal(t.closed,false);assert(t.mixedSettings);assert(!t.completeAccounting);assert.equal(t.usage.uncached,0)
})

test('auto combines disjoint receipts and pages exactly, never counting withheld rows',()=>{
 const {c,d,send}=fixture()
 const get=(start,end,budgetTokens=300)=>reuse.extend(c,d,{start,end,budgetTokens,prior:'auto'})
 const withheld=reuse.stage({},d,1,100)
 assert.ok(JSON.parse(get(1,100)).text)
 send(1,14);send(15,22);send(50,75);send(65,85)
 let at=1,out=''
 while(at<=100){
  const s=get(at,100),p=JSON.parse(s)
  assert(tokenCount(s)<=300)
  assert.equal(p.start,at);assert(p.end>=at)
  if(p.known){
   const parts=[...p.ranges,...p.known.map(([a,b])=>{
    assert(b<=22||a>=50&&b<=85)
    return [a,b,c.show(d.id,a,b)]
   })].sort((x,y)=>x[0]-y[0])
   for(const [a,b,t] of parts){assert.equal(a,at);out+=t;at=b+1}
  }else{out+=p.text;at=p.end+1}
  assert.equal(p.nextStart,p.complete?undefined:at)
 }
 assert.equal(out,raw)
 assert.throws(()=>get(0,10),/Invalid/)
 const newer=c.put('changed '+raw,'test.js')
 assert.ok(JSON.parse(reuse.extend(c,newer,{start:1,end:10,prior:'auto'})).text.startsWith('changed'))
})
for(const mode of ['lean','compact','full'])test('MCP auto recall '+mode,async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-multi-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const data=Array.from({length:100},(_,i)=>'const item'+i+' = '+JSON.stringify('alpha bravo gamma delta '.repeat(7))+'\r\n').join('')
 fs.writeFileSync(path.join(root,'src.js'),data)
 const client=new Client({name:'auto-test',version:'1'})
 t.after(()=>client.close())
 await client.connect(new StdioClientTransport({command:process.execPath,args:[path.join(__dirname,'rtkx.cjs'),'mcp','--root',root,...mode==='full'?[]:['--tools',mode]]}))
 const ask=(op,a)=>mode==='full'?{name:op,arguments:a}:{name:'rtkx',arguments:mode==='lean'?{op,args:a}:{op,...a}}
 async function call(op,a){
  const res=await client.callTool(ask(op,a))
  assert(!res.isError,res.content[0].text.slice(0,180))
  return res.content[0].text
 }
 const id=(await call('capture',{file:'src.js',query:'item0',take:1})).split(' ')[0]
 const first=await call('recall',{id,start:1,end:50,format:'rows'})
 const last=await call('recall',{id,start:52,end:100,format:'rows'})
 const a={id,start:1,end:100,format:'page',budgetTokens:6000},b={...a,prior:'auto'}
 const small=await call('recall',b),p=JSON.parse(small)
 assert.deepEqual(p.known,[[1,50],[52,100]])
 assert.equal(first+p.ranges[0][2]+last,data)
 const plain=await call('recall',a)
 assert.equal(JSON.parse(plain).text,data)
 const cost=(args,s)=>tokenCount(JSON.stringify(ask('recall',args)))+tokenCount(s)
 console.log(mode,'revisit request + reply',cost(a,plain),cost(b,small))
 assert(cost(b,small)<cost(a,plain))
 assert.equal(await call('recall',{id,format:'raw'}),data)
})

test('auto paginates long gaps, accepts no invented receipt and expires older receipts',()=>{
 const c=new Context(),d=c.put('x\n'.repeat(500),'x.js')
 const get=(start,end)=>JSON.parse(reuse.extend(c,d,{start,end,prior:'auto',budgetTokens:900}))
 reuse.delivered(reuse.stage({},d,300,480))
 assert.equal(get(1,480).nextStart,129)
 assert.deepEqual(get(200,490).known,[[300,480]])
 for(let i=1;i<=32;i++)reuse.delivered(reuse.stage({},d,i,i))
 assert.equal(get(300,335).text,'x\n'.repeat(36))
})
