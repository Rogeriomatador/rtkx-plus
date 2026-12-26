'use strict'
// rtkx make: maps and objects from a photo or a few words. A short recipe says what to build. This computer measures the
// photo, draws, compares and fits, so the model spends tokens only on ideas.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process')
const HERE=path.join(__dirname,'make'),version=require('./package.json').version
const usage=`rtkx make plan "WORDS"              what the thing needs: parts, real sizes, what makes it beautiful
rtkx make photo IMAGE [--tall N]     measures a photo. An object is cut out and put on ruled paper, a place gets rulers
                                     [--object|--place] [--box x0,y0,x1,y1] [--flip] [--add x,y,...] [--drop x,y,...]
rtkx make kit [NAME...]              the pieces, or the options of some
rtkx make draw FILE.js               draws it, no Studio and no Blender. With a photo in the recipe: side by side, and what differs
                                     [--view hero,front,side,back,left,top,low|YAW:PITCH] [--big] [--ref IMAGE|TRACE]
rtkx make fit FILE.js                this computer moves the numbers and colors until it meets the photo [--seconds 20] [--shapes]
rtkx make build FILE.js [--out DIR]  Roblox script with parts only, plus glTF for free shapes [--at x,y,z] [--light] [--terrain]
rtkx make studio FILE.js             the same, sent to the open Studio. Changes the place: only when the person asked
rtkx make live [FILE.js]             a page on this computer that shows it being built, at no token cost
A recipe is JavaScript. Units are studs, y is up, the front is +z, angles in degrees. A person is 5 tall.
  group(name, {at, turn, scale, tilt}, fn)   at [x, z] stands on the ground, [x, y, z] is exact
  mat(name, "#rrggbb Material")   look("day|morning|golden|sunset|night|overcast|studio" or {...})
  solids: box([w,h,d], at, mat, {rx,ry,rz}) (at is the middle of its bottom), cyl(r,h,at,mat), ball(r or [rx,ry,rz], center, mat), wedge, cone, bar(from,to,thick,mat), rod(from,to,r,mat)
  free shapes: inflate(outline, {depth, profile bevel|round|flat|ridge|blade, detail, mat, at}) swells to the middle, extrude(outline, {depth, bevel, holes, mat}), lathe([[r,y]..], {sides, mat}), tube([[x,y,z]..], {r: number or list, flat, mat}), loft([{y,w,d,x,z,turn}..], {shape round|square|hex|diamond|soft, mat})
  many: repeat(n, i=>), ring(n, r, fn), mirror("x", fn), scatter({n, area, at, gap, avoid}, (x,z)=>), rand(a,b), pick(list), noise(x,z)
  ground: land({size, h:(x,z)=>y, mat}), floor, path, water. Pieces of the kit stand on it by themselves
Colors ready to use: ${Object.keys(require('./make/program.cjs').BASE).join(', ')}
`
const plain=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
const CHECK=`Decide first, in one line each, and tell the person only the idea. Do not ask for more detail: choose well.
1 Idea: the one thing a person would remember. Then style (cartoon, low poly, realistic) and mood.
2 Silhouette: must read in black, from the front. Three sizes: one large mass, some medium parts, many small ones.
3 Parts from large to small, each a group with a name. Nothing is only a box: edges, trim, thickness, joints.
4 Color: 3 to 5 materials of one family plus one accent. Two tones for each large area.
5 Imperfect on purpose: turn, size and tone change a little between copies.
With a photo: rtkx make photo first. Copy its shapes from the ruled picture, do not invent.
Then: write the recipe, rtkx make draw, look, fix the largest difference, rtkx make fit when there is a photo, build.
`
function plan(words){
  const all=JSON.parse(fs.readFileSync(path.join(HERE,'plan.json'),'utf8')),asked=plain(words).match(/[a-z]+/g)??[],stem=w=>w.length>4?w.replace(/s$/,''):w
  const hit=Object.entries(all).map(([name,e])=>({name,e,n:asked.filter(w=>name===w||e.words.split(' ').some(x=>x===w||stem(x)===stem(w))).length})).filter(x=>x.n).sort((a,b)=>b.n-a.n).slice(0,2)
  return CHECK+(hit.length?hit.map(({name,e})=>'\n'+name+(e.tall?', '+e.tall+' studs tall':'')+'\n  build: '+e.build+'\n  beauty: '+e.beauty+'\n').join(''):'\nNo notes for these words. Known: '+Object.keys(all).join(', ')+'\n')
}
function kitText(names){
  const {kit}=require('./make/pieces.cjs')
  if(!names.length)return 'Pieces: '+Object.keys(kit).filter(k=>!kit[k].raw).join(', ')+'\nEach takes {at, turn, scale} and its own options: rtkx make kit house tree skirt\n'
  return names.map(n=>{if(!kit[n])throw Error('No piece "'+n+'". Pieces: '+Object.keys(kit).join(', '));return n+'({at, turn, scale, '+kit[n].fields+'})'}).join('\n')+'\n'
}
// The recipe and the picture are handled by a process that can read these folders and do nothing else.
function child(job,reads,{timeout=170000}={}){
  const allow=[...new Set([__dirname,...reads.map(f=>path.resolve(f))])],node=process.execPath
  const r=spawnSync(node,['--permission',...allow.map(f=>'--allow-fs-read='+f+(fs.statSync(f,{throwIfNoEntry:false})?.isDirectory()?path.sep+'*':'')),'--no-warnings','--disallow-code-generation-from-strings','--max-old-space-size=3000',path.join(HERE,'child.cjs')],{input:JSON.stringify(job),encoding:'utf8',timeout,maxBuffer:400*1024*1024,windowsHide:true,env:{PATH:process.env.PATH??'',SystemRoot:process.env.SystemRoot??''}})
  if(r.error)throw Error(r.error.code==='ETIMEDOUT'?'The recipe took too long. Use fewer pieces or --seconds':r.error.message)
  let out;try{out=JSON.parse(r.stdout)}catch{throw Error('The drawing process stopped: '+(r.stderr||'').trim().split('\n').slice(-2).join(' ').slice(0,400))}
  if(out.error)throw Error(out.error);return out
}
const need=f=>{const s=fs.statSync(f,{throwIfNoEntry:false});if(!s?.isFile())throw Error('File not found: '+f);if(s.size>60e6)throw Error('File over 60 MB: '+f);return path.resolve(f)}
// Files named by the recipe that the child may read: only inside the folder of the recipe.
function named(code,dir){const out=[];for(const m of code.matchAll(/\b(?:photo|trace)\(\s*(['"])([^'"]+)\1/g)){const f=path.resolve(dir,m[2]);if(path.relative(dir,f).startsWith('..')||path.isAbsolute(m[2]))throw Error('The recipe may only read files of its own folder: '+m[2]);if(fs.existsSync(f))out.push(fs.realpathSync(f))}return out}
function save(dir,files){fs.mkdirSync(dir,{recursive:true});for(const f of files??[])fs.writeFileSync(path.join(dir,f.name),Buffer.from(f.data,'base64'))}
function options(args){
  const flags={},files=[],list=['add','drop'],yes=['object','place','flip','big','shapes','light','terrain','open'],values=['tall','box','view','ref','seconds','out','at','studio','add','drop']
  for(let i=0;i<args.length;i++){const a=args[i];if(!a.startsWith('--')){files.push(a);continue}const k=a.slice(2);if(yes.includes(k)){flags[k]=true;continue}if(!values.includes(k)||args[i+1]===undefined)throw Error('Unknown or incomplete option '+a+'\n'+usage);const v=args[++i];if(list.includes(k)){const n=v.split(',').map(Number);if(n.length<6||n.length%2||n.some(x=>!Number.isFinite(x)))throw Error('--'+k+' needs three points or more: x,y,x,y,x,y');(flags[k]??=[]).push(n.reduce((o,x,q)=>(q%2?o.at(-1).push(x):o.push([x]),o),[]))}else flags[k]=v}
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
  if(!['photo','draw','fit','build','studio'].includes(action))throw Error('Unknown command '+action+'\n'+usage)
  if(files.length!==1)throw Error('rtkx make '+action+' takes one file')
  const file=need(files[0]),dir=path.dirname(file),out=flags.out?path.resolve(flags.out):dir
  if(action==='photo'){const r=child({action,file,tall:flags.tall,object:flags.object,place:flags.place,box:flags.box,flip:flags.flip,add:flags.add,drop:flags.drop,big:flags.big},[file]);save(out,r.files);return log(r.text)}
  if(!/\.[cm]?js$/i.test(file))throw Error('A recipe is a .js file')
  const code=fs.readFileSync(file,'utf8'),ref=flags.ref?need(flags.ref):undefined,job={action:action==='studio'?'build':action,file,code,ref,big:flags.big,views:flags.view,seconds:flags.seconds,shapes:flags.shapes,version,at:flags.at,light:flags.light,terrain:flags.terrain}
  live.note(home,file,{state:action})
  let r;try{r=child(job,[...named(code,dir),...(ref?[ref]:[])])}catch(e){live.note(home,file,{state:'error',error:e.message});throw e}
  if(action==='fit'&&r.code!==code)fs.writeFileSync(file,r.code)
  live.note(home,file,{state:'done',scene:r.scene,score:r.score})
  if(action!=='studio'){save(out,r.files);return log(r.text+(action==='build'?'\n'+r.files.map(f=>'  '+path.join(out,f.name)).join('\n'):''))}
  const scripts=r.files.filter(f=>f.name.endsWith('.luau')).map(f=>Buffer.from(f.data,'base64').toString('utf8')),said=await require('./make/studio.cjs').send(scripts,{studio:flags.studio})
  return log(r.text.split('\n').filter(l=>!l.includes('.gltf')).join('\n')+'\nIn Studio: '+said+'. Ctrl+Z there takes it back')
}
module.exports={command,plan,kitText,child,usage,named}
