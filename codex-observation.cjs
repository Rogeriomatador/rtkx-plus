'use strict'
// Narrow observational confidence: labels alone do not prove a tool was read-only.
const explicit=/^mcp__[a-z0-9_]+__(?:read_file|read_directory|list_directory|fetch_file|fetch_blob|read_resource|project_find|recall|search_web|web_search)$/i
const rtkxRead=new Set(['capture','recall','project_find','outline','search','digest'])
function verifiedRead(name,input){
 if(/^mcp__rtkx__(?:search|capture)$/i.test(name||'')||explicit.test(name||''))return true
 if(!/^mcp__[a-z0-9_]+__rtkx$/i.test(name||''))return false
 let args=input
 if(typeof args==='string')try{args=JSON.parse(args)}catch{return false}
 return !!args&&rtkxRead.has(args.op)
}
// Only structured or unmistakable errors: arbitrary prose must not be interpreted as status.
function failed(value,depth=0){
 if(depth>30)return true
 let v=value
 if(typeof v==='string'){
  if(/^\s*(?:\{|\[)/.test(v))try{v=JSON.parse(v)}catch{}
  if(typeof v==='string')return /^\s*(?:error\s*:|tool execution failed\b|command failed\b|exit code\s*[:=]\s*[1-9]\d*)/i.test(v)
 }
 if(Array.isArray(v))return v.some(item=>failed(item,depth+1))
 return !!v&&typeof v==='object'&&(v.isError===true||v.success===false||v.ok===false||Number.isInteger(v.exit_code)&&v.exit_code!==0)
}
module.exports={verifiedRead,failed}
