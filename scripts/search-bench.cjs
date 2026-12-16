'use strict'
// Local only. Synthetic text and paths. The timer excludes checks and setup.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {performance}=require('node:perf_hooks')
const {fitSearch,tokenCount,unpackSearch}=require('../context-governor.cjs')
const {workspace}=require('../workspace.cjs')
const {projectFind,searchPage}=require('../project-search.cjs')
const {createSearchCache}=require('../search-cache.cjs')

const rounds=7
function compare(tasks,verify){
  const names=Object.keys(tasks)
  const samples=Object.fromEntries(names.map(name=>[name,[]]))
  for(let i=0;i<=rounds;i++){
    const out={}
    for(const name of i%2?names:names.slice().reverse()){
      const start=performance.now()
      out[name]=tasks[name]()
      const ms=performance.now()-start
      if(i)samples[name].push(ms)
    }
    verify(out)
  }
  const medians={}
  for(const name of names)medians[name]=Number(samples[name].sort((a,b)=>a-b)[Math.floor(rounds/2)].toFixed(3))
  return medians
}
function governor(name,hits,budget){
  const source={hits,files:new Set(hits.map(x=>x.file)).size,bytes:Buffer.byteLength(hits.map(x=>x.preview).join('\n')),
    skipped:0,complete:true,reason:null,offset:0}
  if(budget==='near')budget=fitSearch(source,32768).tokens-1
  let page
  const ms=compare({
    // Passing a custom counter exercises the exhaustive beta.1 enumeration.
    exhaustive:()=>fitSearch(source,budget,text=>tokenCount(text)),
    optimized:()=>fitSearch(source,budget)
  },({exhaustive,optimized})=>{
    assert.deepEqual(optimized,exhaustive)
    assert.equal(tokenCount(optimized.text),optimized.tokens)
    assert.ok(optimized.tokens<=budget)
    page=JSON.parse(optimized.text)
    assert.deepEqual(unpackSearch(page),hits.slice(0,hits.length-optimized.omitted))
  })
  return {name,budget,hits:hits.length,returned:unpackSearch(page).length,tokens:tokenCount(JSON.stringify(page)),ms}
}
function scans(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-synthetic-'))
  try{
    const ws=workspace(dir)
    const cache=createSearchCache()
    for(let i=0;i<96;i++){
      const name='sample-'+String(i).padStart(3,'0')+(i%4===0?'.luau':'.txt')
      const text='local id = '+i+'\n'+'local action = "ação de teste"\n'.repeat(512)+(i%4===0?'alpha\nbeta\n':'')
      fs.writeFileSync(path.join(dir,name),text)
    }
    const filtered={include:'*.luau'}
    const all=projectFind(ws,'alpha',100)
    const ms=compare({
      plain:()=>projectFind(ws,'alpha',100),
      warmCache:()=>projectFind(ws,'alpha',100,0,cache),
      filtered:()=>projectFind(ws,'alpha',100,0,null,filtered),
      twoPasses:()=>[projectFind(ws,'alpha',100),projectFind(ws,'beta',100)],
      alternatives:()=>projectFind(ws,['alpha','beta'],100),
      firstPage:()=>projectFind(ws,'alpha',2),
      verifiedFirst:()=>projectFind(ws,'alpha',2,0,null,{stamp:'new'})
    },out=>{
      assert.equal(all.hits.length,24)
      assert.deepEqual(out.plain,all)
      assert.deepEqual(out.warmCache,all)
      assert.equal(out.filtered.files,24)
      assert.deepEqual(out.filtered.hits,all.hits)
      const merged=out.twoPasses.flatMap(r=>r.hits).sort((a,b)=>a.file<b.file?-1:a.file>b.file?1:a.line-b.line)
      assert.deepEqual(out.alternatives.hits,merged)
      assert.deepEqual(out.firstPage.hits,all.hits.slice(0,2))
      assert.deepEqual(out.verifiedFirst.hits,out.firstPage.hits)
      assert.equal(out.verifiedFirst.files,96)
      assert.equal(out.firstPage.files,9)
    })
    return {files:all.files,bytes:all.bytes,ms}
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
function countTask(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-totals-'))
  try{
    for(let i=0;i<12;i++){
      const rows=Array.from({length:25},(_,j)=>'  onRound('+i+', '+j+')')
      fs.writeFileSync(path.join(dir,'module-'+i+'.luau'),rows.join('\n'))
    }
    const ws=workspace(dir)
    const measure=(args,cost)=>{
      const request={name:'rtkx',arguments:{op:'project_find',...args}}
      const {text}=searchPage(ws,args)
      cost.calls++
      cost.request+=tokenCount(JSON.stringify(request))
      cost.reply+=tokenCount(text)
      return JSON.parse(text)
    }
    const pages={calls:0,request:0,reply:0},count={...pages}
    const query='onRound'
    const totals=measure({query,countOnly:true},count)
    const hits=[]
    let offset,part
    do{
      part=measure({query,limit:100,budgetTokens:32768,offset},pages)
      hits.push(...unpackSearch(part))
      offset=part.nextOffset
    }while(offset!==undefined)
    assert.ok(part.complete&&totals.complete)
    assert.equal(hits.length,300)
    assert.equal(totals.matchedLines,hits.length)
    assert.equal(totals.matchedFiles,new Set(hits.map(h=>h.file)).size)
    return {matchedLines:totals.matchedLines,matchedFiles:totals.matchedFiles,pages,count}
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
function main(){
  const dense=Array.from({length:100},(_,i)=>({file:'src/data.js',line:i+1,preview:'match '+'abc 123 resulT 🚀 '.repeat(12)+i}))
  const short=Array.from({length:50},(_,i)=>({file:'src/module-'+Math.floor(i/5)+'.luau',line:i+1,preview:'match '+i+' 日本語'}))
  tokenCount('warm up')
  console.log(JSON.stringify({version:require('../package.json').version,node:process.version,platform:process.platform,
    encoding:'o200k_base',unit:'median ms',rounds,warmups:1,
    governor:[governor('tight',dense,220),governor('mixed',short,300),governor('near',dense,'near'),governor('full',dense,32768)],
    scans:scans(),countTaskTokens:countTask()},null,2))
}
if(require.main===module)main()
