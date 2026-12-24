'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const {createHandles,definition,instructions,hitsText,label}=require('./lean.cjs'),{focus}=require('./focus.cjs'),{tokenCount}=require('./token-counter.cjs')
const long='  // '+'word '.repeat(60)+'\n'
async function project(t,files,mode='lean',extra=[]){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-lean-'))
  const put=(f,s)=>{fs.mkdirSync(path.dirname(path.join(root,f)),{recursive:true});fs.writeFileSync(path.join(root,f),s)}
  for(const [f,s] of Object.entries(files))put(f,s)
  const client=new Client({name:'lean-test',version:'1'})
  await client.connect(new StdioClientTransport({command:process.execPath,args:[require.resolve('./rtkx.cjs'),'mcp','--root',root,'--tools',mode,...extra]}))
  t.after(async()=>{await client.close();fs.rmSync(root,{recursive:true,force:true})})
  const raw=a=>client.callTool({name:'rtkx',arguments:a})
  return {root,put,client,raw,ask:async a=>{const r=await raw(a);assert.ok(!r.isError,r.content[0].text);return r.content[0].text},
    fail:async a=>{const r=await raw(a);assert.equal(r.isError,true,r.content[0].text);return r.content[0].text}}
}
test('the lean definition and instructions stay small',async t=>{
  assert.ok(tokenCount(JSON.stringify(definition))<=165);assert.ok(tokenCount(instructions)<=62)
  const p=await project(t,{'a.js':'let x\n'})
  assert.deepEqual((await p.client.listTools()).tools.map(x=>x.name),['rtkx'])
})
test('a handle means one delivered view: another view in the same file is always sent in full',async t=>{
  const big='function big(){\n'+long+'  return 2\n}\n',one='function one(){\n  return 1\n}\n'
  const p=await project(t,{'a.js':one+big})
  const first=await p.ask({q:'one'}),h=first.slice(0,7)
  assert.match(first,/^@[0-9a-f]{6} a\.js:1-3\nfunction one\(\)\{\n  return 1\n\}$/)
  await p.ask({q:'big'}) // another agent, same process
  assert.match(await p.ask({q:'big',since:h}),/word word[^]*return 2/)
  assert.match(await p.ask({q:'one',since:h}),/^@[0-9a-f]{6} a\.js:1-3 same$/)
  // The view differs even though the name does not.
  const part=await p.ask({q:'big',find:'return'})
  assert.match(part,/ partial 2\/4\n/)
  assert.match(await p.ask({q:'big',since:part.slice(0,7)}),/word word/)
  const rows=await p.ask({file:'a.js',rows:'1-3'})
  assert.match(await p.ask({q:'one',since:rows.slice(0,7)}),/return 1/)
  p.put('a.js','// moved\n'+one+big)
  assert.match(await p.ask({q:'one',since:h}),/ a\.js:2-4 same$/)
  p.put('a.js',one.replace('1','9')+big)
  assert.match(await p.ask({q:'one',since:h}),/return 9/)
})
test('a handle opens its own snapshot, or says that the file changed',async t=>{
  const files={'a.js':'function one(){\n  return 1\n}\n'}
  for(let i=0;i<14;i++)files['n'+i+'.js']='function f'+i+'(){}\n'
  const p=await project(t,files),h=(await p.ask({q:'one'})).slice(0,7)
  assert.equal(await p.ask({file:h,rows:'2'}),'  return 1')
  assert.equal(await p.ask({file:h,rows:'3,1'}),'@@ 1-1\nfunction one(){\n@@ 3-3\n}')
  assert.equal(await p.ask({op:'recall',id:h,start:2,end:2}),'  return 1\n')
  for(let i=0;i<14;i++)await p.ask({q:'f'+i})
  assert.equal(await p.ask({file:h,rows:'2'}),'  return 1')
  for(let i=0;i<14;i++)await p.ask({q:'f'+i})
  p.put('a.js','changed\n')
  assert.match(await p.fail({file:h,rows:'2'}),/expired: the file changed/)
  assert.match(await p.fail({file:'@123456',rows:'2'}),/Unknown @123456/)
})
test('colliding handles grow and are never reused',()=>{
  const h=createHandles(s=>'aaaaaa'+(s.startsWith('x')?'1':'2')+'0'.repeat(57)),r={kind:'symbol',key:'k',start:1,end:1}
  assert.equal(h.issue({...r,docId:'x'}),'@aaaaaa');assert.equal(h.issue({...r,docId:'y'}),'@aaaaaa2');assert.equal(h.issue({...r,docId:'x'}),'@aaaaaa')
  assert.equal(h.get('@aaaaaa').docId,'x');assert.equal(h.get('@aaaaaa2').docId,'y')
})
test('a focused view keeps exact rows, enclosing blocks and discloses hidden exits',()=>{
  const src=['function buy(','  player,','  id','){','  const item=shop[id]','  if(!item)return false','  if(player.ok){','    log(1)','  }else{','    log(2)','    for(const k of item){','      pay(k.price)','    }','  }','  return true','}'],rows=src.map(s=>s+'\r\n')
  const f=focus(rows,'price',{first:10})
  assert.deepEqual(f.kept,[10,11,12,13,16,18,20,21]);assert.deepEqual(f.exits,[15])
  assert.equal(f.total,16)
  for(const line of f.text.split('\n')){const [,n,s]=line.match(/^(\d+) (.*)$/);assert.equal(s,src[n-10])}
  assert.deepEqual(focus(rows,'PRICE'),{hits:0,other:1,total:16})
  assert.equal(focus(['f(a.*b)\n'],'.*').hits,1)
  assert.deepEqual(focus(['def f():\n','  try:\n','    a()\n','  except E:\n','    hit()\n'],'hit').kept,[1,2,4,5])
  assert.deepEqual(focus(['void f()\n','{\n','  if (x)\n','  {\n','    hit();\n','  }\n','}\n'],'hit').kept,[1,2,3,4,5])
})
test('every focused row in this repository is exact and the rest is counted',async()=>{
  const {Context}=require('./context.cjs'),{definitions}=require('./symbol.cjs')
  let seen=0
  for(const file of ['symbol.cjs','mcp.cjs','syntax.cjs','vault.cjs','godot.cjs','rtkx.cjs','auto.cjs','context.cjs']){
    const d=new Context().put(fs.readFileSync(path.join(__dirname,file),'utf8'),file),{all}=await definitions(d,'x')
    for(const h of all.filter(h=>h.end-h.row>8)){
      const rows=d.rows.slice(h.row-1,h.end),term=rows[Math.floor(rows.length/2)].match(/[A-Za-z_]{4,}/)?.[0]
      if(!term)continue
      const f=focus(rows,term,{first:h.row,max:1e6})
      seen++
      assert.equal(new Set(f.kept).size,f.text.split('\n').length)
      for(const n of f.kept)assert.ok(('\n'+f.text+'\n').includes('\n'+n+' '+d.rows[n-1].replace(/\r?\n$/,'')+'\n'))
      rows.forEach((s,i)=>{if(s.includes(term))assert.ok(f.kept.includes(h.row+i))})
    }
  }
  assert.ok(seen>20)
})
test('Luau focus shows every enclosing block',async t=>{
  const lua='local M = {}\nfunction M.buy(player, id)\n\tif not id then return end\n\tlocal item = M.items[id]\n\tfor _, x in item do\n\t\tif x.ok then\n\t\t\tprint("a")\n\t\telseif x.price then\n\t\t\ttask.spawn(function()\n\t\t\t\tpay(player, item.cost)\n\t\t\tend)\n\t\tend\n\tend\n'+('\t-- '+'note '.repeat(30)+'\n').repeat(5)+'end\nreturn M\n'
  const p=await project(t,{'m.luau':lua}),text=await p.ask({q:'M.buy',find:'cost'})
  assert.match(text,/^@[0-9a-f]{6} m\.luau:2-19 partial 7\/18 exits hidden: 3\n/)
  assert.deepEqual(text.split('\n').slice(1).map(s=>+s.split(' ')[0]),[2,4,5,6,8,9,10])
  assert.match(await p.ask({q:'M.buy',find:'COST'}),/: no "COST" here \(18 rows\), 1 rows in other case$/)
})
test('find text picks the only definition that has it and still lists the others',async t=>{
  const p=await project(t,{'a.js':'function go(){\n'+long+'  alpha()\n}\n','b.js':'function go(){\n'+long.repeat(6)+'  beta()\n}\n'})
  assert.match(await p.ask({q:'go'}),/^go: 2 definitions\. Add file[^]*a\.js:1-4 go\nb\.js:1-9 go$/)
  const text=await p.ask({q:'go',find:'beta'})
  assert.match(text,/^@[0-9a-f]{6} b\.js:1-9 partial 2\/9\n/);assert.match(text,/\nAlso: a\.js:1-4$/)
  assert.match(await p.ask({q:'go',file:'a.js'}),/alpha/)
})
test('project search text keeps every hit and says when it is not complete',async t=>{
  const p=await project(t,{'my file.js':'x needle\n','b.js':'needle\n'.repeat(25),'c.bin':'needle\0'})
  const text=await p.ask({find:'needle'})
  assert.match(text,/^INCOMPLETE 20 hits, hit limit, next: args \{"offset":20\}\n/);assert.match(text,/\nb\.js\n1 needle\n/)
  assert.match(await p.ask({find:'x needle'}),/^1 hits \(1 binary not searched\)\n"my file\.js"\n1 x needle$/)
  assert.match(await p.ask({find:'needle',file:'b.js'}),/ b\.js INCOMPLETE 20 of 25 hits\n[^]*\nalso rows 21,22,23,24,25$/)
  assert.equal(hitsText({complete:true,hits:[],reason:null}),'0 hits')
  assert.match(await p.ask({find:'needle',file:'my*'}),/^1 hits\n/)
  assert.match(JSON.parse(await p.ask({op:'project_find',args:{query:'needle',offset:20}})).hits[0].file,/js$/)
})
test('outline labels keep names, parameters, rows and depth',()=>{
  const of=text=>label({text})
  assert.equal(of('export async function go(a: string, b=f(1)): Promise<void> {'),'go(a: string, b=f(1))')
  assert.equal(of('const run = async (x,{y}) => {'),'run(x,{y})');assert.equal(of('const run=x=>x'),'run(x)')
  assert.equal(of('export class Shop extends Base {'),'Shop');assert.equal(of('function M:Get(a)'),'M:Get(a)')
  assert.equal(of('func (p *P) Move(d int) error {'),'Move(d int)');assert.equal(of('## Title (x)'),'## Title (x)')
  assert.equal(of('def f(a,'),'f(a,…')
})
test('long text without an outline never arrives whole or unannounced',async t=>{
  const p=await project(t,{'big.txt':('line '.repeat(8)+'\n').repeat(400),'one.txt':'z'.repeat(9000),'small.txt':'hi\n'})
  const text=await p.ask({file:'big.txt'})
  assert.match(text,/ big\.txt 400 rows, no outline\. Only rows 1-34 here; use rows or find\n/);assert.ok(text.length<1600)
  assert.match(await p.ask({file:'one.txt'}),/Rows too long to preview/)
  assert.match(await p.ask({file:'small.txt'}),/ small\.txt 1 rows\nhi$/)
})
test('wrong calls name the mistake and show a correct one',async t=>{
  const p=await project(t,{'a.js':'function a(){}\n'})
  for(const a of [{},{rows:'1'},{q:'a',rows:'1'},{file:'a.js',find:'x',rows:'1'},{q:'a',since:'abc'},{find:'a',since:'@123456'},{file:'a.js',rows:'x'},{path:'a.js'},{args:{}},{q:''},{q:5}])
    assert.match(await p.fail(a),/Example: \{/,JSON.stringify(a))
  assert.equal(await p.fail({file:'src/a.js'}),'File not found: src/a.js. Similar: a.js')
  assert.doesNotMatch(await p.fail({file:'../x.js'}),/ENOENT|[A-Z]:\\/)
  assert.match(await p.fail({file:'.env'}),/Blocked/)
  assert.match(await p.fail({file:'a.js',rows:'9'}),/a\.js has 1 rows/)
  assert.match(await p.ask({file:'a.js',rows:'1-9'}),/ a\.js:1 \(end of file\)\nfunction a/)
})
test('regular operations keep their replies, flat or inside args, and help lists only what exists',async t=>{
  const files={'a.js':'function a(){\n  return 1\n}\n'+long.repeat(3)},p=await project(t,files),c=await project(t,files,'compact')
  for(const a of [{op:'capture',file:'a.js',view:'outline'},{op:'project_find',query:'return'},{op:'capture',query:'*.js'}]){
    const {op,...args}=a,want=(await c.ask(a)).replace(/[0-9a-f]{16}/,'ID')
    assert.equal((await p.ask(a)).replace(/[0-9a-f]{16}/,'ID'),want)
    assert.equal((await p.ask({op,args})).replace(/[0-9a-f]{16}/,'ID'),want)
  }
  const help=await p.ask({op:'help'})
  assert.match(help,/^project_find /m);assert.doesNotMatch(help,/^(?:studio|vault) /m)
  assert.equal(JSON.parse(await p.ask({op:'connect',args:'{"usage":true}'})).mcp,'ok')
  assert.match(await p.fail({op:'nope'}),/Unknown op nope\. \{"op":"help"\}/)
})
test('parallel lean calls count their own sources',async t=>{
  const p=await project(t,{'a.js':'function a(){}\n','b.js':'function b(){}\n'},'lean',['--meter','o200k_base'])
  const all=await Promise.all(['a','b','a','b'].map(q=>p.ask({q})))
  all.forEach((s,i)=>assert.match(s,i%2?/b\.js/:/a\.js/))
  const {usage}=JSON.parse(await p.ask({op:'connect',args:{usage:true}}))
  assert.equal(usage.captures,4);assert.equal(usage.calls,4);assert.ok(usage.requestTokens>0)
})
const pad='  // '+'pad '.repeat(40)+'\n',shown=t=>t.split('\n').slice(1).filter(s=>/^\d+ /.test(s)).map(s=>+s.split(' ')[0])
test('text inside Luau comments and strings is never a definition',async t=>{
  const p=await project(t,{
    'a.luau':'local M = {}\n--[==[\nlocal function sell(p)\n\treturn old\nend\n]==]\nM.sell = require(script.Sell)\nlocal s = [[\nfunction ghost()\nend\n]]\nlocal u = `\ntype Ghost = number\n`\nreturn M\n',
    't.luau':'export type U = {a:number}\n| {b:number}\n& {c:number}\ntype F = (a: number)\n-> {\n\tx: number,\n}\ntype function Pick(t)\n\treturn t\nend\nlocal after = 1\n@native function one() return 1 end\nfunction two()\n\treturn 2\nend\n@[deprecated {use="x"}]\nfunction three()\nend\nlocal M = {}\nM["Str"] = { y = 2 }\nM["fn"] = function()\nend\nlocal N = { ["maçã"] = { 1 } }\nM.v = 1\nM.v = 2\n'})
  assert.match(await p.ask({q:'sell'}),/ a\.luau:7-7\nM\.sell = require/)
  assert.match(await p.fail({q:'ghost'}),/no definition/);assert.match(await p.fail({q:'Ghost'}),/no definition/)
  for(const [q,at] of [['U','1-3'],['F','4-7'],['Pick','8-10'],['after','11-11'],['one','12-12'],['two','13-15'],['three','16-18'],['M.Str','20-20'],['fn','21-22'],['maçã','23-23']])
    assert.equal((await p.ask({q})).split('\n')[0].split(':')[1],at,q)
  assert.match(await p.ask({q:'M.v'}),/:24-24\nM\.v = 1\nAlso: t\.luau:25-25$/)
})
test('focus keeps what encloses comments, callbacks and wrapped conditions, and lists guarded exits',async t=>{
  const lp='\t-- '+'pad '.repeat(40)+'\n'
  const p=await project(t,{
    'c.js':'function save(a){\n  if (!a.ok) {\n    // TODO needle here\n  }\n'+pad.repeat(6)+'}\n',
    'd.js':"function outer(x){\n  server.tool('a', {\n    b: 1\n  }, async (input) => {\n    log(target)\n"+pad.repeat(6)+'  })\n}\n',
    'e.luau':'local function buy(p)\n\tlocal a = 1\n\t--[[ guard ]] if not p then return end\n'+lp.repeat(6)+'\tif a.team == p.team\n\t\tand not p.immune\n\tthen\n\t\tpay(a)\n\telse\n\t\t-- needle\n\tend\nend\n'})
  assert.deepEqual(shown(await p.ask({q:'save',find:'needle'})),[1,2,3])
  assert.deepEqual(shown(await p.ask({q:'outer',find:'target'})),[1,2,4,5])
  const text=await p.ask({q:'buy',find:'pay('})
  assert.match(text,/exits hidden: 3\n/);assert.deepEqual(shown(text),[1,2,10,11,12,13])
  assert.ok(shown(await p.ask({q:'buy',find:'needle'})).includes(14))
  assert.match(await p.fail({q:'save',find:'a\nb'}),/on one row/)
})
test('a focused view of a huge definition is quick, bounded and says what is left',async t=>{
  const p=await project(t,{'t.js':'function t(){\n'+'  x=hit\n'.repeat(20000)+'}\n'}),from=Date.now(),text=await p.ask({q:'t',find:'hit'})
  assert.ok(Date.now()-from<5000);assert.ok(text.length<1200)
  assert.match(text,/ partial 21\/20002 INCOMPLETE 20 of 20000 matching rows, also 22,23,[\d,]+,\+19960\n/)
})
test('names after the first in a statement and Python class attributes are found',async t=>{
  const p=await project(t,{'a.js':"const A=f(1,LIMIT),LIMIT=[1,2],Z=3\n",'b.py':'class Store:\n    TIMEOUT = 30\n    def f(self):\n        HIDDEN = 1\n'})
  assert.match(await p.ask({q:'LIMIT'}),/ a\.js:1-1\n/);assert.match(await p.ask({q:'Z'}),/ a\.js:1-1\n/)
  assert.match(await p.ask({q:'Store.TIMEOUT'}),/ b\.py:2-2\n/);await p.fail({q:'HIDDEN'})
  assert.match(await p.fail({q:'TIMEOUT',file:'a.js'}),/not in a\.js\. Defined at b\.py:2-2$/)
  assert.match(await p.ask({q:'Store.f()'}),/ b\.py:3-4\n/)
})
test('since reads the file as it is now and tells when only another part changed',async t=>{
  const body='function one(){\n'+pad.repeat(9)+'}\nfunction two(){\n'+pad.repeat(9)+'  return 2\n}\n',p=await project(t,{'m.js':body})
  const h=(await p.ask({file:'m.js'})).slice(0,7)
  assert.match(await p.ask({file:'m.js',since:h}),/ same$/)
  p.put('m.js',body.replace('return 2','return 9'))
  assert.match(await p.ask({file:h,since:h}),/ same view, but the file changed elsewhere$/)
  const hex=(await p.ask({op:'capture',args:{file:'m.js'}})).slice(0,16)
  assert.match(await p.fail({file:'@'+hex,since:'@'+hex}),/needs a path/)
})
test('folders, odd paths, missing globs and pages lead to the next call',async t=>{
  const files={'@types/x.js':'function typed(){}\n','app/[id]/page.js':'needle here\n','logo.png':'\0\0'}
  for(let i=0;i<7;i++)files['d'+i+'/index.js']='needle '+i+'\n'
  files['many.js']='needle\n'.repeat(30)
  const p=await project(t,files)
  assert.match(await p.ask({file:'@types/x.js'}),/function typed/)
  assert.match(await p.ask({find:'needle',file:'app/[id]/page.js'}),/1 hits\n1 needle here$/)
  assert.match(await p.ask({find:'needle',file:'d1'}),/^1 hits\nd1\/index\.js\n1 needle 1$/)
  assert.match(await p.ask({file:'d1/'}),/^1 files\nd1\/ index\.js$/)
  assert.match(await p.fail({q:'x',file:'d1'}),/d1 is a folder/)
  assert.match(await p.fail({find:'needle',file:'lib/*.js'}),/No file matches lib/)
  assert.match(await p.fail({file:'index.js'}),/Similar: d0\/index\.js, d1\/index\.js,.*more: op capture/)
  assert.match(await p.ask({find:'needle',file:'many.js'}),/20 of 30/)
  assert.match(await p.ask({find:'needle',args:{offset:20}}),/^(?:INCOMPLETE )?\d+ hits from 20/)
  assert.match(await p.ask({find:'NEEDLE',file:'many.js'}),/ 0 hits, 30 rows in other case$/)
  assert.match(await p.fail({op:'capture',args:{file:'many.js',view:'trace',query:'x'}}),/one Luau/)
  assert.doesNotMatch(await p.fail({op:'capture',args:{file:'missing.js'}}),/ENOENT|[A-Z]:\\/)
})
test('JSON trees are read as rows of the file',async t=>{
  const raw=JSON.stringify([{fullPath:'A.B',className:'Part',name:'B'}],null,2),p=await project(t,{'tree.json':raw})
  assert.match(await p.ask({file:'tree.json',rows:'1-3'}),/:1-3\n\[\n  \{\n    "fullPath": "A\.B",$/)
  assert.match(await p.ask({file:'tree.json',find:'className'}),/ 1 hits\n4 /)
})
test('Windows alternate names never open a blocked file',{skip:process.platform!=='win32'},async t=>{
  const p=await project(t,{'.env':'SECRET=1\n','credentials.json':'SECRET\n','node_modules/p/i.js':'SECRET\n','ok.js':'x\n'})
  for(const file of ['.env::$DATA','credentials.json::$DATA','credentials.json.','credentials.json ','CREDEN~1.JSO','node_modules::$INDEX_ALLOCATION/p/i.js','ok.js::$DATA']){
    assert.doesNotMatch(await p.fail({file}),/SECRET/,file)
    assert.doesNotMatch(await p.fail({find:'SECRET',file}),/1 SECRET/,file)
  }
  assert.match(await p.ask({file:'ok.js'}),/\nx$/)
})
