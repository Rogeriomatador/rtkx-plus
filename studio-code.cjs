'use strict'
// Code of the open Roblox place through the official read-only tools: a definition, a script or
// some rows by name, in one call. Nothing here runs Luau or writes to Studio.
const S=()=>require('./symbol.cjs')
const size=Buffer.byteLength
const WHOLE=6144,MAX_SCRIPTS=12,CAP=/^\.\.\. Search stopped after reaching the limit of (\d+) matches\.?$/
const identifier=/^[A-Za-z_]\w*$/
const clip=(s,n)=>s.length>n?s.slice(0,n).replace(/[\uD800-\uDBFF]$/,'')+'…':s
const plain=p=>p.replace(/^game\./,'')
// Copies kept for safety are reported after the script in use, never instead of it.
const backup=p=>/(?:^|[._ ])(?:\w*_)?(?:backups?|bkp?|old)(?:[._ \d]|[A-Z]|$)/i.test(p)
// Studio numbers every row as `    12→text`. Give back the script itself, or null for any other shape.
function script(text){
  const extra=/\nNote: Requested to read until line \d+, but file only has \d+ lines\s*$/.exec(text)
  const rows=(extra?text.slice(0,extra.index):text).split('\n')
  const first=Number(/^ *(\d+)→/.exec(rows[0])?.[1])
  if(!first)return null
  const out=[]
  for(let i=0;i<rows.length;i++){
    const m=/^ *(\d+)→/.exec(rows[i])
    if(!m||Number(m[1])!==first+i)return null
    out.push(rows[i].slice(m[0].length))
  }
  return {first,text:out.join('\n')}
}
// What the official tool would have sent for the same rows. Used only to count savings.
const numbered=(rows,first)=>rows.map((s,i)=>String(first+i).padStart(6)+'→'+s.replace(/\n$/,'')).join('\n')
// `Path: A.B | Line: 3 | text` for each match, or null when a row has another shape.
function matches(text){
  const out=[]
  let cap=0
  for(const row of text.split(/\r?\n/)){
    if(!row.trim())continue
    const m=/^Path: (.+?) \| Line: (\d+) \| (.*)$/.exec(row),stop=CAP.exec(row)
    if(m)out.push({path:m[1],line:Number(m[2]),text:m[3].trim()})
    else if(stop)cap=Number(stop[1])
    else return null
  }
  return out.length?{hits:out,cap}:null
}
// Each path once. A long row is cut around the text that was asked for.
function grouped({hits,cap},query='',limit=Infinity){
  const short=s=>{
    const at=query&&s.length>240?s.indexOf(query):-1
    return at>200?'…'+clip(s.slice(at-80).replace(/^[\uDC00-\uDFFF]/,''),240):clip(s,240)
  }
  const by=new Map()
  for(const h of hits.slice(0,limit)){if(!by.has(h.path))by.set(h.path,[]);by.get(h.path).push(h.line+' '+short(h.text))}
  const rest=hits.length-Math.min(hits.length,limit)
  return [...by].map(([p,rows])=>p+'\n'+rows.join('\n')).join('\n')+(rest?'\n… '+rest+' more':'')+
    (cap?'\nINCOMPLETE: Studio stops at '+cap+' matches. Use a narrower text':'')
}
const summary=m=>m.hits.length+' matches in '+new Set(m.hits.map(h=>h.path)).size+' scripts'
// Query is a Luau pattern upstream. Quote it when the text itself is wanted.
const quote=s=>s.replace(/[\^$()%.[\]*+\-?]/g,'%$&')
/* host: {call(source,params) -> text or throws, put(raw,path,scope params,official text) -> snapshot} */
async function lookup(host,a){
  if(['limit','offset','since','prior','fields','take','audit','budgetTokens'].some(k=>a[k]!==undefined)||(a.view!==undefined&&a.view!=='auto'))
    throw Error('Studio lookup uses query and params only. Add source for other views')
  const {target_file,path:_,should_read_entire_file:_a,start_line_one_indexed:_b,end_line_one_indexed_inclusive:_c,...base}=a.params??{}
  const within=target_file??a.file,asked=typeof a.query==='string'&&/^[\w.]{3,}(?:\s*:\s*\d+(?:\s*[-:]\s*\d+)?|[:]\w+)?(?:\s*,\s*[\w.]{3,}(?:\s*:\s*\d+(?:\s*[-:]\s*\d+)?|[:]\w+)?)+$/.test(a.query.trim())?a.query.split(',').map(s=>s.trim()):a.query,list=S().names(asked)
  if(within!==undefined&&typeof within!=='string')throw Error('target_file is one script name')
  const docs=new Map(),kept=new Map(),searched=new Map()
  const {rtkxFull,rtkxIfId}=base
  delete base.rtkxFull
  delete base.rtkxIfId
  // Candidates stay out of the snapshots. Only scripts that are shown push older ones out.
  function keep(d){
    if(!kept.has(d.target))kept.set(d.target,host.put(d.raw,d.target,{...base,target_file:d.target},d.sent))
    return kept.get(d.target)
  }
  async function read(name){
    const target='game.'+plain(name)
    if(!docs.has(target)){
      const text=await host.call('script_read',{...base,target_file:target}),s=script(text)
      if(!s||s.first!==1)throw Error('Unexpected script_read format. Use source script_read')
      docs.set(target,{type:'lines',label:plain(target)+' script_read',target,raw:s.text,sent:text,rows:s.text.match(/[^\n]*\n|[^\n]+$/g)??[]})
    }
    return docs.get(target)
  }
  // Scripts whose path ends with the given name. The most used copy is not guessed: several are listed.
  async function scripts(name){
    const want=plain(name),own=want.split('.').at(-1)
    if(!searched.has(want)){
      const text=await host.call('search_game_tree',{...base,keywords:own.split(/[\s,]+/).sort((a,b)=>b.length-a.length)[0],instance_type:'LuaSourceContainer',max_depth:10,head_limit:200})
      let rows
      try{rows=JSON.parse(text.replace(/^Note: [^\n]*\n\s*(?=\[)/,''))}catch{rows=[]}
      const paths=[...new Set((Array.isArray(rows)?rows:[]).map(r=>r?.fullPath).filter(p=>typeof p==='string'))]
      const same=(p,w)=>p===w||p.endsWith('.'+w)
      let found=paths.filter(p=>same(p,want))
      if(!found.length)found=paths.filter(p=>same(p.toLowerCase(),want.toLowerCase()))
      searched.set(want,found)
    }
    const all=searched.get(want),main=all.filter(p=>!backup(p))
    return {all,use:main.length===1?main:all.length===1?all:[]}
  }
  async function one(name){
    if(/^game\./.test(name))return {path:name,also:[]}
    const {all,use}=await scripts(name)
    if(use.length)return {path:use[0],also:all.filter(p=>p!==use[0])}
    if(all.length)throw Error(name+': '+all.length+' scripts. Use more of the path\n'+all.slice(0,10).join('\n')+(all.length>10?'\n…':''))
    return null
  }
  const others=also=>also.length?'\nAlso: '+also.slice(0,5).join(', ')+(also.length>5?', +'+(also.length-5):''):''
  async function whole({path:p,also}){
    const d=keep(await read(p)),head=d.id+' '+plain(p)+' '+d.rows.length+' rows'
    if(d.bytes<=WHOLE)return head+'\n'+d.raw+others(also)
    const map=await require('./outline.cjs').outline(d)
    // Data scripts can have no functions at all: map the tables, not nothing.
    return map.replace(d.id+' outline',d.id+' '+plain(p)+' outline')+(/ outline 0 symbols\//.test(map)?'\nNo named functions. recall id start end':'')+others(also)
  }
  async function rows(name,from,to){
    const s=await one(name)
    if(!s)throw Error(name+': no script with this name')
    const light=await read(s.path),total=light.rows.length
    if(from<1||from>total||to<from)throw Error(plain(s.path)+' has '+total+' rows')
    const d=keep(light),end=Math.min(to,total),label=plain(s.path)
    if(rtkxIfId===d.id && !rtkxFull)return d.id+' '+label+' unchanged; recall '+from+'-'+end+others(s.also)
    if(!rtkxFull && (end-from>=100 || d.bytes>6144)){
      let stop=from-1,bytes=0
      while(stop<end && stop-from<99){
        bytes+=size(d.rows[stop])
        if(bytes>4096 && stop>=from)break
        stop++
      }
      if(stop<end)return d.id+' '+label+' rows '+from+'-'+stop+' of '+total+'. PARTIAL; search id or recall '+(stop+1)+'-'+end+'; params.rtkxFull for legacy range\n'+d.rows.slice(from-1,stop).join('')+others(s.also)
    }
    const picked=d.rows.slice(from-1,end).map(r=>r.replace(/\n$/,'')),F=require('./fold.cjs')
    // Asked for the whole script: long tables of numbers show their name and first row. A shorter range is always exact.
    let hide=end-from>=199?F.tables(picked).map(([a,b])=>[a+from-1,b+from-1]):[]
    if(hide.reduce((n,[a,b])=>n+picked.slice(a-from,b-from+1).join('').length,0)<3000)hide=[]
    let last=end,text=F.print(picked,hide,from)
    // Past this size Claude Code keeps the reply in a file, and it is read again from there.
    if(text.length>F.MOST){
      let n=0,i=from;const closed=r=>hide.some(([a,b])=>r>=a&&r<=b)
      for(;i<=end;i++){if(!closed(i))n+=picked[i-from].length+1;if(n>F.MOST-400)break}
      const h=hide.find(([a,b])=>i>a&&i<=b);last=Math.max(from,(h?h[0]:i)-1);hide=hide.filter(([,b])=>b<=last);text=F.print(picked.slice(0,last-from+1),hide,from)
    }
    const own=label.split('.').at(-1)
    return d.id+' '+label+' rows '+from+'-'+last+(last<end?' of '+total+'. NEXT, in another call: '+own+':'+(last+1)+'-'+end:end<to?' (end of script)':'')+
      (hide.length?'. '+hide.length+' tables of numbers are closed as ⋯from-to; exact rows: '+own+':'+hide[0].join('-'):'')+'\n'+text+others(s.also)
  }
  async function grep(pattern){
    const text=await host.call('script_grep',{...base,query:pattern})
    return matches(text)??{hits:[],cap:0}
  }
  // The definition of a name, from the scripts that seem to declare it.
  async function define(q){
    const want=q.replace(/::|:/g,'.'),own=want.split('.').at(-1),owner=want.split('.').slice(0,-1).join('.')
    const found=[],noted=[]
    let count=0
    async function scan(paths,name){
      for(const p of paths){
        const d=await read(p),{hits}=await S().definitions(d,name)
        found.push(...hits.map(h=>({...h,rel:plain(p),raw:d.raw})))
      }
    }
    if(within!==undefined){
      const s=await one(within)
      if(!s)throw Error(within+': no script with this name')
      await scan([s.path],q)
      if(!found.length)throw Error(q+': no definition found in '+plain(s.path)+near((await S().definitions(await read(s.path),q)).all,q))
      return {found}
    }
    if(!identifier.test(own))return {found,text:true}
    async function candidates(pattern){
      const m=await grep(pattern)
      if(m.cap)noted.push('Scan incomplete: Studio stops at '+m.cap+' matches.')
      const paths=[...new Set(m.hits.map(h=>h.path))].sort((a,b)=>backup(a)-backup(b))
      count=Math.max(count,paths.length)
      if(paths.length>MAX_SCRIPTS)noted.push('Read '+MAX_SCRIPTS+' of '+paths.length+' scripts.')
      return paths.slice(0,MAX_SCRIPTS)
    }
    await scan(await candidates('function%s+[%w_.:]*%f[%w_]'+own+'%s*[(<]'),q)
    // Script.name also works when the module table inside the script has another name.
    if(!found.length&&owner){
      const s=await one(owner).catch(()=>null)
      if(s)await scan([s.path],own)
    }
    if(found.length)return {found,note:noted.join(' ')}
    if(!owner){
      const s=await one(q)
      if(s)return {found,script:s}
    }
    noted.length=0
    const paths=new Set()
    for(const pattern of ['%f[%w_]'+own+'%s*=[^=]','local%s+'+own+'%s*:','type%s+'+own+'%f[^%w_]'])for(const p of await candidates(pattern))paths.add(p)
    await scan([...paths].slice(0,MAX_SCRIPTS),q)
    // `local X = require(...)` names a module, it does not define it.
    const real=found.filter(h=>!/=\s*require\b/.test(h.text))
    return {found:real.length?real:found,note:noted.join(' ')}
  }
  const near=(all,q)=>{const close=S().near(all,q);return close.length?'. Similar: '+close.join(', '):''}
  const parts=[],missing=[]
  for(const q of list){
    try{
      const at=/^(.*\S)\s*:\s*(\d{1,6})(?:\s*[-:]\s*(\d{1,6}))?$/.exec(q)
      if(at){parts.push(await rows(at[1],Number(at[2]),Number(at[3]??at[2])));continue}
      if(/^game\./.test(q)){parts.push(await whole({path:q,also:[]}));continue}
      const r=await define(q)
      if(r.script){parts.push(await whole(r.script));continue}
      if(r.found.length){
        const text=await S().present(new Map([[q,r.found]]),r.note?' '+r.note:'',(raw,rel)=>keep(docs.get('game.'+rel)),{lesser:backup,next:'Use Script.name.'})
        parts.push(text)
        continue
      }
      // Not a definition. Rows with that text answer more than an error would.
      const m=await grep(quote(q))
      if(!m.hits.length)throw Error(q+': not found in the scripts of this place')
      parts.push(q+': '+(r.text?'':'no definition found. ')+summary(m)+'\n'+grouped(m,q,12))
    }catch(e){
      if(list.length===1)throw e
      missing.push(e.message)
    }
  }
  if(!parts.length)throw Error(missing.join('\n'))
  // What does not fit in one reply is named, never lost.
  const most=require('./fold.cjs').MOST,late=[];let used=0
  const sent=parts.filter((p,i)=>{used+=p.length+1;if(i&&used>most){used-=p.length+1;late.push(/^\S+ (\S+)(?: rows (\d+-\d+))?/.exec(p)?.slice(1).filter(Boolean).map(x=>x.split('.').at(-1)).join(':')||p.split(/[\s:]/)[0]);return false}return true})
  const text=[...sent,...(late.length?['NOT SENT, one reply holds '+most+' characters. Ask in another call: '+late.join(', ')]:[]),...missing].map(s=>s.replace(/\n$/,'')).join('\n')
  if(size(text)>S().MAX_REPLY)throw Error('Reply exceeds 64 KiB. Ask for fewer names or rows')
  return text
}
module.exports={script,numbered,matches,grouped,summary,lookup,backup,WHOLE}
