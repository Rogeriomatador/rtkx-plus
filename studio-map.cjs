'use strict'
// The scripts of the open place in one short page: who exists, who needs whom, which remotes cross to the other side.
// And a review of them: only what will fail or hurt, with the row. Reads through the official tools, never writes.
const {check,report}=require('./luau-check.cjs'),{script,backup}=require('./studio-code.cjs')
const MAX=160,plain=p=>p.replace(/^game\./,'')
const SIDE=(cls,p)=>cls==='LocalScript'||/^(?:StarterGui|StarterPlayer|StarterPack|ReplicatedFirst)\b/.test(plain(p))&&cls!=='ModuleScript'?'client':cls==='Script'?'server':'module'
async function each(list,n,fn){const out=Array(list.length);let k=0;await Promise.all(Array.from({length:Math.min(n,list.length)},async()=>{while(k<list.length){const i=k++;out[i]=await fn(list[i],i)}}));return out}
async function facts(s,text){const r=await check(text,{side:s.cls==='File'?'unknown':SIDE(s.cls,s.path)}),rel=await require('./relations.cjs').relations({type:'lines',rows:text.match(/[^\n]*\n|[^\n]+$/g)??[]}).catch(()=>null);return {...s,...r,values:rel?.values??[]}}
async function all(host,a){
  if(host.files)return {list:await each(host.files,4,f=>facts(f,f.text).catch(e=>({...f,error:e.message.slice(0,120)}))),shown:new Set(host.files.map(f=>f.path)),copies:0,cut:0,picked:host.files.length===1}
  const {target_file,path:_,...base}=a.params??{},want=a.query===undefined?null:(Array.isArray(a.query)?a.query:String(a.query).split(',')).map(s=>s.trim().toLowerCase()).filter(Boolean),file=target_file??a.file
  const text=await host.call('search_game_tree',{...base,instance_type:'LuaSourceContainer',max_depth:12,head_limit:400});let rows
  try{rows=JSON.parse(text.replace(/^Note: [^\n]*\n\s*(?=\[)/,''))}catch{throw Error('Unexpected search_game_tree format')}
  const seen=new Set();let list=(Array.isArray(rows)?rows:[]).filter(r=>typeof r?.fullPath==='string'&&!seen.has(r.fullPath)&&seen.add(r.fullPath)).map(r=>({path:'game.'+plain(r.fullPath),cls:r.className??''}))
  const copies=list.filter(s=>backup(plain(s.path))).length;list=list.filter(s=>!backup(plain(s.path)))
  const own=s=>plain(s.path).toLowerCase(),pick=want??(file?[plain(String(file)).toLowerCase()]:null),shown=pick?list.filter(s=>pick.some(w=>own(s)===w||own(s).endsWith('.'+w)||own(s).includes(w))):list
  if(pick&&!shown.length)throw Error('No script matches '+pick.join(', '))
  const cut=list.length>MAX,use=cut?[...new Set([...shown,...list])].slice(0,MAX):list
  const read=await each(use,4,async s=>{try{const t=await host.call('script_read',{...base,target_file:s.path}),q=script(t);return q?await facts(s,q.text):{...s,error:'could not be read'}}catch(e){return {...s,error:e.message.slice(0,120)}}})
  return {list:read,shown:new Set(shown.map(s=>s.path)),copies,cut:cut?list.length:0,picked:!!pick}
}
// Remotes seen from both sides. A name that only one side knows is a sure sign of a mistake, unless code builds the name.
function wires(list){
  const by=new Map();for(const s of list)for(const r of s.remotes??[]){const w=by.get(r.name)??by.set(r.name,{send:[],hear:[]}).get(r.name);w[r.way].push({s,...r})}
  const bad=[];for(const [name,w] of by){for(const at of ['server','client']){const a=w.send.filter(x=>x.at===at),b=w.hear.filter(x=>x.at===at);if(a.length&&!b.length)bad.push({s:a[0].s,row:a[0].row,text:'remote '+name+' is sent to the '+at+', and nothing there hears it'});if(b.length&&!a.length)bad.push({s:b[0].s,row:b[0].row,text:'remote '+name+' is heard on the '+at+', and nothing sends it'})}}
  return {by,bad}
}
const short=(s,all)=>{const n=plain(s).split('.').at(-1);return all.filter(x=>plain(x.path).split('.').at(-1)===n).length>1?plain(s).split('.').slice(-2).join('.'):n}
async function map(host,a){
  const {list,shown,copies,cut}=await all(host,a),ok=list.filter(s=>!s.error),{by}=wires(ok),out=[],folders=new Map();let chars=0
  for(const s of list){chars+=s.chars??0;if(!shown.has(s.path))continue;const p=plain(s.path).split('.'),f=p.slice(0,-1).join('.');(folders.get(f)??folders.set(f,[]).get(f)).push({s,n:p.at(-1)})}
  const uses=new Map();for(const s of ok)for(const r of s.requires)uses.set(r.name,(uses.get(r.name)??0)+1)
  for(const [f,l] of folders){out.push(f);for(const {s,n} of l){
    if(s.error){out.push(' '+n+': '+s.error);continue}
    const mine=new Set(s.values.filter(v=>v.kind==='function'&&!/[.:].*[.:]/.test(v.name)).map(v=>v.name.split(/[.:]/).at(-1))),open=s.cls==='ModuleScript'?s.values.filter(v=>v.kind==='function'&&/[.:]/.test(v.name)).map(v=>v.name.split(/[.:]/).at(-1)):[...mine],fns=[...new Set(open.length?open:mine)]
    const need=[...new Set(s.requires.map(r=>r.name))],way=(w,at)=>[...new Set(s.remotes.filter(r=>r.way===w).map(r=>r.name))]
    out.push(' '+n+' '+(s.cls==='LocalScript'?'client':s.cls==='Script'?'server':'module')+' '+s.rows+(fns.length?' | '+fns.slice(0,9).join(' ')+(fns.length>9?' +'+(fns.length-9):''):'')+(need.length?' | needs '+need.join(' '):'')+(way('send').length?' | sends '+way('send').join(' '):'')+(way('hear').length?' | hears '+way('hear').join(' '):''))
  }}
  const free=[...uses].sort((a,b)=>b[1]-a[1]).filter(x=>x[1]>2).slice(0,6)
  return ok.length+' scripts, '+ok.reduce((n,s)=>n+s.rows,0)+' rows'+(cut?' (first '+MAX+' of '+cut+')':'')+(copies?', '+copies+' backup copies left out':'')+(free.length?'. Most used: '+free.map(([n,c])=>n+' '+c).join(', '):'')+(by.size?'. Remotes: '+by.size:'')+'\nname kind rows | functions | needs | remotes. Open one with query "Script.name"\n'+out.join('\n')
}
async function review(host,a){
  const {list,shown,picked,cut}=await all(host,a),ok=list.filter(s=>!s.error),{bad}=wires(ok),out=[];let n=0,clean=0
  for(const s of ok){if(!shown.has(s.path))continue;const w=bad.filter(b=>b.s===s).map(b=>({row:b.row,level:'risk',text:b.text})),notes=[...s.notes,...w].sort((x,y)=>x.row-y.row),t=report(notes,{hints:picked||shown.size<4});n+=notes.filter(x=>x.level!=='hint').length;if(t)out.push(short(s.path,list)+'\n'+t);else clean++}
  for(const s of list)if(s.error&&shown.has(s.path))out.push(plain(s.path)+': '+s.error)
  const hints=picked||shown.size<4?0:ok.filter(s=>shown.has(s.path)).reduce((k,s)=>k+s.notes.filter(x=>x.level==='hint').length,0)
  return shown.size+' scripts reviewed'+(cut?' (first '+MAX+' of '+cut+')':'')+', '+n+' problem'+(n===1?'':'s')+', '+clean+' clean'+(hints?', '+hints+' small hints left out (ask for one script to see them)':'')+(out.length?'\n'+out.join('\n'):'')
}
// The same two pages for Luau files on disk (Rojo and similar): the ending of the name says the side.
function onDisk(target){
  const fs=require('node:fs'),path=require('node:path'),full=path.resolve(target),files=[],one=fs.statSync(full).isFile(),top=one?path.dirname(full):full
  const add=f=>{const n=path.basename(f).replace(/\.luau?$/,''),cls=/\.client$/.test(n)?'LocalScript':/\.server$/.test(n)?'Script':'ModuleScript',rel=path.relative(top,f).split(path.sep),own=rel.slice(0,-1),name=n.replace(/\.(?:client|server)$/,'');files.push({path:[...own,...(name==='init'&&own.length?[]:[name])].map(x=>x.replaceAll('.','_')).join('.'),cls,text:fs.readFileSync(f,'utf8')})}
  if(one)add(full);else{const q=[full];while(q.length&&files.length<MAX){const d=q.shift();for(const e of fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:1)){if(e.name.startsWith('.')||/^(?:node_modules|_Index|DevPackages)$/.test(e.name)||/\.spec\.luau?$/.test(e.name))continue;const f=path.join(d,e.name);if(e.isDirectory())q.push(f);else if(/\.luau?$/.test(e.name)&&files.length<MAX&&fs.statSync(f).size<1<<20)add(f)}}}
  if(!files.length)throw Error('No .luau or .lua file in '+target);return {files}
}
async function command(args){
  const say=args.find(a=>a.startsWith('--')),target=args.filter(a=>!a.startsWith('--'))[0]
  if(!target||say&&!['--mapa','--map'].includes(say)){console.log('Uso: rtkx luau ARQUIVO_OU_PASTA [--mapa]\nSem --mapa, mostra só os problemas: nomes que não existem, laços que travam, servidor e cliente trocados, remotes sem par, dados salvos sem proteção.');return}
  console.log(await (say?map:review)(onDisk(target),{}))
}
module.exports={map,review,wires,SIDE,onDisk,command}
