'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {Context}=require('./context.cjs')
const {auto,unpack}=require('./auto.cjs')
const {evidence}=require('./evidence.cjs')
const {records}=require('./records.cjs')
const godot=require('./godot.cjs')
const {workspace,automaticRoot}=require('./workspace.cjs')
const doc=(label,raw)=>new Context().put(raw,label)
const gd=[
  'class_name Player extends "res://base.gd"','','signal died(reason)','enum State {','\tIDLE,','\tRUN,','}',
  '@export var hp: int = 100:','\tset(v):','\t\thp = v','@export_group("Move")','const BULLET = preload("res://bullet.tscn") # func fake():','',
  '@rpc("any_peer", "call_local")','func hit(','\tamount: int,','\tfrom: Node',') -> void:','\tvar text = """','func inside_string():','"""',
  '# dedented comment','\thp -= amount','\tvar local = 1','','func _ready(): pass','class Inner:','\tfunc run():','\t\thit(1, null)','','\tfunc _ready():','\t\tpass',''].join('\n')
test('GDScript scan keeps multi-line members whole and ignores strings, comments and locals',async()=>{
  const d=doc('player.gd',gd),{items,partial}=godot.script(d)
  assert.equal(partial,false)
  const at=n=>{const i=items.find(i=>i.name===n);return i&&[i.row,i.end]}
  assert.deepEqual(at('State'),[4,7])
  assert.deepEqual(at('hp'),[8,10])
  assert.deepEqual(at('hit'),[14,24])
  assert.deepEqual(at('Inner.run'),[28,29])
  for(const n of ['fake','inside_string','local','text'])assert.equal(at(n),undefined)
  assert.equal((await auto(d,{query:'hit'})).split('\n').slice(1).join('\n'),gd.split('\n').slice(13,24).join('\n')+'\n')
  assert.match(await auto(d,{query:'_ready'}),/rows 26-26/)
  assert.match(await auto(d,{query:'Inner._ready'}),/rows 31-32/)
  await assert.rejects(auto(d,{query:'missing'}),/not found/)
})
test('GDScript named lookup refuses ambiguous names and partial text',async()=>{
  await assert.rejects(auto(doc('a.gd','class A:\n\tfunc f():\n\t\tpass\nclass B:\n\tfunc f():\n\t\tpass\n'),{query:'f'}),/Ambiguous name: 2 A\.f, 5 B\.f/)
  await assert.rejects(auto(doc('a.gd','func f():\n\tprint("""open)\n'),{query:'f'}),/Partial/)
})
test('GDScript with CRLF and spaces returns exact source rows',async()=>{
  const raw='func a():\r\n    return "ação 🚀"\r\n\r\nfunc b():\r\n    a()\r\n'
  assert.equal((await auto(doc('a.gd',raw),{query:'a'})).split('\n').slice(1).join('\n'),'func a():\r\n    return "ação 🚀"\r\n')
})
test('GDScript graph reports requires, extends and calls with their owner',async()=>{
  const r=JSON.parse(await evidence(doc('player.gd',gd),{view:'graph',limit:100}))
  assert.equal(r.scope,'GDScript text scan, not runtime')
  const has=(...e)=>assert(r.rows.some(x=>e.every((v,i)=>x[i]===v)),JSON.stringify(e))
  has(1,'<script>','extends','res://base.gd');has(12,'<script>','requires','res://bullet.tscn');has(29,'Inner.run','calls','hit')
  assert(!r.rows.some(x=>x[3]==='fake'||x[3]==='inside_string'))
})
const scene=n=>{
  let s='[gd_scene load_steps=3 format=3 uid="uid://abc"]\n\n[ext_resource type="Script" uid="uid://s" path="res://enemy.gd" id="1_a"]\n\n[sub_resource type="Animation" id="A"]\ntracks/0/keys = {\n"times": PackedFloat32Array(0, 1),\n"text": "[node name=\\"fake\\"]\n[node name=\'x\']"\n}\n\n[node name="Main" type="Node2D"]\n'
  for(let i=1;i<=n;i++)s+=`\n[node name="Enemy${i}" type="CharacterBody2D" parent="." groups=["enemies", "a]b"]]\nposition = Vector2(${i*10}, 20.50)\nscript = ExtResource("1_a")\nmetadata/tag = "ExtResource(\\"1_a\\")"\n\n[node name="Shape" type="CollisionShape2D" parent="Enemy${i}"]\nshape = SubResource("A")\n`
  return s+'\n[connection signal="died" from="Enemy1" to="." method="_on_died"]\n'
}
test('scene records lose no node, attribute or property and keep values as written',async()=>{
  const raw=scene(40),d=doc('main.tscn',raw)
  let rows=[],offset=0
  do{const page=JSON.parse(await records(d,{offset,limit:30}));rows.push(...unpack(page));offset=page.next}while(offset!==undefined)
  assert.equal(rows.filter(r=>r.kind==='node').length,81)
  const e=rows.find(r=>r.name==='Enemy7')
  assert.equal(e.groups,'["enemies", "a]b"]')
  assert.deepEqual(e.props,{position:'Vector2(70, 20.50)',script:'ExtResource("1_a")','metadata/tag':'"ExtResource(\\"1_a\\")"'})
  assert.equal(d.rows[e.row-1],'[node name="Enemy7" type="CharacterBody2D" parent="." groups=["enemies", "a]b"]]\n')
  assert(!rows.some(r=>r.name==='fake'||r.name==='x'))
  const text=await auto(d,{})
  assert(Buffer.byteLength(text)<Buffer.byteLength(raw)/2)
  assert.equal(unpack(JSON.parse(text)).length,rows.length)
})
test('scene outline, node lookup, groups and relations',async()=>{
  const d=doc('main.tscn',scene(3)),o=await evidence(d,{view:'outline'})
  for(let i=1;i<=3;i++)assert(o.includes('name="Enemy'+i+'"'))
  const one=await auto(d,{query:'Enemy2/Shape'})
  assert(one.includes('parent="Enemy2"')&&one.includes('shape = SubResource("A")')&&!one.includes('Enemy3'))
  await assert.rejects(auto(d,{query:'Shape'}),/Ambiguous/)
  const g=JSON.parse(await evidence(d,{view:'group',fields:['kind','type']}))
  assert(g.rows.some(r=>r[1]===3&&r[3]==='CharacterBody2D'))
  const rel=JSON.parse(await evidence(d,{view:'graph',query:'enemy.gd'}))
  assert.deepEqual(rel.rows.map(r=>r[1]),['Enemy1','Enemy2','Enemy3'])
  const c=JSON.parse(await evidence(d,{view:'graph',query:'_on_died'}))
  assert.deepEqual(c.rows[0].slice(1),['Enemy1','signal died','.::_on_died'])
})
test('project.godot autoloads, multi-line input values and malformed text',async()=>{
  const raw='; Engine configuration file.\nconfig_version=5\n\n[application]\n\nrun/main_scene="res://main.tscn"\n\n[autoload]\n\nGame="*res://game.gd"\n\n[input]\n\njump={\n"deadzone": 0.5,\n"events": [Object(InputEventKey,"keycode":32,"script":null)\n]\n}\n'
  const d=doc('project.godot',raw),g=JSON.parse(await evidence(d,{view:'graph'}))
  assert(g.rows.some(r=>r[1]==='Game'&&r[2]==='autoload'&&r[3]==='res://game.gd'))
  assert.match(await auto(d,{query:'input'}),/rows 12-18/)
  const broken='[node name="A"]\nx = (1\n'+'y = 2\n'.repeat(100)
  assert.equal((await auto(doc('b.tscn',broken),{})).includes('y = 2'),true)
  await assert.rejects(records(doc('b.tscn',broken),{}),/Use raw/)
})
test('root auto follows the client project and refuses home and drive roots',()=>{
  const dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-root-'))),home=path.join(dir,'home'),game=path.join(home,'game')
  fs.mkdirSync(path.join(game,'.godot'),{recursive:true})
  fs.writeFileSync(path.join(game,'a.gd'),'x');fs.writeFileSync(path.join(game,'.godot','cache.gd'),'x')
  try{
    assert.equal(automaticRoot({CLAUDE_PROJECT_DIR:game},dir,home),game)
    assert.equal(automaticRoot({},game,home),game)
    for(const bad of [home,dir,path.parse(dir).root])assert.throws(()=>automaticRoot({},bad,home),/project folder/)
    assert.match(workspace(game).list(),/^1 files/)
    assert.throws(()=>workspace(game).resolve('.godot/cache.gd'),/Blocked/)
  }finally{fs.rmSync(dir,{recursive:true})}
})
test('MCP serves a Godot project with root auto and a bold indicator',async()=>{
  const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-game-'))
  fs.writeFileSync(path.join(dir,'player.gd'),gd)
  const c=new Client({name:'t',version:'1'})
  try{
    await c.connect(new StdioClientTransport({command:process.execPath,args:[path.join(__dirname,'rtkx.cjs'),'mcp','--tools','compact','--root','auto'],env:{...process.env,CLAUDE_PROJECT_DIR:dir}}))
    const call=async a=>(await c.callTool({name:'rtkx',arguments:a})).content[0].text
    const s=JSON.parse(await call({op:'connect'}))
    assert.equal(s.root,path.basename(dir));assert.equal(s.chatIndicator.markdown,'**RTKX Plus ativado**')
    assert.match(await call({op:'capture',file:'player.gd',view:'auto',query:'hit'}),/rows 14-24/)
  }finally{await c.close();fs.rmSync(dir,{recursive:true})}
})
