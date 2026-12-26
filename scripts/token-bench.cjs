'use strict'
// Fixed synthetic workloads. Never inspect the caller's working tree or send data.
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {tokenCount:count,fitSearch,fitAdaptive,unpackSearch}=require('../context-governor.cjs')
const {encode,encodeAdaptive,expand}=require('../response-codec.cjs')
const {Context}=require('../context.cjs')
const {auto,unpack}=require('../auto.cjs')
const {records}=require('../records.cjs')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const version=require('../package.json').version
const json=JSON.stringify
const times=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const parent='a330b30670b2c6a0bbf66bb5d8eda5ba60bda56f'
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8').replaceAll('\r\n','\n')
const total=cost=>cost.request+cost.reply
const cost=()=>({request:0,reply:0,calls:0})
function compare(id,scope,baseline,candidate,other={}){
  return {id,scope,baselineTokens:baseline,candidateTokens:candidate,savedTokens:baseline-candidate,...other}
}
function packets(){
  const events=times(246,i=>[0,31,120,201,245].includes(i)?'Error '+i+' at file.js:2\r\n':
    ['build ok\n','process ok\n','done\n'][i%3]).join('')
  const scenarios={
    alternating:'Error 712: ação não concluída 😃\r\n  at index.js:921\r\n'.repeat(96),
    exceptions:events,
    numbered:times(180,i=>'task-02/🚚 #'+String(107+i).padStart(5,'0')+' OK\r\n').join(''),
    columns:json(times(160,i=>({id:700-i*2,state:['go','hold','ok'][i%3],name:'item '+i+' / avaliação'}))),
    irregular:json([{active:true},{id:5,flag:null},{}]),
    short:'ok'
  }
  return Object.entries(scenarios).map(([name,text])=>{
    const raw=json({content:[{type:'text',text}]}),base=encode(raw),candidate=encodeAdaptive(raw)
    assert.equal(expand(base),raw)
    assert.equal(expand(candidate),raw)
    assert.ok(count(candidate)<=count(base))
    return compare('packet-'+name,'v1-to-adaptive',count(base),count(candidate),{rawTokens:count(raw)})
  })
}
function searches(){
  const hit=(file,line,preview)=>({file,line,preview})
  const tasks={
    adjacent:times(100,i=>hit('src/state.js',i+1,'return compare(this.A, this.B)')),
    distributed:times(80,i=>hit('packages/runtime/controllers/model-'+i+'.luau',3+i,'return getCurrentState(player)')),
    irregular:times(38,i=>hit('local.js',1+i*7,'const n'+i+' = compute('+i*i+')')),
    empty:[]
  }
  return Object.entries(tasks).map(([name,hits])=>{
    const data={hits,files:new Set(hits.map(x=>x.file)).size,bytes:4096,skipped:0,complete:true,reason:null,offset:0}
    const a=fitSearch(data,32768),b=fitAdaptive(data,32768)
    for(const x of [a,b]){
      assert.equal(x.omitted,0)
      assert.deepEqual(unpackSearch(JSON.parse(x.text)),hits)
    }
    assert.ok(b.tokens<=a.tokens)
    return compare('search-'+name,'budgeted-to-auto',a.tokens,b.tokens,{hits:hits.length,format:b.format})
  })
}
async function tables(){
  const tree=times(200,i=>({fullPath:'Workspace.Sets.Part'+i,name:'Part'+i,parentName:'Sets',
    className:i%2?'MeshPart':'Part',id:i+300}))
  const scene=times(123,i=>({name:'Mesh'+String(i).padStart(3,'0'),materials:['metal'],faces:i*8+6,type:'MESH'}))
  const jobs=times(300,i=>({id:1000+i,job:'task-'+String(17+i).padStart(4,'0')+' done',state:i===217?'error':'ok'}))
  const scenarios=[
    ['tree','scene.json','Note: truncated\n'+json(tree),tree],
    ['blender','scene.json','RTKX_BLENDER_REPORT '+json({objects_shown:scene,objects_omitted:2}),scene],
    ['jobs','jobs.jsonl',jobs.map(x=>json(x)).join('\n'),jobs],
    ['single','small.json','[{"ok":true}]',[{ok:true}]]
  ]
  const result=[]
  for(const [name,file,raw,rows] of scenarios){
    const d=new Context().put(raw,file)
    const candidate=await records(d),page=JSON.parse(candidate)
    assert.deepEqual(unpack(page),rows)
    assert.equal(page.next,undefined)
    assert.equal(page.n,rows.length)
    const isScene=d.type!=='lines'
    const base=isScene?await auto(d,{},null,count):raw
    if(isScene){
      const old=JSON.parse(base)
      assert.deepEqual(unpack(old),rows)
      assert.deepEqual(old.header,page.header)
      assert.equal(old.warning,page.warning)
    }else if(name==='jobs')assert.equal(await auto(d,{}),candidate)
    else assert.ok((await auto(d,{})).endsWith(' raw\n'+raw))
    result.push(compare('records-'+name,isScene?'auto-to-records':'source-to-records',
      count(base),count(candidate),{rows:rows.length,rawTokens:count(raw)}))
  }
  return result
}

async function exchanges(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-synthetic-'))
  const client=new Client({name:'rtkx-token-bench',version:'1'})
  const file='sample.txt'
  const lines=times(64,i=>'const field'+String(i+1).padStart(2,'0')+' = '+(i+17)+'\r\n')
  const input=lines.join(''),rows=times(8,i=>1+i*8)
  const stableId=new Context().put(input,file).id
  const actual=cost()
  let id
  const invoke=async (args,meter,changedId)=>{
    const request={name:'rtkx',arguments:args}
    const r=await client.callTool(request)
    const text=r.content[0].text
    assert.ok(!r.isError,text)
    actual.calls++
    actual.request+=count(json(request))
    actual.reply+=count(text)
    if(!id)id=text.split(' ')[0]
    assert.match(id,/^[a-f0-9]{16}$/)
    // The live ID includes a temporary absolute path. Normalize only that ID
    // when measuring portable numbers. Check the unmodified exchange too.
    meter.calls++
    meter.request+=count(json(request).replaceAll(id,stableId))
    if(changedId){
      const live=JSON.parse(text).id
      assert.match(live,/^[a-f0-9]{16}$/)
      assert.notEqual(live,id)
      meter.reply+=count(text.replaceAll(live,changedId))
    }else meter.reply+=count(text.replaceAll(id,stableId))
    return text
  }
  const result=[]
  try{
    fs.writeFileSync(path.join(root,file),input)
    const cfg=JSON.parse(require('../rtkx.cjs').run(['config','--root',root,'--tools','compact','--meter','o200k_base']))
    await client.connect(new StdioClientTransport(cfg.mcpServers.rtkx))
    assert.equal(client.getServerVersion().version,version)
    // What the model receives: clients keep _meta for themselves.
    const tools=json((await client.listTools()).tools.map(({_meta,...t})=>t))
    const prompt=(await client.getPrompt({name:'connect-rtkx'})).messages[0].content.text
    result.push(compare('compact-tools','beta2-discovery',333,count(tools)))
    result.push(compare('connect-prompt','beta2-instructions',582,count(prompt)))
    for(const [name,selection] of [['fresh',rows],['cached',rows],['single',[rows[0]]]]){
      const before=cost(),after=cost()
      for(const n of selection){
        const expected=lines[n-1]
        if(name==='fresh'&&n===1){
          const text=await invoke({op:'capture',file,query:'field01',take:1},before)
          assert.equal(text.slice(text.indexOf('\n')+1),expected)
          assert.ok(text.includes('rows 1-1'))
        }else assert.equal(await invoke({op:'recall',id,start:n},before),expected)
      }
      const query=selection.join(',')
      const args=name==='fresh'?{op:'capture',file,view:'ranges',query}:{op:'recall',id,format:'ranges',query}
      const page=JSON.parse(await invoke(args,after))
      assert.equal(page.id,id)
      assert.deepEqual(page.ranges,selection.map(n=>[n,n,lines[n-1]]))
      result.push(compare('ranges-'+name,'requests-and-replies',total(before),total(after),{before,after}))
    }
    // Compare repeat exchanges only. Both already have the same initial page.
    const args={op:'capture',file,view:'ranges',query:'3:12,21:30,51:60'}
    const initial=JSON.parse(await invoke(args,cost()))
    assert.equal(initial.id,id)
    for(const [name,row] of [['outside',64],['inside',12]]){
      const before=cost(),after=cost()
      const edited=lines.with(row-1,'const changed = 1\r\n').join('')
      fs.writeFileSync(path.join(root,file),edited)
      const nextId=new Context().put(edited,file).id
      const check=JSON.parse(await invoke({...args,since:id},after,nextId))
      const full=JSON.parse(await invoke(args,before,nextId))
      assert.equal(check.id,full.id)
      if(name==='outside'){
        assert.deepEqual(check,{id:full.id,viewUnchanged:true,sourceChanged:true})
        assert.deepEqual(initial.ranges,full.ranges)
      }else{
        assert.notDeepEqual(initial.ranges,full.ranges)
        assert.deepEqual(check,full)
      }
      result.push(compare('recheck-'+name,'requests-and-replies',total(before),total(after),{before,after}))
    }
    const usage=JSON.parse((await client.callTool({name:'rtkx',arguments:{op:'connect',usage:true}})).content[0].text).usage
    assert.deepEqual(actual,{calls:usage.calls,request:usage.requestTokens,reply:usage.replyTokens})
    return result
  }finally{
    try{await client.close()}finally{fs.rmSync(root,{recursive:true,force:true})}
  }
}
async function report(){
  const cases=[...packets(),...searches(),...await tables(),...await exchanges(),
    compare('agents','beta2-instructions',1337,count(read('AGENTS.md'))),
    compare('skill','beta2-instructions',1111,count(read('skills/rtkx/SKILL.md')))]
  return {version,encoding:'o200k_base',synthetic:true,instructionsBaseline:parent,cases}
}
function brief(data){
  return [data.version+' '+data.encoding+' synthetic | baseline -> candidate | separate tasks',
    ...data.cases.map(c=>c.id+' '+c.baselineTokens+' -> '+c.candidateTokens)].join('\n')
}
async function command(args,print=console.log){
  if(args.length&&!(args.length===1&&args[0]==='--brief'))
    throw Error('Use token-bench [--brief]. Local synthetic cases only.')
  const data=await report()
  print(args.length?brief(data):json(data,null,2))
}
if(require.main===module)command(process.argv.slice(2)).catch(e=>{console.error(e);process.exitCode=1})
module.exports={report,command,brief}
