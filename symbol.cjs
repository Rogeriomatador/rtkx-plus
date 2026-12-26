'use strict'
// Find a definition by name and return its exact lines in one call, for a file or a whole project.
const fs=require('node:fs'),path=require('node:path')
const MAX_BODY=16384,MAX_REPLY=65536,MAX_FILES=5000,MAX_ENTRIES=40000,MAX_BYTES=64*1024*1024
const code=/\.(?:[cm]?[jt]sx?|pyi?|luau?|gd|go|rs|java|kts?|cs|c|h|cc|cpp|cxx|hpp|swift|php|dart|scala|rb)$/i
const testFile=/(?:^|\/)(?:tests?|__tests__|specs?)\/|[._-](?:test|spec)s?\.|(?:^|\/)test_/i
const dots=s=>s.replace(/::|:/g,'.')
const last=s=>dots(s).split('.').at(-1)
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
const word='[\\p{L}_$#][\\p{L}\\p{N}_$]*'
const keyword=new RegExp('^(?:[\\w@()]+\\s+)*?(?:function\\*?|class|interface|enum(?!\\s+class)|namespace|module|type(?:\\s+function)?|def|func|fn|struct|trait|impl|mod|object|fun(?!\\s+interface)|const(?!\\s+(?:fn|unsafe|enum))|let|var|local(?!\\s+function)|macro_rules!)\\s+(?:\\([^)]*\\)\\s*)?(?:<[^>]*>\\s*)?('+word+'(?:[.:]+'+word+')*)','u')
const assigned=new RegExp('^('+word+'(?:[.:]'+word+')*)\\s*=','u')
const called=new RegExp('('+word+'(?:::~?'+word+')*)\\s*(?:<[^(]*>)?\\s*\\(','u')
function nameOf(text){
  const t=text.trim()
  if(/^#{1,6}\s/.test(t))return t.replace(/^#+\s+|\s+#*$/g,'')
  return (t.match(keyword)??t.match(assigned)??t.match(called))?.[1]??null
}
function named(items){
  const stack=[]
  return items.map(it=>{
    while(stack.length&&stack.at(-1).end<it.row)stack.pop()
    const own=it.name??nameOf(it.text)
    const full=own===null?null:dots(it.name?own:[...stack.map(s=>s.own).filter(Boolean),own].join('.'))
    stack.push({end:it.end,own})
    return {row:it.row,end:it.end,guess:!!it.guess,name:full,text:it.text}
  }).filter(x=>x.name)
}
// Declarations that an outline leaves out: constants, tables, compact methods and object members.
function declarations(view,q){
  const {masked,lang}=view
  if(!masked)return []
  const Q=escape(q),end='(?![\\p{L}\\p{N}_$])'
  const tests=lang==='py'?[new RegExp('^\\s*'+Q+end+'\\s*(?::[^=]+)?=(?!=)','u')]:[
    new RegExp('^\\s*(?:[\\w@]+\\s+)*(?:const|let|var|val|static|final|readonly|type|define)\\s+(?:mut\\s+)?(?:[\\w<>\\[\\],.*&]+\\s+)*'+Q+end+'\\s*(?:[:=;<]|$)','u'),
    new RegExp('^\\s*'+Q+end+'\\s*:\\s*(?:async\\s*)?(?:function\\b|\\([^)]*\\)\\s*=>|[\\w$]+\\s*=>)','u')]
  const {statementEnd}=require('./syntax.cjs')
  const method=new RegExp('^\\s*(?:(?:static|async|get|set|public|private|protected|override|readonly|abstract)\\s+)*\\*?'+Q+end+'\\s*(?:<[^(]*>\\s*)?(?=\\()','u')
  // `const a=1,b=2` declares b too: a name after a comma outside every bracket.
  const several=s=>{
    if(lang!=='js'||!/^\s*(?:export\s+)?(?:const|let|var)\s/.test(s))return false
    const next=new RegExp('^\\s*'+Q+end+'\\s*(?:=(?![=>])|:'+(s.includes('<')?'':'|[,;]|$')+')','u')
    let depth=0
    for(let k=0;k<s.length;k++){
      if('([{'.includes(s[k]))depth++
      else if(')]}'.includes(s[k]))depth--
      else if(s[k]===','&&!depth&&next.test(s.slice(k+1)))return true
    }
    return false
  }
  // name(args){ with nested parentheses or arguments on several rows.
  const isMethod=i=>{
    const m=masked[i].match(method)
    if(!m)return false
    let depth=0
    for(let j=i;j<Math.min(masked.length,i+40);j++){
      const s=masked[j]
      for(let k=j===i?m[0].length:0;k<s.length;k++){
        if('([{'.includes(s[k]))depth++
        else if(')]}'.includes(s[k])&&--depth===0)return /^\s*(?:\{|:[^;?]*\{?\s*$)/.test(s.slice(k+1)+(s.slice(k+1).trim()?'':masked[j+1]??''))
      }
    }
    return false
  }
  return masked.flatMap((s,i)=>{
    if(/^\s*(?:return|if|for|while|switch|catch|await|new)\b/.test(s)||!(lang!=='py'&&isMethod(i)||tests.some(t=>t.test(s))||several(s)))return []
    const stop=statementEnd(masked,i)
    return [{row:i+1,end:stop??i+1,guess:stop===null,name:q,value:true,text:view.lines[i].trim(),...(lang==='py'&&/^\s/.test(s)&&{member:true})}]
  })
}
// Consecutive signatures of the same function are one definition.
function overloads(hits,{masked,lines}){
  const rows=masked??lines
  return hits.reduce((out,h)=>{
    const prev=out.at(-1)
    if(prev&&masked&&prev.name===h.name&&prev.end<h.row&&prev.signature&&rows.slice(prev.end,h.row-1).every(s=>!s.trim())){
      Object.assign(prev,{end:h.end,guess:prev.guess||h.guess})
    }else out.push({...h})
    out.at(-1).signature=!/[{}]\s*$/.test(rows[h.end-1]??'')
    return out
  },[])
}
// Prefer the declaration over `this.name = ...`; the other rows are still reported.
function choose(hits,bytes){
  if(hits.length<2)return {use:hits,also:[]}
  // A later `x = ...` is reported after the definition, never instead of it.
  const first=hits.filter(h=>!h.again)
  if(first.length&&first.length<hits.length){
    const {use}=choose(first,bytes)
    return {use,also:hits.filter(h=>!use.includes(h))}
  }
  // Functions and types before local values, then project code before its tests.
  const code=hits.filter(h=>!h.value),main=(code.length?code:hits).filter(h=>!testFile.test(h.rel??''))
  const kept=main.length?main:code.length?code:hits
  if(kept.length<hits.length){
    const {use}=choose(kept,bytes)
    return {use,also:hits.filter(h=>!use.includes(h))}
  }
  const own=hits.filter(h=>!/^[^(=]*[.][\w$]+\s*=/.test(h.text))
  if(own.length===1)return {use:own,also:hits.filter(h=>h!==own[0])}
  // A few short definitions cost less than a list and a second call.
  if(hits.length<4&&hits.reduce((n,h)=>n+bytes(h),0)<=1500)return {use:hits,also:[]}
  return {use:[],also:hits}
}
async function definitions(d,q){
  if(d.type!=='lines')throw Error('Symbol lookup reads source text. Use fields on records.')
  const view=await require('./outline.cjs').symbols(d),all=named(view.items)
  // Luau constants, tables and their functions come from the parser. Name them by the function around them.
  if(view.values){
    const known=new Set(all.map(x=>x.row+' '+last(x.name))),outer=[...all]
    for(const v of view.values){
      if(known.has(v.row+' '+last(v.name)))continue
      const around=outer.filter(x=>x.row<v.row&&x.end>=v.end).at(-1)
      all.push({row:v.row,end:v.end,guess:view.partial,name:(around?around.name+'.':'')+dots(v.name),value:v.kind!=='function',...(v.again&&{again:true}),text:view.lines[v.row-1].trim()})
    }
    all.sort((a,b)=>a.row-b.row)
  }
  const want=dots(q)
  const same=(list,test)=>list.filter(x=>test(x.name))
  let hits=same(all,n=>n===want)
  if(!hits.length)hits=same(all,n=>n.endsWith('.'+want))
  if(!hits.length){
    // Name them by the innermost class or function around them, then compare again.
    const extra=declarations(view,last(q)).flatMap(h=>{
      const around=all.filter(x=>x.row<h.row&&x.end>=h.end).at(-1)
      // In Python an indented name is a member only directly inside a class.
      if(h.member&&!/^class\b/.test(around?.text??''))return []
      return {...h,name:(around?around.name+'.':'')+h.name}
    })
    hits=same(extra,n=>n===want)
    if(!hits.length)hits=same(extra,n=>n.endsWith('.'+want))
  }
  // Decorators and attributes belong to the definition below them.
  hits=overloads(hits,view)
  for(const h of hits)while(h.row>1&&/^\s*(?:@[\w.]+|@?\[.*\]\s*$|#\[)/.test(d.rows[h.row-2])&&!/\bfunction\b|^\s*\[/.test(d.rows[h.row-2]))h.row--
  return {hits,all,partial:!!view.partial}
}
const span=h=>h.row+'-'+h.end+(h.guess?'~':'')
const cut=s=>{const t=s.trim();return t.length>90?t.slice(0,90).replace(/[\uD800-\uDBFF]$/,'')+'…':t}
function near(all,q){
  const want=last(q).toLowerCase()
  if(want.length<3)return []
  return [...new Set(all.map(x=>x.name).filter(n=>{
    const own=last(n).toLowerCase()
    return own.includes(want)||own.length>2&&want.includes(own)
  }))].slice(0,5)
}
async function body(d,h,head,also=[]){
  const more=also.length?' also '+also.slice(0,5).map(span).join(','):''
  const text=d.rows.slice(h.row-1,h.end).join('')
  if(Buffer.byteLength(text)<=MAX_BODY)return head+' rows '+span(h)+more+'\n'+text
  // A very long definition is cheaper to read as a map of what is inside it.
  const {items,values=[],lines}=await require('./outline.cjs').symbols(d)
  const inside=list=>list.filter(x=>x.row>h.row&&x.end<=h.end)
  let inner=inside(items)
  // A long data table has no functions. Map its outermost entries instead.
  if(!inner.length)inner=inside(values).reduce((out,v)=>{if(!out.length||v.row>out.at(-1).end)out.push({...v,text:lines[v.row-1]});return out},[])
  if(!inner.length)return head+' rows '+span(h)+' too long ('+Buffer.byteLength(text)+' B), with no named parts. Recall id start end in parts, or search id for a text.'
  const total=inner.length
  inner=inner.slice(0,60)
  return head+' rows '+span(h)+' too long ('+Buffer.byteLength(text)+' B). Inside it, recall id start end:\n'+
    inner.map(x=>span(x)+' '+cut(x.text)).join('\n')+(total>60?'\n… '+(total-60)+' more':'')
}
function names(query){
  const list=Array.isArray(query)?query:[query]
  if(!list.length||list.length>8||list.some(q=>typeof q!=='string'||!q.trim()||q.length>256||/[\r\n\0]/.test(q)))
    throw Error('Expected a short symbol name or up to 8 names')
  return [...new Set(list.map(q=>q.trim()))]
}
function finish(parts,missing,single){
  if(single&&missing.length)throw Error(missing[0])
  if(!parts.length)throw Error(missing.join('\n'))
  const text=[...parts,...missing].map(s=>s.replace(/\r?\n$/,'')).join('\n')
  if(Buffer.byteLength(text)>MAX_REPLY)throw Error('Definitions exceed 64 KiB. Ask for fewer names')
  return text+(single&&parts[0].endsWith('\n')?'\n':'')
}
// Rows that hold the text, the exact case first. Empty when there are none.
function mentions(d,q,limit=8){
  const low=q.toLowerCase(),rows=[]
  for(const test of [s=>s.includes(q),s=>s.toLowerCase().includes(low)]){
    d.rows.forEach((s,i)=>{if(test(s))rows.push([i+1,s])})
    if(rows.length)break
  }
  return rows.length?rows.length+' rows contain it:\n'+rows.slice(0,limit).map(([n,s])=>n+' '+cut(s)).join('\n')+(rows.length>limit?'\n… '+(rows.length-limit)+' more':''):''
}
async function inFile(d,query){
  const list=names(query),parts=[],missing=[]
  for(const q of list){
    const {hits,all}=await definitions(d,q)
    const {use,also}=choose(hits,h=>Buffer.byteLength(d.rows.slice(h.row-1,h.end).join('')))
    if(use.length)for(const h of use)parts.push(await body(d,h,parts.length?h.name:d.id,h===use.at(-1)?also:[]))
    else if(hits.length)missing.push(q+': '+hits.length+' definitions. '+hits.slice(0,10).map(h=>span(h)+' '+h.name).join(', ')+'. Use the full name or recall '+d.id)
    else{
      const close=near(all,q),similar=close.length?' Similar: '+close.join(', '):'',text=mentions(d,q)
      if(text)parts.push((parts.length?'':d.id+' ')+q+': no definition found.'+similar+' '+text)
      else missing.push(q+': no definition found.'+(similar||' Try project_find or outline.'))
    }
  }
  return finish(parts,missing,list.length===1)
}
function* sources(ws,wanted,state){
  const {blocked}=require('./workspace.cjs'),queue=['']
  let entries=0,files=0,bytes=0
  while(queue.length){
    const dir=queue.shift()
    let list
    try{list=fs.readdirSync(path.join(ws.root,dir),{withFileTypes:true})}catch{state.partial='unreadable folder';continue}
    list.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)
    for(const e of list){
      if(++entries>MAX_ENTRIES){state.partial='entry limit';return}
      const rel=dir?dir+'/'+e.name:e.name
      if(e.isDirectory()){if(!blocked(rel+'/placeholder'))queue.push(rel);continue}
      if(!e.isFile()||!code.test(rel)||blocked(rel))continue
      if(++files>MAX_FILES){state.partial='file limit';return}
      let raw
      try{
        const data=fs.readFileSync(ws.resolve(rel))
        bytes+=data.length
        if(bytes>MAX_BYTES){state.partial='byte limit';return}
        if(!wanted.some(w=>data.includes(w)))continue
        raw=new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(data)
      }catch{state.partial='a file could not be read';continue}
      yield {rel,raw}
    }
  }
}
// Definitions of each name in the project, with the text they were read from.
async function scan(ws,list){
  const found=new Map(list.map(q=>[q,[]])),state={}
  for(const {rel,raw} of sources(ws,list.map(last),state)){
    let light
    for(const q of list){
      if(!raw.includes(last(q)))continue
      light??={type:'lines',label:rel,raw,rows:raw.match(/[^\n]*\n|[^\n]+$/g)||[]}
      const {hits}=await definitions(light,q)
      for(const h of hits)found.get(q).push({...h,rel,raw})
    }
  }
  // An exact qualified name wins over the same last name inside another scope.
  for(const [q,all] of found){
    const exact=all.filter(h=>h.name===dots(q))
    if(exact.length)found.set(q,exact)
  }
  return {found,note:state.partial?' Scan incomplete: '+state.partial+'.':''}
}
async function inProject(ws,query,put){
  const {found,note}=await scan(ws,names(query))
  return present(found,note,put)
}
// put(raw,rel) stores a snapshot, so later recalls work with the returned id.
// lesser(rel) marks copies that give way to the original and are still listed.
async function present(found,note,put,{lesser,next='Capture one file with this query.'}={}){
  const parts=[],missing=[],docs=new Map()
  for(const [q,every] of found){
    const main=lesser?every.filter(h=>!lesser(h.rel)):every,hits=[...main,...every.filter(h=>!main.includes(h))]
    const {use}=choose(main.length?main:every,h=>Buffer.byteLength(h.raw.split('\n').slice(h.row-1,h.end).join('\n')))
    if(use.length)for(const h of use){
      const rest=hits.filter(x=>!use.includes(x))
      if(!docs.has(h.rel))docs.set(h.rel,put(h.raw,h.rel))
      parts.push(await body(docs.get(h.rel),h,docs.get(h.rel).id+' '+h.rel)+(rest.length&&h===use.at(-1)?'Also: '+rest.slice(0,5).map(x=>x.rel+':'+span(x)).join(', ')+'\n':'')+(note?note.trim()+'\n':''))
    }else if(hits.length)missing.push(q+': '+hits.length+' definitions. '+next+note+'\n'+
      hits.slice(0,10).map(h=>h.rel+':'+span(h)+' '+cut(h.text)).join('\n')+(hits.length>10?'\n…':''))
    else missing.push(q+': no definition found.'+note+' Try project_find.')
  }
  // Several candidates are a useful answer, not a failure.
  if(!parts.length&&[...found.values()].some(x=>x.length))return missing.join('\n')
  return finish(parts,missing,found.size===1)
}
module.exports={inFile,inProject,present,definitions,nameOf,scan,choose,near,names,body,MAX_BODY,MAX_REPLY}
