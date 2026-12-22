'use strict'
// Local, read-only measurement of a Godot project. Prints totals only: no names, paths or source text.
const fs=require('node:fs'),path=require('node:path'),{isDeepStrictEqual}=require('node:util')
const {Context}=require('../context.cjs'),{auto,unpack}=require('../auto.cjs'),godot=require('../godot.cjs')
const {tokenCount:count}=require('../context-governor.cjs'),{workspace}=require('../workspace.cjs')
async function measure(dir){
  const ws=workspace(dir),groups={},deadline=Date.now()+45000
  const files=[],walk=rel=>{for(const e of fs.readdirSync(path.join(ws.root,rel),{withFileTypes:true})){
    const child=rel?rel+'/'+e.name:e.name
    if(e.isDirectory()){if(!e.name.startsWith('.')&&e.name!=='node_modules')walk(child)}
    else if(e.isFile()&&/\.(gd|tscn|tres)$|^project\.godot$/i.test(e.name))files.push(child)
  }}
  walk('')
  let skipped=0,unread=0
  for(const rel of files){
    if(Date.now()>deadline){unread++;continue}
    let raw
    try{raw=new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(fs.readFileSync(ws.resolve(rel)))}catch{skipped++;continue}
    const d=new Context().put(raw,rel),ext=/\.gd$/i.test(rel)?'gd':path.extname(rel).slice(1)
    const g=groups[ext]??={files:0,source:0,auto:0,larger:0,malformed:0,verified:0,lookups:0,lookupTokens:0,lookupSource:0}
    g.files++
    const source=count(raw),text=await auto(d,{},null,count),n=count(text)
    g.source+=source;g.auto+=n
    if(n>source+24)g.larger++
    try{
      if(ext==='gd'){
        const s=godot.script(d)
        if(s.partial)throw Error('partial')
        for(const f of s.items.filter(i=>i.kind==='func')){
          let body
          try{body=await auto(d,{query:f.name},null,count)}catch{continue}
          if(body.slice(body.indexOf('\n')+1)!==d.rows.slice(f.row-1,f.end).join(''))throw Error('inexact')
          // Independent check: a definition line inside the span must be the function itself.
          if(d.rows.slice(f.row-1,f.end).filter(r=>/^func\s/.test(r)).length>1)throw Error('overrun')
          g.lookups++;g.lookupTokens+=count(body);g.lookupSource+=source
        }
      }else{
        const list=godot.sections(d)
        if(list.filter(x=>x.kind==='node').length!==(raw.match(/^\[node /gm)??[]).length)throw Error('nodes')
        if(text.startsWith('{')){const p=JSON.parse(text);if(!isDeepStrictEqual(unpack(p),godot.scene(d).rows.slice(0,p.n).map(r=>JSON.parse(r))))throw Error('round trip')}
      }
      g.verified++
    }catch(e){g.malformed++;(g.reasons??={})[e.message.replace(/near row \d+/,'near row N')]=(g.reasons?.[e.message]??0)+1}
  }
  return {unit:'o200k_base tokens',scope:'Whole-file auto view against whole-file source; lookups compare one function against rereading its file. Pages of large scenes count only the first page.',skipped,unread,groups}
}
if(require.main===module)measure(process.argv[2]??'.').then(r=>console.log(JSON.stringify(r,null,2)))
module.exports={measure}
