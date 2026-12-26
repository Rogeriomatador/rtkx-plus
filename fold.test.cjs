'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {fold,open,shorten}=require('./fold.cjs'),store=require('./fold-store.cjs'),{answer}=require('./hook.cjs')
const temp=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-fold-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}
const body=(n,name)=>Array.from({length:n},(_,i)=>'\tlocal '+name+i+' = '+i+' -- step').join('\n')
const script=(label,n=10)=>'-- '+label+'\nlocal M = {}\nlocal LIMIT = 40\n'+Array.from({length:n},(_,i)=>'function M.'+label+i+'(a: number, b: string?): boolean\n'+body(24,'v'+i+'_')+'\n\treturn if a > 1 then true else false\nend\n').join('')+'local function tiny(x)\n\treturn x\nend\nreturn M'
const numbered=s=>s.split('\n').map((r,i)=>String(i+1).padStart(6)+'→'+r).join('\n')
test('signatures, constants and short functions stay, long bodies close, and nothing is invented',async()=>{
  const text=script('Door'),f=await fold(text),rows=text.split('\n')
  assert.match(f.text,/^function M\.Door0\(a: number, b: string\?\): boolean ⋯5-30$/m)
  assert.match(f.text,/local LIMIT = 40/);assert.match(f.text,/local function tiny\(x\)\n\treturn x\nend/);assert.equal(f.folded,10)
  // Shown rows plus hidden ranges give back the original, row by row.
  const back=[]
  for(const row of f.text.split('\n')){const m=/^(.*?) ?⋯(\d+)-(\d+)$/.exec(row);if(m){if(m[1])back.push(m[1]);assert.equal(back.length,m[2]-1);back.push(...rows.slice(m[2]-1,m[3]))}else back.push(row)}
  assert.equal(back.join('\n'),text)
})
test('bodies open by short name, full name, method or rows, exact and merged',async()=>{
  const text=script('Gate')+'\nfunction Hud:Show(x)\n'+body(12,'h')+'\nend',rows=text.split('\n')
  const o=await open(rows,'Gate1,M.Gate2,Hud.Show,1:2,2:3,Nope')
  assert.deepEqual(o.missing,['Nope']);assert.ok(o.text.startsWith('@1-3\n-- Gate\n'))
  assert.ok(o.text.includes(rows.slice(30,57).join('\n')));assert.match(o.text,/function Hud:Show\(x\)/)
  await assert.rejects(open(rows,''),/names or rows/)
})
test('several scripts in one print keep their separators and a large function shows its inner ones',async()=>{
  const inner='function Hud.new(ctx)\n'+body(30,'a')+'\n\tlocal function refresh(dt)\n'+body(20,'b')+'\n\tend\n'+body(30,'c')+'\nend'
  const f=await fold('=====Hud\n'+inner+'\n=====Shop\n'+script('Shop',2))
  assert.match(f.text,/^=====Hud$/m);assert.match(f.text,/^=====Shop$/m)
  assert.match(f.text,/function Hud\.new\(ctx\) ⋯3-32\n\tlocal function refresh\(dt\) ⋯34-/)
})
test('small texts, chosen rows, partial reads, other languages and data stay as they are',async()=>{
  assert.equal(await shorten(script('A',2)),null)
  assert.equal(await shorten(script('A').split('\n').map((r,i)=>(i+1)+': '+r).join('\n')),null)
  assert.equal(await shorten(script('A').split('\n').map((r,i)=>String(i+200).padStart(6)+'→'+r).join('\n')),null)
  assert.equal(await shorten('local T = {\n'+'\t{ id = 1, name = "x" },\n'.repeat(400)+'}\nreturn T'),null)
  assert.ok(await shorten(numbered(script('A'))))
})
test('the hook replaces only a Studio script, repeats whole, and starts again after a compaction',async t=>{
  const home=temp(t),text=numbered(script('Ball')),image={type:'image',source:{type:'base64',media_type:'image/png',data:'AA=='}}
  const event=(extra={})=>({session_id:'s',hook_event_name:'PostToolUse',tool_name:'mcp__Roblox_Studio__script_read',tool_input:{},tool_response:[{type:'text',text},image],...extra})
  const one=await answer(event(),{home}),said=one.updatedToolOutput[0].text,id=/fold (F[0-9a-f]{6})/.exec(said)[1]
  assert.ok(said.length<text.length*0.4);assert.deepEqual(one.updatedToolOutput[1],image);assert.equal(one.additionalContext,undefined)
  assert.equal(await answer(event(),{home}),null,'the second time is a request for the whole text')
  assert.ok(await answer(event({agent_id:'a1'}),{home}),'a subagent has its own context')
  assert.equal(await answer({session_id:'s',hook_event_name:'SessionStart',source:'compact'},{home}),null)
  assert.ok(await answer(event(),{home}))
  assert.equal(store.get(id,{home}),script('Ball'));assert.throws(()=>store.get('F000000',{home}),/no longer kept/);assert.equal(store.get('../x',{home}),null)
  assert.equal(await answer(event({tool_name:'mcp__other__write'}),{home}),null)
  assert.equal(await answer(event({tool_response:'text'}),{home}),null)
  const n=store.totals({home,days:7});assert.equal(n.folds,3);assert.ok(n.after<n.before/2)
})
