'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {squeeze}=require('./squeeze.cjs'),{answer}=require('./hook.cjs'),store=require('./fold-store.cjs'),{open}=require('./fold.cjs')
const log=n=>Array.from({length:n},(_,i)=>'10:0'+(i/60|0)+':'+String(i%60).padStart(2,'0')+'.12'+i%10+'  [Round] tick '+i+' ok - Server - Round:12')
test('rows that repeat or count up become one line, and an error between them stays',()=>{
  const rows=log(200);rows[90]="10:01:30.000  Round:42: attempt to index nil with 'Position'";const f=squeeze(rows.join('\n'));assert.ok(f.text.length<1200);assert.match(f.text,/attempt to index nil/);assert.match(f.text,/tick 0 /);assert.match(f.text,/tick 199 /);assert.equal(f.rows.join('\n'),rows.join('\n'))
})
test('numbers that say something new are never hidden',()=>{
  const rows=Array.from({length:200},(_,i)=>'Player'+i+' coins = '+(i*7919%613)+' level = '+(i*31%17)),f=squeeze(rows.join('\n'));const text=f?f.text:rows.join('\n');for(const [i,r] of rows.entries())assert.ok(text.includes('coins = '+(i*7919%613)),r)
})
test('the same start is written once, decimals lose only their tail, short or varied text stays',()=>{
  const words=['Door','Lamp','Bench','Gate','Sign','Tree','Rock'],rows=Array.from({length:120},(_,i)=>'Workspace.Map.District.North.'+words[i*5%7]+words[i*3%7]+' '+(i*1.234567891).toFixed(9)),f=squeeze(rows.join('\n'));assert.match(f.text,/^″/m);assert.doesNotMatch(f.text,/\d\.\d{4}/);assert.equal(squeeze('short'),null)
  assert.equal(squeeze(Array.from({length:80},(_,i)=>words.map(w=>w+(i*37%11)).sort(()=>(i%3)-1).join(' ')+' '+i*i).join('\n').slice(0,3000)),null)
})
test('the hook shortens the console, and the exact rows open again',async t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-short-'));t.after(()=>fs.rmSync(home,{recursive:true,force:true}));const text=log(150).join('\n'),e={session_id:'s',hook_event_name:'PostToolUse',tool_name:'mcp__Roblox_Studio__get_console_output',tool_input:{},tool_response:[{type:'text',text}]}
  const said=(await answer(e,{home})).updatedToolOutput[0].text,id=/short (F[0-9a-f]{6})/.exec(said)[1];assert.ok(said.length<1200);assert.equal((await open(store.get(id,{home}).split('\n'),'3:4')).text,'@3-4\n'+text.split('\n').slice(2,4).join('\n'));assert.equal(await answer(e,{home}),null)
})
