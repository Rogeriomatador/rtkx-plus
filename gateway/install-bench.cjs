'use strict'
// Local configuration overhead only; no model, server launch, or tool traffic.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {performance}=require('node:perf_hooks'),{plan,verify,draftPolicy}=require('./install.cjs')
const {createDemo}=require('./demo.cjs')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-install-bench-'))
try{
  const demo=createDemo(path.join(root,'demo'),{hybrid:true})
  const tools=Array.from({length:8},(_,i)=>({name:'tool_'+i,description:'Synthetic fixture; not executed',inputSchema:{type:'object',properties:{},additionalProperties:false}}))
  fs.writeFileSync(path.join(root,'catalog.json'),JSON.stringify({tools}))
  const servers=Array.from({length:4},(_,i)=>({id:'server'+i,catalog:'catalog.json',launch:[process.execPath,require.resolve('./demo-server.cjs')]}))
  const manifest=path.join(root,'routes.json'),selection=path.join(root,'selection.json'),large=path.join(root,'large.json')
  fs.writeFileSync(manifest,JSON.stringify({servers}));fs.writeFileSync(selection,JSON.stringify(servers.flatMap(s=>tools.map(t=>({server:s.id,tool:t.name})))))
  draftPolicy(manifest,selection,large)
  const results=[]
  for(const file of [demo,large]){
    const expected=plan(file),times=[],verifyTimes=[]
    for(let i=0;i<100;i++){
      const start=performance.now(),p=plan(file);times.push(performance.now()-start);assert.deepEqual(p,expected)
      const start2=performance.now(),r=verify(file,p.receipt);verifyTimes.push(performance.now()-start2);assert.equal(r.receipt,p.receipt)
    }
    const median=a=>{const sorted=[...a].sort((x,y)=>x-y);return (sorted[49]+sorted[50])/2}
    results.push({actions:expected.options.reduce((n,o)=>n+o.actions.length,0),iterations:100,planMedianMs:median(times),verifyMedianMs:median(verifyTimes),configBytes:Buffer.byteLength(JSON.stringify(expected.config)),modelCalls:0})
  }
  console.log(JSON.stringify({node:process.version,platform:process.platform,scope:'Synthetic operator-local setup; no MCP process started; no model or token measurement.',results},null,2))
}finally{fs.rmSync(root,{recursive:true,force:true})}
