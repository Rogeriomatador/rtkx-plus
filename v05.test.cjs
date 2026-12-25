'use strict'
const assert=require('node:assert/strict')
const {test}=require('node:test')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const {Context}=require('./context.cjs')
const {outline,digest}=require('./outline.cjs')
const {workspace}=require('./workspace.cjs')
const app=require('./app.cjs')
const tmp=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx5-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}
const doc=(raw,label='x.txt')=>new Context().put(raw,label)

test('outline finds symbols and exact block ends across languages',async()=>{
  const cases={
    'a.py':['class Shop:','    def buy(self, item):','        return item','','    async def sell(self):','        pass','','def main():','    Shop()',''],
    'a.ts':['export interface Item { id: number }','export class Cart {','  add(item: Item) {','    if (item) {','      return 1','    }','  }','}','export const total = (xs: number[]) => {','  return xs.length','}',''],
    'a.go':['package main','type Shop struct {','  name string','}','func (s *Shop) Buy(id int) error {','  return nil','}',''],
    'a.rs':['pub struct Bag { n: u32 }','impl Bag {','    pub fn new() -> Self {','        Bag { n: 0 }','    }','}','']
  }
  const expect={
    'a.py':[['1-6','class Shop:'],['2-3','def buy'],['5-6','async def sell'],['8-9','def main']],
    'a.ts':[['1-1','export interface Item'],['2-8','export class Cart'],['3-7','add(item'],['9-11','export const total']],
    'a.go':[['2-4','type Shop struct'],['5-7','func (s *Shop) Buy']],
    'a.rs':[['1-1','pub struct Bag'],['2-6','impl Bag'],['3-5','pub fn new']]
  }
  for(const [name,lines] of Object.entries(cases)){
    const out=await outline(doc(lines.join('\n'),name))
    const rows=out.split('\n').slice(1)
    assert.equal(rows.length,expect[name].length,name+'\n'+out)
    expect[name].forEach(([span,text],k)=>{
      assert.ok(rows[k].trim().startsWith(span+' ')&&rows[k].includes(text),name+': '+rows[k])
    })
  }
  const md=await outline(doc('# A\ntext\n## B\nmore\n# C\n','r.md'))
  assert.match(md,/\n1-4 # A\n 3-4 ## B\n5-5 # C$/)
  await assert.rejects(outline(doc('[{"fullPath":"a","className":"B"}]','t')),/records/)
  // Keywords must be whole words: these are data, not declarations.
  const {symbolic}=require('./outline.cjs')
  for(const s of ['implosao=PI.."a.dds",','modulo = 3','fnord(x)','structure.x = 1','if (x) {','return foo(a)','else if (y) {','reason: String(reason)','label: f(x) {'])
    assert.equal(symbolic(s),false,s)
  for(const s of ['int main(int argc, char **argv) {','std::string Shop::name() const {','static void tick(float dt)','async *stream(req) {'])
    assert.equal(symbolic(s),true,s)
})
test('outline pages large files and never invents rows',async()=>{
  const src=Array.from({length:300},(_,i)=>'function f'+i+'() {\n  return '+i+'\n}\n').join('')
  const d=doc(src,'big.js')
  const first=await outline(d,{limit:100})
  assert.match(first,/300 symbols\/900 rows .*next=100/)
  const last=await outline(d,{limit:100,offset:200})
  assert.ok(last.split('\n')[1].startsWith('601-603 function f200'))
})
test('digest collapses repeats, keeps every flagged line and stays recallable',()=>{
  const lines=[]
  for(let i=0;i<500;i++)lines.push('[12:00:'+String(i%60).padStart(2,'0')+'] GET /api/items/'+i+' 200 '+(i*3)+'ms')
  lines.splice(250,0,'Error: connection refused at db.connect (db.js:42)')
  lines.push('','Tests: 3 failed, 97 passed','done')
  const d=doc(lines.join('\n'),'run.log')
  const out=digest(d)
  const body=out.split('\n')
  assert.ok(Buffer.byteLength(out)<1500,out)
  assert.match(body[0],/504 rows→5 groups blank=1 flagged=2 at 251,503/)
  assert.ok(body.includes('1-250 ×250 [12:00:00] GET /api/items/0 200 0ms'))
  assert.ok(body.includes('251 ! Error: connection refused at db.connect (db.js:42)'))
  assert.ok(body.some(s=>s.startsWith('252-501 ×250 ↺1')))
  assert.ok(body.includes('503 ! Tests: 3 failed, 97 passed'))
  // Pages beyond the limit still include all flagged groups.
  const noisy=Array.from({length:400},(_,i)=>i%50===7?'FAIL case '+i:'line '+'abcdefghij'[i%10]+'-'+'xyz'[i%3]).join('\n')
  const small=digest(doc(noisy,'n.log'),{limit:20})
  assert.equal((small.match(/ ! FAIL/g)||[]).length,8)
  assert.match(small,/omitted=\d+/)
})
test('workspace allows project text, refuses secrets, vendored paths and escapes',t=>{
  const root=tmp(t)
  fs.mkdirSync(path.join(root,'src'))
  fs.mkdirSync(path.join(root,'node_modules','x'),{recursive:true})
  fs.writeFileSync(path.join(root,'src','app.js'),'function a(){}\n')
  fs.writeFileSync(path.join(root,'src','my file.md'),'# T\n')
  fs.writeFileSync(path.join(root,'.env'),'TOKEN=1\n')
  fs.writeFileSync(path.join(root,'server.pem'),'k\n')
  fs.writeFileSync(path.join(root,'node_modules','x','i.js'),'x\n')
  const outside=path.join(root,'..',path.basename(root)+'-out.txt')
  fs.writeFileSync(outside,'secret\n')
  t.after(()=>fs.rmSync(outside,{force:true}))
  const w=workspace(root)
  assert.equal(w.resolve('src/app.js'),fs.realpathSync(path.join(root,'src','app.js')))
  for(const bad of ['.env','server.pem','node_modules/x/i.js','../'+path.basename(outside),outside,'','src'])
    assert.throws(()=>w.resolve(bad),undefined,bad)
  const listing=w.list()
  assert.match(listing,/^2 files\n/)
  assert.match(listing,/src\/ app\.js "my file\.md"/)
  assert.doesNotMatch(listing,/\.env|pem|node_modules/)
  assert.match(w.list('*.md'),/^1 files/)
  assert.match(w.list('app'),/^1 files/)
})
test('snapshots are bounded by count and bytes',()=>{
  const c=new Context()
  const big='x'.repeat(4000000)+'\n'
  const ids=[]
  for(let i=0;i<10;i++)ids.push(c.put(big+i,'b'+i).id)
  assert.ok(c.docs.size<=8)
  assert.throws(()=>c.get(ids[0]))
  assert.equal(c.get(ids.at(-1)).id,ids.at(-1))
})
test('lifetime usage ledger stores numbers only and survives restart',t=>{
  const dir=tmp(t)
  const {memory}=require('./memory.cjs')
  const m=memory('ledger',dir)
  m.record({calls:1,sourceBytes:5000,replyBytes:200,'bad key':9,text:'nope'})
  m.record({calls:2,replyBytes:100})
  m.close()
  const again=memory('ledger',dir)
  assert.deepEqual(again.lifetime(),{calls:3,replyBytes:300,sourceBytes:5000})
  again.clear()
  assert.deepEqual(again.lifetime(),{})
  again.close()
})
async function open(t,args,capabilities) {
  const cfg=JSON.parse(require('./rtkx.cjs').run(['config',...args]))
  const client=new Client({name:'rtkx-v05',version:'1'},capabilities?{capabilities}:undefined)
  t.after(()=>client.close())
  await client.connect(new StdioClientTransport(cfg.mcpServers.rtkx))
  return client
}
test('root mode: list, outline, take exact rows and refuse secrets over MCP',async t=>{
  const root=tmp(t)
  fs.mkdirSync(path.join(root,'lib'))
  fs.writeFileSync(path.join(root,'lib','shop.py'),'class Shop:\n    def buy(self):\n        return 1\n\ndef main():\n    Shop().buy()\n')
  fs.writeFileSync(path.join(root,'.env'),'KEY=1\n')
  const client=await open(t,['--root',root,'--tools','compact','--meter','o200k_base'])
  const call=async a=>{const r=await client.callTool({name:'rtkx',arguments:a});return [r.content[0].text,r.isError]}
  const [status]=await call({op:'connect',usage:true})
  assert.equal(JSON.parse(status).root,path.basename(fs.realpathSync(root)))
  assert.match((await call({op:'capture'}))[0],/^1 files\nlib\/ shop\.py$/)
  const [out]=await call({op:'capture',file:'lib/shop.py',view:'outline'})
  assert.match(out,/\n1-3 class Shop:\n 2-3 def buy\(self\):\n5-6 def main\(\):$/)
  const id=out.split(' ')[0]
  assert.equal((await call({op:'recall',id,start:5,end:6}))[0],'def main():\n    Shop().buy()\n')
  const [err,isError]=await call({op:'capture',file:'.env'})
  assert.ok(isError)
  assert.match(err,/secret/)
  assert.ok((await call({op:'capture',file:'../x'}))[1])
  const usage=JSON.parse((await call({op:'connect',usage:true}))[0]).usage
  assert.equal(usage.captures,1)
  assert.ok(usage.savedBytes>=0&&Number.isInteger(usage.savedTokens))
})
test('MCP Apps hosts get an inline connect view, others keep plain text',async t=>{
  const plain=await open(t,['--tools','compact'])
  const tools=(await plain.listTools()).tools
  assert.deepEqual(tools.map(x=>x.name),['rtkx'])
  assert.ok(tools[0].inputSchema.properties.op.enum.includes('connect'))
  const caps={extensions:{'io.modelcontextprotocol/ui':{mimeTypes:[app.mime]}}}
  const rich=await open(t,['--tools','compact'],caps)
  const list=(await rich.listTools()).tools
  assert.deepEqual(list.map(x=>x.name),['rtkx','connect'])
  assert.equal(list[1]._meta.ui.resourceUri,app.uri)
  assert.ok(!list[0].inputSchema.properties.op.enum.includes('connect'))
  const {contents}=await rich.readResource({uri:app.uri})
  assert.equal(contents[0].mimeType,'text/html;profile=mcp-app')
  assert.match(contents[0].text,/ui\/initialize/)
  assert.ok(contents[0]._meta.ui.csp.resourceDomains.includes('https://github.com'))
  const res=await rich.callTool({name:'connect',arguments:{video:true}})
  assert.ok(!res.isError)
  assert.equal(res.structuredContent.clip,app.clip)
  assert.match(contents[0].text,/ui\/open-link/)
  const url=res.structuredContent.dashboard
  assert.equal(JSON.parse(res.content[0].text).dashboard,url)
  assert.equal((await fetch(url)).status,200)
  assert.equal((await (await fetch(url+'usage')).json()).temporary,true)
  assert.equal(JSON.parse(res.content[0].text).mcp,'ok')
})
test('compact tool definition stays small',async t=>{
  const enc=require('js-tiktoken').getEncoding('o200k_base')
  const root=tmp(t)
  const client=await open(t,['--root',root,'--tools','compact'])
  // The client keeps _meta for itself: the model receives name, description and schema.
  const tools=(await client.listTools()).tools
  assert.equal(tools[0]._meta["anthropic/alwaysLoad"],true)
  const tokens=enc.encode(JSON.stringify(tools.map(({_meta,...t})=>t)),[],[]).length
  assert.ok(tokens<=340,'tool definition '+tokens+' tokens')
  assert.ok(enc.encode(client.getInstructions(),[],[]).length<=90)
})
