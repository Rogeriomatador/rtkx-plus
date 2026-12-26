'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {Context,parseRanges}=require('./context.cjs')
const {run}=require('./rtkx.cjs')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const source='\uFEFFabc\r\n⛄\r\n\nfour\r\nskip\n六\n7'
const query='7,3,1:2,6:7,2:4,1'
const ranges=[[1,4,'\uFEFFabc\r\n⛄\r\n\nfour\r\n'],[6,7,'六\n7']]
test('exact ranges sort, merge adjacent or overlapping windows and preserve endings',()=>{
  const ctx=new Context(),{id}=ctx.put(source,'fixture')
  assert.deepEqual(JSON.parse(ctx.ranges(id,query)),{id,ranges})
  assert.equal(ctx.ranges(id,query),ctx.ranges(id,'1:4,6:7'))
  assert.equal(ctx.ranges(id,'1:7'),JSON.stringify({id,ranges:[[1,7,source]]}))
  ctx.drop(id)
  assert.throws(()=>ctx.ranges(id,'1'),/expired/)
})
test('bounded syntax fails as a unit, never returns a partial window',()=>{
  const ctx=new Context(),{id}=ctx.put('a\n'+'雪'.repeat(22000),'large')
  for(const bad of [undefined,[],['1'],0,1,'',':',' 1','01','1:0','1.5','0','1:','1:-3','3:2','1:2,','1,,3','1::3','1\n','1e3','100001',Array(33).fill('1').join(',')])
    assert.throws(()=>parseRanges(bad),/inclusive/)
  assert.deepEqual(parseRanges(Array(32).fill('100000').join(',')),[[100000,100000]])
  assert.throws(()=>ctx.ranges(id,'1,3'),/rows: 2/)
  assert.throws(()=>ctx.ranges(id,'1:2'),/exceed 64 KiB/)
  assert.equal(ctx.show(id,2).length,22000)
})
test('ranges distinguish normalized scene rows from original JSON and carry upstream omissions',()=>{
  const ctx=new Context()
  const {id}=ctx.put('RTKX_BLENDER_REPORT {"objects_shown":[ { "name":"椅子" } ],"objects_omitted":3}','scene')
  const out=JSON.parse(ctx.ranges(id,'1'))
  assert.deepEqual(out.ranges,[[1,1,'{"name":"椅子"}']])
  assert.equal(out.type,'blender')
  assert.match(out.warning,/Normalized.*omitted=3/)
  assert.match(ctx.get(id).raw,/ "name"/)
})
test('seeded unions preserve exactly the selected rows',()=>{
  const ctx=new Context()
  const input=Array.from({length:400},(_,i)=>i+' foo\r\n')
  const {id}=ctx.put(input.join(''),'rows')
  let state=321
  const next=n=>(state=Math.imul(1664525,state)+1013904223>>>0)%n
  for(let sample=0;sample<250;sample++){
    const windows=Array.from({length:next(32)+1},()=>{const a=next(380)+1;return [a,a+next(21)]})
    const expected=input.filter((_,i)=>windows.some(([a,b])=>i+1>=a&&i+1<=b)).join('')
    const out=JSON.parse(ctx.ranges(id,windows.map(x=>x.join(':')).join(',')))
    assert.equal(out.ranges.map(r=>r[2]).join(''),expected)
    for(const [a,b,text] of out.ranges)assert.equal(text,ctx.show(id,a,b))
  }
})
test('single-call capture, cached search and recall agree with CLI and reject stale assumptions',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-range-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const file='notes.txt',target=path.join(root,file)
  for(const compact of [true,false]){
    fs.writeFileSync(target,source)
    const args=['config','--root',root,...compact?['--tools','compact']:[]]
    const client=new Client({name:'ranges-test',version:'1'})
    try{
      await client.connect(new StdioClientTransport(JSON.parse(run(args)).mcpServers.rtkx))
      const call=async(op,params,err)=>{
        const r=await client.callTool(compact?{name:'rtkx',arguments:{op,...params}}:{name:op,arguments:params})
        const text=r.content[0].text
        assert.equal(!!r.isError,!!err,text)
        if(err)assert.match(text,err)
        return text
      }
      const direct=await call('capture',{file,view:'ranges',query})
      const {id}=JSON.parse(direct)
      assert.deepEqual(JSON.parse(direct),{id,ranges})
      assert.equal(run(['show',target,'1:4,6:7']),ranges.map(x=>x[2]).join(''))
      fs.writeFileSync(target,source+' changed')
      assert.equal(await call('search',{id,view:'ranges',query}),direct)
      assert.equal(await call('recall',{id,format:'ranges',query}),direct)
      assert.equal(await call('recall',{id,format:'raw'}),source)
      const fresh=JSON.parse(await call('capture',{file,view:'ranges',query}))
      assert.notEqual(fresh.id,id)
      assert.match(fresh.ranges[1][2],/changed$/)
      await call('capture',{view:'ranges',query},/file/)
      await call('capture',{file:'missing.txt',view:'ranges',query:'1:0'},/inclusive/)
      await call('search',{id,view:'ranges',query,limit:1},/query only/)
      await call('recall',{id,format:'ranges',query,start:1},/query only/)
      await call('recall',{id,query},/format ranges/)
      await call('recall',{id,format:'ranges',query:'8'},/rows: 7/)
    }finally{await client.close()}
  }
})
