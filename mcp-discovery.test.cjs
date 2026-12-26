'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {collectTools,discover}=require('./mcp-discovery.cjs')
const tool=name=>({name,inputSchema:{type:'object',properties:{}}})
test('follows all cursors and returns intact definitions',async()=>{
  const seen=[]
  const result=await collectTools(async c=>{
    seen.push(c)
    return c===undefined?{tools:[tool('one')],nextCursor:'p2'}:{tools:[tool('two')]}
  })
  assert.deepEqual(seen,[undefined,'p2'])
  assert.deepEqual(result,{tools:[tool('one'),tool('two')]})
})
test('rejects cursor loops, duplicate definitions, oversized catalogs and incomplete pagination',async()=>{
  await assert.rejects(collectTools(async()=>({tools:[],nextCursor:'same'})),/cursor/)
  await assert.rejects(collectTools(async c=>({tools:[tool('same')],...(c?{}:{nextCursor:'p'})})),/Duplicate/)
  await assert.rejects(collectTools(async()=>({tools:[{...tool('large'),description:'x'.repeat(1048576)}]})),/1 MiB/)
  await assert.rejects(collectTools(async()=>({tools:[],nextCursor:'p'}),{maxPages:1}),/page cap/)
  await assert.rejects(collectTools(async()=>({tools:[],nextCursor:123})),/cursor/)
})
test('refuses implicit or relative process launch',async()=>{
  for(const args of [[],['node'],['--','node'],['--']])await assert.rejects(discover(args),/ABSOLUTE_EXECUTABLE/)
})
test('CLI discovers a real stdio MCP server without tool calls',async()=>{
  const {execFileSync}=require('node:child_process')
  const raw=execFileSync(process.execPath,[require.resolve('./rtkx.cjs'),'mcp-discover','--',process.execPath,require.resolve('./rtkx.cjs'),'mcp','--tools','compact'],{encoding:'utf8',timeout:40000})
  const result=JSON.parse(raw)
  assert.deepEqual(result.tools.map(t=>t.name),['rtkx'])
  assert.ok(result.tools[0].inputSchema.properties.op.enum.includes('connect'))
  const {findTools,toolSchema}=require('./tool-catalog.cjs')
  const page=findTools(raw,'rtkx')
  assert.equal(page.total,1)
  assert.deepEqual(toolSchema(raw,'rtkx',page.fingerprint).tool,result.tools[0])
})
