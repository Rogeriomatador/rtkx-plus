'use strict'
// Advisory PostToolUse observer. Never edits results, denies, grants approval or stores content.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const A=require('./codex-audit.cjs'),O=require('./codex-observation.cjs')
const sha=x=>crypto.createHash('sha256').update(x).digest('hex')
function inspect(payload,{outputBytes=12000}={},stateDir,key){
 if(payload?.hook_event_name!=='PostToolUse'||payload.tool_response===undefined)return []
 const result=[],s=A.cleanText(payload.tool_response)
 if(s.bytes>=outputBytes)result.push({code:'large_output',value:s.bytes,limit:outputBytes})
 // Only explicit read operations; never infer read-only from arbitrary commands or MCP op bags.
 if(O.failed(payload.tool_response)||!s.bytes||s.partial||s.images||!O.verifiedRead(payload.tool_name,payload.tool_input))return result
 if(typeof payload.tool_use_id!=='string'||!payload.tool_use_id)return result
 try{
  const id=sha(payload.tool_use_id),sig=sha(JSON.stringify([payload.tool_name,payload.tool_input,payload.tool_response]))
  const dir=path.join(stateDir,key+'.reads')
  fs.mkdirSync(dir,{recursive:true,mode:0o700})
  const file=path.join(dir,sig)
  // Limit disk metadata per turn; repeated invocation of the same hook is not a new call.
  try{const first=fs.readFileSync(file,'utf8');if(first!==id)result.push({code:'repeat_output',value:s.bytes,limit:0});return result}catch{}
  if(fs.readdirSync(dir).length>=64)return result
  try{fs.writeFileSync(file,id,{flag:'wx',mode:0o600})}catch{try{if(fs.readFileSync(file,'utf8')!==id)result.push({code:'repeat_output',value:s.bytes,limit:0})}catch{}}
 }catch{}
 return result
}
module.exports={inspect}
