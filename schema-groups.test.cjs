'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {groupedSchemas,expandGroups}=require('./schema-groups.cjs')
const {packTools,unpackTools}=require('./tool-catalog.cjs')
const schema=n=>({type:'object',properties:{query:{type:'string',description:'Preserve this exact description: '+n+' 🚀 '.repeat(12)},limit:{type:'integer',minimum:n}},required:['query'],additionalProperties:false,$defs:{ref:{type:'string'}}})
const tool=(i,n)=>({name:'tool_'+String(i).padStart(2,'0'),description:'collection '+i,inputSchema:schema(n),annotations:{readOnlyHint:i%2===0},custom:{schemaTable:'literal',schemaRows:[0],nullable:null}})
const fixture=[0,1,0,2,1,0,3,1].map((n,i)=>tool(i,n))
const pack=(tools,budget,offset=0,receipt,groups=true,count=Buffer.byteLength)=>packTools(JSON.stringify({tools,nextCursor:'next'}),'collection',budget,offset,receipt,true,undefined,{groups,count})
test('mixed dictionary preserves order, unique schemas, annotations, and nested metadata',()=>{
  const grouped=groupedSchemas(fixture)
  assert.equal(grouped.schemaTable.length,2)
  assert.deepEqual(grouped.schemaRows.map(r=>r[0]),[0,1,0,null,1,0,null,1])
  const restored=expandGroups(JSON.parse(JSON.stringify(grouped)))
  assert.deepEqual(restored,fixture)
  restored[0].inputSchema.properties.limit.minimum=999
  assert.equal(restored[2].inputSchema.properties.limit.minimum,0)
  assert.equal(groupedSchemas([tool(0,0),tool(1,1),tool(2,2)]),undefined)
  assert.equal(groupedSchemas([tool(0,0),tool(1,0),tool(2,0)]),undefined)
})
test('decoder refuses ambiguous, invalid, oversized and unused schema data',()=>{
  const group=groupedSchemas(fixture)
  assert.throws(()=>unpackTools({...group,tools:[]}),/Ambiguous/)
  for(const row of [[-1,{}],[99,{}],[1.5,{}],[0,{...fixture[0]}],[null,{name:'x'}]]){
    assert.throws(()=>expandGroups({...group,schemaRows:[row]}))
  }
  assert.throws(()=>expandGroups({...group,schemaRows:group.schemaRows.slice(0,1)}),/Unused/)
  assert.throws(()=>expandGroups({...group,schemaRows:[...group.schemaRows,group.schemaRows[0]]}),/duplicate/)
  assert.throws(()=>expandGroups({schemaTable:[{type:'object',description:'x'.repeat(70000)}],schemaRows:[[0,{name:'x'}]]}),/limit/)
  assert.throws(()=>expandGroups({schemaTable:[{type:'object',description:'x'.repeat(60000)}],schemaRows:Array.from({length:20},(_,i)=>[0,{name:'x'+i}])}),/limit/)
})
test('v2 selects measured representation only, and never reduces coverage at the same budget',()=>{
  const old=pack(fixture,16384,0,undefined,false),next=pack(fixture,16384)
  assert.deepEqual(unpackTools(JSON.parse(next)),fixture)
  assert.ok(Buffer.byteLength(next)<Buffer.byteLength(old))
  for(const budget of [700,1000,1400,2000,4000]){
    const before=JSON.parse(pack(fixture,budget,0,undefined,false)),after=JSON.parse(pack(fixture,budget))
    const a=unpackTools(after),b=unpackTools(before)
    assert.ok(a.length>=b.length)
    assert.deepEqual(a,fixture.slice(0,a.length))
    assert.ok(Buffer.byteLength(pack(fixture,budget))<=budget)
  }
})
test('full paged recovery does not expose schemas of omitted tools or accept stale catalog',()=>{
  let offset=0,receipt,all=[]
  do{
    const raw=pack(fixture,1000,offset,receipt),page=JSON.parse(raw)
    const tools=unpackTools(page)
    assert.ok(tools.length>0&&Buffer.byteLength(raw)<=1000)
    if(page.schemaTable)for(const s of page.schemaTable)assert.ok(tools.some(t=>JSON.stringify(t.inputSchema)===JSON.stringify(s)))
    all.push(...tools);offset=page.nextOffset;receipt=page.fingerprint
    assert.ok(page.sourceHasNext)
  }while(offset!==undefined)
  assert.deepEqual(all,fixture)
  assert.throws(()=>pack([...fixture,tool(9,3)],1000,1,receipt),/changed/)
})
test('v2 remains exact on 80 deterministic heterogeneous catalogs',()=>{
  let state=781
  const rnd=n=>((state=Math.imul(state,1664525)+1013904223>>>0)%n)
  for(let i=0;i<80;i++){
    const tools=Array.from({length:3+rnd(18)},(_,j)=>tool(j,rnd(7)))
    const a=pack(tools,16384,0,undefined,false),b=pack(tools,16384)
    assert.ok(Buffer.byteLength(b)<=Buffer.byteLength(a))
    assert.deepEqual(unpackTools(JSON.parse(b)),tools)
  }
})
