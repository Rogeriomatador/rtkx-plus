'use strict'
// A reversible, page-local dictionary. Never resolve JSON Schema $ref or infer equivalence.
const {isDeepStrictEqual}=require('node:util')
const MAX_ROWS=20,MAX_EXPANDED=1024*1024
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const schema=x=>object(x)&&x.type==='object'
function groupedSchemas(tools){
  if(!Array.isArray(tools)||tools.length<3||tools.length>MAX_ROWS)return
  const counts=new Map()
  for(const t of tools){const key=JSON.stringify(t.inputSchema);counts.set(key,(counts.get(key)??0)+1)}
  // Uniform pages already have a simpler legacy encoding.
  if(counts.size<2||![...counts.values()].some(n=>n>1))return
  const schemaTable=[],ids=new Map(),schemaRows=[]
  for(const tool of tools){
    const key=JSON.stringify(tool.inputSchema)
    if(counts.get(key)===1){schemaRows.push([null,tool]);continue}
    if(!ids.has(key)){ids.set(key,schemaTable.length);schemaTable.push(tool.inputSchema)}
    const {inputSchema,...rest}=tool
    schemaRows.push([ids.get(key),rest])
  }
  const candidate={schemaTable,schemaRows}
  // Check the exact JSON representation, not just the objects before serialization.
  try{if(isDeepStrictEqual(expandGroups(JSON.parse(JSON.stringify(candidate))),tools))return candidate}catch{}
}
function expandGroups(page){
  const {schemaTable:table,schemaRows:rows}=page
  if(!Array.isArray(table)||!table.length||table.length>MAX_ROWS||!table.every(schema)||
    !Array.isArray(rows)||!rows.length||rows.length>MAX_ROWS)throw Error('Invalid schema dictionary')
  let bytes=2
  const names=new Set(),used=new Set(),tools=[]
  for(const row of rows){
    if(!Array.isArray(row)||row.length!==2||!object(row[1]))throw Error('Invalid schema row')
    const [id,data]=row
    let tool=data
    if(id!==null){
      if(!Number.isSafeInteger(id)||id<0||id>=table.length||Object.hasOwn(data,'inputSchema'))throw Error('Invalid schema reference')
      used.add(id)
      tool={...data,inputSchema:table[id]}
    }
    if(typeof tool.name!=='string'||!/^[A-Za-z0-9_.-]{1,128}$/.test(tool.name)||names.has(tool.name)||!schema(tool.inputSchema)||
      (tool.description!==undefined&&typeof tool.description!=='string'))throw Error('Invalid or duplicate definition')
    names.add(tool.name)
    const size=Buffer.byteLength(JSON.stringify(tool))
    if(size>65536||(bytes+=size+1)>MAX_EXPANDED)throw Error('Expanded definitions exceed limit')
    tools.push(structuredClone(tool))
  }
  if(used.size!==table.length)throw Error('Unused schema dictionary entries')
  return tools
}
module.exports={groupedSchemas,expandGroups}
