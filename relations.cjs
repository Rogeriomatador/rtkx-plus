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
async function luau(d){
  if(d.relations)return d.relations
  const p=await (loading??=parser())
  const source=d.rows.map(s=>s.replace(/^\s*\d+→/,'')).join('')
  const tree=p.parse(source)
  if(!tree)throw Error('Parser interrupted. Read original.')
  try{
    const root=tree.rootNode
    const edges=[], warnings=[]
    const short=s=>{
      if(s.length<=8192)return s
      if(!warnings.includes('long symbol clipped'))warnings.push('long symbol clipped')
      return s.slice(0,255)+'…'
    }
    if(root.hasError)warnings.push('partial parse')
    const todo=[[root,'<module>']]
    let bytes=0
    while(todo.length){
      let [node,owner]=todo.pop()
      const row=node.startPosition.row+1
      const before=edges.length
      if(node.type==='function_declaration'||node.type==='function_definition'){
        let name=node.childForFieldName('name')?.text
        const stmt=node.parent?.parent
        if(!name && stmt?.type==='assignment_statement'){
          const index=node.parent.namedChildren.findIndex(child=>child.id===node.id)
          name=stmt.firstNamedChild?.namedChildren[index]?.text
        }
        const symbol=short(name||'anon@'+row)
        edges.push([row,owner,'defines',symbol,node.endPosition.row+1])
        owner=symbol
      }else if(node.type==='function_call'){
        const name=node.childForFieldName('name')?.text
        const argument=name==='require' && node.childForFieldName('arguments')?.firstNamedChild?.text
        if(name==='require'&&argument) edges.push([row,owner,'requires',short(argument)])
        else if(name) edges.push([row,owner,'calls',short(name)])
      }
      if(edges.length!==before)bytes+=Buffer.byteLength(edges.at(-1)[1])+Buffer.byteLength(edges.at(-1)[3])
      if(edges.length>=50000||bytes>6291456){warnings.push('edge cap');break}
      const children=node.namedChildren
      for(let i=children.length-1;i>=0;i--)todo.push([children[i],owner])
    }
    return d.relations={edges,warnings}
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
