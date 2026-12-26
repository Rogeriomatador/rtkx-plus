'use strict'
// rtkx script: from a short request to a script worth keeping. The plan says what an excellent one has, and the tested
// modules of blocks/ do the hard part, copied to the project or to Studio without passing through the model.
const fs=require('node:fs'),path=require('node:path')
const DIR=path.join(__dirname,'blocks'),names=()=>fs.readdirSync(DIR).filter(f=>/^[A-Z]\w*\.luau$/.test(f)).map(f=>f.slice(0,-5)).sort()
const source=n=>fs.readFileSync(path.join(DIR,n+'.luau'),'utf8').replace(/\r\n/g,'\n')
// The lines of comment at the top of each module are its manual.
const manual=n=>{const out=[];for(const l of source(n).split('\n')){if(!l.startsWith('--'))break;if(!l.startsWith('--!'))out.push(l.replace(/^-- ?/,''))}return out.join('\n')}
const needs=n=>[...new Set([...source(n).matchAll(/require\(script\.Parent:WaitForChild\("(\w+)"\)\)/g)].map(m=>m[1]))]
const all=l=>{const out=[];const go=n=>{if(out.includes(n))return;if(!names().includes(n))throw Error('No block "'+n+'". Blocks: '+names().join(', '));out.push(n);needs(n).forEach(go)};l.forEach(go);return out}
const usage=`rtkx script plan "WORDS": what an excellent script for that has, the tested blocks that do it and their few lines. Start here
rtkx script add NAME...: puts blocks (and what they need) in the project, to require from ReplicatedStorage.Blocks [--to DIR]
rtkx script studio NAME...: the same, straight into the open Studio, only when the person asked
rtkx script show NAME...: the manual of a block
Blocks: ${names().join(', ')}
`
const RULES=`Decide what the person left out, say it in one line, deliver it working. Do not ask.
1 The server owns what matters (life, money, who was hit). The player's side asks and shows.
2 What answers a press shows at once on that player's side: trail, sound, button.
3 Whatever a message brings is checked: type, limits, distance, rest time.
4 Everything started has an end: death, leaving, a new character, the round over.
5 Think of: pressed 20 times, dead, left in the middle, two at once, a phone, a slow connection.
6 It must feel good: a beat before, the hit, what stays after. Never one flat color.
7 Numbers to adjust in one table at the top. Short names, in the style of the game.
Then rtkx luau check (or studio, view check), and fix what it says.
`
const plain=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
function plan(words){
  const P=JSON.parse(fs.readFileSync(path.join(DIR,'plan.json'),'utf8')),asked=plain(words).match(/[a-z]+/g)??[],stem=w=>w.length>4?w.replace(/s$/,''):w
  const found=Object.entries(P).map(([k,e])=>({k,e,n:asked.filter(w=>w===k||e.words.split(' ').some(x=>x===w||stem(x)===stem(w))).length})).filter(x=>x.n).sort((a,b)=>b.n-a.n).slice(0,3).filter((x,i,l)=>!l.some((y,j)=>j!==i&&y.e.use.indexOf(x.e.use[0])>0&&(y.n>=x.n||j<i)))
  if(!found.length)return RULES+'\nNo ready block for these words. Blocks: '+names().join(', ')+'. rtkx script show NAME\n'
  const use=[...new Set(found.flatMap(x=>x.e.use))],main=[...new Set(found.map(x=>x.e.use[0]))]
  return RULES+'\nBlocks, tested here against cheats, failures and spam. Add them, do not write them again: rtkx script add '+main.join(' ')+'\n'+
    main.map(n=>'\n'+manual(n)).join('\n')+'\n'+(use.length>main.length?'\nThey also use: '+use.filter(n=>!main.includes(n)).join(', ')+' (rtkx script show NAME)\n':'')+
    found.map(({k,e})=>'\n'+k+(e.extra?.length?'\n- '+e.extra.join('\n- '):'')+(e.server?'\nserver:\n'+e.server:'')+(e.client?'\nplayer:\n'+e.client:'')).join('\n')+'\n'
}
// Where shared modules live in a Rojo project: the folder that goes to ReplicatedStorage.
function shared(root){
  const f=path.join(root,'default.project.json');if(!fs.existsSync(f))return null
  try{const t=JSON.parse(fs.readFileSync(f,'utf8')).tree?.ReplicatedStorage,q=[t];while(q.length){const n=q.shift();if(!n||typeof n!=='object')continue;if(typeof n.$path==='string'&&fs.statSync(path.join(root,n.$path),{throwIfNoEntry:false})?.isDirectory())return {dir:path.join(root,n.$path),direct:n===t};q.push(...Object.entries(n).filter(([k])=>k[0]!=='$').map(([,v])=>v))}}catch{}
  return null
}
function add(list,{to,root=process.cwd()}={}){
  const l=all(list),home=to?{dir:path.resolve(to)}:shared(root)??{dir:root},dir=path.basename(home.dir)==='Blocks'?home.dir:path.join(home.dir,'Blocks');fs.mkdirSync(dir,{recursive:true});const kept=[],done=[]
  // What the person changed stays as it is.
  for(const n of l){const f=path.join(dir,n+'.luau');if(fs.existsSync(f)){if(fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n')!==source(n))kept.push(n);continue}fs.writeFileSync(f,source(n));done.push(n)}
  return {dir,done,kept,all:l}
}
// One script that makes or keeps the modules inside ReplicatedStorage.Blocks.
function studio(list){
  const l=all(list),long=s=>{let e='';while(s.includes(']'+e+']'))e+='=';return '['+e+'[\n'+s+']'+e+']'}
  return `local home = game:GetService("ReplicatedStorage")\nlocal folder = home:FindFirstChild("Blocks") or Instance.new("Folder")\nfolder.Name = "Blocks"\nfolder.Parent = home\nlocal new, kept = {}, {}\nlocal function put(name, source)\n\tlocal m = folder:FindFirstChild(name)\n\tif m then\n\t\tif m.Source ~= source then table.insert(kept, name) end\n\t\treturn\n\tend\n\tm = Instance.new("ModuleScript")\n\tm.Name = name\n\tm.Source = source\n\tm.Parent = folder\n\ttable.insert(new, name)\nend\n${l.map(n=>'put("'+n+'", '+long(source(n))+')').join('\n')}\ngame:GetService("ChangeHistoryService"):SetWaypoint("RTKX blocks")\nreturn "added " .. table.concat(new, ", ") .. (#kept > 0 and ". Kept as they were: " .. table.concat(kept, ", ") or "")`
}
async function command(argv,{log=s=>process.stdout.write(s+'\n'),root=process.cwd(),send}={}){
  const [action,...rest]=argv;if([undefined,'help','--help','-h'].includes(action))return log(usage.trimEnd())
  let to,program;const list=[];for(let i=0;i<rest.length;i++){if(rest[i]==='--to'||rest[i]==='--studio'){if(rest[i+1]===undefined)throw Error(rest[i]+' needs a value');if(rest[i]==='--to')to=rest[++i];else program=rest[++i]}else if(rest[i].startsWith('--'))throw Error('Unknown option '+rest[i]+'\n'+usage);else list.push(rest[i])}
  if(action==='plan')return log(plan(list.join(' ')).trimEnd())
  if(!['add','studio','show'].includes(action))throw Error('Unknown command '+action+'\n'+usage)
  if(!list.length)throw Error('Name one block or more: '+names().join(', '))
  if(action==='show')return log(list.map(n=>{all([n]);return n+'\n'+manual(n)}).join('\n\n'))
  if(action==='studio')return log('In Studio: '+await (send??require('./make/studio.cjs').send)([studio(list)],{studio:program})+'. Ctrl+Z there takes it back')
  const r=add(list,{to,root});log((r.done.length?r.done.join(', ')+' in '+r.dir:'Nothing new in '+r.dir)+(r.kept.length?'. Changed by someone, so kept: '+r.kept.join(', '):'')+'. Do not read them: rtkx script show NAME has the manual')
}
module.exports={command,plan,add,studio,all,names,manual,usage}
