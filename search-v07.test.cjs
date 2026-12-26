'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const {run}=require('./rtkx.cjs')
const {projectFind}=require('./project-search.cjs')
const {workspace}=require('./workspace.cjs')
const {fileFilter}=require('./search-options.cjs')
const {createSearchCache}=require('./search-cache.cjs')
const {fitSearch,unpackSearch,tokenCount}=require('./context-governor.cjs')

function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-v07-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const write=(name,data)=>{
    const f=path.join(root,name)
    fs.mkdirSync(path.dirname(f),{recursive:true})
    fs.writeFileSync(f,data)
    return f
  }
  const ws=workspace(root)
  return {root,write,ws,find:(options={},limit=20,offset=0,query='match',cache=null)=>
    projectFind(ws,query,limit,offset,cache,options)}
}

test('glob filters distinguish names, paths, case, nesting and Unicode characters',()=>{
  const allowed=(include,rel,exclude)=>fileFilter({include,exclude}).accepts(rel)
  assert.ok(allowed('*.luau','a/b/main.luau'))
  assert.ok(allowed('src/**/*.luau','src/main.luau'))
  assert.ok(allowed('src/**/a/**/?.luau','src/z/x/a/y/🚀.luau'))
  assert.ok(allowed('src/**/a/**/?.luau','src/a/x.luau'))
  assert.ok(allowed('**/*.js','app.js'))
  assert.ok(!allowed('src/*.js','src/nested/app.js'))
  assert.ok(!allowed('*.js','SRC/APP.JS'))
  assert.ok(!allowed('**','lib/.cache/file','lib/**'))
  assert.ok(!allowed('**/*.js','src/lib.test.js','*.test.js'))
  for(const pattern of ['',null,3,[],'.','..','../a','src//*.js','/file','C:/src','a\\b','[x]','a***','x/**b','x'.repeat(257)]){
    assert.throws(()=>fileFilter({include:pattern}),/include/)
    assert.throws(()=>fileFilter({exclude:pattern}),/exclude/)
  }
})

test('file filters act before reading or charging files, and never enable blocked paths',t=>{
  const {write,ws}=fixture(t)
  for(const f of ['src/a.luau','src/f/b.luau','src/lib.test.luau','elsewhere/b.luau',
    'src/NODE_MODULES/dep.luau','src/.GiT/private.luau','src/.env.local','src/BUILD/x.luau'])write(f,'match')
  write('src/large.bin',Buffer.from([0,1]))
  write('.git','gitdir: private')
  assert.throws(()=>ws.resolve('.git'),/Blocked/)
  assert.equal(projectFind(ws,'gitdir:').hits.length,0)
  const visited=[]
  const tracked={root:ws.root,resolve(rel){visited.push(rel);return ws.resolve(rel)}}
  const r=projectFind(tracked,'match',20,0,null,{include:'src/**/*.luau',exclude:'*.test.luau'})
  assert.deepEqual(visited,['src/a.luau','src/f/b.luau'])
  assert.equal(r.files,2)
  assert.equal(r.bytes,10)
  assert.equal(r.complete,true)
  assert.throws(()=>ws.resolve('src/BUILD/x.luau'),/Blocked/)
  assert.doesNotMatch(ws.list(),/private|dep\.luau|\.env|BUILD/)
  assert.equal(projectFind(ws,'match',20,0,null,{include:'src/.env*'}).files,0)
})

test('merged alternatives scan once, retain order and do not duplicate lines or collide in cache',t=>{
  const {write,find}=fixture(t)
  const raw='\ufeffcat dog\r\ncat\r\n\r\ndog\nCAT\ncatcat\n["cat","dog"]\n'
  write('animals',raw)
  const cache=createSearchCache()
  const q=['dog','cat','cat']
  const all=find({},100,0,q,cache)
  assert.deepEqual(all.hits.map(x=>x.line),[1,2,4,6,7])
  assert.equal(all.hits[0].preview,'\ufeffcat dog')
  assert.equal(all.bytes,Buffer.byteLength(raw))
  assert.deepEqual(find({},2,2,q,cache).hits,all.hits.slice(2,4))
  assert.equal(cache.stats().hits,1)
  assert.deepEqual(find({},100,0,'["dog","cat","cat"]',cache).hits,[])
  assert.equal(cache.stats().misses,2)
  for(const query of [[],['cat'],Array(9).fill('cat'),['dog',' '],['cat',4],['cat','a\nb'],'\ud800'])
    assert.throws(()=>find({},10,0,query))
})

test('long previews retain the earliest literal without splitting emoji; empty rows count',t=>{
  const {write,find}=fixture(t)
  const term='X'.repeat(198)+'🚀'
  write('rows','\n'.repeat(100000)+'🚀'+'a'.repeat(39)+term+'z'.repeat(1000)+'later\r\n'+'x'.repeat(239)+'🚀\r\n')
  const {hits}=find({},20,0,['later',term,'xxx'])
  assert.deepEqual(hits.map(x=>x.line),[100001,100002])
  assert.ok(hits[0].preview.includes(term))
  assert.ok(!hits[0].preview.includes('later'))
  for(const h of hits)assert.ok(h.preview.isWellFormed()&&h.preview.length<=242)
})

test('verified pages detect same-length edits beyond the first page, scope and result changes',t=>{
  const {write,find,root}=fixture(t)
  write('a.js','match\nmatch\nmatch\n')
  const last=write('z.js','match A')
  const old=fs.statSync(last)
  const cache=createSearchCache()
  const first=find({stamp:'new',include:'*.js'},1,0,'match',cache)
  assert.match(first.stamp,/^s1-[\w-]{43}$/)
  assert.equal(first.files,2)
  assert.equal(first.nextOffset,1)
  assert.equal(cache.stats().entries,0)
  const opts={stamp:first.stamp,include:'*.js'}
  write('ignored.md','match')
  write('.env','match')
  const second=find(opts,3,first.nextOffset,'match',cache)
  assert.equal(second.stamp,first.stamp)
  assert.equal(second.complete,true)
  assert.deepEqual([...first.hits,...second.hits],find({include:'*.js'}).hits)
  assert.throws(()=>find(opts,1,1,'other'),/restart/)
  assert.throws(()=>find({...opts,exclude:'none'}),/restart/)
  assert.throws(()=>find({stamp:'bad'}),/stamp/)
  assert.throws(()=>fixture(t).find(opts),/restart/)
  write('z.js','match B')
  fs.utimesSync(last,old.atime,old.mtime)
  assert.throws(()=>find(opts,2,1,'match',cache),/restart/)
  write('z.js','match A')
  fs.renameSync(last,path.join(root,'y.js'))
  assert.throws(()=>find(opts),/restart/)
  fs.unlinkSync(path.join(root,'y.js'))
  assert.throws(()=>find(opts),/restart/)
})

test('verified pages retain skip information and reject skipped-to-readable transitions',t=>{
  const {write,find}=fixture(t)
  write('a','match\nmatch')
  write('b',Buffer.from([255]))
  const {stamp,skipped}=find({stamp:'new'},1)
  assert.equal(skipped,1)
  const next=find({stamp},1,1)
  assert.equal(next.skipped,1)
  assert.equal(next.complete,false)
  assert.equal(next.nextOffset,undefined)
  write('b','x')
  assert.throws(()=>find({stamp},1,1),/restart/)
})

test('an exact 32 MiB scan fits, another byte reports an incomplete total',t=>{
  const {write,find}=fixture(t)
  const large=Buffer.alloc(4*1024*1024,97)
  large.write('match')
  for(let i=0;i<8;i++)write(i+'.txt',large)
  const all=find({countOnly:true,stamp:'new'})
  assert.equal(all.bytes,32*1024*1024)
  assert.equal(all.complete,true)
  assert.equal(all.matchedLines,8)
  write('8.txt','x')
  const capped=find({countOnly:true,stamp:'new'})
  assert.equal(capped.bytes,all.bytes)
  assert.equal(capped.complete,false)
  assert.equal(capped.reason,'byte budget')
  assert.notEqual(capped.stamp,all.stamp)
})

test('count mode reports distinct lines and files beyond the hit cap without leaking previews',t=>{
  const {root,write,find}=fixture(t)
  write('private-name.js','alpha alpha beta\r\n'.repeat(113)+'beta')
  write('extra.js','alpha\nbeta\r\nnone')
  write('empty.js','none')
  write('ignored.txt','beta')
  const args=['project-find',root,'alpha','--or','beta','--include','*.js','--count']
  const r=JSON.parse(run([...args,'--stamp','new']))
  assert.equal(r.matchedLines,116)
  assert.equal(r.matchedFiles,2)
  assert.equal(r.files,3)
  assert.equal(r.complete,true)
  assert.doesNotMatch(JSON.stringify(r),/private-name|alpha|hits|preview|offset/i)
  const cache=createSearchCache()
  const details=find({include:'*.js',stamp:r.stamp},100,0,['alpha','beta'],cache)
  assert.equal(details.nextOffset,100)
  const before=cache.stats()
  const counts=find({include:'*.js',stamp:r.stamp,countOnly:true},20,0,['alpha','beta'],cache)
  assert.deepEqual(counts,r)
  assert.deepEqual(cache.stats(),before)
  write('binary.js',Buffer.from([0,255]))
  const partial=JSON.parse(run(args))
  assert.equal(partial.matchedLines,116)
  assert.equal(partial.complete,false)
  assert.equal(partial.skipped,1)
  for(const bad of [['--count'],['10'],['--offset','1'],['5','100']])assert.throws(()=>run([...args,...bad]))
})

test('count mode and previews agree with a separate line-by-line reference',t=>{
  const {write,find}=fixture(t)
  const terms=['🔥','aa','a','你好','X','ó','123','b']
  const lines=Array.from({length:180},(_,i)=>['','none','aab','Xb','🔥🔥','123','好','ó','你好','..'][i%10])
  write('example.txt',lines.join('\r\n'))
  for(let n=2;n<=8;n++){
    const q=terms.slice(0,n)
    const expected=lines.flatMap((s,i)=>q.some(term=>s.includes(term))?[i+1]:[])
    const count=find({countOnly:true},20,0,q)
    assert.equal(count.matchedLines,expected.length)
    assert.equal(count.matchedFiles,1)
    const seen=[]
    let offset=0
    do{
      const page=find({},31,offset,q)
      seen.push(...page.hits.map(h=>h.line))
      offset=page.nextOffset
    }while(offset!==undefined)
    assert.deepEqual(seen,expected)
  }
  assert.equal(find({countOnly:true},20,0,'absent').matchedFiles,0)
})

test('CLI supports unbudgeted continuation, rejects malformed and repeated options',t=>{
  const {root,write}=fixture(t)
  write('x.js','match\nother')
  const cli=(...args)=>JSON.parse(run(['project-find',root,'match',...args]))
  const first=cli('1','--or','other','--stamp','new')
  assert.equal(first.nextOffset,1)
  assert.equal(cli('--or','other','--stamp',first.stamp,'--offset','1').hits[0].line,2)
  for(const args of [['--wat','1'],['--stamp'],['--or'],['--offset','x'],['--include','a','--include','b'],
    ['--include','--exclude','x'],['1','200','5','--offset','3'],['1','100','1','4']])
    assert.throws(()=>cli(...args))
})

for(const compact of [false,true])test('CLI and '+(compact?'compact':'standard')+' MCP agree on stamped, budgeted pages and session totals',async t=>{
  const {root,write,find}=fixture(t)
  write('src/one.js',Array.from({length:26},(_,i)=>i%2?'alpha '+i:'beta '+i).join('\n'))
  write('src/sub/two.js','alpha beta\nbeta\n')
  write('src/one.test.js','alpha')
  write('ext.js','alpha')
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
  const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
  const config=JSON.parse(run(['config','--root',root,'--meter','o200k_base',...compact?['--tools','compact']:[]]))
  const client=new Client({name:'local-search-test',version:'1'})
  t.after(()=>client.close())
  await client.connect(new StdioClientTransport(config.mcpServers.rtkx))
  const call=(op,args)=>client.callTool(compact?{name:'rtkx',arguments:{op,...args}}:{name:op,arguments:args})
  const {tools}=await client.listTools()
  const schema=tools.find(x=>x.name===(compact?'rtkx':'project_find')).inputSchema
  for(const k of ['include','exclude','stamp'])assert.equal(schema.properties[k].type,'string')
  const filters={include:'src/**/*.js',exclude:'*.test.js'}
  const params={query:['alpha','beta'],limit:20,budgetTokens:180,...filters}
  const recovered=[]
  let stamp='new',offset=0,calls=0,replyTokens=0,omitted=0
  do{
    const r=await call('project_find',{...params,offset,stamp})
    const text=r.content[0].text
    assert.ok(!r.isError,text)
    assert.equal(text,run(['project-find',root,'alpha','20','180',String(offset),'--or','beta',
      '--include',filters.include,'--exclude',filters.exclude,'--stamp',stamp]).trimEnd())
    const page=JSON.parse(text)
    const hits=unpackSearch(page)
    assert.ok(hits.length>0&&tokenCount(text)<=180)
    assert.equal(page.offset,offset)
    if(page.nextOffset!==undefined)assert.equal(page.nextOffset,offset+hits.length)
    else assert.equal(page.complete,true)
    recovered.push(...hits)
    offset=page.nextOffset
    stamp=page.stamp
    replyTokens+=tokenCount(text)
    omitted+=page.omittedByBudget
    assert.ok(++calls<=28)
  }while(offset!==undefined)
  assert.ok(calls>1&&omitted>0)
  assert.deepEqual(recovered,find(filters,100,0,params.query).hits)
  const {usage}=JSON.parse((await call('connect',{usage:true})).content[0].text)
  assert.equal(usage.replyTokens,replyTokens)
  const totals=usage.searchBudget
  assert.equal(totals.calls,calls)
  assert.equal(totals.replyTokens,replyTokens)
  assert.equal(totals.omitted,omitted)
  assert.equal(totals.savedFormatTokens,totals.baselineTokens-replyTokens)
  assert.ok(totals.savedFormatTokens>0)
  const counts=await call('project_find',{query:params.query,...filters,countOnly:true,stamp})
  assert.ok(!counts.isError,counts.content[0].text)
  const totalsOnly=JSON.parse(counts.content[0].text)
  assert.equal(totalsOnly.matchedFiles,2)
  assert.equal(totalsOnly.matchedLines,recovered.length)
  assert.equal(totalsOnly.stamp,stamp)
  assert.ok((await call('project_find',{...params,countOnly:true})).isError)
  assert.ok((await call('project_find',{query:'alpha',countOnly:'yes'})).isError)
  assert.ok((await call('capture',{file:'ext.js',exclude:'*.js'})).isError)
  assert.ok((await call('project_find',{query:'alpha',file:'ext.js'})).isError)
  assert.ok((await call('project_find',{query:'alpha',budgetTokens:1})).isError)
  const after=JSON.parse((await call('connect',{usage:true})).content[0].text).usage
  assert.deepEqual(after.searchCache,usage.searchCache)
  assert.deepEqual(after.searchBudget,usage.searchBudget)
  write('src/one.js','alpha changed')
  const stale=await call('project_find',{...params,stamp,offset:1})
  assert.ok(stale.isError)
  assert.match(stale.content[0].text,/restart/)
})

test('tight budgets preserve the exact largest prefix, even when no stamped hit fits',()=>{
  const hits=Array.from({length:24},(_,i)=>({file:'src/large.luau',line:i+1,preview:'😸 [123: not a field] '.repeat(9)+i}))
  const source={hits,files:1,bytes:6000,skipped:0,complete:true,reason:null,offset:0,stamp:'s1-'+'a'.repeat(43)}
  for(const budget of [110,205,400]){
    const fast=fitSearch(source,budget)
    assert.deepEqual(fast,fitSearch(source,budget,text=>tokenCount(text)))
    const page=JSON.parse(fast.text)
    assert.equal(page.stamp,source.stamp)
    if(budget===110){
      assert.equal(page.nextOffset,undefined)
      assert.equal(page.omittedByBudget,hits.length)
    }
  }
})

test('optimized governor agrees byte for byte with exhaustive enumeration, including unusual JSON',()=>{
  const samples=['',':123[4',' [123,"','I’m 🍇','\\"[]','\r\n','漢字','<|endoftext|>','\u0000','७८９','火'.repeat(17)]
  for(let i=0;i<8;i++){
    const hits=Array.from({length:10+i},(_,j)=>({
      file:i%2?'same.js':samples[(i+j*3)%samples.length]+'.js',
      line:9990+j,preview:samples[(i+j)%samples.length]
    }))
    const result={hits,files:2,bytes:1000,skipped:i%2,complete:false,reason:'hit limit',offset:90,nextOffset:90+hits.length}
    for(const budget of [90,130+i,240,500]){
      const exhaustive=fitSearch(result,budget,text=>tokenCount(text))
      const fast=fitSearch(result,budget)
      assert.deepEqual(fast,exhaustive)
      assert.equal(tokenCount(fast.text),fast.tokens)
      assert.ok(fast.tokens<=budget)
      assert.deepEqual(unpackSearch(JSON.parse(fast.text)),hits.slice(0,hits.length-fast.omitted))
    }
  }
})
