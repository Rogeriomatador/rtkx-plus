'use strict'
// Text readers for Godot 4 sources. They scan syntax only: no engine, no evaluation, no file access.
// Every row is a 1-based line of the snapshot, so recall stays exact.
const isScript=d=>d.type==='lines'&&/\.gd$/i.test(d.label)
const isScene=d=>d.type==='lines'&&/\.(tscn|tres|godot|import)$/i.test(d.label)
const width=s=>{let n=0;for(const c of s){if(c===' ')n++;else if(c==='\t')n+=4;else break}return n}
const eol=s=>s.replace(/\r?\n$/,'')

// Blank strings and comments and record the bracket depth before each physical line.
function mask(rows){
  const out=[]
  let quote='',depth=0,joined=false
  for(const row of rows){
    const s=eol(row),fresh=!quote&&!depth&&!joined
    let code=''
    for(let i=0;i<s.length;i++){
      const c=s[i]
      if(quote){
        if(c==='\\')i++
        else if(s.startsWith(quote,i)){i+=quote.length-1;quote='';code+='"'}
        continue
      }
      if(c==='#')break
      if(c==='"'||c==="'"){quote=s.startsWith(c.repeat(3),i)?c.repeat(3):c;i+=quote.length-1;code+='"';continue}
      if('([{'.includes(c))depth++
      else if(')]}'.includes(c))depth--
      code+=c
    }
    joined=!quote&&/\\\s*$/.test(code)
    out.push({code,fresh,indent:width(s),blank:!s.trim(),comment:!code.trim()&&!!s.trim()&&fresh})
    if(depth<0)return {lines:out,partial:true}
  }
  return {lines:out,partial:!!quote||depth!==0}
}
const annotation=/^(?:@\w+(?:\s*\((?:[^()]|\([^()]*\))*\))?\s*)+/
const member=/^(?:(static)\s+)?(func|class|class_name|extends|signal|enum|const|var)\b\s*([\p{L}_][\p{L}\p{N}_]*)?/u
function script(d){
  if(d.gdscript)return d.gdscript
  const {lines,partial}=mask(d.rows),items=[],stack=[]
  let pending=null
  for(let i=0;i<lines.length;i++){
    const l=lines[i]
    if(!l.fresh||l.blank||l.comment)continue
    while(stack.length&&l.indent<=stack.at(-1).indent)stack.pop()
    const code=l.code.trim(),rest=code.replace(annotation,'')
    // Annotations may sit on their own lines above the member they change.
    if(!rest){if(code.startsWith('@'))pending??=i;continue}
    const start=pending??i
    pending=null
    const m=rest.match(member),inside=stack.at(-1)
    if(!m||(inside&&inside.kind!=='class'))continue
    const kind=m[2]
    if(kind!=='extends'&&kind!=='enum'&&!m[3])continue
    // First the rest of the logical line, then every deeper logical line.
    let end=i+1
    while(end<lines.length&&!lines[end].fresh)end++
    if(kind==='func'||kind==='class'||kind==='var'){
      for(let j=end;j<lines.length;j++){
        if(lines[j].blank)continue
        if(lines[j].fresh&&lines[j].indent<=l.indent){if(lines[j].comment)continue;break}
        end=j+1
      }
    }
    const name=m[3]??(kind==='enum'?'enum@'+(i+1):'extends')
    const item={row:start+1,line:i+1,end,kind,indent:l.indent,depth:stack.length,
      name:[...stack.map(s=>s.name),name].join('.'),text:eol(d.rows[i]).trim()}
    items.push(item)
    if(kind==='func'||kind==='class')stack.push({indent:l.indent,kind,name})
  }
  return d.gdscript={items,partial,lines}
}
const words=new Set('if elif else for while match return and or not in is as await assert func preload load super when'.split(' '))
function scriptRelations(d){
  const {items,partial,lines}=script(d),edges=[]
  const owners=items.filter(i=>i.kind==='func')
  for(const i of items){
    if(i.kind==='extends')continue
    edges.push([i.row,i.name.includes('.')?i.name.slice(0,i.name.lastIndexOf('.')):'<script>','defines',i.name,i.end])
  }
  let k=0
  lines.forEach((l,i)=>{
    while(k<owners.length&&owners[k].end<i+1)k++
    const f=owners[k],owner=f&&f.row<=i+1?f.name:'<script>',raw=eol(d.rows[i])
    // The path lives inside a string, so read it from the source only when the masked code has the call.
    if(/\b(?:preload|load)\s*\(\s*"/.test(l.code))
      for(const m of raw.matchAll(/\b(?:preload|load)\s*\(\s*(["'])(.+?)\1/g))edges.push([i+1,owner,'requires',m[2]])
    const base=/^\s*(?:class_name\s+\w+\s+)?extends\b/.test(l.code)&&raw.match(/\bextends\s+(?:(["'])(.+?)\1|([\w.]+))/)
    if(base)edges.push([i+1,owner,'extends',base[2]??base[3]])
    for(const m of l.code.matchAll(/([\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)*)\s*\(/gu)){
      if(words.has(m[1])||/@$/.test(l.code.slice(0,m.index))||/\b(?:func|signal)\s+$/.test(l.code.slice(0,m.index)))continue
      edges.push([i+1,owner,'calls',m[1]])
    }
  })
  edges.sort((a,b)=>a[0]-b[0])
  return {edges,warnings:partial?['partial parse']:[],scope:'GDScript text scan, not runtime'}
}

const plain=v=>{if(/^"(?:[^"\\]|\\.)*"$/s.test(v))try{return JSON.parse(v)}catch{}return v}
const decoded=new Set(['name','type','parent','path','id','uid','signal','from','to','method','script_class'])
// Scenes, resources and project.godot share one sectioned format. Values stay as written in the source.
function sections(d){
  if(d.godot)return d.godot
  const s=d.raw,starts=[0]
  for(let i=0;i<s.length;i++)if(s[i]==='\n')starts.push(i+1)
  let line=0
  const rowAt=i=>{while(line+1<starts.length&&starts[line+1]<=i)line++;return line+1}
  const fail=i=>{throw Error('Unrecognized Godot text near row '+rowAt(i)+'. Use raw.')}
  // Read one balanced value. Brackets inside strings do not count.
  function value(i,stop){
    let depth=0
    for(;i<s.length;i++){
      const c=s[i]
      if(c==='"'){
        for(i++;i<s.length&&s[i]!=='"';i++)if(s[i]==='\\')i++
        if(i>=s.length)fail(i)
      }else if(!depth&&stop(c))return i
      else if('([{'.includes(c))depth++
      else if(')]}'.includes(c)&&--depth<0)fail(i)
    }
    if(depth)fail(i)
    return i
  }
  const list=[]
  let current=null,i=s.startsWith('\uFEFF')?1:0
  while(i<s.length){
    if(/\s/.test(s[i])){i++;continue}
    if(s[i]===';'){while(i<s.length&&s[i]!=='\n')i++;continue}
    const row=rowAt(i)
    if(s[i]==='['){
      let j=++i
      while(j<s.length&&/[^\s\]]/.test(s[j]))j++
      current={row,end:row,kind:s.slice(i,j),attrs:Object.create(null),props:Object.create(null)}
      for(i=j;;){
        while(/\s/.test(s[i]??''))i++
        if(s[i]===']'){i++;break}
        const eq=s.indexOf('=',i),key=s.slice(i,eq)
        if(eq<0||!/^[\w/.-]+\s*$/.test(key)||Object.hasOwn(current.attrs,key.trim()))fail(i)
        i=eq+1
        while(s[i]===' ')i++
        j=i
        let depth=0
        for(;j<s.length;j++){
          const c=s[j]
          if(c==='"'){for(j++;j<s.length&&s[j]!=='"';j++)if(s[j]==='\\')j++}
          else if(!depth&&/[\s\]]/.test(c))break
          else if('([{'.includes(c))depth++
          else if(')]}'.includes(c))depth--
        }
        if(j>=s.length)fail(i)
        current.attrs[key.trim()]=s.slice(i,j)
        i=j
      }
      current.end=rowAt(i-1)
      list.push(current)
      continue
    }
    if(!current){current={row,end:row,kind:'',attrs:Object.create(null),props:Object.create(null)};list.push(current)}
    const eq=s.indexOf('=',i),key=eq<0?'':s.slice(i,eq).trim()
    if(!key||key.includes('\n')||Object.hasOwn(current.props,key))fail(i)
    i=eq+1
    while(s[i]===' '||s[i]==='\t')i++
    const j=value(i,c=>c==='\n')
    current.props[key]=s.slice(i,j).trimEnd()
    current.end=rowAt(Math.max(i,j-1))
    i=j
  }
  for(const x of list){
    const a=x.attrs
    if(x.kind==='node'){
      const name=plain(a.name??''),parent=a.parent===undefined?null:plain(a.parent)
      x.name=name
      x.path=parent===null?'.':parent==='.'?name:parent+'/'+name
    }else x.name=x.path=a.id===undefined?x.kind:plain(a.id)
  }
  return d.godot=list
}
function scene(d){
  if(d.godotRecords)return d.godotRecords
  const rows=sections(d).map(x=>{
    const out={row:x.row,kind:x.kind}
    for(const [k,v] of Object.entries(x.attrs))out[Object.hasOwn(out,k)||k==='props'?'attr_'+k:k]=decoded.has(k)?plain(v):v
    if(Object.keys(x.props).length)out.props={...x.props}
    return JSON.stringify(out)
  })
  return d.godotRecords={...d,type:'godot',note:'row = source line for recall',header:{},rows,safeNumbers:true}
}
function sceneRelations(d){
  const list=sections(d),edges=[],paths=new Map()
  for(const x of list)if(x.kind==='ext_resource'&&x.attrs.id!==undefined)paths.set(plain(x.attrs.id),plain(x.attrs.path??''))
  const refs=(x,from,key,v)=>{
    // Ignore text that only looks like a reference inside a string value.
    if(v.startsWith('"'))return
    for(const m of v.matchAll(/\b(ExtResource|SubResource)\(\s*(?:"([^"]*)"|(\d+))\s*\)/g)){
      const id=m[2]??m[3]
      edges.push([x.row,from,key,m[1]==='ExtResource'?paths.get(id)||'ExtResource '+id:'SubResource '+id])
    }
  }
  for(const x of list){
    if(x.kind==='connection'){
      const a=k=>plain(x.attrs[k]??'')
      edges.push([x.row,a('from'),'signal '+a('signal'),a('to')+'::'+a('method')])
      continue
    }
    const from=x.kind==='node'?x.path:x.kind==='sub_resource'?'SubResource '+x.name:x.kind
    if(x.kind==='node'&&x.attrs.type)edges.push([x.row,from,'type',plain(x.attrs.type)])
    if(x.kind!=='ext_resource')for(const [k,v] of [...Object.entries(x.attrs),...Object.entries(x.props)])refs(x,from,k,v)
    if(x.kind==='autoload')for(const [k,v] of Object.entries(x.props))edges.push([x.row,k,'autoload',plain(v).replace(/^\*/,'')])
    if(x.kind==='application'&&x.props['run/main_scene'])edges.push([x.row,'project','main_scene',plain(x.props['run/main_scene'])])
  }
  return {edges,warnings:[],scope:'Godot scene text, not runtime'}
}
// One exact definition or section. Short names work only while they are unique.
function find(d,q){
  let all,partial=false
  if(isScript(d)){
    const s=script(d)
    partial=s.partial
    all=s.items.filter(i=>i.kind!=='extends')
  }else all=sections(d).map(x=>({row:x.row,end:x.end,name:x.path,short:x.name}))
  const exact=all.filter(i=>i.name===q)
  const hits=exact.length?exact:all.filter(i=>(i.short??i.name.split('.').at(-1))===q)
  if(partial||hits.length!==1){
    const names=hits.slice(0,6).map(h=>h.row+' '+h.name).join(', ')
    throw Error(partial?'Partial GDScript. Inspect raw.':hits.length?'Ambiguous name: '+names+(hits.length>6?', …':'')+'. Use the full path or recall rows.':'Name not found. Inspect outline or raw.')
  }
  return [hits[0].row,hits[0].end]
}
function outlineItems(d){
  if(isScript(d))return script(d).items.map(i=>({row:i.row,end:i.end,depth:i.depth,text:i.text}))
  return sections(d).map(x=>({row:x.row,end:x.end,depth:x.kind==='node'&&x.path!=='.'?x.path.split('/').length:0,
    text:eol(d.rows[x.row-1]).trim()}))
}
const relations=d=>isScript(d)?scriptRelations(d):sceneRelations(d)
module.exports={isScript,isScene,isGodot:d=>isScript(d)||isScene(d),script,sections,scene,relations,find,outlineItems}
