'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {plan,blocked,parseEvidence,packageManifest}=require('./scripts/validation-matrix.cjs'),pkg=require('./package.json')
test('validation matrix keeps local token jobs independent of MCP and Node 24',()=>{
 const ready={node24:false,sdk:false,tokenizer:true,parser:true},jobs=plan(ready,false),find=id=>jobs.find(j=>j.id===id)
 assert.deepEqual(blocked(find('tokens-counter'),ready),[]);assert.deepEqual(blocked(find('tokens-symbol'),ready),[])
 assert.deepEqual(blocked(find('tokens-core'),ready),['sdk','node24']);assert.deepEqual(blocked(find('package'),ready),[])
 assert.ok(blocked(find('consumer'),ready).length);assert.deepEqual(blocked(plan({},true).find(j=>j.id==='consumer'),{node24:true}),[]);assert.equal(new Set(jobs.map(j=>j.id)).size,jobs.length)
})
test('matrix refuses bytes, empty or unidentified benchmark evidence',()=>{
 for(const text of ['', '{}','{"unit":"UTF-8 bytes"}','{"unit":"bytes","encoding":"o200k_base"}','null','[]'])assert.throws(()=>parseEvidence(text,'json','core'))
 for(const text of ['{"unit":"o200k_base tokens","rows":[{}]}','{"reference":"js-tiktoken 1.0.21","cases":[{}]}','{"mode":"offline-direct-o200k_base","rows":[{}]}'])assert.throws(()=>parseEvidence(text,'json','core'))
 assert.throws(()=>parseEvidence('MCP report','text'));assert.throws(()=>parseEvidence('{"unit":"o200k_base"}','json'))
})
test('package contract detects missing, duplicate and private file entries',()=>{
 const files=[...new Set(['package.json','rtkx.cjs','token-counter.cjs','mcp.cjs','gateway/host.cjs','gateway/launch-reviewed.cjs','vendor/tree-sitter-luau.wasm','plugins/rtkx-plus/plugin.json','scripts/release-check.cjs','scripts/validation-matrix.cjs','scripts/benchmark-evidence.cjs',...plan({},false).filter(j=>j.id.startsWith('tokens-')).map(j=>j.file),...pkg.scripts.test.split(' ').slice(2)])].map(path=>({path}))
 const p={name:pkg.name,version:pkg.version,files,size:100,unpackedSize:200}
 assert.equal(packageManifest([p],pkg).files,files.length)
 for(const invalid of [files.slice(1),[...files,files[0]],[...files,{path:'.env'}],[...files,{path:'../escape'}],[...files,{path:'a/private.key'}]])assert.throws(()=>packageManifest([{...p,files:invalid}],pkg))
 assert.throws(()=>packageManifest([{...p,version:'wrong'}],pkg))
})
test('core contract rejects missing, duplicate, negative and inconsistent observations',()=>{
 const data={encoding:'o200k_base',cases:Array.from({length:23},(_,i)=>({id:'fixture-'+i,baselineTokens:7,candidateTokens:8,savedTokens:-1}))}
 const check=d=>parseEvidence(JSON.stringify(d),'json','core')
 assert.doesNotThrow(()=>check(data)) // fabricated fixture tests the validator only, never a measurement
 for(const mutate of [d=>d.cases.pop(),d=>d.cases[1]=d.cases[0],d=>d.cases[0].savedTokens=1,d=>d.cases[0].baselineTokens=-1,d=>delete d.cases[0].candidateTokens]){const copy=structuredClone(data);mutate(copy);assert.throws(()=>check(copy))}
})
test('nested phase coverage and sums are required',()=>{
 const data={unit:'o200k_base tokens',observations:Array.from({length:24},(_,i)=>({scenario:'fixture-'+i,mode:'direct',phases:['cold','warm','edited','lost'].map(phase=>({phase,calls:1,request:1,response:2,instructions:0,total:3}))}))}
 const check=d=>parseEvidence(JSON.stringify(d),'json','dependency');assert.doesNotThrow(()=>check(data))
 for(const mutate of [d=>d.observations[0].phases.pop(),d=>d.observations[0].phases[1].phase='cold',d=>d.observations[0].phases[0].total++]){const copy=structuredClone(data);mutate(copy);assert.throws(()=>check(copy))}
})
test('byte diagnostic is explicitly separated from release evidence',()=>{
 const data={unit:'UTF-8 bytes',rows:Array.from({length:12},(_,i)=>({catalogSize:i+1,reads:1,directCatalog:1,directTraffic:2,directTotal:3,gatewayCatalog:4,gatewayTraffic:5,gatewayTotal:9,directCalls:1,gatewayCalls:3,upstreamLaunches:1}))}
 assert.doesNotThrow(()=>require('./scripts/benchmark-evidence.cjs').validate('gateway',data,{bytes:true}));assert.throws(()=>parseEvidence(JSON.stringify(data),'json','gateway'))
})
test('MCP and counter contracts reject altered names, page sums and missing samples',()=>{
 const check=(id,d)=>parseEvidence(JSON.stringify(d),'json',id)
 const pack={encoding:'o200k_base',rows:['capture','search','file'].map(query=>({query,before:{tokens:2,calls:1,names:[query]},after:{tokens:1,calls:1,names:[query]}}))}
 assert.doesNotThrow(()=>check('pack-mcp',pack));pack.rows[0].after.names=['other'];assert.throws(()=>check('pack-mcp',pack))
 const skills={encoding:'o200k_base',rows:[{all:2,firstPage:1,returned:1,matched:2,total:3},...['Blender','token audits'].map(query=>({query,knownPath:2,discovery:1,discoverAndRead:3,readBoth:4}))]}
 assert.doesNotThrow(()=>check('skill-mcp',skills));skills.rows[1].discoverAndRead++;assert.throws(()=>check('skill-mcp',skills))
 const counter={encoding:'o200k_base',cases:Array.from({length:6},(_,i)=>({name:'fixture-'+i,bytes:1,tokens:1,repeats:1,samplesMs:{reference:[1,1,1,1,1],counter:[1,1,1,1,1]}}))}
 assert.doesNotThrow(()=>check('counter',counter));counter.cases[0].samplesMs.counter.pop();assert.throws(()=>check('counter',counter))
})
