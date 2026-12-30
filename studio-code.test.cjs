'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const {launcher}=require('./scripts/fake-studio.cjs'),{script,matches}=require('./studio-code.cjs')

const BALL='local Ball = {}\nlocal function setSpeed(v)\n\treturn v\nend\nfunction Ball.setTarget(id)\n\tsetSpeed(1)\n\treturn id\nend\nreturn Ball\n'
const BIG='local Big = {}\n'+Array.from({length:120},(_,i)=>'function Big.fn'+i+'(a)\n\tlocal total = a * '+i+'\n\tfor k = 1, 10 do\n\t\ttotal += k\n\tend\n\treturn total\nend\n').join('')+'return Big\n'
const scripts={'ServerStorage.Backup_1.Ball':BALL.replace('setSpeed(1)','setSpeed(9)'),'ServerScriptService.Ball':BALL,
  'ServerScriptService.Main':'local Ball = require(script.Parent.Ball)\nBall.setTarget("a")\nprint("LAB • X")\n','ReplicatedStorage.Big':BIG}

async function open(t,place){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-studio-')),c=new Client({name:'test',version:'1'})
  await c.connect(new StdioClientTransport({command:process.execPath,args:[path.join(__dirname,'rtkx.cjs'),'mcp','--tools','compact','--studio',launcher(dir,place)],stderr:'ignore'}))
  t.after(async()=>{await c.close();fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100})})
  return async a=>{const r=await c.callTool({name:'rtkx',arguments:{op:'studio',...a}});return {text:r.content[0].text,error:!!r.isError}}
}
test('official script and grep replies are parsed exactly',()=>{
  assert.equal(script('     1→a\n     2→\tb').text.trimEnd(),'a\n\tb')
  assert.equal(script('plain text'),null)
  assert.equal(matches('Path: A.B | Line: 3 | x | y').hits.length,1)
})
test('studio finds code by name in the open place',async t=>{
  const call=await open(t,{scripts})
  let r=await call({query:'setTarget'})
  assert.match(r.text,/ServerScriptService\.Ball rows 5-8\nfunction Ball\.setTarget\(id\)\n\tsetSpeed\(1\)\n\treturn id\nend/)
  assert.match(r.text,/Also: ServerStorage\.Backup_1\.Ball/)
  r=await call({query:['Main:2-2','fn7','nope']})
  assert.match(r.text,/Main rows 2-2\nBall\.setTarget\("a"\)/)
  assert.match(r.text,/function Big\.fn7\(a\)\n\tlocal total = a \* 7/)
  assert.match(r.text,/nope: not found/)
  assert.match((await call({query:'LAB • X'})).text,/1 matches in 1 scripts\nServerScriptService\.Main\n3 print/)
  assert.match((await call({query:'Big'})).text,/outline 120 symbols/)
  assert.equal((await call({query:'nope'})).error,true)
  assert.match((await call({})).text,/^\d scripts, /)
})
test('official reads get defaults, real rows and an exact original',async t=>{
  const many=Object.fromEntries(Array.from({length:12},(_,i)=>['Workspace.Item'+i,'return 1\n'])),call=await open(t,{scripts:{...scripts,...many}})
  const r=await call({source:'script_read',params:{target_file:'game.ReplicatedStorage.Big',should_read_entire_file:false,start_line_one_indexed:300,end_line_one_indexed_inclusive:302}})
  assert.equal(r.text.split('\n').slice(1,4).join('\n'),BIG.split('\n').slice(299,302).join('\n'))
  assert.match(r.text,/rows 300-302 of 842/)
  const raw=await call({op:'recall',id:r.text.slice(0,16),format:'raw'})
  assert.ok(raw.text.includes(BIG),raw.text.length+' of '+BIG.length+' … '+raw.text.slice(-150))
  assert.match((await call({source:'script_grep',query:'setTarget'})).text,/3 matches in 3 scripts/)
  assert.match((await call({source:'search_game_tree'})).text,/ServerScriptService = Folder\n ModuleScript: Ball, Main/)
})
test('with several Studios the session must be named',async t=>{
  const studios=['a','b'].map(id=>({id,name:id,placeId:1,mode:'Edit'})),call=await open(t,{scripts,studios})
  const without=await call({query:'setTarget'})
  assert.equal(without.error,true)
  assert.match((await call({query:'setTarget',params:{studio_id:'b'}})).text,/rows 5-8/)
})
test('a tree asked in a view that needs fields still answers with the tree',async t=>{
  const call=await open(t,{scripts})
  for(const view of ['group','select','digest','outline','auto'])assert.ok(!(await call({source:'search_game_tree',params:{path:'game',max_depth:2},view})).error,view)
})
