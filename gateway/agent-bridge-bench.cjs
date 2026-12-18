'use strict'
// Benchmark the local compatibility check; not an agent or token benchmark.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {performance}=require('node:perf_hooks')
const {createDemo}=require('./demo.cjs'),{plan,verify}=require('./install.cjs')
const {check,checkContract,expectedFor}=require('./agent-bridge.cjs'),{gatewayReply}=require('./host.cjs')
const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)]
async function main(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-agent-bench-')),results=[]
  try{
    for(const count of [2,16]){
      const file=createDemo(path.join(root,String(count)),{hybrid:true}),policy=JSON.parse(fs.readFileSync(file))
      if(count>2){const sample=policy.options[0];for(let i=2;i<count;i++)policy.options.push({...sample,id:'option-'+i,title:'Opção '+i});policy.profiles[1].options=policy.options.map(o=>o.id);fs.writeFileSync(file,JSON.stringify(policy))}
      const receipt=plan(file).receipt,expected=expectedFor(verify(file,receipt).policy),peer={info:()=>({name:'rtkx-gateway',version:'offline'}),list:()=>({tools:expected.tools}),menu:r=>gatewayReply(expected.session,r.name,r.arguments)}
      const full=[],warm=[],plain=[];let report
      for(let i=0;i<105;i++){
        let start=performance.now();const a=await check(file,receipt),aTime=performance.now()-start
        start=performance.now();const b=await checkContract(expected,peer),bTime=performance.now()-start
        start=performance.now();const c=await gatewayReply(expected.session,'gateway_menu',{}),cTime=performance.now()-start
        assert.deepEqual(a.measured,b.measured);assert.deepEqual(JSON.parse(c.content[0].text),expected.menu);assert.equal(a.optionCount,count)
        report=a;if(i>=5){full.push(aTime);warm.push(bTime);plain.push(cTime)}
      }
      results.push({options:count,iterations:100,medianMs:{reviewAndCheck:median(full),contractOnly:median(warm),menuOnly:median(plain)},measured:report.measured,instructionsBytes:report.instructionsBytes})
    }
    console.log(JSON.stringify({node:process.version,mode:'in-process',warmupPerCase:5,measuredOperations:600,results,note:'No transport, no external server, no model, no token or billing measurements.'},null,2))
  }finally{fs.rmSync(root,{recursive:true,force:true})}
}
main().catch(e=>{console.error(e);process.exitCode=1})
