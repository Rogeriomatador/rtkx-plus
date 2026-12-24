'use strict'
const path=require('node:path')
const {Parser,Language}=require('web-tree-sitter')
let loading
async function parser(){
  await Parser.init()
  const p=new Parser()
  p.setLanguage(await Language.load(path.join(__dirname,'vendor','tree-sitter-luau.wasm')))
  return p
}
// Names that a definition lookup accepts: Name, Module.name and Module:name.
const plain=/^[\p{L}_][\p{L}\p{N}_]*(?:[.:][\p{L}_][\p{L}\p{N}_]*)*$/u
// M["Name"] is M.Name.
const dotted=s=>s.replace(/\[\s*(["'])([\p{L}_][\p{L}\p{N}_]*)\1\s*\]/gu,'.$2')
// Attributes and `type function` are newer than the grammar. Same-length blanks keep every position.
const known=s=>s.replace(/^([ \t]*)((?:@\w+[ \t]*|@\[[^\]\n]*\][ \t]*)+)(?=(?:local[ \t]+)?function\b|\r?$)/gm,(_,a,b)=>a+' '.repeat(b.length))
  .replace(/^([ \t]*)((?:export[ \t]+)?type[ \t]+)(?=function[ \t]+\w)/gm,(_,a,b)=>a+' '.repeat(b.length))
// Rows that give context to a row inside them.
const block=/^(?:if|for|while|repeat|do)_statement$|^else(?:if)?_|^function_(?:declaration|definition|call)$|^table_constructor$/
const closed=node=>!!node.lastChild&&!node.lastChild.isMissing&&node.lastChild.type==='end'
async function luau(d){
  if(d.relations)return d.relations
  const p=await (loading??=parser())
  const source=known(d.rows.map(s=>s.replace(/^\s*\d+→/,'')).join(''))
  const tree=p.parse(source)
  if(!tree)throw Error('Parser interrupted. Read original.')
  try{
    const root=tree.rootNode
    // values: constants, tables and functions by name, with exact rows. They stay out of the graph.
    // closed: rows of functions whose own `end` was read, still usable when another part does not parse.
    const edges=[], warnings=[], values=[], blocks=[], quiet=[], types=new Map(), ends=new Map(), declared=new Set(), given=new Set()
    const value=(written,node,kind,again=false)=>{const name=written&&dotted(written);if(name&&plain.test(name)&&values.length<20000)values.push({row:node.startPosition.row+1,end:node.endPosition.row+1,name,kind,...(again&&{again})})}
    const short=s=>{
      if(s.length<=8192)return s
      if(!warnings.includes('long symbol clipped'))warnings.push('long symbol clipped')
      return s.slice(0,255)+'…'
    }
    if(root.hasError)warnings.push('partial parse')
    const todo=[[root,'<module>','']]
    let bytes=0
    while(todo.length){
      let [node,owner,table]=todo.pop()
      const row=node.startPosition.row+1
      const before=edges.length
      if(/^(?:comment|string|interpolated_string)$/.test(node.type))quiet.push([node.startIndex,node.endIndex])
      if(node.type==='type_definition'&&!node.hasError)types.set(row,node.endPosition.row+1)
      if(block.test(node.type)&&node.endPosition.row>=row&&blocks.length<50000)blocks.push([row,node.endPosition.row+1])
      if(node.type==='function_declaration'||node.type==='function_definition'){
        let name=node.childForFieldName('name')?.text
        const stmt=node.parent?.parent
        if(!name && stmt?.type==='assignment_statement'){
          const index=node.parent.namedChildren.findIndex(child=>child.id===node.id)
          name=stmt.firstNamedChild?.namedChildren[index]?.text
        }
        const symbol=short(name||'anon@'+row)
        edges.push([row,owner,'defines',symbol,node.endPosition.row+1])
        if(closed(node))ends.set(row,node.endPosition.row+1)
        if(node.type==='function_declaration'){value(name,node,'function');if(owner==='<module>')given.add(name)}
        owner=symbol
        table=''
      }else if(node.type==='function_call'){
        const name=node.childForFieldName('name')?.text
        const argument=name==='require' && node.childForFieldName('arguments')?.firstNamedChild?.text
        if(name==='require'&&argument) edges.push([row,owner,'requires',short(argument)])
        else if(name) edges.push([row,owner,'calls',short(name)])
      }else if(node.type==='variable_declaration'||node.type==='assignment_statement'){
        // A local declaration wraps its assignment. Read the names once, from the outer node.
        const local=node.type==='variable_declaration'
        const inner=local?node.namedChildren.find(c=>c.type==='assignment_statement')??node:node
        const names=inner.namedChildren.find(c=>c.type==='variable_list')?.childrenForFieldName('name').map(c=>c.text)??[]
        const held=inner.namedChildren.find(c=>c.type==='expression_list')?.namedChildren??[]
        if(local||node.parent?.type!=='variable_declaration')names.forEach((name,i)=>{
          const fn=held[i]?.type==='function_definition',empty=local&&!held.length
          // Inside functions only functions count.
          if(!fn&&owner!=='<module>')return
          // `x = 1` after `local x` is a change: reported, but never chosen over the definition.
          const again=!fn&&!local&&declared.has(name)
          if(!empty)declared.add(name)
          if(!empty&&owner==='<module>')given.add(name)
          value(name,node,fn?'function':empty?'empty':'value',again)
        })
        table=names.length===1&&plain.test(dotted(names[0]))?dotted(names[0]):''
      }else if(node.type==='field'){
        const key=node.childForFieldName('name'),held=node.childForFieldName('value')?.type
        const name=key?.type==='string'?key.text.replace(/^(["'])(.*)\1$/s,'$2'):key?.text
        table=name&&plain.test(name)?(table?table+'.':'')+name:''
        // Entries of a table: functions anywhere, nested tables of the module itself.
        if(held==='function_definition')value(table,node,'function')
        else if(held==='table_constructor'&&owner==='<module>')value(table,node,'value')
      }
      if(edges.length!==before)bytes+=Buffer.byteLength(edges.at(-1)[1])+Buffer.byteLength(edges.at(-1)[3])
      if(edges.length>=50000||bytes>6291456){warnings.push('edge cap');break}
      const children=node.namedChildren
      for(let i=children.length-1;i>=0;i--)todo.push([children[i],owner,table])
    }
    // The text without comments and strings, on the same rows.
    let safe='',from=0
    for(const [a,b] of quiet){if(a<from)continue;safe+=source.slice(from,a)+source.slice(a,b).replace(/[^\n]/g,' ');from=b}
    safe=(safe+source.slice(from)).split('\n')
    // `local x` alone gives way to the row that sets it.
    return d.relations={edges,warnings,values:values.filter(v=>v.kind!=='empty'||!given.has(v.name)),ends,types,blocks,safe}
  } finally {tree.delete()}
}
function records(d){
  const edges=[]
  for(const [index,row] of d.rows.entries()){
    const x=JSON.parse(row)
    if(d.type==='tree') {
      edges.push([index+1,x.fullPath,'class',x.className])
      if(x.parentName)edges.push([index+1,x.fullPath,'parentName',x.parentName])
    } else {
      if(x.parent)edges.push([index+1,x.name,'parent',x.parent])
      for(const key of ['collections','materials','modifiers']){
        if(Array.isArray(x[key]))for(const other of x[key])edges.push([index+1,x.name,key,other])
      }
    }
  }
  return {edges,warnings:[]}
}
async function relations(d){
  const godot=require('./godot.cjs')
  if(godot.isGodot(d))return d.relations??=godot.relations(d)
  if(d.type==='lines')return luau(d)
  return d.relations??=records(d)
}
// Work backwards from a symbol, material or parent. Names are syntax, not identities.
function trace(edges,target) {
  if(!target)throw Error('trace needs an exact target name')
  const incoming=new Map()
  for(const row of edges){
    if(row[2]==='defines')continue
    if(!incoming.has(row[3]))incoming.set(row[3],[])
    incoming.get(row[3]).push(row)
  }
  const seen=new Set([target]),queue=[target],rows=[]
  for(let i=0;i<queue.length;i++){
    for(const row of incoming.get(queue[i])||[]){
      rows.push(row)
      const next=row[1]
      if(!seen.has(next)){
        seen.add(next)
        queue.push(next)
      }
    }
  }
  return rows
}
module.exports={relations,trace}
