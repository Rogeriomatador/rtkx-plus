'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {measure}=require('./research/session-cost.cjs')
const {plan}=require('./evidence-budget.cjs')
const {readText}=require('./source-reader.cjs'),{workspace}=require('./workspace.cjs')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const start={type:'turn.started'},done={type:'turn.completed',usage:{input_tokens:120,cached_input_tokens:95,output_tokens:20,reasoning_output_tokens:8}}
const reply={type:'item.completed',item:{type:'agent_message',text:'["ok"]'}}
test('multiple turns include replay but cache and reasoning are subsets',()=>{
 const r=measure([start,done,start,reply,done],['ok'],0)
 assert.equal(r.total,280);assert.equal(r.cached,190);assert.equal(r.reasoning,16);assert.ok(r.correct)
 const a=plan([],{budget:500,priorUsage:r,reserve:10,history:['next']})
 assert.equal(a.total,280+10+1+a.tokens)
 assert.throws(()=>plan([],{budget:279,priorUsage:r}),/exhausted/)
})
test('partial traces retain known usage without asserting totals or reusing budgets',()=>{
 const r=measure([start,done,start],[],1)
 assert.equal(r.total,null);assert.equal(r.known,140)
 assert.throws(()=>plan([],{budget:500,priorUsage:r}),/Incomplete/)
 assert.throws(()=>measure([done],[],0))
 assert.throws(()=>measure([start,{...done,usage:{...done.usage,cached_input_tokens:121}}],[],0))
})
test('failed tool is charged once even on incorrect response',()=>{
 const tool={type:'item.completed',item:{id:'1',type:'mcp_tool_call',status:'failed'}}
 const r=measure([start,tool,reply,done],['wrong'],0)
 assert.equal(r.total,140);assert.equal(r.correct,false);assert.equal(r.errors,1)
 assert.throws(()=>measure([start,tool,tool,done],[],0))
})
test('minimum reference savings and tight optional budgets',()=>{
 const rows=['a','b'].map(id=>({id,text:'repetição '.repeat(100)}))
 const a=plan(rows,{budget:5000})
 assert.equal(plan(rows,{budget:5000,allowReferences:true,minSavings:5000}).wire,a.wire)
 assert.throws(()=>plan([],{budget:10,minSavings:0}))
 const mixed=[...rows,{id:'c',text:'extra '.repeat(200),required:false}]
 assert.throws(()=>plan(mixed,{budget:a.total}),/Required/)
 const r=plan(mixed,{budget:a.total+5})
 assert.deepEqual(JSON.parse(r.wire).deferred,['c'])
})
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-canonical-'))
 const prev=process.env.RTKX_FUSED_READ
 t.after(()=>{if(prev===undefined)delete process.env.RTKX_FUSED_READ;else process.env.RTKX_FUSED_READ=prev
 fs.rmSync(root,{recursive:true,force:true})})
 const ws=workspace(root)
 fs.writeFileSync(path.join(root,'a'),'ab')
 return {root,ws}
}
test('combined read preserves path, bounds, content and custom resolver policy',t=>{
 const {root,ws}=fixture(t)
 process.env.RTKX_FUSED_READ='0'
 const baseline=readText(ws,'a',2)
 process.env.RTKX_FUSED_READ='1'
 assert.deepEqual(readText(ws,'a',2),baseline)
 fs.writeFileSync(path.join(root,'.env'),'ab')
 assert.throws(()=>readText(ws,'.env',2),/Blocked/)
 for(const file of ['../a','a/../a','a:stream','./a'])assert.throws(()=>readText(ws,file,2))
 assert.throws(()=>readText(ws,'a',1),/budget/)
 fs.writeFileSync(path.join(root,'a'),Buffer.from([0xff]))
 assert.throws(()=>readText(ws,'a',2),/UTF-8/)
 ws.resolve=()=>{throw Error('custom restriction')}
 assert.throws(()=>readText(ws,'a',2),/custom restriction/)
})
test('directory junction cannot escape workspace during combined read',t=>{
 const {root,ws}=fixture(t)
 process.env.RTKX_FUSED_READ='1'
 fs.mkdirSync(path.join(root,'inside'))
 fs.writeFileSync(path.join(root,'inside','x'),'ok')
 fs.symlinkSync(path.join(root,'inside'),path.join(root,'alias'),'junction')
 assert.throws(()=>readText(ws,'alias/x',2))
 const sibling=fixture(t)
 fs.symlinkSync(sibling.root,path.join(root,'outside'),'junction')
 assert.throws(()=>readText(ws,'outside/a',2),/Outside/)
})
