'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {encode,encodeAdaptive,expand}=require('./response-codec.cjs')
const {vector,expandVector}=require('./vectors.cjs')
const {tokenCount}=require('./context-governor.cjs')
const wrap=text=>JSON.stringify({content:[{type:'text',text}]})
const cycle='Error 712: ação não concluída 😃\r\n  at index.js:921\r\n'
const table=Array.from({length:160},(_,i)=>({
  ['__proto__']:null,id:100-i*2,mode:['go','hold','ok'][i%3],latency:i*11,labels:[i%4],name:'item '+i+' / avaliação'
}))
test('v1 and adaptive codec decline noncanonical outer whitespace, key order and errors exactly',()=>{
  const text=cycle.repeat(100)
  const raw=wrap(text)
  for(const input of [raw+'\n',' '+raw,JSON.stringify({content:[{text,type:'text'}]}),
    JSON.stringify({...JSON.parse(raw),isError:true}),JSON.stringify({...JSON.parse(raw),structuredContent:{status:0}}),
    raw.replace('"type":','"type":"ignored","type":'),'{bad json','not a response']){
    assert.equal(encode(input),input)
    assert.equal(encodeAdaptive(input),input)
  }
})
test('adaptive codec uses exact alternating lines, shared affixes and columns only on measured gains',()=>{
  for(const text of [cycle.repeat(160),JSON.stringify(table),
    Array.from({length:150},(_,i)=>'ação 😃 teste '+i+' feita!\n').join('')]){
    const raw=wrap(text)
    const packed=encodeAdaptive(raw)
    assert.equal(JSON.parse(packed).format,'rtkx-result-v2')
    assert.ok(tokenCount(packed)<tokenCount(encode(raw)))
    assert.equal(expand(packed),raw)
  }
  assert.equal(encodeAdaptive(wrap('ok')),wrap('ok'))
  assert.equal(encodeAdaptive(wrap(cycle.repeat(30)),()=>8),wrap(cycle.repeat(30)))
})
test('vectors round trip cycles with partial tails, missing-like values, progressions and irregular Unicode',()=>{
  const variants=[Array.from({length:140},(_,i)=>i*17),Array.from({length:111},(_,i)=>['go','停','🔥'][i%3]),
    Array.from({length:80},(_,i)=>i%7?null:{missing:true}),['😀','😁','😀','😁','😀'],
    ['ababa','abababa','ababa'],['',null,false,true,0],['same','same','same'],
    Array.from({length:99},(_,i)=>'abc / '+(i%11===3?'🚀':i%7)+' long suffix'),
    [Number.MIN_SAFE_INTEGER,0,Number.MAX_SAFE_INTEGER],Array(6).fill({constructor:null})]
  for(const values of variants){
    const c=vector(values,tokenCount)
    assert.deepEqual(expandVector(JSON.parse(JSON.stringify(c)),values.length),values)
    assert.ok(tokenCount(JSON.stringify(c))<=tokenCount(JSON.stringify({values})))
  }
})
test('padded IDs and digit slots preserve width, step, suffix and exact line endings',()=>{
  for(const [start,step,width] of [[997,1,3],[998,-2,4],[100,100,6],[0,1,1]]){
    const values=Array.from({length:140},(_,i)=>'task-02/🚚 #'+String(start+i*step).padStart(width,'0')+' OK\r\n')
    const c=vector(values,tokenCount)
    assert.equal(c.first,String(start).padStart(width,'0'))
    assert.equal(c.step,step)
    assert.deepEqual(expandVector(c,values.length),values)
    const raw=wrap(values.join(''))
    assert.equal(expand(encodeAdaptive(raw)),raw)
  }
  for(const c of [
    {prefix:'x',first:'-1',step:1,suffix:''},
    {prefix:'',first:'01',step:-3,suffix:''},
    {prefix:'',first:'09',step:Number.MAX_SAFE_INTEGER,suffix:''}
  ])assert.throws(()=>expandVector(c,4))
})
test('sparse cycle exceptions retain the first and last errors and all unusual values',()=>{
  const source=Array.from({length:246},(_,i)=>['build ok\n','process ok\n','done\n'][i%3])
  const positions=[0,31,120,201,245]
  for(const i of positions)source[i]='Error '+i+' at file.js:2\r\n'
  const raw=wrap(source.join('')),packed=encodeAdaptive(raw)
  const {column}=JSON.parse(packed)
  assert.deepEqual(column.except,positions.map(i=>[i,source[i]]))
  assert.equal(expand(packed),raw)
  assert.ok(tokenCount(packed)<tokenCount(encode(raw)))
  for(const except of [[],[[1]],[[1.2,true]],[[0,'x'],[0,'y']],[[2,0],[1,0]],[[-1,'x']],[[5,null]]])
    assert.throws(()=>expandVector({cycle:['x'],except},5))
  assert.deepEqual(expandVector({cycle:[true],except:[[1,null],[2,false],[3,0]]},5),[true,null,false,0,true])
  assert.throws(()=>expandVector({cycle:['x'],except:[[1,'z'.repeat(120)]]},5,30),/large/)
})
test('malformed and oversized adaptive results fail closed',()=>{
  const fmt='rtkx-result-v2'
  for(const column of [{cycle:[]},{codes:[0,4],dict:['x']},{dict:['x'],codes:[0,0.1]},
    {start:1,step:Number.MAX_SAFE_INTEGER},{constant:1},{constant:'x',extra:true},
    {values:['x']},{prefix:'x',suffix:'y',parts:['z',false]}]){
    assert.throws(()=>expand(JSON.stringify({format:fmt,encoding:'lines',n:2,column})),/Invalid/)
  }
  const big='x'.repeat(64000)
  for(const packet of [
    {encoding:'lines',n:3,column:{constant:big}},
    {encoding:'lines',n:3,column:{prefix:big,parts:['','',''],suffix:''}},
    {encoding:'columns',n:4,keys:[big],columns:[{constant:'x'}]},
    {encoding:'columns',n:3,keys:['a'],columns:[{constant:big}]},
    {encoding:'columns',n:25,keys:['x','x'],columns:[{constant:1},{constant:1}]},
    {encoding:'lines',n:4097,column:{constant:'x'}}])
    assert.throws(()=>expand(JSON.stringify({format:fmt,...packet})))
})
test('seeded mixed text never grows in tokens and always expands to the exact envelope',()=>{
  let seed=713
  const random=n=>((seed=Math.imul(seed,1664525)+1013904223>>>0)%n)
  const alphabet=['a','[90','α',' ','🚀','\0','\n','\r','\t','"','\\','あ','<|endoftext|>']
  for(let i=0;i<80;i++){
    const base=Array.from({length:1+random(120)},()=>alphabet[random(alphabet.length)]).join('')
    const raw=wrap((base+'\n').repeat(1+random(7))+base)
    const result=encodeAdaptive(raw)
    assert.equal(expand(result),raw)
    assert.ok(tokenCount(result)<=tokenCount(encode(raw)))
  }
})
test('CLI --exact and MCP packed preserve source bytes and recover the original',async t=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-adaptive-'))
  const {run}=require('./rtkx.cjs')
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
  const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
  const client=new Client({name:'codec-verification',version:'1'})
  t.after(async()=>{await client.close();fs.rmSync(root,{recursive:true,force:true})})
  const raw=wrap(JSON.stringify(table))
  const a=path.join(root,'result.json'),b=path.join(root,'output.json')
  fs.writeFileSync(a,raw)
  const packed=run(['result-compact',a,'--auto'])
  fs.writeFileSync(b,packed)
  assert.equal(run(['result-expand',b,'--exact']),raw)
  fs.writeFileSync(a,raw+'\r\n')
  assert.equal(run(['result-compact',a,'--auto']),raw+'\r\n')
  fs.writeFileSync(a,raw)
  await client.connect(new StdioClientTransport(JSON.parse(run(['config','--root',root,'--tools','compact'])).mcpServers.rtkx))
  const call=async args=>client.callTool({name:'rtkx',arguments:args})
  const r=await call({op:'capture',view:'packed',file:'result.json'})
  assert.ok(!r.isError,r.content[0].text)
  const page=JSON.parse(r.content[0].text)
  assert.equal(JSON.stringify(page.result),packed)
  assert.equal((await call({op:'recall',id:page.id,format:'raw'})).content[0].text,raw)
  assert.ok((await call({op:'search',id:page.id,view:'packed',limit:1})).isError)
})
