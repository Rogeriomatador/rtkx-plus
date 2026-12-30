'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {Context}=require('./context.cjs'),{overview}=require('./codex-overview.cjs'),{auto,unpack}=require('./auto.cjs'),{tokenCount}=require('./token-counter.cjs')
const raw=Array.from({length:160},(_,i)=>'local function Feature_'+i+'(a, b)\n  local calculation = a + b + '+i+'\n  return calculation\nend\n').join('')
test('broad code overview smaller, next offset and exact named lookup preserved',async()=>{
 const c=new Context(),d=c.put(raw,'feature.luau'),base=await auto(d,{view:'auto'},null,tokenCount),small=await overview(c,d,{view:'auto'},260,null)
 assert(tokenCount(small)<=260);assert(tokenCount(small)<tokenCount(base));assert.match(small,/next=\d+/)
 const next=Number(/next=(\d+)/.exec(small)[1]),p=await overview(c,d,{view:'auto',offset:next},260,null);assert(tokenCount(p)<=260);assert.notEqual(p,small)
 assert.equal(await overview(c,d,{view:'auto',query:'Feature_15'},260,null),null)
 const named=await auto(d,{view:'auto',query:'Feature_15'},null,tokenCount);assert.match(named,/local function Feature_15/)
 console.log('overview benchmark',tokenCount(base),'->',tokenCount(small),'tokens first page')
})
test('unknown, logs, explicit limit and receipts untouched',async()=>{
 const c=new Context(),log=c.put('ERROR important\n'.repeat(500),'run.log'),d=c.put(raw,'feature.luau')
 assert.equal(await overview(c,log,{view:'auto'},260,null),null)
 for(const k of [{limit:100},{prior:'abc'},{since:'abc'},{fields:['x']},{query:'x'}])assert.equal(await overview(c,d,{view:'auto',...k},260,null),null)
 assert.equal(await overview(c,d,{view:'auto'},undefined,null),null)
})
test('table preserves all rows with explicit next continuation; unknown raw code uses exact recall',async()=>{
 const c=new Context(),rows=Array.from({length:120},(_,i)=>({name:'Thing_'+i,fullPath:'game.Workspace.Thing_'+i,className:'Part',payload:'unique data '+i+' orange pine apple chair floor'})),d=c.put(JSON.stringify(rows),'tree')
 let offset=0,found=[],pages=0
 do{const s=await overview(c,d,{view:'auto',offset},350,null);assert(tokenCount(s)<=350);const p=JSON.parse(s);found.push(...unpack(p));offset=p.next;pages++;assert(pages<=120)}while(offset!==undefined)
 assert.deepEqual(found,rows)
 const noise=Array.from({length:200},(_,i)=>'-- unstructured comment number '+i+' text here\n').join(''),x=c.put(noise,'comments.lua')
 const p=JSON.parse(await overview(c,x,{view:'auto'},350,null));assert(p.nextStart>1);assert.equal(p.text,c.show(x.id,1,p.end))
})
test('MCP auto overview cap applies only to broad inspection, no schema bloat',async t=>{
 const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js'),root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-auto-budget-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));fs.writeFileSync(path.join(root,'feature.luau'),raw)
 const cli=new Client({name:'auto-test',version:'1'});t.after(()=>cli.close());await cli.connect(new StdioClientTransport({command:process.execPath,args:[path.join(__dirname,'rtkx.cjs'),'mcp','--root',root,'--tools','compact'],env:{RTKX_CODEX_OVERVIEW_BUDGET:'260'}}))
 const {tools}=await cli.listTools();assert(tokenCount(JSON.stringify(tools.map(({_meta,...v})=>v)))<=340)
 const read=async(args)=>{const r=await cli.callTool({name:'rtkx',arguments:{op:'capture',file:'feature.luau',view:'auto',...args}});assert(!r.isError,JSON.stringify(r));return r.content[0].text}
 const p=await read({});assert(tokenCount(p)<=260);assert.match(p,/next=/)
 const name=await read({query:'Feature_15'});assert.match(name,/local function Feature_15/)
})
