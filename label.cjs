'use strict'
// One symbol of an outline as a name and its parameters. The body, types and modifiers stay in the source.
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
const clip=(s,n)=>s.length>n?s.slice(0,n).replace(/[\uD800-\uDBFF]$/,'')+'…':s
function label(item){
  const {nameOf}=require('./symbol.cjs'),t=item.text.trim(),name=item.name??nameOf(t)
  if(!name||/^(?:#|\[|impl\b)/.test(t))return clip(t,60)
  if(/^(?:[\w@]+\s+)*(?:class|interface|enum|struct|trait|type|namespace|module|mod|object)\s/.test(t))return clip(name,60)
  // Strings and type parameters can hold brackets of their own.
  const flat=t.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g,s=>'_'.repeat(s.length))
  const after=new RegExp('(?<![\\w$])'+escape(name)+'(?![\\w$])').exec(t)
  if(!after)return clip(t,60)
  const from=after.index+name.length,rest=t.slice(from)
  let past=from
  if(flat[from]==='<')for(let n=0;past<flat.length;past++){
    if(flat[past]==='<')n++
    else if(flat[past]==='>'&&!'=-'.includes(flat[past-1])&&--n===0){past++;break}
  }
  const arrow=/^[^(]*=\s*(?:async\s*)?([\w$]+)\s*=>/.exec(rest)
  if(arrow)return clip(name+'('+arrow[1]+')',60)
  const eq=/^[^(]*:.*?=\s*(?=(?:async\s*)?(?:function\b|\())/.exec(rest),open=flat.indexOf('(',eq?from+eq[0].length:past)
  if(open<0)return clip(name,60)
  let depth=0
  for(let i=open;i<t.length;i++){
    if('([{'.includes(flat[i]))depth++
    else if(')]}'.includes(flat[i])&&--depth===0)return clip(name+t.slice(open,i+1),60)
  }
  return clip(name+t.slice(open),59)+(name.length+t.length-open>59?'':'…')
}
// The regular outline also keeps the word that says what a type is: `class Shop`, `type Point`.
const TYPE=/^(?:[\w@]+\s+)*(?:class|interface|enum|struct|trait|type|impl|namespace|module|mod|object)\s/
const line=item=>{const t=item.text.trim();return TYPE.test(t)?clip(t.replace(/\s*[{:]\s*$/,''),80):label(item)}
const span=x=>x.row===x.end&&!x.guess?''+x.row:x.row+'-'+x.end+(x.guess?'~':'')
module.exports={label,line,span,clip,escape}
