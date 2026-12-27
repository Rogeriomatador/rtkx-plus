'use strict'
// rtkx make: maps and objects from a photo or a few words. A short recipe says what to build. This computer measures the
// photo, draws, compares and fits, so the model spends tokens only on ideas.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process')
const HERE=path.join(__dirname,'make'),version=require('./package.json').version
const {kit}=require('./make/pieces.cjs'),{BASE,TIME}=require('./make/program.cjs'),LAND=['hill','crater','lake','river']
const PIECES='Pieces, each {at, turn, scale} and its options: '+Object.keys(kit).filter(k=>!kit[k].raw&&!LAND.includes(k)).join(', ')
const FREE='free: inflate(outline, {depth, profile bevel|round|flat|ridge|blade, mat, at}), extrude(outline, {depth, bevel, holes, mat}), lathe([[r,y]..], {sides, mat}), tube([[x,y,z]..], {r: number or list, flat, closed, mat}), loft([{y,w,d,x,z,turn}..], {shape round|square|hex|diamond|soft, mat}), branch({from, dir, len, r, levels 3, spread, mat}) for roots and veins. Few points: soft lines are rounded, sharp corners stay (corners:1 keeps all)'
// For an object the language leaves out what only a place needs.
const language=place=>`A recipe is JavaScript. Studs, y up, front +z, degrees. A person is 5 tall.
group(name, {at, turn, scale, tilt}, fn): at [x, z] stands on the ground, [x, y, z] is exact
mat(name, "#rrggbb Material"): the material brings its texture and shine (${place?'Brick, Wood, Metal, Marble, ClayRoofTiles, Water':'Metal, Leather'}...). "gold*": the same color as light. "gold~Brick": another surface. Ready: ${Object.keys(BASE).filter(k=>place||!/ground|path|wall|trim|roof|leaf|pine|blossom|trunk|water|foam|flower|snow|cloud|sand|skin/.test(k)).join(', ')}
${place?`look("${Object.keys(TIME).join('|')}" or {time, sun:[yaw, height], clouds, fog, style real|lowpoly|blocks})`:'look("studio" or {time:"studio", style real|lowpoly|blocks})'}
solids: box([w,h,d], at, mat, {rx,ry,rz}) (at is the middle of its bottom), cyl(r,h,at,mat), ball(r or [rx,ry,rz], center, mat), wedge, cone, bar(from,to,thick,mat), rod(from,to,r,mat)
${place?'free: inflate(outline, {depth, mat}), extrude(outline, {depth, holes, mat}), lathe([[r,y]..], {mat}), tube([[x,y,z]..], {r, mat}), loft([{y,w,d}..], {shape, mat}), branch({from, dir, len, r, mat}); all options: rtkx make kit free':FREE}
many: repeat(n, i=>), ring(n, r, fn), mirror("x", fn), rand(a,b), pick(list), noise(x,z), clamp(x,a,b)`
const GROUND=`ground: land({size, at, h:(x,z)=>y, mat}) first, then hill, crater, lake, river cut it. Pieces stand on it by themselves; height(x,z) tells it. A photo shows one side: land also goes under what it hides. scatter({n, area, at, gap, avoid}, (x,z)=>) finds free places`
const usage=`rtkx make plan "WORDS": sizes, parts, what makes it beautiful, and the language of the recipe. Start here
rtkx make photo IMAGE [--tall N]: an object is cut out and put on ruled paper, a place gets rulers [--object|--place] [--box x0,y0,x1,y1] [--flip] [--add x,y,...] [--drop x,y,...]
rtkx make kit NAME...: the options of some pieces. Topics for photos: grid, detail, bake
rtkx make draw FILE.js: a picture and what is wrong in words; with a photo, side by side [--view hero,front,side,back,left,top,low|YAW:PITCH] [--big] [--ref IMAGE|TRACE] [--phone]
rtkx make bake FILE.js [--out DIR] [--viewer]: project the reference onto visible surfaces and write a GLB and PNG
rtkx make zoom FILE.js [--box x0,y0,x1,y1] [--big] [--out DIR]: close-ups in the original camera
rtkx make grid IMAGE [--vanish x,y] (repeat up to three times): pixel guides and thirds
rtkx make grid FILE.js: perspective, volumes, landmarks, render and error map [--big] [--ref FILE] [--out DIR]
rtkx make refine FILE.js: tune scene knobs against a photo, save FILE.refined.js and error report [--seconds 20]
rtkx make fit FILE.js: this computer moves numbers and colors until it meets the photo [--seconds 20] [--shapes]
rtkx make build FILE.js: Roblox script and its smooth models for the 3D Importer [--out DIR] [--at x,y,z] [--light] [--terrain] ground and water as the Terrain of Roblox, not as pieces [--phone] lighter [--mesh] models with no import, gone when the place closes [--gltf] for Blender
rtkx make studio FILE.js: the same, sent to the open Studio, only when the person asked
rtkx make compare FILE.js: takes a picture of the open Studio from the camera of the photo and says in words where it differs [--shot IMAGE] your own picture instead [--play] during a play test
rtkx make live [FILE.js]: a page on this computer that shows it being built, at no token cost
${language(true)}
${GROUND}
${PIECES}
`
const plain=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
const CHECK=`Decide well, ask nothing, tell the person only the idea.
1 The one thing to remember, the style and the mood. 2 It must read as a black shape: one large mass, some medium parts, many small ones.
3 Named groups, large to small. Nothing is only a box: edges, trim, thickness; blocks only if asked. 4 Three to five materials of one family and one accent.
5 Copies differ a little. With a photo, rtkx make photo first, and copy its shapes.
Then rtkx make draw, look, fix the largest difference, rtkx make fit if there is a photo, build.
`
// Words of a request that name a piece by themselves.
const NAMES={crater:'cratera meteoro',lake:'lago lagoa pond',river:'rio riacho stream',hill:'morro colina',mountain:'montanha',tree:'arvore arvores forest floresta',bridge:'ponte',tower:'torre',house:'casa casas cabana cabin',wall:'muro muralha',fence:'cerca',stairs:'escada',fountain:'fonte chafariz',lamp:'poste lanterna',stall:'barraca mercado market',rock:'pedra pedras rocha',cliff:'penhasco',crystal:'cristal cristais gemas',meteor:'meteoro meteorito asteroide',cracks:'rachadura rachaduras fenda veios',band:'anel aneis ring pulseira bracelet alianca',gem:'gema joia jewel diamante diamond rubi ruby',beam:'feixe raio luz light',gate:'portao torii',tiers:'arquibancada bleachers',boat:'barco',skirt:'pagoda',gallery:'pagoda',bush:'arbusto',flowers:'flor flores',banner:'bandeira'}
function plan(words){
  const all=JSON.parse(fs.readFileSync(path.join(HERE,'plan.json'),'utf8')),asked=plain(words).match(/[a-z]+/g)??[],stem=w=>w.length>4?w.replace(/s$/,''):w,same=(a,b)=>a===b||stem(a)===stem(b)
  const found=Object.entries(all).map(([name,e])=>({name,e,n:asked.filter(w=>name===w||e.words.split(' ').some(x=>same(x,w))).length})).filter(x=>x.n).sort((a,b)=>b.n-a.n)
  // "A medieval sword" is a sword, not a village.
  const thing=found.find(x=>x.e.kind==='object'),hit=(thing&&thing.n>=found[0].n?found.filter(x=>x.e.kind==='object'):found).slice(0,2)
  const place=!hit.length||hit.some(x=>x.e.kind==='place'),own=!place?[]:Object.keys(NAMES).filter(k=>asked.some(w=>same(k,w)||NAMES[k].split(' ').some(x=>same(x,w)))),use=[...new Set([...own,...hit.flatMap(x=>(x.e.pieces??'').split(' '))])].filter(k=>kit[k]).slice(0,8)
  return CHECK+(hit.length?hit.map(({name,e})=>'\n'+name+(e.tall?', '+e.tall+' studs tall':'')+'\n  build: '+e.build+'\n  beauty: '+e.beauty+'\n').join(''):'\nNo notes for these words. Known: '+Object.keys(all).join(', ')+'\n')+'\n'+language(place)+'\n'+(place?GROUND+'\n'+PIECES+'\n':'')+(use.length?'Options: '+use.map(n=>n+'({'+kit[n].fields+'})').join('; ')+'\n':'')
}
// Tools for some photos only. The skill names the topic, and the text comes when it is needed: the whole guide is 20 times longer.
const TOPICS={
  grid:`Buildings from a photo, drawn on its own pixels:
photo("place.jpg",{eye:5,horizon:.6,fov:42}); const g=grid(W,H)  // W,H: size of the photo. rtkx make grid IMAGE --vanish x,y rules it, to read points and horizon
g.at(x,y,d) world point of a pixel, d studs in front of the camera; g.ground(x,y,height) on the floor; g.plane(x,y,point,normal); g.project([x,y,z]) back to pixels
Outline: [[x,y],[x,y],[cx,cy,x,y],[c1x,c1y,c2x,c2y,x,y]]: line, curve, double curve. All in pixels:
g.panel(outline,d,{mat,depth,holes:[outline]}) a wall; g.stroke(outline,d,{mat,r,closed}) a round trim; g.moulding(outline,d,{width,depth,profile:"square|bevel|step",mat,closed}) a carved frame
g.pin("name",[x,y],worldpoint,tolerance) tells how far a landmark is. Coordinates are of the world: no group with at around them
look({lockLayout:true}) keeps drawn pieces exactly there; look({batch:true}) joins still models, fewer draws. Other sides are not in the photo: put land or floor and simple walls there`,
  detail:`The words come first. Open a picture only if they are not enough: its line gives the tokens.
rtkx make grid FILE.js: the worst cells in words, pictures beside. rtkx make zoom FILE.js --box x0,y0,x1,y1 (pixels of the photo): one part of photo and drawing, larger
rtkx make refine FILE.js --out NEW_FOLDER [--seconds 20]: tries the numbers written as  const w=knob("width",4,3,6)  one per line, with their limits. Writes FILE.refined.js and leaves yours. Then draw it with --ref PHOTO and keep it only if it looks better
// focus door .3 .1 .5 .6   (left, top, right, bottom, 0 to 1) and  // zoom door 200 150 380 311  (pixels): lines of the recipe that give a part more weight`,
  bake:`rtkx make bake FILE.js [--viewer] [--phone]: puts the photo itself on the shapes and writes FILE.baked.glb and a page to move the camera a little.
Nearly equal to the photo from its own camera. From the side it smears: the photo does not show it. It never goes into the Roblox script: a map uses build.
Put things that hide each other in their own groups. look({extendTextures:true,patchFill:true,bakeSky:true}) fills what the photo hides with an estimate.
Tell the person both limits, and that the page and the .glb carry the photo inside. With trees the files are large (18 to 25 MB); --phone makes them about three times smaller`
}
function kitText(names){
  if(!names.length)return 'Pieces: '+Object.keys(kit).filter(k=>!kit[k].raw).join(', ')+'\nEach takes {at, turn, scale} and its own options: rtkx make kit house tree skirt\nFor photos: rtkx make kit grid, detail or bake\n'
  return names.map(n=>{if(n==='free')return FREE;if(TOPICS[n])return TOPICS[n];if(!kit[n])throw Error('No piece "'+n+'". Pieces: '+Object.keys(kit).join(', '));return n+'({at, turn, scale, '+kit[n].fields+'})'}).join('\n')+'\n'
}
// The recipe and the picture are handled by a process that can read these folders and do nothing else.
function child(job,reads,{timeout=170000}={}){
  const allow=[...new Set([__dirname,...reads.map(f=>path.resolve(f))])],node=process.execPath
  const r=spawnSync(node,['--permission',...allow.map(f=>'--allow-fs-read='+f+(fs.statSync(f,{throwIfNoEntry:false})?.isDirectory()?path.sep+'*':'')),'--no-warnings','--disallow-code-generation-from-strings','--max-old-space-size=3000',path.join(HERE,'child.cjs')],{input:JSON.stringify(job),encoding:'utf8',timeout,maxBuffer:400*1024*1024,windowsHide:true,env:{PATH:process.env.PATH??'',SystemRoot:process.env.SystemRoot??''}})
  if(r.error)throw Error(r.error.code==='ETIMEDOUT'?'The recipe took too long. Use fewer pieces or --seconds':r.error.message)
  let out;try{out=JSON.parse(r.stdout)}catch{if(/heap|memory/i.test(r.stderr??'')||r.status===134)throw Error('The recipe needs too much memory. Use fewer copies, or larger pieces');throw Error('The drawing process stopped: '+(r.stderr||'').trim().split('\n').slice(-2).join(' ').slice(0,400))}
  if(out.error)throw Error(out.error);return out
}
const need=f=>{const s=fs.statSync(f,{throwIfNoEntry:false});if(!s?.isFile())throw Error('File not found: '+f);if(s.size>60e6)throw Error('File over 60 MB: '+f);return path.resolve(f)}
// Files named by the recipe that the child may read: only inside the folder of the recipe.
function named(code,dir){const out=[];for(const m of code.matchAll(/\b(?:photo|trace)\(\s*(['"])([^'"]+)\1/g)){const f=path.resolve(dir,m[2]);if(path.relative(dir,f).startsWith('..')||path.isAbsolute(m[2]))throw Error('The recipe may only read files of its own folder: '+m[2]);if(fs.existsSync(f))out.push(fs.realpathSync(f))}return out}
function save(dir,files){fs.mkdirSync(dir,{recursive:true});for(const f of files??[])fs.writeFileSync(path.join(dir,f.name),Buffer.from(f.data,'base64'))}
function options(args){
  const flags={},files=[],list=['add','drop'],yes=['viewer','object','place','flip','big','shapes','light','terrain','open','phone','mesh','gltf','play'],values=['vanish','shot','tall','box','view','ref','seconds','out','at','studio','add','drop']
  for(let i=0;i<args.length;i++){const a=args[i];if(!a.startsWith('--')){files.push(a);continue}const k=a.slice(2);if(yes.includes(k)){flags[k]=true;continue}if(!values.includes(k)||args[i+1]===undefined)throw Error('Unknown or incomplete option '+a+'\n'+usage);const v=args[++i];if(k==='vanish'){const pair=v.split(',');if(pair.length!==2||pair.some(x=>!x.trim()||!Number.isFinite(Number(x))))throw Error('--vanish needs x,y');(flags.vanish??=[]).push(pair.map(Number))}else if(list.includes(k)){const n=v.split(',').map(Number);if(n.length<6||n.length%2||n.some(x=>!Number.isFinite(x)))throw Error('--'+k+' needs three points or more: x,y,x,y,x,y');(flags[k]??=[]).push(n.reduce((o,x,q)=>(q%2?o.at(-1).push(x):o.push([x]),o),[]))}else flags[k]=v}
  const numbers=(k,n)=>{if(flags[k]===undefined)return;const l=flags[k].split(',').map(Number);if(l.length!==n||l.some(x=>!Number.isFinite(x)))throw Error('--'+k+' needs '+n+' number'+(n>1?'s':'')+(n>1?' with commas':''));flags[k]=n>1?l:l[0]}
  numbers('tall',1);numbers('seconds',1);numbers('box',4);numbers('at',3)
  if(flags.view)flags.view=flags.view.split(',').map(v=>{if(/^-?[\d.]+:-?[\d.]+(:[\d.]+)?$/.test(v))return v.replaceAll(':',',');if(!['hero','front','side','back','left','top','low','photo'].includes(v))throw Error('--view: hero, front, side, back, left, top, low, photo or YAW:PITCH');return v})
  if(flags.tall!==undefined&&!(flags.tall>0))throw Error('--tall needs a height in studs');if(flags.seconds!==undefined&&!(flags.seconds>=1&&flags.seconds<=120))throw Error('--seconds from 1 to 120')
  return {flags,files}
}
async function command(argv,{log=s=>process.stdout.write(s+'\n'),home=os.homedir()}={}){
  const [action,...rest]=argv;if([undefined,'help','--help','-h'].includes(action)||rest.includes('--help'))return log(usage.trimEnd())
  const {flags,files}=options(rest),live=require('./make/live.cjs')
  if(action==='plan')return log(plan(files.join(' ')).trimEnd())
  if(action==='kit')return log(kitText(files).trimEnd())
  if(action==='live')return live.command(files[0],{log,home,open:flags.open})
  if(!['photo','draw','grid','bake','zoom','fit','refine','build','studio','compare'].includes(action))throw Error('Unknown command '+action+'\n'+usage)
  if(files.length!==1)throw Error('rtkx make '+action+' takes one file')
  const file=need(files[0]),dir=path.dirname(file),out=flags.out?path.resolve(flags.out):dir
  if(flags.viewer&&action!=='bake')throw Error('--viewer requires bake')
  if(action==='grid'&&!/\.[cm]?js$/i.test(file)){
    const r=child({action:'guides',file,points:flags.vanish},[file])
    save(out,r.files);return log(r.text)
  }
  if(flags.vanish)throw Error('--vanish is for grid IMAGE. Scene grids use the camera.')
  if(action==='photo'){const r=child({action,file,tall:flags.tall,object:flags.object,place:flags.place,box:flags.box,flip:flags.flip,add:flags.add,drop:flags.drop,big:flags.big},[file]);save(out,r.files);return log(r.text)}
  if(!/\.[cm]?js$/i.test(file))throw Error('A recipe is a .js file')
  const code=fs.readFileSync(file,'utf8'),ref=flags.ref?need(flags.ref):undefined,job={action:action==='studio'?'build':action,file,code,ref,box:flags.box,big:flags.big,views:flags.view,seconds:flags.seconds,shapes:flags.shapes,version,at:flags.at,light:flags.light,terrain:flags.terrain,phone:flags.phone,mesh:flags.mesh,gltf:flags.gltf,viewer:flags.viewer}
  if(action==='compare'){
    const reads=[...named(code,dir),...(ref?[ref]:[])];let shot=flags.shot&&need(flags.shot),temp
    if(!shot){const c=child({...job,action:'camera'},reads),p=await require('./make/studio.cjs').shoot(c,{studio:flags.studio,play:flags.play});temp=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'rtkx-shot-'));shot=path.join(temp,'studio.'+p.type);fs.writeFileSync(shot,p.data)}
    try{const r=child({...job,shot},[...reads,shot]);save(out,r.files);return log(r.text)}finally{if(temp)fs.rmSync(temp,{recursive:true,force:true})}
  }
  if(action==='refine'){
    const stem=path.basename(file,path.extname(file))
    for(const suffix of ['.refined.js','.refined.png','.before.png','.errors.json'])if(fs.existsSync(path.join(out,stem+suffix)))throw Error('Refine output exists. Choose a new --out directory')
  }
  live.note(home,file,{state:action})
  let r;try{r=child(job,[...named(code,dir),...(ref?[ref]:[])])}catch(e){live.note(home,file,{state:'error',error:e.message});throw e}
  if(action==='fit'&&r.code!==code)fs.writeFileSync(file,r.code)
  live.note(home,file,{state:'done',scene:r.scene,score:r.score})
  if(action!=='studio'){save(out,r.files);return log(r.text+(action==='build'?'\n'+r.files.map(f=>'  '+path.join(out,f.name)).join('\n'):''))}
  const scripts=r.files.filter(f=>f.name.endsWith('.luau')).sort((a,b)=>/\.models/.test(b.name)-/\.models/.test(a.name)).map(f=>Buffer.from(f.data,'base64').toString('utf8')),said=await require('./make/studio.cjs').send(scripts,{studio:flags.studio})
  return log(r.text.split('\n').filter(l=>!l.includes('.gltf')).join('\n')+'\nIn Studio: '+said+'. Ctrl+Z there takes it back')
}
module.exports={command,plan,kitText,child,usage,named}
