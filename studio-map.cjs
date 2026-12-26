'use strict'
// The scripts of the open place in one short page: who exists, who needs whom, which remotes cross to the other side.
// And a review of them: only what will fail or hurt, with the row. Reads through the official tools, never writes.
const {check,report}=require('./luau-check.cjs'),{script,backup}=require('./studio-code.cjs')
const MAX=160,plain=p=>p.replace(/^game\./,'')
const SIDE=(cls,p)=>cls==='LocalScript'||/^(?:StarterGui|StarterPlayer|StarterPack|ReplicatedFirst)\b/.test(plain(p))&&cls!=='ModuleScript'?'client':cls==='Script'?'server':'module'
async function each(list,n,fn){const out=Array(list.length);let k=0;await Promise.all(Array.from({length:Math.min(n,list.length)},async()=>{while(k<list.length){const i=k++;out[i]=await fn(list[i],i)}}));return out}
async function all(host,a){
  const {target_file,path:_,...base}=a.params??{},want=a.query===undefined?null:(Array.isArray(a.query)?a.query:String(a.query).split(',')).map(s=>s.trim().toLowerCase()).filter(Boolean),file=target_file??a.file
  const text=await host.call('search_game_tree',{...base,instance_type:'LuaSourceContainer',max_depth:12,head_limit:400});let rows
  try{rows=JSON.parse(text.replace(/^Note: [^\n]*\n\s*(?=\[)/,''))}catch{throw Error('Unexpected search_game_tree format')}
  const seen=new Set();let list=(Array.isArray(rows)?rows:[]).filter(r=>typeof r?.fullPath==='string'&&!seen.has(r.fullPath)&&seen.add(r.fullPath)).map(r=>({path:'game.'+plain(r.fullPath),cls:r.className??''}))
  const copies=list.filter(s=>backup(plain(s.path))).length;list=list.filter(s=>!backup(plain(s.path)))
  const own=s=>plain(s.path).toLowerCase(),pick=want??(file?[plain(String(file)).toLowerCase()]:null),shown=pick?list.filter(s=>pick.some(w=>own(s)===w||own(s).endsWith('.'+w)||own(s).includes(w))):list
  if(pick&&!shown.length)throw Error('No script matches '+pick.join(', '))
  const cut=list.length>MAX,use=cut?[...new Set([...shown,...list])].slice(0,MAX):list
  const read=await each(use,4,async s=>{try{const t=await host.call('script_read',{...base,target_file:s.path}),q=script(t);if(!q)return {...s,error:'could not be read'};const {relations}=require('./relations.cjs'),r=await check(q.text,{side:SIDE(s.cls,s.path)}),rel=await relations({type:'lines',rows:q.text.match(/[^\n]*\n|[^\n]+$/g)??[]}).catch(()=>null);return {...s,...r,values:rel?.values??[],chars:t.length}}catch(e){return {...s,error:e.message.slice(0,120)}}})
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
  return shown.size+' scripts reviewed'+(cut?' (first '+MAX+' of '+cut+')':'')+', '+n+' problem'+(n===1?'':'s')+', '+clean+' clean'+(hints?', '+hints+' small hints left out (ask for one script)':'')+(out.length?'\n'+out.join('\n'):'')
}
module.exports={map,review,wires,SIDE}
