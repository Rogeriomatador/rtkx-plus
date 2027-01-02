'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {memory}=require('./memory.cjs')
const {command,summarize,render}=require('./savings.cjs')
const {run}=require('./rtkx.cjs')
const {tokenCount}=require('./token-counter.cjs')
function dir(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-economia-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  return root
}

test('savings reports saved tokens, percent and the heaviest operation only from aggregates',t=>{
  const root=dir(t),m=memory('alice',root),other=memory('bob',root)
  try{
    m.record({calls:1,requestTokens:10,replyTokens:90,sourceTokens:1000},'capture','outline')
    for(let i=0;i<3;i++)m.record({calls:1,requestTokens:5,replyTokens:295},'recall','default')
    m.record({calls:1,requestTokens:4,replyTokens:3},'secret-query','private-mode')
    other.record({calls:1,requestTokens:999,replyTokens:1,sourceTokens:5},'search','auto')
  }finally{m.close();other.close()}
  const s=JSON.parse(command(['alice','--json'],root))
  assert.equal(s.used,1007)
  assert.equal(s.sources,1000)
  assert.equal(s.saved,-7)
  assert.equal(s.operations[0].op,'recall')
  assert.equal(s.operations[0].perCall,300)
  const text=command(['alice'],root)
  assert.match(text,/^rtkx savings alice \| all history \| o200k_base\nextra 7 tokens over reading the sources\n/)
  assert.match(text,/top: recall 900 \(89\.4%, 3 calls, 300\/call\)/)
  assert.match(text,/not a bill\n$/)
  assert.doesNotMatch(text+JSON.stringify(s),/bob|999/,'profiles stay separate')
  assert.match(command(['alice','7'],root),/last 7 days UTC/)
  assert.match(command(['nobody'],root),/no metered calls yet/)
  for(const bad of [['alice','0'],['alice','x'],['a','1','2']])assert.throws(()=>command(bad,root))
  assert.throws(()=>command(['../x'],root),/Invalid profile/)
})

test('savings percent and dated coverage are explicit',()=>{
  const s=summarize({profile:'p',totals:{calls:5,requestTokens:10,replyTokens:90,sourceTokens:400},rows:[{day:'2026-12-20',op:'capture',mode:'auto',calls:1,req:2,reply:18,source:300}]})
  assert.equal(s.saved,300)
  assert.equal(s.savedPercent,75)
  assert.match(render(s),/saved 300 tokens \(75% of sources\)/)
  assert.match(render(s),/top \(dated 20 of 100\): capture/)
})

test('skill installer keeps rtkx default and makes extra skills opt-in',t=>{
  const parent=dir(t)
  assert.match(run(['skill','--roblox',path.join(parent,'one')]),/Skill installed/)
  assert.match(run(['skill','--economia',path.join(parent,'two')]),/Skill installed/)
  assert.throws(()=>run(['skill','--nope',path.join(parent,'x')]))
  const all=path.join(parent,'all')
  fs.mkdirSync(path.join(all,'rtkx-roblox'),{recursive:true})
  fs.writeFileSync(path.join(all,'rtkx-roblox','SKILL.md'),'custom')
  const out=run(['skill','--all',all])
  assert.match(out,/Kept, differs: .*rtkx-roblox/)
  assert.equal(fs.readFileSync(path.join(all,'rtkx-roblox','SKILL.md'),'utf8'),'custom')
  for(const name of ['rtkx','rtkx-bench','rtkx-economia'])
    assert.ok(fs.readFileSync(path.join(all,name,'SKILL.md'),'utf8').replaceAll('\r\n','\n').startsWith('---\nname: '+name+'\n'))
  assert.match(run(['skill','--all',all]),/rtkx-economia[\\/]SKILL\.md/,'repeat is idempotent')
})

test('a skill brings its files along and keeps the ones the person changed',t=>{
  const target=path.join(dir(t),'light'),module=path.join(target,'LightRibbon.luau')
  assert.match(run(['skill','--light',target]),/Skill installed/)
  const source=fs.readFileSync(path.join(__dirname,'skills','rtkx-light','LightRibbon.luau'),'utf8')
  assert.equal(fs.readFileSync(module,'utf8'),source)
  assert.ok(fs.existsSync(path.join(target,'NOTES.md')))
  fs.writeFileSync(module,'mine');run(['skill','--light',target])
  assert.equal(fs.readFileSync(module,'utf8'),'mine')
  // The guide names only functions that the module really has.
  const guide=fs.readFileSync(path.join(target,'SKILL.md'),'utf8')
  for(const name of ['Show','Destroy'])assert.ok(guide.includes(name+'()')&&source.includes('function fx.'+name+'('),name)
  assert.ok(guide.includes('CanMesh()')&&source.includes('function LightRibbon.CanMesh('))
})

test('skills stay small: every description is paid in each session',()=>{
  for(const name of fs.readdirSync(path.join(__dirname,'skills'))){
    const text=fs.readFileSync(path.join(__dirname,'skills',name,'SKILL.md'),'utf8').replaceAll('\r\n','\n')
    const [,front,body]=text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
    assert.match(front,new RegExp('^name: '+name+'\n'),name)
    const description=front.match(/^description: (.+)$/m)[1]
    assert.ok(tokenCount(description)<=50,name+' description '+tokenCount(description))
    assert.ok(tokenCount(body)<=420,name+' body '+tokenCount(body))
  }
  // Core skill must not grow past the beta.4 measurement it replaced (390 tokens).
  assert.ok(tokenCount(fs.readFileSync(path.join(__dirname,'skills','rtkx','SKILL.md'),'utf8'))<=390+40)
})

test('advisory budget uses measured requests plus replies, scoped by profile and UTC period',t=>{
  const root=dir(t),m=memory('demo',root)
  try{
    m.record({calls:1,requestTokens:20,replyTokens:80,sourceTokens:500},'capture','outline')
    m.record({calls:1},'recall','default')
  }finally{m.close()}
  const budget=n=>JSON.parse(command(['demo','1','--budget',String(n),'--json'],root)).budget
  assert.deepEqual(budget(120),{limit:120,measured:true,remaining:20,over:0})
  assert.equal(budget(100).remaining,0)
  assert.equal(budget(80).over,20)
  assert.match(command(['--budget','80','demo'],root),/over by 20/)
  assert.match(command(['demo'],root),/calls 2 \(1 dated and metered/)
  assert.equal(JSON.parse(command(['demo','--json'],root)).budget,undefined)
  assert.equal(JSON.parse(command(['other','--budget','10','--json'],root)).budget.remaining,null)
  for(const value of [[],['0'],['-1'],['3.2'],['1e3'],['9007199254740992'],['1','--budget','2']])
    assert.throws(()=>command(['--budget',...value],root),/--budget/)
})

test('UTC windows exclude future records and distinguish missing measurements',()=>{
  const data={profile:'demo',totals:{},rows:[{day:'9999-01-01',calls:1,req:3,reply:7,source:30}]}
  assert.match(render(summarize(data,7)),/no dated measurements/)
  data.rows[0].day=new Date().toISOString().slice(0,10)
  data.rows[0].source=0
  assert.match(render(summarize(data,7)),/no source baseline/)
})

for(const compact of [false,true])test('temporary MCP connection reports usage without an expired dashboard URL '+compact,t=>{
  const root=dir(t)
  const out=require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,'rtkx.cjs'),'connect',
    '--root',root,'--meter','o200k_base','--memory','demo',...(compact?['--tools','compact']:[])],
    {encoding:'utf8',env:{...process.env,HOME:root,USERPROFILE:root}})
  const result=JSON.parse(out.slice(out.indexOf('{')))
  assert.equal(result.usage.encoding,'o200k_base')
  assert.equal(result.dashboard,undefined)
  assert.equal(result.dashboardCommand,'rtkx dashboard demo')
})
