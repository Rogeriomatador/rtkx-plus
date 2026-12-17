'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {loadRoutes,findRoutes,routeSchema,routedBatch}=require('./mcp-router.cjs')
const tool={name:'inspect',description:'Inspect fixture',inputSchema:{type:'object',properties:{}}}
const other={...tool,description:'Inspect alternate fixture'}
function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-router-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const manifest=path.join(root,'manifest.json'),plan=path.join(root,'plan.json')
  const servers=['alpha','beta'].map(id=>({id,catalog:id+'.json',launch:[process.execPath,id]}))
  fs.writeFileSync(path.join(root,'alpha.json'),JSON.stringify({tools:[tool]}))
  fs.writeFileSync(path.join(root,'beta.json'),JSON.stringify({tools:[other]}))
  fs.writeFileSync(manifest,JSON.stringify({servers}))
  const steps=[{server:'alpha',name:'inspect',arguments:{n:1}},{server:'alpha',name:'inspect',arguments:{n:2}},
    {server:'beta',name:'inspect',arguments:{n:3}},{server:'alpha',name:'inspect',arguments:{n:4}}]
  fs.writeFileSync(plan,JSON.stringify(steps))
  return {root,manifest,plan,servers,steps,argv:[manifest,plan,'--execute']}
}
test('discovery separates identical names by alias, exact schema and fingerprint',t=>{
  const {manifest}=fixture(t),routes=loadRoutes(manifest)
  const page=findRoutes(routes,'inspect',1)
  assert.equal(page.matched,2);assert.equal(page.nextOffset,1)
  assert.deepEqual(page.hits,[['alpha','inspect','Inspect fixture']])
  assert.equal(findRoutes(routes,'beta/inspect').hits[0][0],'beta')
  assert.deepEqual(findRoutes(routes,'inspect',1,1).hits,[['beta','inspect','Inspect alternate fixture']])
  assert.deepEqual(routeSchema(routes,'beta','inspect').tool,other)
  assert.throws(()=>routeSchema(routes,'beta','inspect',page.sources[0].fingerprint),/changed/)
  assert.throws(()=>routeSchema(routes,'unknown','inspect'),/alias/)
})
test('routes preserve action order, reuse adjacent sessions and never fall back',async t=>{
  const {argv}=fixture(t),launches=[],calls=[],records=[]
  const open=async(launch,op)=>{
    const id=launch[2];launches.push(id)
    return op({callTool:async r=>{calls.push([id,r.arguments.n]);return {content:[{type:'text',text:id}]}}},async()=>({tools:[id==='alpha'?tool:other]}))
  }
  const result=await routedBatch(argv,{open,emit:r=>records.push(r)})
  assert.deepEqual(launches,['alpha','beta','alpha'])
  assert.deepEqual(calls,[['alpha',1],['alpha',2],['beta',3],['alpha',4]])
  assert.equal(result.launches,3)
  assert.deepEqual(records.slice(0,4).map(r=>r.server),['alpha','alpha','beta','alpha'])
})
test('preflight rejects invalid late route before any process launch',async t=>{
  const {argv,plan,steps,manifest,servers}=fixture(t)
  let opens=0
  const open=async()=>{opens++;throw Error('unexpected')}
  await assert.rejects(routedBatch(argv.slice(0,2),{open}),/--execute/)
  fs.writeFileSync(plan,JSON.stringify([...steps,{server:'missing',name:'inspect',arguments:{}}]))
  await assert.rejects(routedBatch(argv,{open}),/Unknown/)
  fs.writeFileSync(plan,JSON.stringify(steps))
  servers[1].launch=[path.join(path.dirname(manifest),'missing-executable')]
  fs.writeFileSync(manifest,JSON.stringify({servers}))
  await assert.rejects(routedBatch(argv,{open}))
  assert.equal(opens,0)
})
test('error on second server stops entire plan and preserves prior replies',async t=>{
  const {argv}=fixture(t),records=[],launches=[]
  const open=async(launch,op)=>{
    const id=launch[2];launches.push(id)
    return op({callTool:async()=>({content:[{type:'text',text:id}],...(id==='beta'?{isError:true}:{})})},
      async()=>({tools:[id==='alpha'?tool:other]}))
  }
  const result=await routedBatch(argv,{open,compact:true,emit:r=>records.push(r)})
  assert.equal(result.status,'stopped');assert.equal(result.completed,3)
  assert.deepEqual(launches,['alpha','beta'])
  assert.equal(records[2].result.isError,true)
})
test('CLI calls two real local stdio servers with colliding tool names',async t=>{
  const {root,manifest,plan,servers}=fixture(t)
  const {discover}=require('./mcp-discovery.cjs')
  const launch=[process.execPath,require.resolve('./rtkx.cjs'),'mcp','--tools','compact']
  const saved=JSON.stringify(await discover(['--',...launch]))
  for(const s of servers){s.launch=launch;fs.writeFileSync(path.join(root,s.catalog),saved)}
  fs.writeFileSync(manifest,JSON.stringify({servers}))
  fs.writeFileSync(plan,JSON.stringify([{server:'alpha',name:'rtkx',arguments:{op:'connect'}},{server:'beta',name:'rtkx',arguments:{op:'connect'}}]))
  const {run}=require('./rtkx.cjs')
  assert.equal(JSON.parse(run(['routes-find',manifest,'rtkx'])).matched,2)
  assert.equal(JSON.parse(run(['routes-schema',manifest,'beta','rtkx'])).tool.name,'rtkx')
  const raw=require('node:child_process').execFileSync(process.execPath,[require.resolve('./rtkx.cjs'),'mcp-route',manifest,plan,'--execute'],{encoding:'utf8',timeout:70000})
  const out=raw.trim().split(/\r?\n/).map(JSON.parse)
  assert.deepEqual(out.slice(0,2).map(r=>r.server),['alpha','beta'])
  assert.ok(out.slice(0,2).every(r=>JSON.parse(r.result.content[0].text).mcp==='ok'))
  assert.equal(out[2].launches,2)
})
