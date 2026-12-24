'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const fx=require('./fx.cjs')
const example=()=>JSON.parse(fs.readFileSync(path.join(fx.HERE,'examples','azure-orb.json'),'utf8'))
const small=(actor={},more={})=>({name:'Tiny',duration:1,pieces:{ball:{shape:'core'}},actors:[{piece:'ball',at:[0,1],...actor}],...more})
const temp=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-fx-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}

test('the example recipe compiles the same way every time',()=>{
  const a=fx.compile(example())
  assert.deepEqual(a,fx.compile(example()))
  assert.ok(a.actors.length>example().actors.length,'scatter makes several actors')
  for(const x of a.actors){
    assert.ok(a.pieces[x.piece]&&x.at[0]>=0&&x.at[1]<=a.duration&&x.at[0]<x.at[1])
    for(const k of ['scale','alpha','tint'])assert.ok(x[k].every((q,i)=>!i||q[0]>=x[k][i-1][0]))
  }
})
test('mistakes in a recipe name the place',()=>{
  const bad=(r,re)=>assert.throws(()=>fx.compile(r),re)
  bad(small({piece:'nope'}),/actors\[0\]/)
  bad(small({at:[.5,.5]}),/at/)
  bad(small({at:[0,2]}),/at/)
  bad(small({typo:1}),/typo/)
  bad(small({anchor:'path'}),/along/)
  bad(small({along:.5}),/along/)
  bad(small({},{pieces:{ball:{shape:'cube'}}}),/shape/)
  bad(small({},{pieces:{ball:{shape:'halo',color:'x"\n'}}}),/color/)
  bad(small({},{pieces:{ball:{shape:'core',armz:3}}}),/armz.*arms/)
  bad(small({},{pieces:{ball:{shape:'core',arms:1e9}}}),/arms/)
  bad(small({},{pieces:{ball:{shape:'burst',rays:[[1,2]]}}}),/rays/)
  bad(small({},{name:'../x'}),/name/)
  bad(small({},{name:'a"b'}),/name/)
  bad(small({scale:[[0,NaN]]}),/scale/)
  bad(small({piece:'constructor'}),/unknown piece/)
  bad(small({tint:'constructor'}),/unknown color/)
  bad(small({scatter:{count:2,life:-1}}),/life/)
  bad(small({scatter:{count:2,delay:-1}}),/delay/)
  bad(small({},{palette:{rock:'#403030'}}),/rock.*rockLit/)
  bad(small({},{pieces:{ball:{shape:'core',palette:{stone:'#403030'}}}}),/stone/)
  bad(small({},{name:'Fxplayer'}),/name/)
  bad(small({},{cues:[{at:5,name:'Late'}]}),/cues\[0\]\.at/)
  bad(small({},{cues:[{at:0,name:'Hit',shake:'x'}]}),/shake/)
  const shot=x=>small({at:[0,.5]},{shots:[{name:'one',time:.2,height:1,...x}]})
  assert.equal(fx.compile(shot({})).shots.length,1)
  bad(shot({time:9}),/time.*outside/)
  bad(shot({time:.8}),/nothing is visible/)
  bad(shot({floor:'#1a141a'}),/true or false/)
  bad(shot({ref:[0,0,4480,450]}),/ref.*4480/)
  bad(null,/./)
  bad(small({shift:[[0,[0,0,0]],[1,[1,0,0]]]}),/does not take keys.*pos/)
  bad(small({pos:[[0,[0,0,0]],[1,[1,0,0]]],gravity:3}),/gravity/)
  bad(small({scale:[[0,1],[1,-1]]}),/changes sign/)
  bad(small({stretch:true,face:'camera'}),/stretch/)
  bad(small({drag:-1}),/drag/)
  const both=small({typo:1},{cues:[{at:5,name:'Late'}],shots:[{name:'one'}]});both.actors.push({piece:'nope'});both.pieces.bad={shape:'cube'}
  bad(both,/bad[\s\S]*\n[\s\S]*typo[\s\S]*\n[\s\S]*unknown piece[\s\S]*\n[\s\S]*cues\[0\][\s\S]*\n[\s\S]*shots\[0\]/)
  for(const hit of [[-1,0,0],[1,0,1]])bad(small({},{path:{cast:[0,0,0],hit}}),/path\.hit.*yaw/)
  bad(small({scatter:{count:1,size:-1}}),/scatter\.size/);bad(small({scatter:null}),/actors\[0\] ball\.scatter/)
  bad(small({tint:['#ffffff']}),/unknown color/);bad(small({},{palette:{white:['#ffffff']}}),/palette\.white/);bad(small({},{name:['Tiny']}),/name/)
  bad(shot({size:512}),/width, height/);bad(small({gravity:-1}),/gravity/)
})
test('position and rotation take keys, scatter keeps them, and unused pieces are only reported',t=>{
  const a=fx.compile(small({pos:[[0,[0,0,0]],[1,[2,0,0],'out']],rot:[[0,[0,0,10]],[1,[0,0,90]]],scatter:{count:3,angle:[0,0],radius:.5}})).actors
  assert.equal(a.length,3)
  for(const x of a){assert.deepEqual([x.slide[0][1],x.slide[1][1],x.slide[1][2]],[[.5,0,0],[2.5,0,0],'out']);assert.deepEqual(x.roll.map(k=>k[1][2]),[10,90])}
  const lost=fx.compile(small({scatter:{count:8,area:[4,2,0],turn:false}})).actors
  assert.ok(new Set(lost.map(x=>x.pos[0])).size===8&&lost.every(x=>Math.abs(x.pos[0])<=2&&x.rot[2]===0))
  const spare=small({},{pieces:{ball:{shape:'core'},other:{shape:'ring'}}}),file=path.join(temp(t),'a.json')
  fs.writeFileSync(file,JSON.stringify(spare))
  assert.match(fx.command(['check',file]),/Not used by any actor: other/)
  assert.deepEqual(Object.keys(fx.compile(spare).pieces),['ball'])
})
test('a negative scale becomes a mirrored piece with positive sizes',()=>{
  const a=fx.compile(small({scale:[[0,[-1,1,1]],[1,[-2,2,1]]]},{shots:[{name:'one',time:.5,height:1,only:['ball']}]}))
  assert.deepEqual([Object.keys(a.pieces),a.pieces.ball_x.mirror,a.actors[0].scale[1][1],a.shots[0].only],[['ball_x'],'x',[2,2,1],['ball_x']])
})
test('drag slows a thrown piece, and it still lands on the floor',()=>{
  const land=drag=>fx.compile(small({vel:[3,2,0],gravity:4,...(drag&&{drag})})).actors[0].land
  const free=land(0),slow=land(3),y=.6-.03+2*(1-Math.exp(-3*slow))/3-2*slow*slow
  assert.ok(slow<free&&Math.abs(y)<.001,String(y))
})
test('a thrown piece lands from the height of its real anchor',()=>{
  const land=(actor,path)=>fx.compile(small({gravity:5,pos:[0,.3,0],...actor},{path})).actors[0].land
  const there=land({anchor:'hit'})
  assert.ok(Math.abs(there-Math.sqrt(2*.27/5))<.001,String(there))
  assert.equal(land({anchor:'ball'}),there,'the ball is already at the target');assert.equal(land({anchor:'path',along:1}),there)
  assert.ok(land({anchor:'ball'},{time:[.8,1]})>there)
})
test('every shape names the colors it uses',()=>{
  for(const line of fx.command(['shapes']).trim().split('\n'))assert.match(line,/Colors: \w+/)
})
test('damage comes at the cue that means a hit',()=>{
  const at=cues=>Number(fx.ability('godot/ability.gd',fx.compile(small({at:[0,2]},{duration:2,cues}))).toString().match(/hit_time := ([\d.]+)/)[1])
  assert.equal(at([{at:.1,name:'WhiteFlash'},{at:.8,name:'Impact',shake:1}]),.8)
  assert.equal(at([{at:0,name:'Charge'},{at:1.5,name:'Explosao'}]),1.5)
  assert.equal(at([{at:.2,name:'Start'},{at:.4,name:'End'}]),1)
  assert.equal(at([{at:.2,name:'Start'},{at:.4,name:'Quake',shake:.5}]),.4)
})
test('keys are sampled with their ease',()=>{
  const k=[[0,0,'linear'],[1,10,'linear'],[2,20,'in'],[3,0,'step']]
  assert.equal(fx.sample(k,-1),0);assert.equal(fx.sample(k,.5),5);assert.equal(fx.sample(k,1.5),11.25)
  assert.equal(fx.sample(k,2.9),20);assert.equal(fx.sample(k,9),0)
})
test('generated Luau and the Roblox player have valid syntax',async()=>{
  const {Parser,Language}=require('web-tree-sitter')
  await Parser.init()
  const parser=new Parser();parser.setLanguage(await Language.load(path.join(__dirname,'vendor','tree-sitter-luau.wasm')))
  const compiled=fx.compile(example())
  const parts=Object.fromEntries(Object.entries(compiled.pieces).map(([name,p])=>[name,Array.from({length:p.cuts??1},(_,i)=>({name:name+'_'+i,u0:0,u1:1,center:[0,0,0],size:[1,2,3]}))]))
  const code=fx.luau(compiled,parts)
  for(const text of [code,fs.readFileSync(path.join(fx.HERE,'roblox','FxPlayer.luau'),'utf8')])assert.equal(parser.parse(text).rootNode.hasError,false)
  assert.match(code,/\["core"\]=\{solid/)
  assert.equal(code.match(/piece="/g).length,compiled.actors.length)
  assert.doesNotMatch(code,/undefined|NaN|\[object/)
})
test('command checks arguments before running a program',t=>{
  const dir=temp(t),file=path.join(dir,'a.json')
  assert.match(fx.command(['new','MyOrb',file]),/Created/)
  assert.equal(JSON.parse(fs.readFileSync(file)).name,'MyOrb')
  assert.match(fx.command(['new','Big',path.join(dir,'b.json'),'azure-orb']),/Created/)
  assert.throws(()=>fx.command(['new','X',path.join(dir,'c.json'),'other']),/Examples/)
  for(const name of fs.readdirSync(path.join(fx.HERE,'examples'))){
    const recipe=JSON.parse(fs.readFileSync(path.join(fx.HERE,'examples',name),'utf8'))
    assert.ok(recipe.note.length>20&&fx.compile(recipe).shots.length,name)
    assert.ok(fx.command(['new']).includes('  '+name.slice(0,-5)+': '))
  }
  assert.throws(()=>fx.command(['shots',file,'--out',dir,'--frames','2']),/4 to 36/)
  assert.throws(()=>fx.command(['check',file,'--frames','8']),/fx shots/)
  assert.throws(()=>fx.command(['new','MyOrb',file]),/exists/)
  assert.match(fx.command(['check',file]),/^MyOrb: \d+ pieces/)
  assert.match(fx.command(['shapes','tail']),/^tail\(spikes=.*Colors: white/)
  assert.equal(fx.command(['shapes']).trim().split('\n').length,fx.SHAPES.length)
  assert.throws(()=>fx.command(['shapes','x']),/Unknown shape/)
  for(const h of [[],['--help'],['shots','--help']])assert.match(fx.command(h),/Palette: white/)
  assert.throws(()=>fx.command(['shots',file]),/Missing --out/)
  assert.throws(()=>fx.command(['bogus']),/Unknown command bogus/)
  assert.throws(()=>fx.command(['shots',file,'--out']),/incomplete/)
  assert.throws(()=>fx.command(['look',path.join(dir,'no.png'),'--out',dir]),/not found/)
  assert.throws(()=>fx.command(['build',file,'--out',dir,'--blender','blender.exe']),/absolute/)
  fs.writeFileSync(path.join(dir,'i.png'),'x');fx.command(['new','Ice',path.join(dir,'ice.json'),'ice-spikes'])
  assert.throws(()=>fx.command(['shots',path.join(dir,'ice.json'),'--out',dir,'--ref',path.join(dir,'i.png')]),/No shot has "ref".*"ref": \[/)
  assert.throws(()=>fx.command(['build',file,'--out',dir,'--engine','unity']),/roblox, godot/)
  assert.throws(()=>fx.find('blender',undefined,{PATH:'',ProgramFiles:dir}),/RTKX_BLENDER/)
  fs.writeFileSync(file,'{')
  assert.throws(()=>fx.command(['check',file]),/not valid JSON/)
})
test('the plan names pieces and colors that exist, and finds the element in both languages',()=>{
  const all=JSON.parse(fs.readFileSync(path.join(fx.HERE,'elements.json'),'utf8'))
  for(const [name,e] of Object.entries(all)){
    for(const [key,color] of Object.entries(e.palette))assert.ok(fx.PALETTE[key]&&/^#[0-9a-f]{6}$/.test(color),name+' '+key)
    assert.ok(fx.SHAPES.filter(s=>new RegExp('\\b'+s+'\\b').test(e.pieces)).length>=4,name)
  }
  for(const [name,e] of Object.entries(all))if(e.example)assert.ok(fs.existsSync(path.join(fx.HERE,'examples',e.example+'.json')),name)
  assert.match(fx.command(['plan','um','trovão','azul']),/\nlightning\n/)
  assert.match(fx.command(['plan','ice spikes']),/\nice\n/)
  assert.match(fx.command(['plan']),/Elements: fire/)
})
test('ability scripts carry the name and the moment of the hit, with valid Luau',async()=>{
  const {Parser,Language}=require('web-tree-sitter')
  await Parser.init()
  const parser=new Parser();parser.setLanguage(await Language.load(path.join(__dirname,'vendor','tree-sitter-luau.wasm')))
  const orb=fx.compile(example())
  for(const side of ['server','client']){
    const text=fx.ability('roblox/Ability.'+side+'.luau',orb).toString()
    assert.equal(parser.parse(text).rootNode.hasError,false)
    assert.match(text,/AzureOrbCast/);assert.doesNotMatch(text,/__[A-Z]+__/)
  }
  assert.match(fx.ability('roblox/Ability.server.luau',orb).toString(),/HIT_TIME = 1\.65 .*Impact/)
  assert.match(fx.ability('godot/ability.gd',fx.compile(small({at:[0,2]},{duration:2}))).toString(),/hit_time := 1\.0 /)
})
test('guide search accepts text without accents, synonyms and keeps to the engine',()=>{
  const ids=(q,n=3)=>require('./guide.cjs').guide(q,n).split('\n\n').map(x=>x.split('\n')[0])
  assert.ok(ids('explosao no roblox').includes('vfx-emitter'))
  assert.equal(ids('brilho na godot')[0],'godot-glow')
  assert.equal(ids('screenshot godot')[0],'godot-screenshot')
  assert.ok(ids('efeito a partir de uma imagem').includes('fx-from-image'))
  assert.ok(ids('godot vfx',8).every(id=>!id.startsWith('fx-roblox')&&!id.startsWith('ui-')))
})
// These start real programs, so they exist only where the program was named.
if(process.env.RTKX_BLENDER){
  test('Blender builds models and scripts, and leaves no work files',t=>{
    const dir=temp(t),file=path.join(dir,'tiny.json'),out=path.join(dir,'out')
    fs.writeFileSync(file,JSON.stringify(small({wipe:[[0,0],[1,1]]},{pieces:{ball:{shape:'slash'}}})))
    assert.match(fx.command(['build',file,'--out',out]),/triangles/)
    assert.deepEqual(fs.readdirSync(out).sort(),['Tiny-LEIAME.md','godot','roblox'])
    assert.deepEqual(fs.readdirSync(path.join(out,'roblox')).sort(),['FxPlayer.luau','Tiny-pieces.fbx','Tiny.luau','TinyAbility.client.luau','TinyAbility.server.luau'])
    fs.writeFileSync(path.join(out,'roblox','TinyAbility.server.luau'),'mine')
    assert.match(fx.command(['build',file,'--out',out]),/server\.luau  kept/)
    assert.equal(fs.readFileSync(path.join(out,'roblox','TinyAbility.server.luau'),'utf8'),'mine')
    fs.writeFileSync(file,JSON.stringify(small({},{pieces:{ball:{shape:'halo',inner:1}}})))
    assert.throws(()=>fx.command(['build',file,'--out',out]),/pieces\.ball: halo/)
    assert.match(fx.command(['shapes','--out',out]),/shapes\.png/)
    assert.equal(fs.readFileSync(path.join(out,'godot','tiny','pieces.glb')).subarray(0,4).toString(),'glTF')
    assert.match(fs.readFileSync(path.join(out,'roblox','Tiny.luau'),'utf8'),/ball_1/)
  })
}
if(process.env.RTKX_BLENDER&&process.env.RTKX_GODOT){
  test('Godot plays the generated effect and takes the shot',t=>{
    const dir=temp(t),file=path.join(dir,'tiny.json')
    fs.writeFileSync(file,JSON.stringify(small({},{shots:[{name:'one',time:.5,look:[0,0,0],height:3,size:[128,128]}]})))
    fx.command(['godot',file,'--out',path.join(dir,'out')])
    assert.ok(fs.statSync(path.join(dir,'out','godot-one.png')).size>1000)
  })
  // The ability of one effect that stands at the target and of one that leaves the hand, in a small world.
  test('Godot abilities reach the target, respect walls and wait with the game',t=>{
    const dir=temp(t),project=path.join(dir,'game')
    fs.mkdirSync(path.join(project,'fx'),{recursive:true})
    for(const [name,p] of [['Place',{cast:[0,0,0],hit:[0,0,0]}],['Shot',{cast:[0,.6,0],hit:[3,0,0]}]]){
      fs.writeFileSync(path.join(dir,'a.json'),JSON.stringify({...small({at:[0,2]},{path:p,cues:[{at:.2,name:'Impact'}]}),name,duration:2}))
      assert.match(fx.command(['build',path.join(dir,'a.json'),'--out',path.join(dir,'out'),'--engine','godot']),/Damage at 0\.2s, the cue Impact/)
      fs.cpSync(path.join(dir,'out','godot',name.toLowerCase()),path.join(project,'fx',name.toLowerCase()),{recursive:true})
    }
    for(const f of ['fx_player.gd','fx_piece.gdshader','fx_shots.gd'])fs.rmSync(path.join(project,'fx','shot',f))
    fs.writeFileSync(path.join(project,'project.godot'),'config_version=5\n[application]\nconfig/name="Ability test"\n')
    fs.writeFileSync(path.join(project,'enemy.gd'),'extends StaticBody3D\nvar taken := 0.0\nfunc take_damage(x: float) -> void: taken += x\n')
    fs.copyFileSync(path.join(__dirname,'scripts','ability-test.gd'),path.join(project,'t.gd'))
    const run=(...a)=>{const r=require('node:child_process').spawnSync(process.env.RTKX_GODOT,['--headless','--path',project,...a],{encoding:'utf8',timeout:120000,windowsHide:true});return r.stdout+r.stderr}
    run('--import')
    const text=run('--script','res://t.gd')
    assert.doesNotMatch(text,/SCRIPT ERROR|Parse Error/)
    const got=JSON.parse(text.match(/RESULT (.*)/)[1])
    for(const [name,ok] of Object.entries(got))assert.equal(ok,true,name+'\n'+text)
    assert.ok(Object.keys(got).length>=12)
  })
}
