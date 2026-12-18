'use strict'
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {workspace}=require('../workspace.cjs'),{run}=require('./local-plan.cjs'),{tokenCount}=require('../token-counter.cjs')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-plan-bench-')),out=[]
try{
 for(const scenario of ['sparse','dense','none']){
  const files=Array.from({length:6},(_,i)=>`file${i}.lua`),terms=['ALVO']
  for(const [i,f] of files.entries())fs.writeFileSync(path.join(root,f),Array.from({length:150},(_,j)=>`local value_${i}_${j} = ${j} -- ${(scenario==='dense'?j%8===0:scenario==='sparse'?j===91:false)?'ALVO':'rotina'}\r\n`).join(''))
  const raw=files.map(f=>fs.readFileSync(path.join(root,f),'utf8'))
  const expected=raw.flatMap((s,i)=>s.match(/[^\n]*\n|[^\n]+$/g).flatMap((text,j)=>text.includes('ALVO')?[{file:files[i],line:j+1,text}]:[]))
  const ws=workspace(root),plan={files,terms},first=run(ws,plan);assert.deepEqual(first.matches,expected)
  const direct=JSON.stringify({files,terms})+JSON.stringify(raw)
  const simple=JSON.stringify({files,terms})+JSON.stringify(expected)
  const batch=JSON.stringify(plan)+JSON.stringify(first)
  const leanPlan={...plan,includeDigests:false},lean=run(ws,leanPlan);assert.deepEqual(lean.matches,expected)
  const leanCost=tokenCount(JSON.stringify(leanPlan)+JSON.stringify(lean))
  const groupedPlan={...leanPlan,format:'grouped'},grouped=run(ws,groupedPlan)
  assert.deepEqual(grouped.groups.flatMap(([file,items])=>items.map(([line,text])=>({file,line,text}))),expected)
  const groupedCost=tokenCount(JSON.stringify(groupedPlan)+JSON.stringify(grouped))
  const autoPlan={...leanPlan,format:'auto'},automatic=run(ws,autoPlan)
  const decoded=automatic.groups?automatic.groups.flatMap(([file,items])=>items.map(([line,text])=>({file,line,text}))):automatic.matches
  assert.deepEqual(decoded,expected)
  const autoCost=tokenCount(JSON.stringify(autoPlan)+JSON.stringify(automatic))
  const samples=[];for(let i=0;i<21;i++){let t=performance.now();assert.deepEqual(run(ws,plan).matches,expected);if(i)samples.push(performance.now()-t)}
  samples.sort((a,b)=>a-b);out.push({scenario,matches:expected.length,direct:tokenCount(direct),simple:tokenCount(simple),batch:tokenCount(batch),lean:leanCost,grouped:groupedCost,auto:autoCost,medianMs:samples[10],rssMiB:process.memoryUsage().rss/1048576})
 }
 console.log(JSON.stringify({encoding:'o200k_base',scope:'Synthetic request and response text only; excludes model, schemas, tool transport, retries and total session.',out},null,2))
}finally{fs.rmSync(root,{recursive:true,force:true})}
