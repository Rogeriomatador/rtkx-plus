'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {start,snapshot}=require('./dashboard.cjs')
const {memory}=require('./memory.cjs')
function dir(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-usage-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  return root
}
test('dashboard is read only and isolates profiles and routes',async t=>{
  const root=dir(t)
  assert.throws(()=>snapshot('../x',root))
  const {server,url}=await start(['alice'],root)
  t.after(()=>server.close())
  assert.deepEqual((await (await fetch(url+'usage')).json()).rows,[])
  assert.deepEqual(fs.readdirSync(root),[])
  for(const file of ['','app.js','style.css'])assert.equal((await fetch(url+file)).status,200)
  for(const target of [url+'usage?profile=bob',url+'votes-bob.sqlite',new URL('/',url)])assert.equal((await fetch(target)).status,404)
  assert.equal((await fetch(url+'usage',{headers:{origin:'https://invalid.example'}})).status,404)
  assert.equal((await fetch(url+'usage',{method:'POST'})).status,404)
  const m=memory('alice',root),other=memory('bob',root)
  try{
    for(let i=0;i<2;i++)m.record({calls:1,requestTokens:10,replyTokens:30,sourceTokens:9},'capture','ranges')
    m.record({calls:1,requestTokens:4,replyTokens:3},'secret-query','private-mode')
    other.record({calls:1,requestTokens:999,replyTokens:87},'search','auto')
    const data=await (await fetch(url+'usage')).json()
    assert.equal(data.totals.requestTokens,24)
    assert.equal(data.rows.find(x=>x.op==='capture').calls,2)
    assert.doesNotMatch(JSON.stringify(data),/secret|private|bob|999/)
    m.clear()
    assert.deepEqual(snapshot('alice',root).rows,[])
    assert.equal(snapshot('bob',root).totals.requestTokens,999)
  }finally{m.close();other.close()}
})
test('real compact metered MCP writes the same tokens shown by usage, without source content',async t=>{
  const root=dir(t)
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
  const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
  const client=new Client({name:'local-usage',version:'1'})
  const env={...process.env,USERPROFILE:root,HOME:root}
  const file=path.join(root,'private.txt')
  fs.writeFileSync(file,'secret content')
  try{
    await client.connect(new StdioClientTransport({command:process.execPath,env,args:[require.resolve('./rtkx.cjs'),'mcp','--file',file,'--meter','o200k_base','--tools','compact','--memory','test']}))
    const call=async args=>(await client.callTool({name:'rtkx',arguments:args})).content[0].text
    assert.match(await call({op:'capture',file:'f1',view:'ranges',query:'1'}),/secret content/)
    const {usage}=JSON.parse(await call({op:'connect',usage:true}))
    const visual=JSON.parse(await call({op:'connect',video:true}))
    assert.match(visual.dashboard,/^http:[/][/]127[.]0[.]0[.]1:/)
    assert.equal(JSON.parse(await call({op:'connect',video:true})).dashboard,visual.dashboard)
    assert.equal(JSON.parse(await call({op:'connect'})).dashboard,undefined)
    assert.equal((await (await fetch(visual.dashboard+'usage')).json()).profile,'test')
    const result=snapshot('test',path.join(root,'.rtkx'))
    const row=result.rows.find(x=>x.op==='capture')
    assert.equal(row.mode,'ranges')
    assert.equal(row.req,usage.requestTokens)
    assert.equal(row.reply,usage.replyTokens)
    assert.equal(row.source,usage.sourceTokens)
    assert.doesNotMatch(JSON.stringify(result),/private|secret/)
  }finally{await client.close()}
})
test('notes persist across dashboard restarts and reject foreign origins and stale writes',async t=>{
  const root=dir(t)
  const open=async name=>{
    const {url,server}=await start([name],root)
    t.after(()=>server.close())
    return url
  }
  const url=await open('alpha')
  const note={title:'Example',type:'nota',body:'[[Other]] #test'}
  const save=(data,origin=new URL(url).origin)=>fetch(url+'note',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(data)})
  assert.equal((await save(note,'https://example.com')).status,404)
  assert.equal((await save({})).status,400)
  assert.equal((await save(note)).status,200)
  assert.equal((await save(note)).status,409)
  const read=async name=>(await fetch(await open(name)+'vault')).json()
  const [saved]=(await read('alpha')).notes
  assert.deepEqual([saved.title,saved.type,saved.body],[note.title,note.type,note.body])
  assert.deepEqual((await read('beta')).notes,[])
  assert.equal((await save({...note,body:'x',previous:'Example',rev:'stale'})).status,409)
  assert.equal((await save({...note,body:'x',previous:'Example',rev:saved.rev})).status,200)
  assert.equal((await save({remove:true,previous:'Example',rev:saved.rev})).status,409)
  assert.doesNotMatch(await (await fetch(url+'usage')).text(),/Example|Other/)
})
test('context follows links without duplicates, handles incoming references and respects token limits',()=>{
  const {noteContext}=require('./note-context.cjs')
  const notes=[
    {title:'Projeto',body:'Confira [[Interface]] e [[Dados]].'},
    {title:'Interface',body:'Menu azul com teclado. '.repeat(7)},
    {title:'Dados',body:'Banco local SQLite. Backup semanal nas quintas. [[Projeto]]'},
    {title:'Métricas',body:'Contagem do [[Projeto]] em UTC.'},
    ...Array.from({length:8},(_,i)=>({title:'Registro '+i,body:'Tarefa de exemplo '+i+' sem relação direta com a consulta.'}))
  ]
  const ref=require('js-tiktoken').getEncoding('o200k_base')
  const count=text=>ref.encode(text,[],[]).length
  const query={title:'Projeto',depth:2,budget:60}
  const chosen=noteContext(notes,{...query,priority:'sqlite'})
  assert.deepEqual(chosen.included,['Projeto','Dados'])
  assert.equal(chosen.tokens,count(chosen.text))
  assert.equal(chosen.baseline,count(notes.map(n=>'## '+n.title+'\n'+n.body).join('\n\n')))
  assert.deepEqual(chosen.over,['Interface'])
  assert.ok(chosen.outside.includes('Métricas'))
  assert.match(chosen.text,/quintas/)
  const reverse=noteContext(notes,{...query,backlinks:true,budget:500})
  assert.equal(reverse.included.length,4)
  assert.equal(noteContext(notes,{...query,depth:0}).included.length,1)
  assert.equal(noteContext(notes,{title:'Interface',budget:16}).text,'')
  assert.throws(()=>noteContext(notes,{...query,budget:-1}))
  assert.throws(()=>noteContext(notes,{...query,depth:4}))
  const limit=count('## Projeto\n'+notes[0].body+'\n\n## Interface\n'+notes[1].body)
  const normal=noteContext(notes,{...query,budget:limit})
  const ranked=noteContext(notes,{...query,budget:limit,priority:'sqlite'})
  assert.doesNotMatch(normal.text,/quintas/)
  assert.match(ranked.text,/quintas/)
  assert.ok(ranked.tokens<=limit)
  console.log('Synthetic graph', {baseline:chosen.baseline,selected:chosen.tokens,limit,normal:normal.tokens,ranked:ranked.tokens})
})

test('3D camera preserves depth and cursor coordinates through full rotations',()=>{
  const source=fs.readFileSync(path.join(__dirname,'dashboard','space.js'),'utf8')
  const {turn,compose,camera}=require('node:vm').runInNewContext(source+'\n;({turn,compose,camera})')
  const point=[125,-93,210]
  const identity=camera(turn(0,0),1)
  assert.ok(identity([10,0,200])[0]>identity([10,0,-200])[0])
  for(const axis of [0,1,2]){
    let q=turn(0,0)
    for(let i=0;i<360;i++){
      q=compose(turn(axis,Math.PI/180),q)
      const project=camera(q,2.4)
      const back=project.unproject(...project(point))
      back.forEach((v,j)=>assert.ok(Math.abs(v-point[j])<1e-8))
    }
    camera(q,1)(point).forEach((v,j)=>assert.ok(Math.abs(v-identity(point)[j])<1e-8))
  }
})

test('energy filaments are bounded, reproducible and stay on the moving cloud',()=>{
  const source=fs.readFileSync(path.join(__dirname,'dashboard','models.js'),'utf8')
  const {buildModel,filaments,surge}=require('node:vm').runInNewContext(source+'\n;({buildModel,filaments,surge})')
  const {cloud}=buildModel('energy')
  const links=filaments(cloud)
  assert.ok(links.length>100&&links.length<=240*6)
  assert.deepEqual(links,filaments(cloud))
  for(const [i,j] of links){
    assert.ok(i<j&&j<cloud.length)
    const p=cloud[i],a=surge(p,0),b=surge(p,1)
    assert.deepEqual(a,surge(p,0))
    assert.notDeepEqual(a,b)
    assert.ok(b.every(Number.isFinite))
    const ratio=Math.hypot(...b)/Math.hypot(...p.slice(0,3))
    assert.ok(ratio>.9&&ratio<1.1)
  }
})

test('coupe geometry is finite, reproducible and bounded for the particle renderer',()=>{
  const source=fs.readFileSync(path.join(__dirname,'dashboard','models.js'),'utf8')
  const build=require('node:vm').runInNewContext(source+'\n;buildModel')
  const car=build('car')
  assert.ok(car.cloud.length>=1000&&car.cloud.length<=7200)
  assert.deepEqual(car,build('car'))
  for(const p of [...car.lines.flat(),...car.cloud]){
    assert.ok(p.every(Number.isFinite))
    assert.ok(Math.hypot(...p.slice(0,3))<400)
  }
  for(const axis of [0,1,2]){
    const values=car.cloud.map(p=>p[axis])
    assert.ok(Math.max(...values)-Math.min(...values)>140)
  }
})
