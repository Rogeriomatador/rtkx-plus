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
