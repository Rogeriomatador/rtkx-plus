'use strict'
// What happens to a person who already has an older version: installs it, moves to this one, goes back and uninstalls, in an
// empty home folder with settings of other programs in it. Needs git with the tags, and npm. Uses no account and no model.
// node scripts/upgrade-try.cjs [0.6.0 0.7.0]
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process'),{createHash}=require('node:crypto'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..'),pkg=require('../package.json'),name=pkg.name,win=process.platform==='win32',out=[]
const work=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx upgrade ')),say=t=>{out.push(t);console.log(t)}
const cli=[path.join(path.dirname(process.execPath),'node_modules/npm/bin/npm-cli.js'),path.join(path.dirname(process.execPath),'../lib/node_modules/npm/bin/npm-cli.js')].find(f=>fs.existsSync(f))
function sh(cmd,args,o={}){const r=spawnSync(cmd,args,{encoding:'utf8',maxBuffer:1e9,windowsHide:true,...o});if(r.status!==0&&!o.may)throw Error([cmd,...args].join(' ').slice(0,300)+'\n'+(r.stdout??'').slice(-1500)+(r.stderr??r.error?.message??'').slice(-1500));return r}
const npm=(args,o)=>sh(process.execPath,[cli,...args],o)
// The package of a version, from its tag, as its release has it.
function pack(v){
  const dir=path.join(work,'src-'+v);fs.mkdirSync(dir)
  if(v===pkg.version){npm(['pack','--ignore-scripts','--pack-destination',work],{cwd:root});return path.join(work,name+'-'+v+'.tgz')}
  const tar=path.join(work,v+'.tar');sh('git',['archive','-o',tar,'v'+v],{cwd:root});sh(win?path.join(process.env.SystemRoot,'System32/tar.exe'):'tar',['-xf',tar,'-C',dir]);npm(['pack','--ignore-scripts','--pack-destination',work],{cwd:dir});return path.join(work,name+'-'+v+'.tgz')
}
const json=f=>JSON.parse(fs.readFileSync(f,'utf8')),has=f=>fs.existsSync(f)
function person(from,packs){
  const home=path.join(work,'casa de '+from),prefix=path.join(home,'npm');fs.mkdirSync(prefix,{recursive:true})
  const env={...process.env,HOME:home,USERPROFILE:home,APPDATA:path.join(home,'AppData/Roaming'),npm_config_prefix:prefix,CODEX_HOME:'',CLAUDE_CONFIG_DIR:'',RTKX_NO_UPDATE_CHECK:'1'};delete env.CODEX_HOME;delete env.CLAUDE_CONFIG_DIR
  const lib=path.join(prefix,win?'node_modules':'lib/node_modules',name),o={env,cwd:home},rtkx=(...a)=>sh(process.execPath,[path.join(lib,'rtkx.cjs'),...a],o).stdout,f={claude:path.join(home,'.claude.json'),settings:path.join(home,'.claude/settings.json'),codex:path.join(home,'.codex/config.toml'),cursor:path.join(home,'.cursor/mcp.json'),skills:path.join(home,'.claude/skills')}
  // What this person had before.
  for(const [k,t] of Object.entries({[f.claude]:'{"mcpServers":{"outro":{"command":"x"}},"theme":"dark"}',[f.settings]:'{"hooks":{"PostToolUse":[{"matcher":"Write","hooks":[{"type":"command","command":"meu"}]}]},"model":"y"}',[f.codex]:'model = "z"\n\n[mcp_servers.outro]\ncommand = "x"\n',[f.cursor]:'{"mcpServers":{"outro":{"command":"x"}}}'})){fs.mkdirSync(path.dirname(k),{recursive:true});fs.writeFileSync(k,t)}
  const install=v=>npm(['install','-g','--ignore-scripts','--no-audit','--no-fund',packs[v]],o)
  // The updater of the installed version, with the releases served from here in place of GitHub.
  const update=(...a)=>sh(process.execPath,['-e',`const fs=require('fs'),path=require('path'),{createHash}=require('crypto'),packs=JSON.parse(process.argv[1]),get=async u=>{const m=/([0-9][^/]*)\\.tgz(\\.sha256)?$/.exec(u);if(!m)return Response.json(Object.keys(packs).map(v=>({tag_name:'v'+v,prerelease:/-/.test(v)})));const v=m[1].replace(/^.*local-/,''),d=fs.readFileSync(packs[v]);return new Response(m[2]?createHash('sha256').update(d).digest('hex')+'  '+path.basename(packs[v]):d)};require(${JSON.stringify(path.join(lib,'update.cjs'))}).command(process.argv.slice(2),{get}).catch(e=>{console.error(e.message);process.exit(1)})`,JSON.stringify(packs),...a],o).stdout
  const others=()=>{assert.equal(json(f.claude).mcpServers.outro.command,'x');assert.equal(json(f.claude).theme,'dark');assert.ok(json(f.settings).hooks.PostToolUse.some(g=>g.hooks[0].command==='meu'),'the hook of someone else');assert.equal(json(f.settings).model,'y');assert.match(fs.readFileSync(f.codex,'utf8'),/\[mcp_servers\.outro\]/);assert.equal(json(f.cursor).mcpServers.outro.command,'x')}
  const mine=()=>Object.entries(json(f.settings).hooks??{}).flatMap(([e,l])=>l.filter(g=>g.hooks.some(h=>h.args?.at(-1)==='rtkx-aviso')).map(g=>[e,g]))
  // Runs each hook the way Claude Code would, with a call of every kind. None may fail or print something that is not an answer.
  const hooks=()=>{for(const [e,g] of mine())for(const input of [{hook_event_name:e,source:'compact',session_id:'s'},{hook_event_name:e,tool_name:'mcp__Roblox_Studio__script_read',tool_response:[{type:'text',text:'x'}],session_id:'s'},{hook_event_name:e,tool_name:'Read',tool_input:{file_path:path.join(lib,'rtkx.cjs')},tool_response:{},session_id:'s'}]){const h=g.hooks.find(x=>x.args),r=sh(h.command,h.args,{...o,input:JSON.stringify(input),may:true});assert.equal(r.status,0,'hook '+e+' '+(r.stderr||r.error?.message));if(r.stdout)JSON.parse(r.stdout)}}
  const speak=()=>{const r=sh(process.execPath,[path.join(lib,'rtkx.cjs'),'connect','--tools','compact','--file',path.join(lib,'example.luau')],o);assert.match(r.stdout,/connected|conectad/i)}

  install(from);assert.equal(rtkx('--version').trim(),from);const old=/^0\.6/.test(from)
  if(old)rtkx('skill');else{rtkx('install','claude','codex','cursor');assert.ok(json(f.claude).mcpServers.rtkx);others()}
  if(old)install(pkg.version);else update('--to',pkg.version)
  assert.equal(rtkx('--version').trim(),pkg.version);if(!old){assert.ok(has(path.join(f.skills,'rtkx-make/SKILL.md')),'the new skill came with the update');assert.deepEqual(mine().map(x=>x[0]).sort(),['PostToolUse','SessionStart'],'the hook learned what is new')}
  rtkx('install','claude','codex','cursor');rtkx('install','claude','codex','cursor');others();assert.equal(mine().length,2,'registered once');hooks();speak()
  assert.equal((fs.readFileSync(f.codex,'utf8').match(/\[mcp_servers\.rtkx\]/g)??[]).length,1);const r=path.join(home,'banco.js');fs.writeFileSync(r,"bench({at:[0,0]})");assert.match(rtkx('make','draw',r),/triangles|pieces/)
  say(from+' -> '+pkg.version+': ok')
  if(!old){
    // And back, with the updater of this version.
    update('--to',from);assert.equal(rtkx('--version').trim(),from);assert.deepEqual(mine().map(x=>[x[0],x[1].matcher]),[['PostToolUse','Read|Bash|PowerShell']],'nothing of the new version is left');assert.ok(!has(path.join(f.skills,'rtkx-make')));others();hooks();speak();say(pkg.version+' -> '+from+': ok')
    update('--to',pkg.version);assert.equal(mine().length,2)
  }
  rtkx('uninstall','claude','codex','cursor');others();assert.equal(mine().length,0);assert.ok(!json(f.claude).mcpServers.rtkx&&!json(f.cursor).mcpServers.rtkx&&!/mcp_servers\.rtkx/.test(fs.readFileSync(f.codex,'utf8')));assert.ok(!has(path.join(f.skills,'rtkx-make'))&&!has(path.join(f.skills,'rtkx')),'skills are gone')
  npm(['uninstall','-g',name],o);assert.ok(!has(lib));say('uninstalled after '+from+': ok')
}
try{const from=process.argv.slice(2).length?process.argv.slice(2):['0.6.0','0.7.0'],packs=Object.fromEntries([...from,pkg.version].map(v=>[v,pack(v)]));for(const v of from)person(v,packs)}
finally{fs.rmSync(work,{recursive:true,force:true,maxRetries:8,retryDelay:300})}
