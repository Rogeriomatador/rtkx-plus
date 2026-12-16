'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {fitSearch,fitAdaptive,unpackSearch,tokenCount}=require('./context-governor.cjs')
const {plans,spans,expandSpans}=require('./search-spans.cjs')
const hit=(file,line,preview)=>({file,line,preview})
const result=hits=>({hits,files:new Set(hits.map(h=>h.file)).size,bytes:3000,skipped:0,complete:true,reason:null,offset:0})
const repeated=Array.from({length:100},(_,i)=>hit('src/lib/alpha/β.js',i+1,'return value.get("日本語")'))
const spread=Array.from({length:70},(_,i)=>hit('src/scripts/components/inventory/item-'+i+'.luau',i+1,
  i%3?'  config:SetAttribute("Repeat", true)':'  state.Set("OFF")'))
test('exact runs, path prefixes and dictionaries keep multiplicity, gaps and original order',()=>{
  const mixed=[hit('dir/1',1,'5'),hit('dir/1',2,'5'),hit('dir/1',8,'5'),hit('dir/2',1,'5'),hit('dir/1',1,'0')]
  for(const hits of [repeated,spread,mixed,[hit('a/one',4,'x'),hit('b/two',2,'x')]]){
    const opts=plans(hits)
    assert.ok(opts.length)
    for(const plan of opts){
      const encoded=spans(hits,plan)
      assert.deepEqual(expandSpans(JSON.parse(JSON.stringify(encoded))),hits)
    }
  }
  const full=fitAdaptive(result(repeated),160)
  assert.equal(full.format,'spans')
  assert.equal(full.omitted,0)
  assert.ok(fitSearch(result(repeated),160).omitted>0)
  const page=JSON.parse(full.text)
  assert.deepEqual(page.groups[0][1],[[1,repeated[0].preview,100]])
  const across=JSON.parse(fitAdaptive(result(spread)).text)
  assert.equal(across.dir,'src/scripts/components/inventory/')
  assert.equal(across.texts.length,2)
  assert.deepEqual(unpackSearch(across),spread)
})
test('adaptive search never spends more than the previous best for the same hits',()=>{
  for(const hits of [[],repeated,spread,[hit('a',1,'a')],spread.slice(0,2),spread.map((h,i)=>({...h,preview:String(i)}))]){
    const input=result(hits)
    const before=fitSearch(input,32768)
    const after=fitAdaptive(input,32768)
    assert.ok(after.tokens<=before.tokens)
    assert.equal(after.savedFormatTokens,after.baselineTokens-after.tokens)
    assert.equal(after.omitted,0)
    assert.deepEqual(unpackSearch(JSON.parse(after.text)),hits)
    const unbounded=fitAdaptive(input)
    assert.ok(unbounded.tokens<=tokenCount(JSON.stringify(input)))
    assert.equal(JSON.parse(unbounded.text).omittedByBudget,undefined)
  }
})
test('numeric bounds agree with exhaustively enumerating all adaptive prefixes',()=>{
  let state=97
  const next=m=>(state=Math.imul(state,1664525)+1013904223>>>0)%m
  const texts=['a','30',':123[8','👑\n🚀','[33,","','ação '.repeat(7),'x/abc','中文']
  for(let i=0;i<40;i++){
    const n=9+next(13)
    const hits=Array.from({length:n},(_,j)=>hit('src/long.module/'+Math.floor(j/(i%5+1)),j+888,
      i%2?texts[Math.floor(j/2)%3]:texts[next(texts.length)]))
    const data={...result(hits),offset:97,complete:false,reason:'hit limit',nextOffset:97+hits.length}
    const budget=105+next(225)
    const actual=fitAdaptive(data,budget)
    const expected=fitAdaptive(data,budget,s=>tokenCount(s))
    assert.deepEqual(actual,expected)
    assert.ok(actual.tokens<=budget)
    const page=JSON.parse(actual.text)
    assert.deepEqual(unpackSearch(page),hits.slice(0,n-actual.omitted))
    if(actual.omitted<n)assert.equal(page.nextOffset,data.offset+n-actual.omitted)
  }
})
test('limited replies do not leak dictionary entries from omitted previews',()=>{
  const hits=[...repeated.slice(0,12),...spread.map(h=>({...h,preview:'never-return-this-'+h.preview.repeat(5)}))]
  const input=result(hits)
  const small=fitAdaptive(input,100)
  assert.doesNotMatch(small.text,/never-return-this/)
  assert.ok(small.omitted>0)
  for(const invalid of [[[0,'x']],[[1,100]],[[1,'x',110]],[[10,'x',9]],[[1,'x',1.1]],[[1,{}]]])
    assert.throws(()=>unpackSearch({format:'spans',groups:[['f',invalid]]}))
})
test('adaptive view is opt-in and consistent over CLI, standard and compact MCP with verified continuation',async t=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
  const {run}=require('./rtkx.cjs')
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
  const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-spans-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const file=path.join(root,'file.js'),preview='return compare(this.A, this.B)'
  fs.writeFileSync(file,(preview+'\n').repeat(123))
  const args=['project-find',root,'compare']
  const old=JSON.parse(run([...args,'100']))
  assert.ok(Array.isArray(old.hits)&&!old.format)
  assert.throws(()=>run([...args,'--count','--auto']))
  const cli=run([...args,'100','200','--auto','--stamp','new']).trimEnd()
  assert.equal(JSON.parse(cli).format,'spans')
  for(const compact of [false,true]){
    const cfg=JSON.parse(run(['config','--root',root,...compact?['--tools','compact']:[]]))
    const client=new Client({name:'spans-test',version:'1'})
    try{
      await client.connect(new StdioClientTransport(cfg.mcpServers.rtkx))
      const call=async(op,options)=>{
        const r=await client.callTool(compact?{name:'rtkx',arguments:{op,...options}}:{name:op,arguments:options})
        assert.ok(!r.isError,r.content[0].text)
        return r.content[0].text
      }
      const search={query:'compare',limit:100,view:'auto',budgetTokens:200}
      const first=await call('project_find',{...search,stamp:'new'})
      assert.equal(first,cli)
      const page=JSON.parse(first)
      const rest=JSON.parse(await call('project_find',{...search,offset:page.nextOffset,stamp:page.stamp}))
      assert.equal(rest.complete,true)
      assert.deepEqual([...unpackSearch(page),...unpackSearch(rest)],Array.from({length:123},(_,i)=>hit('file.js',i+1,preview)))
      const {usage}=JSON.parse(await call('connect',{usage:true}))
      assert.equal(usage.searchAdaptive.calls,2)
      assert.equal(usage.searchBudget.spans,2)
      assert.equal(usage.searchAdaptive.savedFormatTokens,usage.searchBudget.savedFormatTokens)
    }finally{await client.close()}
  }
})
