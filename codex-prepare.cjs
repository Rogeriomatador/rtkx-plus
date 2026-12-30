'use strict'
// Builds a local, review-only activation kit. Never changes Codex settings or starts inference.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const B=require('./codex-budget.cjs'),C=require('./codex-cost.cjs')
const digest=v=>crypto.createHash('sha256').update(v).digest('hex')
function parse(args){
 const out={profile:'balanced',searchBudget:1200,studio:false},seen=new Set()
 for(let i=0;i<args.length;i++){
  const k=args[i];if(seen.has(k))throw Error('Duplicate option '+k);seen.add(k)
  if(k==='--studio'){out.studio=true;continue}
  if(!['--out','--project','--profile','--search-budget'].includes(k))throw Error('Use codex-prepare --out NEW_DIRECTORY --project PROJECT [--profile balanced|strict] [--search-budget N] [--studio]')
  const v=args[++i];if(!v||v.startsWith('--'))throw Error('Missing '+k)
  if(k==='--search-budget'){out.searchBudget=Number(v);if(!Number.isInteger(out.searchBudget)||out.searchBudget<64||out.searchBudget>32768)throw Error('Search budget: 64..32768')}
  else out[k.slice(2)]=v
 }
 if(!out.out||!out.project||!['balanced','strict'].includes(out.profile))throw Error('Specify --out, --project and balanced|strict profile')
 return out
}
function canonicalDir(p){const f=fs.realpathSync(path.resolve(p));if(!fs.statSync(f).isDirectory())throw Error('Expected directory');return f}
function build(opts,{node=process.execPath,cli=path.join(__dirname,'rtkx.cjs')}={}){
 const project=canonicalDir(opts.project),out=path.resolve(opts.out)
 if(path.basename(out).toLowerCase()==='.codex')throw Error('Use a separate review folder, not .codex')
 const dirname=canonicalDir(path.dirname(out)),target=path.join(dirname,path.basename(out))
 if(fs.existsSync(target))throw Error('Output already exists; no files overwritten')
 for(const f of [node,cli])if(!path.isAbsolute(f)||!fs.statSync(f).isFile()||/[\r\n\0]/.test(f))throw Error('Invalid executable path')
 // JSON string escapes are compatible with TOML basic strings for these paths.
 const args=[cli,'mcp','--root',project,'--tools','compact','--meter','o200k_base',...(opts.studio?['--studio','auto']:[])]
 const config=B.profilePreview(opts.profile)+'\n[mcp_servers.rtkx]\ncommand = '+JSON.stringify(node)+'\nargs = '+JSON.stringify(args)+'\n\n[mcp_servers.rtkx.env]\nRTKX_CODEX_SEARCH_BUDGET = '+JSON.stringify(String(opts.searchBudget))+'\nRTKX_CODEX_RECALL_BUDGET = '+JSON.stringify(String(opts.searchBudget))+'\nRTKX_CODEX_OVERVIEW_BUDGET = '+JSON.stringify(String(opts.searchBudget))+'\n'
 const hooks=JSON.stringify(B.config(B.DEFAULT,cli,node),null,2)+'\n'
 const readme='RTKX | Codex integration review kit\n\nReview config.toml and hooks.json. Merge only the intended keys and RTKX hook handlers into the trusted project. Never replace other MCP servers, hooks or user settings. Use the normal Codex hook trust review. Strict mode is experimental; prefer balanced. No Codex process was started by this command.\n\nIf an RTKX server is already configured, replace that single server entry rather than creating a duplicate. Keep the existing Studio option if needed. Check actual tool dispatch with a small read-only task when quota permits. Remove only the inserted settings/handlers to roll back.\n\nKeep the first recall range only while its snapshot id is current. To expand rows 20-40, use recall format page, prior 20-40 and the same id. Combine reused rows with ranges, checking nextStart. If the previous rows are unavailable, omit prior. Run codex-check for an offline test.\n\nThis kit does not override authorization, account limits, model choice or safety settings.\n'
 const files={'config.toml':config,'hooks.json':hooks,'README.txt':readme}
 const manifest={kind:'rtkx-codex-review-kit',version:require('./package.json').version,project,profile:opts.profile,searchBudget:opts.searchBudget,studio:opts.studio,files:Object.fromEntries(Object.entries(files).map(([k,v])=>[k,digest(v)]))}
 // Exclusive creation; no overwrite even if another process creates the directory first.
 fs.mkdirSync(target,{mode:0o700})
 for(const [name,content] of Object.entries({...files,'manifest.json':JSON.stringify(manifest,null,2)+'\n'}))fs.writeFileSync(path.join(target,name),content,{flag:'wx',mode:0o600})
 return {created:target,files:Object.keys(files).concat('manifest.json'),applied:false,profile:opts.profile,searchBudget:opts.searchBudget}
}
async function command(args){return JSON.stringify(build(parse(args)),null,2)+'\n'}
module.exports={parse,build,command}
