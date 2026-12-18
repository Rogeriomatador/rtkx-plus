'use strict'
// Local operator CLI only. Never discover/launch external servers or modify client
// configuration. The review receipt detects changes to the compiled gateway policy,
// not changes to executable contents or the user's authority.
const fs=require('node:fs'),path=require('node:path')
const {createHash,timingSafeEqual}=require('node:crypto')
const {loadPolicy}=require('./session.cjs')
const {loadRoutes}=require('../mcp-router.cjs')
const {readBounded}=require('../mcp-gateway.cjs')
const NAME='rtkx-gateway'
const localPath=p=>{
  if(typeof p!=='string'||!p.trim()||/[\x00-\x1f\x7f]|\$\{/u.test(p))throw Error('Expected a local path without control characters or variable placeholders')
  const full=fs.realpathSync(p)
  if(/[\x00-\x1f\x7f]|\$\{/u.test(full))throw Error('Unsupported resolved local path')
  return full
}
function runtime(){
  const available=id=>{try{require.resolve(id);return true}catch{return false}}
  const node=process.versions.node,nodeSupported=Number(node.split('.')[0])>=24
  const sdk=available('@modelcontextprotocol/sdk/server/index.js')&&available('@modelcontextprotocol/sdk/client/index.js')&&available('@modelcontextprotocol/sdk/server/stdio.js')&&available('@modelcontextprotocol/sdk/types.js')
  return {node,nodeSupported,sdk,tokenizer:available('js-tiktoken/ranks/o200k_base'),ready:nodeSupported&&sdk}
}
function reviewed(file){
  const policyPath=localPath(file),policy=loadPolicy(policyPath)
  // No legacy unlocked policies: installer must never silently enable access.
  if(!policy.profiles)throw Error('Installer requires an explicit policy with local profiles (locked at startup)')
  const command=localPath(process.execPath),launcher=localPath(require.resolve('./launch-reviewed.cjs'))
  const snapshot={version:1,policyPath,command,launcher,hybrid:!!policy.hybrid,profiles:[...policy.profiles.values()],options:[...policy.values()].map(o=>({...o,actions:[...o.actions.values()]}))}
  const receipt=createHash('sha256').update(JSON.stringify(snapshot)).digest('hex')
  return {policy,policyPath,command,launcher,receipt}
}
function verify(file,receipt){
  if(typeof receipt!=='string'||!/^[a-f0-9]{64}$/.test(receipt))throw Error('Expected review receipt from local plan')
  const r=reviewed(file)
  if(!timingSafeEqual(Buffer.from(receipt,'hex'),Buffer.from(r.receipt,'hex')))throw Error('Reviewed configuration changed; create a new plan and review locally')
  return r
}
function configFor(r){return {mcpServers:{[NAME]:{type:'stdio',command:r.command,args:[r.launcher,r.policyPath,r.receipt]}}}}
function plan(file){
  const r=reviewed(file),config=configFor(r),entry=config.mcpServers[NAME],health=runtime()
  return {receipt:r.receipt,runtime:health,config,profiles:[...r.policy.profiles.values()],options:[...r.policy.values()].map(o=>({id:o.id,title:o.title,description:o.description,actions:[...o.actions.values()].map(a=>({id:a.id,server:a.server,tool:a.tool,mode:a.mode}))})),registration:{desktop:{name:NAME,...entry},claude:{program:'claude',args:['mcp','add','--scope','local','--transport','stdio',NAME,'--',entry.command,...entry.args]},codex:{program:'codex',args:['mcp','add',NAME,'--',entry.command,...entry.args]}},note:'Local review only. Inspect the policy, exact arguments and launch targets privately. No tools started; no client changed. Receipt is not authorization. Desktop availability varies; web/mobile not configured.'}
}
function newJson(dest,value,validate){
  if(typeof dest!=='string'||!dest.trim()||path.extname(dest).toLowerCase()!=='.json')throw Error('Choose a new .json export file')
  // Resolve the parent, not the destination. wx refuses existing files/symlinks.
  const output=path.join(localPath(path.dirname(path.resolve(dest))),path.basename(dest))
  if(/[\x00-\x1f\x7f]/u.test(output))throw Error('Unsupported output path')
  // Use a temporary sibling plus an exclusive hard link for atomic no-clobber
  // publication. Unsupported filesystems fail closed rather than overwriting.
  const tmp=path.join(path.dirname(output),'.rtkx-export-'+require('node:crypto').randomBytes(16).toString('hex'))
  const fd=fs.openSync(tmp,'wx',0o600)
  try{try{fs.writeFileSync(fd,JSON.stringify(value,null,2)+'\n');fs.fsyncSync(fd)}finally{fs.closeSync(fd)}validate?.(tmp);fs.linkSync(tmp,output)}finally{fs.unlinkSync(tmp)}
  return output
}
function exportConfig(file,receipt,dest){
  const r=verify(file,receipt),output=newJson(dest,configFor(r))
  return {output,runtime:runtime(),note:'New draft only. Review and import manually; no server launched. Delete this export to discard it.'}
}
// Generate a locked, least-privilege draft from exact operator selections. No
// tool descriptions or annotations can upgrade an action to auto-read or plan.
function draftPolicy(manifest,selection,dest){
  const manifestPath=localPath(manifest),routes=loadRoutes(manifestPath)
  const chosen=JSON.parse(readBounded(localPath(selection),32768))
  if(!Array.isArray(chosen)||chosen.length<1||chosen.length>32)throw Error('Choose 1..32 exact server/tool pairs')
  const options=new Map(),seen=new Set()
  for(const item of chosen){
    if(!item||typeof item!=='object'||Array.isArray(item)||Object.keys(item).length!==2||typeof item.server!=='string'||typeof item.tool!=='string')throw Error('Expected exact server/tool pair')
    const route=routes.get(item.server),key=JSON.stringify([item.server,item.tool])
    if(!route?.parsed.byName.has(item.tool)||route.parsed.sourceHasNext||seen.has(key))throw Error('Unknown, duplicate, or incomplete reviewed tool')
    seen.add(key)
    if(!options.has(item.server))options.set(item.server,{id:item.server,title:item.server,description:'Ferramentas escolhidas pelo operador; aprovação individual.',actions:[]})
    const opt=options.get(item.server)
    if(opt.actions.length>=8)throw Error('Choose up to eight tools per server')
    opt.actions.push({id:'action-'+(opt.actions.length+1),server:item.server,tool:item.tool,description:'Executar '+item.tool+' após revisão local dos argumentos.',mode:'ask'})
  }
  const value={manifest:manifestPath,hybrid:true,profiles:[{id:'review',title:'Integrações selecionadas',description:'Seleção local; cada ação exige aprovação individual.',options:[...options.keys()]}],options:[...options.values()]}
  const output=newJson(dest,value,tmp=>loadPolicy(tmp))
  return {output,options:options.size,actions:seen.size,note:'Draft only. Review exact launch targets and schemas locally. Every action is ask; no server started.'}
}
function cli(args){
  if(args[0]==='draft'&&args.length===4)return draftPolicy(args[1],args[2],args[3])
  if(args[0]==='plan'&&args.length===2)return plan(args[1])
  if(args[0]==='export'&&args.length===4)return exportConfig(args[1],args[2],args[3])
  throw Error('Use node gateway/install.cjs draft ROUTES.json SELECTION.json NEW-POLICY.json | plan POLICY.json | export POLICY.json RECEIPT NEW.json')
}
if(require.main===module)try{console.log(JSON.stringify(cli(process.argv.slice(2)),null,2))}catch(e){console.error(e.message);process.exitCode=1}
module.exports={plan,verify,exportConfig,draftPolicy,runtime,cli}
