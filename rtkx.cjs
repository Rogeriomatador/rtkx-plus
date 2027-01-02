#!/usr/bin/env node
'use strict'
if(require.main===module&&Number(process.versions.node.split('.')[0])<24){
  console.error('RTKX Plus precisa do Node.js 24 ou superior. Este computador usa '+process.version+'. Atualize em https://nodejs.org')
  process.exit(1)
}
const fs = require('node:fs')
const crypto = require('node:crypto')
const bytes = Buffer.byteLength
const digest = data => crypto.createHash('sha256').update(data).digest('hex').slice(0,16)
const help = `rtkx doctor [--studio]          MCP and development checks
rtkx task list | resume ID | save ID REV < JSON   project checkpoints
rtkx install [claude|codex|cursor|gemini|desktop]... [--dry-run] [--no-hook] [--helpers] [--no-helpers] [--root DIR]  register this version and check it
rtkx uninstall [CLIENT]...     remove the registration, reminder and skill; notes stay
rtkx hook [on|off]             automatic saving in Claude Code: folded Studio scripts, reminder after large reads
rtkx make plan|photo|kit|draw|fit|build|studio|live ...  objects and maps from a photo or a few words; rtkx make shows how
rtkx luau FILE|DIR [--mapa]    what will fail in Luau scripts, or a one-page map of them
rtkx update [--check | --to VERSION | --on | --off]  install a newer release, or turn the daily check on/off
rtkx symbol DIR|FILE NAME [NAME ...]  exact definitions by name in one call
rtkx read FILE [BYTES]         full up to 6 KiB, otherwise 1400-byte preview
rtkx find FILE TEXT [BYTES]    literal, case insensitive, +/-2 lines
rtkx map FILE|DIR...           compact outline, 600 bytes per file plus path
rtkx show FILE N:M[,N:M] [HASH]  exact ranges, inclusive
rtkx full FILE [HASH]          original bytes
rtkx ls [DIR] [BYTES] | rtkx wc FILE...
rtkx project-find DIR TEXT [LIMIT] [TOKENS] [OFFSET]
  [--or TEXT]... [--include GLOB] [--exclude GLOB] [--stamp new|VALUE] [--offset N] [--auto]
  --count for matching line/file totals only (omit LIMIT, TOKENS and OFFSET)
rtkx mcp-discover -- ABSOLUTE_EXECUTABLE [ARG ...]  export trusted local MCP tools/list
rtkx mcp-call CATALOG NAME ARGS_JSON --execute -- ABSOLUTE_EXECUTABLE [ARG ...]
rtkx mcp-call-compact ...              explicit call with reversible result encoding
rtkx mcp-batch CATALOG PLAN_JSON --execute -- ABSOLUTE_EXECUTABLE [ARG ...]
rtkx mcp-batch-compact ...             one session, ordered NDJSON results
rtkx routes-find MANIFEST [QUERY] [LIMIT] [OFFSET]
rtkx routes-schema MANIFEST SERVER NAME [FINGERPRINT]
rtkx mcp-route MANIFEST PLAN_JSON --execute | mcp-route-compact ...
rtkx tools-auto FILE QUERY TOKENS [OFFSET FINGERPRINT]  compact definitions with shared schemas
rtkx tools-auto-v2 FILE QUERY TOKENS [OFFSET FINGERPRINT]  experimental mixed schema groups
rtkx tools-unpack FILE  decode a packed page (local)
rtkx context-auto ROOT ranges|symbols|deps ARG [ARG ...]  route explicit context (optional parser)
rtkx symbol-plan ROOT FILE NAME [NAME ...]  exact top-level JS/TS symbol map
rtkx symbol-context ROOT FILE NAME [NAME ...]  exact selected physical lines or plan
rtkx dependency-plan ROOT ENTRY [ENTRY ...]  optional JS/TS parser, graph only
rtkx context-compile ROOT ENTRY [ENTRY ...]  exact static candidate files or plan
rtkx range-batch ROOT PATH:RANGES [PATH:RANGES ...]  exact physical lines, no manifest
rtkx context-bundle ROOT MANIFEST TARGET [TOKENS] [OFFSET REVISION]  exact declared dependencies
rtkx strategy-audit FILE [BASELINE]  paired verified token observations (shadow only)
rtkx strategy-validate FILE [BASELINE]  independent holdout gate
rtkx learning DB ROOT ACTION [FILE|ID] [FILE]  optional local experimental policy registry
rtkx trace-audit FILE  local read redundancy diagnostic (never skips calls)
rtkx tools-pack FILE QUERY TOKENS [OFFSET FINGERPRINT]  ranked whole definitions
rtkx tools-find FILE [QUERY] [LIMIT] [OFFSET]  discover exported MCP definitions
rtkx tools-schema FILE NAME [FINGERPRINT]    exact parsed definition
rtkx result-compact FILE [--auto] | result-expand FILE [--exact]   text-only MCP
rtkx records FILE [LIMIT] [OFFSET] [--fields a,b | --budget TOKENS]   JSON arrays or JSONL
rtkx query FILE [TEXT] [LIMIT]  ranked text, Blender or Studio snapshot
rtkx focus FILE QUERY [ROWS] | rtkx audit FILE [LIMIT]
rtkx skills-find ROOT [QUERY] [LIMIT|auto] [OFFSET]  project skill headers only
rtkx fx look|new|check|shapes|shots|build|godot ...   ability effects from a reference image: Blender, Roblox, Godot
rtkx guide TEXT | rtkx forget-profile NAME | rtkx skill [--make|--bench|--roblox|--godot|--economia|--fx|--all] [DIR]  (default ~/.claude/skills/NAME)
rtkx contribute CARD.json [--submit]   local preview or public GitHub issue
rtkx community-bench [--submit]        fixed synthetic benchmark, optional public issue
rtkx dashboard [PROFILE]             local usage graph (default local)
rtkx savings [PROFILE] [DAYS] [--budget N] [--json]  usage and optional advisory token budget
rtkx helpers [on|off] [--work inherit|sonnet]  the cheap reader and the worker of Claude Code
rtkx last  what the last conversation of this folder did, and what was left
rtkx past "WORDS" [--days N] [--limit N]  exact excerpts of the saved conversations of this folder, newest first
rtkx piece [add NAME --studio PATH|--from FILE --about WORDS | use NAME --into PATH|--to FOLDER | find | show | drop]  approved things, to use again
rtkx slim [--apply | --undo] [--keep NAME]  plugins and skills this folder never used, off only here; shows first
rtkx cost [--days N] [--json]       real tokens of the last Claude Code conversation: opening, cache, each tool, RTKX
rtkx cost --startup [--json]        opening diagnostics and estimated skill description savings for this project
rtkx codex-cost [--file JSONL | --session ID] [--json] [--all]
rtkx codex-prepare --out NEW_DIRECTORY --project PROJECT
rtkx codex-compare --before SESSION_ID --after SESSION_ID
rtkx codex-waste [--file JSONL | --session ID] [--output-bytes N] [--json]
rtkx codex-audit [--file JSONL | --session ID] [--json] [--bytes-only]
rtkx codex-budget [--hook-config | --profile-preview balanced|strict]
rtkx token-bench [--brief]             local synthetic cases, never submits
rtkx outline FILE [LIMIT]       symbols with row ranges, any language
rtkx auto FILE [SYMBOL]        compact records, code outline, log digest or a definition by name
rtkx digest FILE [LIMIT]        logs and test output: repeats collapsed, errors kept
rtkx graph FILE [TEXT] | rtkx trace FILE NAME | rtkx imports FILE
rtkx measure FILE graph|trace [TEXT] | rtkx measure FILE group|select FIELD,...
rtkx setup claude|codex [--root DIR] [--file FILE] [--studio EXE|auto] [--memory PROFILE]
rtkx mcp | config | connect [--root DIR] [--file FILE] [--studio EXE|auto] [--tools compact|lean]
  [--memory PROFILE] [--meter o200k_base] [--indicator always|connect] [--experimental next-context]  stdio, client JSON, or real smoke test
Use native commands for diagnostics and tests.`
function check(ok, message=help) { if (!ok) throw Error(message) }
// A usage mistake prints the lines of that command only, not the whole help (about 2 KB each time).
function usage(cmd) {
  const name=String(cmd??'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
  const own=new RegExp('(?:rtkx |\\| )'+name+'(?: |$)')
  const out=[]
  let take=false
  for(const line of help.split('\n')) {
    if(/^\s/.test(line)) { if(take) out.push(line); continue }
    take=!!name && own.test(line)
    if(take) out.push(line)
  }
  return (out.length?out.join('\n'):'Unknown command: '+cmd)+'\nrtkx --help lists all commands'
}
const errorText=(e,cmd)=>e.message===help?usage(cmd):e.message
// Directories are listed in place of failing, so `rtkx map .` or `rtkx read DIR` answers in one call.
function listDir(dir,budget) {
  const items=fs.readdirSync(dir,{withFileTypes:true}).map(e=>JSON.stringify(e.name+(e.isDirectory()?'/':'')).slice(1,-1)).sort()
  const all=items.join('\n')+'\n'
  if(bytes(all)<=budget) return all
  let out='[preview '+items.length+' entries | Get-ChildItem -Force -Name]\n'
  for(const item of items) {
    if(bytes(out)+bytes(item)+1>budget) break
    out+=item+'\n'
  }
  return out
}
const isDir=f=>{try{return fs.statSync(f).isDirectory()}catch{return false}}
function limit(n='1400') {
  check(/^\d+$/.test(n) && +n>=256 && +n<=1000000,'Budget: 256..1000000 bytes')
  return +n
}
function load(file, hash, unrestricted=false) {
  const st=fs.statSync(file)
  check(!st.isDirectory(),'Directory. Use rtkx ls DIR, rtkx map DIR or rtkx project-find DIR TEXT')
  check(st.isFile(),'Expected regular file')
  check(unrestricted || st.size<=16777216,'Over 16 MiB. Use rg or a streaming reader.')
  const data = fs.readFileSync(file)
  if(hash!==undefined) check(digest(data)===hash,'File changed. Refresh preview.')
  return data
}
function decode(data) {
  check(!data.includes(0),'Binary or UTF-16. Use native reader.')
  return new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(data)
}
function lines(s) {
  const rows=s.split(/(?<=\n)/)
  if(!rows.at(-1)) rows.pop()
  return rows
}
function clip(s, cap) {
  if(bytes(s)<=cap) return s
  let out='', used=3
  for(const c of s) {
    used+=bytes(c)
    if(used>cap) break
    out+=c
  }
  return out+'…'
}
// Prioritize public entry points and headings. Keep original source order on output.
function rank(t) {
  if(/^(?:#{1,6}\s|export\b|pub\b|public\b|function\s+\w+[.:]|class\s|interface\s|type\s|struct\s|enum\s|impl\b|def\s|fn\s|func\s|async def\s)/.test(t)) return 0
  if(/^(?:(?:local|async|static|private|protected|abstract|pub|const|let|var)\s+)*(?:function\s|def\s|fn\s|func\s|class\s|[\w.:]+\s*=\s*(?:function\b|(?:async\s*)?\([^)]*\)\s*=>))/.test(t)) return 1
  if(/^(?:import |from |use |require\(|--\s|\/\/\s|<h[1-6]|"[^"]+"\s*:)/.test(t)) return 2
  return 3
}
function preview(data,query,budget) {
  const rows=lines(decode(data))
  if(query===undefined && data.length<=budget) return data
  const hash=digest(data)
  const candidates=new Map()
  function add(i,p) {
    if(i>=0 && i<rows.length && p<(candidates.get(i)??Infinity)) candidates.set(i,p)
  }
  let hits=0
  if(query!==undefined) {
    check(query.length && !/[\r\n]/.test(query),'Expected single-line text')
    const needle=query.toLowerCase()
    rows.forEach((s,i)=>{
      if(!s.toLowerCase().includes(needle)) return
      hits++
      for(let j=-2;j<=2;j++) add(i+j,Math.abs(j))
    })
  } else {
    add(0,0)
    add(rows.length-1,2)
    rows.forEach((s,i)=>{
      const p=rank(s.trimStart().slice(0,512))
      if(p<3) add(i,p)
    })
    const step=Math.max(1,Math.floor(rows.length/64))
    for(let i=0;i<rows.length;i+=step) add(i,3)
  }
  const header='[preview '+rows.length+'L '+data.length+'B'+(query===undefined?'':' hits='+hits+' lines')+
    ' | rtkx show FILE N:M '+hash+' | rtkx full FILE]\n'
  let remaining=budget-bytes(header)
  const chosen=[]
  for(const [i,p] of [...candidates].sort((a,b)=>a[1]-b[1])) {
    if(remaining<12) break
    let s=rows[i].trim()
    if(!s) continue
    if(query!==undefined && p===0) {
      const idx=s.toLowerCase().indexOf(query.toLowerCase())
      if(idx>55) s='…'+Array.from(s.slice(0,idx)).slice(-26).join('')+s.slice(idx)
    }
    const prefix=(i+1)+(query!==undefined && p===0?'*':':')
    const line=prefix+clip(s,Math.min(160,remaining-bytes(prefix)-1))+'\n'
    if(bytes(line)>remaining) continue
    chosen.push([i,line])
    remaining-=bytes(line)
  }
  return header+chosen.sort((a,b)=>a[0]-b[0]).map(x=>x[1]).join('')
}
function run([cmd,file,arg,opt,...extra]) {
  if(['--version','-v','-V','version'].includes(cmd)) return require('./package.json').version+'\n'
  if(!cmd || cmd==='--help') return help+'\n'
  if(cmd==='routes-find'||cmd==='routes-schema'){
    check(file && extra.length<=1 && (cmd==='routes-find'||(arg&&opt)))
    const {loadRoutes,findRoutes,routeSchema}=require('./mcp-router.cjs')
    const routes=loadRoutes(file)
    return JSON.stringify(cmd==='routes-find'?findRoutes(routes,arg??'',opt===undefined?8:Number(opt),extra.length?Number(extra[0]):0):routeSchema(routes,arg,opt,extra[0]))+'\n'
  }
  if(cmd==='result-compact'||cmd==='result-expand'){
    const packing=cmd==='result-compact'
    check(file && (arg===undefined||arg===(packing?'--auto':'--exact')) && opt===undefined && !extra.length)
    check(fs.statSync(file).size<=131072,'Result: up to 128 KiB')
    const raw=decode(load(file))
    const codec=require('./response-codec.cjs')
    if(packing&&arg==='--auto')return codec.encodeAdaptive(raw)
    if(!packing&&arg==='--exact')return codec.expand(raw)
    return (packing?codec.encode(raw):codec.expand(raw))+'\n'
  }
  if(cmd==='context-auto'){
    check(file&&['ranges','symbols','deps'].includes(arg)&&opt)
    const ws=require('./workspace.cjs').workspace(file)
    const args=arg==='symbols'?{file:opt,query:extra}:{query:[opt,...extra]}
    const router=require('./context-router.cjs')
    const expected={ranges:'range-batch',symbols:'symbol-context',deps:'dependency-plan'}[arg]
    check(router.route(args).view===expected,'Context-auto mode does not match arguments')
    return router.createContextRouter({parserEnabled:!!process.env.RTKX_CONTEXT_PARSER}).render(ws,args)+'\n'
  }
  if(cmd==='symbol-plan'||cmd==='symbol-context'){
    check(file&&arg&&opt)
    return require('./symbol-context.cjs').render(require('./workspace.cjs').workspace(file),{view:cmd,file:arg,query:[opt,...extra]})+'\n'
  }
  if(cmd==='dependency-plan'||cmd==='context-compile'){
    check(file&&arg)
    return require('./dependency-context.cjs').render(require('./workspace.cjs').workspace(file),{view:cmd,query:[arg,opt,...extra].filter(x=>x!==undefined)})+'\n'
  }
  if(cmd==='range-batch'){
    check(file&&arg)
    return require('./range-batch.cjs').createRangeBatch().render(require('./workspace.cjs').workspace(file),{query:[arg,opt,...extra].filter(x=>x!==undefined)})+'\n'
  }
  if(cmd==='context-bundle'){
    check(file&&arg&&opt&&[0,1,3].includes(extra.length))
    const ws=require('./workspace.cjs').workspace(file)
    return require('./context-bundle.cjs').createContextBundle().render(ws,{file:arg,query:opt,
      budgetTokens:extra.length?Number(extra[0]):undefined,offset:extra.length===3?Number(extra[1]):0,prior:extra[2]},undefined,{cache:false})+'\n'
  }
  if(cmd==='trace-audit'){
    check(file&&arg===undefined&&opt===undefined&&!extra.length)
    check(fs.statSync(file).size<=4194304,'Trace observations: up to 4 MiB')
    return JSON.stringify(require('./trace-audit.cjs').auditTrace(JSON.parse(decode(load(file)))))+'\n'
  }
  if(cmd==='learning'){
    const [target,data,...rest]=extra
    check(file&&arg&&opt&&!rest.length)
    const input=f=>{check(f&&fs.statSync(f).size<=4194304,'Learning input: up to 4 MiB');return JSON.parse(decode(load(f)))}
    const l=require('./learning.cjs').openLearning(file,arg)
    try{
      let result
      if(['freeze','recommend'].includes(opt)){check(target&&!data);result=l[opt](input(target))}
      else if(['holdout','trial','monitor'].includes(opt)){check(target&&data);result=l[opt](target,input(data))}
      else if(['start','promote','rollback','status'].includes(opt)){check(target&&!data);result=l[opt](target)}
      else throw Error('Unknown learning action')
      return JSON.stringify(result)+'\n'
    }finally{l.close()}
  }
  if(cmd==='strategy-audit'||cmd==='strategy-validate'){
    check(file&&opt===undefined&&!extra.length)
    check(fs.statSync(file).size<=4194304,'Strategy observations: up to 4 MiB')
    return JSON.stringify(require('./strategy-audit.cjs')[cmd==='strategy-validate'?'validateStrategies':'auditStrategies'](JSON.parse(decode(load(file))),arg))+'\n'
  }
  if(cmd==='tools-unpack'){
    check(file&&arg===undefined&&opt===undefined&&!extra.length)
    check(fs.statSync(file).size<=65536,'Packed page: up to 64 KiB')
    const page=JSON.parse(decode(load(file)))
    check(page&&typeof page==='object'&&(!page.tools||Array.isArray(page.tools)&&page.tools.length<=20),'Invalid packed page')
    const {unpackTools,catalog}=require('./tool-catalog.cjs'),tools=unpackTools(page)
    check(Array.isArray(tools),'Invalid packed page')
    const text=JSON.stringify(tools)
    catalog(text) // validate the expanded definitions and total size
    return text+'\n'
  }
  if(['tools-pack','tools-auto','tools-auto-v2'].includes(cmd)){
    check(file&&arg&&opt&&(extra.length===0||extra.length===2))
    check(fs.statSync(file).size<=1048576,'Tool catalog: up to 1 MiB')
    const catalog=require('./tool-catalog.cjs')
    return (cmd==='tools-auto-v2'?catalog.autoToolsV2:cmd==='tools-auto'?catalog.autoTools:catalog.packTools)(decode(load(file)),arg,Number(opt),Number(extra[0]??0),extra[1])
  }
  if(cmd==='tools-find'||cmd==='tools-schema'){
    check(file && (cmd==='tools-find'?extra.length<=1:arg&&!extra.length))
    check(fs.statSync(file).size<=1048576,'Tool catalog: up to 1 MiB')
    const raw=decode(load(file))
    const {findTools,toolSchema}=require('./tool-catalog.cjs')
    return JSON.stringify(cmd==='tools-find'?findTools(raw,arg??'',opt===undefined?8:Number(opt),extra.length?Number(extra[0]):0):toolSchema(raw,arg,opt))+'\n'
  }
  if(cmd==='project-find') {
    check(file && arg!==undefined)
    const {limit,budget,offset,options,alternatives}=require('./search-options.cjs').parseSearchArgs(opt===undefined?[]:[opt,...extra])
    const ws=require('./workspace.cjs').workspace(file)
    const query=alternatives.length?[arg,...alternatives]:arg
    const args={query,limit,offset,budgetTokens:budget,...options}
    return require('./project-search.cjs').searchPage(ws,args).text+'\n'
  }
  if(cmd==='fx') return require('./fx.cjs').command([file,arg,opt,...extra].filter(x=>x!==undefined))
  if(cmd==='guide') return require('./guide.cjs').guide([file,arg,opt,...extra].filter(Boolean).join(' '))+'\n'
  if(cmd==='forget-profile' && file && !arg) {
    const mem=require('./memory.cjs').memory(file)
    mem.clear()
    mem.close()
    return 'Preferences cleared.\n'
  }
  if(cmd==='skills-find'){
    check(file&&extra.length<=1)
    const ws=require('./workspace.cjs').workspace(file)
    return JSON.stringify(require('./skill-index.cjs').findSkills(ws,{query:arg,limit:opt===undefined||opt==='auto'?undefined:Number(opt),offset:Number(extra[0]??0)},opt==='auto'))+'\n'
  }
  if(cmd==='savings') return require('./savings.cjs').command([file,arg,opt,...extra].filter(x=>x!==undefined))
  if(cmd==='skill') {
    // rtkx install brings rtkx and rtkx-make. The others come by name: every extra skill adds its description to each session.
    const path=require('node:path')
    const extra={'--make':'rtkx-make','--bench':'rtkx-bench','--roblox':'rtkx-roblox','--godot':'rtkx-godot','--economia':'rtkx-economia','--fx':'rtkx-fx','--light':'rtkx-light','--blender':'rtkx-blender'}
    const flag=file?.startsWith('--')?file:undefined,dir=flag?arg:file
    check((flag===undefined||flag==='--all'||extra[flag])&&!dir?.startsWith('--')&&opt===undefined&&(flag||arg===undefined))
    const install=(name,target)=>{
      fs.mkdirSync(target,{recursive:true})
      const from=path.join(__dirname,'skills',name,'SKILL.md'),dest=path.join(target,'SKILL.md')
      // rtkx is ours to refresh; other skills keep a local copy that differs.
      if(name!=='rtkx'&&fs.existsSync(dest)){
        if(!fs.readFileSync(from).equals(fs.readFileSync(dest)))return 'Kept, differs: '+dest
      }else fs.copyFileSync(from,dest,name==='rtkx'?0:fs.constants.COPYFILE_EXCL)
      // Files that a skill brings along, such as a ready module. A copy that the person changed stays.
      for(const name of fs.readdirSync(path.dirname(from)))if(name!=='SKILL.md'&&!fs.existsSync(path.join(target,name)))fs.copyFileSync(path.join(path.dirname(from),name),path.join(target,name))
      return 'Skill installed: '+dest
    }
    if(flag==='--all'){
      const parent=dir??path.join(require('node:os').homedir(),'.claude','skills')
      return ['rtkx',...Object.values(extra)].map(name=>install(name,path.join(parent,name))).join('\n')+'\n'
    }
    const name=flag?extra[flag]:'rtkx'
    const result=install(name,dir??path.join(require('node:os').homedir(),'.claude','skills',name))
    check(!result.startsWith('Kept'),'Existing skill differs. Choose another directory.')
    return result+'\n'
  }
  if(cmd==='config') {
    const args=[file,arg,opt,...extra].filter(v=>v!==undefined)
    check(args.length%2===0)
    for(let i=0;i<args.length;i+=2) {
      if(args[i]==='--memory' && /^[a-zA-Z0-9_-]{1,48}$/.test(args[i+1]))continue
      if(args[i]==='--tools' && ['compact','lean'].includes(args[i+1]))continue
      if(args[i]==='--indicator'&&['always','connect'].includes(args[i+1]))continue
      if(args[i]==='--experimental'&&args[i+1]==='next-context')continue
      if(args[i]==='--meter' && args[i+1]==='o200k_base')continue
      if(args[i]==='--studio' && args[i+1]==='auto')continue
      if(args[i]==='--root'&&args[i+1]==='auto')continue
      if(args[i]==='--root'){
        args[i+1]=fs.realpathSync(args[i+1])
        check(fs.statSync(args[i+1]).isDirectory(),'--root expects a directory')
        continue
      }
      check(['--studio','--file'].includes(args[i]))
      args[i+1]=fs.realpathSync(args[i+1])
      check(fs.statSync(args[i+1]).isFile())
    }
    return JSON.stringify({mcpServers:{rtkx:{command:process.execPath,args:[__filename,'mcp',...args]}}},null,2)+'\n'
  }
  if(cmd==='wc' || cmd==='map') {
    check(file)
    return [file,arg,opt,...extra].filter(x=>x!==undefined).flatMap(f=>{
      if(!/[*?]/.test(f)) return [f]
      check(!f.includes('**') && !/[*?].*[\\/]/.test(f),'Only filename wildcards supported')
      const matches=fs.globSync(f)
      check(matches.length,'No files: '+f)
      return matches
    }).map(f=>{
      if(cmd==='map' && isDir(f)) return JSON.stringify(f.replace(/[\\/]*$/,'/'))+'\n'+listDir(f,600).trimEnd()
      const data=load(f), s=decode(data)
      if(cmd==='map') return JSON.stringify(f)+'\n'+preview(data,undefined,600).toString().trimEnd()
      return [s.split('\n').length-1,(s.match(/\S+/gu)||[]).length,data.length,JSON.stringify(f)].join(' ')
    }).join('\n')+'\n'
  }
  check(!extra.length)
  if(cmd==='ls'){
    check(opt===undefined)
    return listDir(file??'.',limit(arg))
  }
  check(file)
  if(cmd==='focus'||cmd==='audit'){
    const ctx=new (require('./context.cjs').Context)()
    const d=ctx.put(decode(load(file)),file)
    if(cmd==='audit')return require('./insights.cjs').audit(d,Number(arg??5))+'\n'
    check(arg && Number(opt??1)>=1)
    return ctx.search(d.id,arg,1,0,Number(opt??1))
  }
  if(cmd==='query') {
    const {Context}=require('./context.cjs')
    const ctx=new Context()
    return ctx.search(ctx.put(decode(load(file)),file).id,arg,opt===undefined?5:Number(opt))+'\n'
  }
  if(cmd==='full' && opt===undefined) return load(file,arg,true)
  if(cmd==='read' && opt===undefined) {
    if(isDir(file)) return '[directory | rtkx map FILE...]\n'+listDir(file,limit(arg))
    const data=load(file)
    decode(data)
    return arg===undefined && data.length<=6144 ? data : preview(data,undefined,limit(arg))
  }
  if(cmd==='find' && arg!==undefined) return preview(load(file),arg,limit(opt))
  if(cmd==='show' && arg) {
    const rows=lines(decode(load(file,opt)))
    return arg.split(',').map(range=>{
      check(/^\d+(:\d+)?$/.test(range))
      const [a,b=a]=range.split(':').map(Number)
      check(a>=1 && a<=b && b<=rows.length,'Invalid range: '+range+' / '+rows.length)
      return rows.slice(a-1,b).join('')
    }).join('')
  }
  throw Error(help)
}
module.exports={run,preview,digest,usage,errorText}
async function symbol([target,...names]){
  check(target&&names.length)
  const {Context}=require('./context.cjs'),ctx=new Context(),s=require('./symbol.cjs')
  if(isDir(target))return s.inProject(require('./workspace.cjs').workspace(target),names,(raw,rel)=>ctx.put(raw,rel))
  return s.inFile(ctx.put(decode(load(target)),target),names)
}
async function inspect([cmd,file,arg,opt,...extra]){
  const view=cmd==='measure'?arg:cmd
  const term=cmd==='measure'?opt:arg
  const raw=decode(load(file))
  const d=new (require('./context.cjs').Context)().put(raw,file)
  if(cmd==='records'){
    const args=[arg,opt,...extra].filter(s=>s!==undefined)
    const budgetTokens=args.at(-2)==='--budget'?Number(args.splice(-2)[1]):undefined
    const fields=args.at(-2)==='--fields'?args.splice(-2)[1].split(','):undefined
    check(args.length<=2)
    return require('./records.cjs').records(d,{limit:args.length?Number(args[0]):undefined,
      offset:args.length===2?Number(args[1]):undefined,fields,budgetTokens})
  }
  if(cmd==='auto')return require('./auto.cjs').auto(d,{query:arg})
  if(cmd==='outline'||cmd==='digest'){
    const limit=arg===undefined?(cmd==='outline'?80:60):Number(arg)
    return require('./outline.cjs')[cmd](d,{limit})
  }
  if(cmd==='imports'){
    if(d.type!=='lines')throw Error('Expected Luau source')
    const {edges,warnings}=await require('./relations.cjs').relations(d)
    if(warnings.length)throw Error(warnings.join(', ')+'. Inspect original source.')
    const rows=edges.filter(r=>r[2]==='requires').map(([n,,,target])=>n+' '+target.replace(/\r?\n/g,'\\n'))
    return rows.join('\n')||'No direct require calls.'
  }
  const args=['group','select'].includes(view)?{view,fields:term?.split(',')}:{view,query:term||''}
  const result=await require('./evidence.cjs').evidence(d,args)
  if(cmd!=='measure')return result
  const {tokenCount:count}=require('./token-counter.cjs')
  const source=count(raw),page=count(result)
  const request=count(JSON.stringify({name:'rtkx',arguments:{op:'capture',file:'f1',...args}}))
  return JSON.stringify({encoding:'o200k_base',source,request,page,total:request+page,
    saved:source-request-page,next:JSON.parse(result).next??null,scope:'First page only. Excludes discovery, tools and model.'},null,2)
}
if(require.main===module)require('./runtime-env.cjs')
if(require.main===module && ['doctor','task'].includes(process.argv[2])){
  require('./maintenance.cjs').main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1})
}else if(require.main===module && ['auto','records','graph','trace','imports','measure','outline','digest'].includes(process.argv[2])) {
  inspect(process.argv.slice(2)).then(console.log).catch(e=>{console.error(errorText(e,process.argv[2]));process.exitCode=1})
} else if(require.main===module && ['mcp-route','mcp-route-compact'].includes(process.argv[2])) {
  require('./mcp-router.cjs').routedBatch(process.argv.slice(3),{compact:process.argv[2]==='mcp-route-compact'}).then(summary=>{
    if(summary.status!=='complete')process.exitCode=1
  }).catch(e=>{console.error(e.message);process.exitCode=1})
} else if(require.main===module && ['mcp-batch','mcp-batch-compact'].includes(process.argv[2])) {
  require('./mcp-batch.cjs').batch(process.argv.slice(3),{compact:process.argv[2]==='mcp-batch-compact'}).then(summary=>{
    if(summary.status!=='complete')process.exitCode=1
  }).catch(e=>{console.error(e.message);process.exitCode=1})
} else if(require.main===module && ['mcp-call','mcp-call-compact'].includes(process.argv[2])) {
  require('./mcp-gateway.cjs').gateway(process.argv.slice(3),{compact:process.argv[2]==='mcp-call-compact'}).then(raw=>console.log(raw)).catch(e=>{console.error(e.message);process.exitCode=1})
} else if(require.main===module && process.argv[2]==='mcp-discover') {
  require('./mcp-discovery.cjs').discover(process.argv.slice(3)).then(result=>console.log(JSON.stringify(result))).catch(e=>{console.error(e.message);process.exitCode=1})
} else if(require.main===module && ['make','luau','script'].includes(process.argv[2])) {
  require({make:'./make.cjs',luau:'./studio-map.cjs',script:'./script.cjs'}[process.argv[2]]).command(process.argv.slice(3)).catch(e=>{console.error(e.message);process.exitCode=1})
} else if(require.main===module && process.argv[2]==='dashboard') {
  require('./dashboard.cjs').start(process.argv.slice(3)).then(({url})=>console.log(url)).catch(e=>{console.error(e.message);process.exitCode=1})
} else if(require.main===module && process.argv[2]==='token-bench') {
  require('./scripts/token-bench.cjs').command(process.argv.slice(3)).catch(e=>{console.error(e.message);process.exitCode=1})
} else if(require.main===module && process.argv[2]==='community-bench') {
  try {require('./community-bench.cjs').command(process.argv.slice(3))}
  catch(e){console.error(e.message);process.exitCode=1}
} else if(require.main===module && process.argv[2]==='contribute') {
  try {require('./contribute.cjs').contribute(process.argv.slice(3))}
  catch(e){console.error(e.message);process.exitCode=1}
} else if(require.main===module && ['install','uninstall'].includes(process.argv[2])) {
  require('./install.cjs').command(process.argv.slice(3),process.argv[2]==='uninstall').catch(e=>{console.error(e.message);process.exitCode=1})
} else if(require.main===module && process.argv[2]==='hook') {
  try {require('./install.cjs').hookCommand(process.argv.slice(3))}
  catch(e){console.error(e.message);process.exitCode=1}
} else if(require.main===module && process.argv[2]==='update') {
  require('./update.cjs').command(process.argv.slice(3)).catch(e=>{console.error(e.message);process.exitCode=1})
} else if(require.main===module && process.argv[2]==='symbol') {
  symbol(process.argv.slice(3)).then(s=>console.log(s)).catch(e=>{console.error(errorText(e,'symbol'));process.exitCode=1})
} else if(require.main===module && process.argv[2]==='helpers') {
  try{require('./install.cjs').helpersCommand(process.argv.slice(3))}catch(e){console.error('rtkx:',errorText(e,'helpers'));process.exitCode=1}
} else if(require.main===module && process.argv[2]==='last') {
  try{process.stdout.write(require('./handoff.cjs').command(process.argv.slice(3)))}catch(e){console.error('rtkx:',errorText(e,'last'));process.exitCode=1}
} else if(require.main===module && process.argv[2]==='past') {
  require('./past.cjs').command(process.argv.slice(3)).then(s=>process.stdout.write(s)).catch(e=>{console.error('rtkx:',errorText(e,'past'));process.exitCode=1})
} else if(require.main===module && process.argv[2]==='piece') {
  require('./pieces.cjs').command(process.argv.slice(3)).then(s=>process.stdout.write(s)).catch(e=>{console.error('rtkx:',errorText(e,'piece'));process.exitCode=1})
} else if(require.main===module && process.argv[2]==='slim') {
  require('./slim.cjs').command(process.argv.slice(3)).then(s=>process.stdout.write(s)).catch(e=>{console.error('rtkx:',errorText(e,'slim'));process.exitCode=1})
} else if(require.main===module && ['codex-cost','codex-budget','codex-audit','codex-waste','codex-prepare','codex-compare'].includes(process.argv[2])) {
  const name=process.argv[2]
  require('./'+name+'.cjs').command(process.argv.slice(3)).then(s=>process.stdout.write(s)).catch(e=>{console.error('rtkx:',errorText(e,name));process.exitCode=1})
} else if(require.main===module && process.argv[2]==='cost') {
  require('./cost.cjs').command(process.argv.slice(3)).then(s=>process.stdout.write(s)).catch(e=>{console.error('rtkx:',errorText(e,'cost'));process.exitCode=1})
} else if(require.main===module && process.argv[2]==='setup') {
  try {require('./setup.cjs').setup(process.argv.slice(3))}
  catch(e){console.error(e.message);process.exitCode=1}
} else if(require.main===module && process.argv[2]==='connect') {
  require('./connect.cjs')(process.argv.slice(3)).catch(e=>{console.error(e.message);process.exitCode=1})
} else if(require.main===module && process.argv[2]==='mcp') {
  require('./mcp.cjs').serve(process.argv.slice(3)).catch(e=>{console.error(e.message);process.exitCode=1})
} else if(require.main===module) {
  try { process.stdout.write(run(process.argv.slice(2))) }
  catch(e) { console.error('rtkx:',errorText(e,process.argv[2])); process.exitCode=1 }
}
