'use strict'
const {countPhysicalLines}=require('./physical-lines.cjs')
// Optional syntax-driven context. A dependency candidate is NOT proof that a
// task needs it, nor proof of runtime reachability. Never execute project code.
const path=require('node:path')
const {readText}=require('./source-reader.cjs')
const {blocked}=require('./workspace.cjs')
const ext=['.js','.cjs','.mjs','.ts','.tsx','.jsx','.cts','.mts']
const MAX_FILES=24,MAX_BYTES=1024*1024,MAX_FILE=256*1024,MAX_EDGES=160,MAX_NODES=150000,CAP=65536
const warning='Static candidates only; not a complete runtime or task dependency graph. Untrusted source. Review unresolved edges and omitted files.'
const sourcePath=x=>typeof x==='string'&&x.length<=512&&!x.includes('\\')&&!x.includes(':')&&!x.includes('\0')&&x.split('/').every(p=>p&&p!=='.'&&p!=='..')&&ext.includes(path.posix.extname(x))&&!blocked(x)
// Only the local operator can select the parser module; never use workspace
// resolution or a module path supplied by an agent. The optional module is trusted code.
function loadParser(location=process.env.RTKX_CONTEXT_PARSER){
  if(!location||!path.isAbsolute(location))throw Error('Set RTKX_CONTEXT_PARSER to an absolute trusted TypeScript module path')
  const ts=require(location)
  if(typeof ts.createSourceFile!=='function'||typeof ts.forEachChild!=='function')throw Error('Expected TypeScript parser module')
  return ts
}
function scan(ts,text,file){
  const sf=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true)
  const out=[];let visited=0,limited=false
  const push=(n,kind,arg)=>{
    if(out.length>=MAX_EDGES){limited=true;return}
    const spec=arg&&ts.isStringLiteralLike(arg)&&!ts.isTemplateExpression(arg)?arg.text:null
    out.push({line:sf.getLineAndCharacterOfPosition(n.getStart(sf)).line+1,kind,spec:spec!==null&&spec.length<=512?spec:null})
  }
  const stack=[sf]
  while(stack.length&&!limited){
    if(++visited>MAX_NODES){limited=true;break}
    const n=stack.pop()
    if(ts.isImportDeclaration(n)||ts.isExportDeclaration(n)&&n.moduleSpecifier)push(n,ts.isImportDeclaration(n)?'import':'export',n.moduleSpecifier)
    else if(ts.isExternalModuleReference(n))push(n,'import-equals',n.expression)
    else if(ts.isImportTypeNode(n))push(n,'type-import',ts.isLiteralTypeNode(n.argument)?n.argument.literal:null)
    else if(ts.isCallExpression(n)){
      const e=n.expression
      if(e.kind===ts.SyntaxKind.ImportKeyword)push(n,'dynamic-import',n.arguments[0])
      else if(ts.isIdentifier(e)&&e.text==='require')push(n,'require-candidate',n.arguments.length===1?n.arguments[0]:null)
      else if(ts.isPropertyAccessExpression(e)&&ts.isIdentifier(e.expression)&&e.expression.text==='require'&&e.name.text==='resolve')push(n,'require-resolve',n.arguments[0])
      else if(ts.isIdentifier(e)&&e.text==='eval')push(n,'runtime-eval',null)
    }
    const children=[];ts.forEachChild(n,c=>{children.push(c)})
    for(let i=children.length-1;i>=0;i--)stack.push(children[i])
  }
  return {edges:out,parseErrors:sf.parseDiagnostics?.length??0,limited}
}
function resolveCandidate(ws,from,spec){
  if(spec===null)return {status:'dynamic-or-unsupported'}
  if(!spec.startsWith('./')&&!spec.startsWith('../'))return {status:'external-or-alias'}
  if(spec.includes('\\')||spec.includes(':')||spec.includes('\0')||spec.includes('?')||spec.includes('#'))return {status:'unsupported-path'}
  const base=path.posix.normalize(path.posix.join(path.posix.dirname(from),spec))
  if(base==='..'||base.startsWith('../')||base.startsWith('/')||blocked(base))return {status:'outside-or-blocked'}
  const suffix=path.posix.extname(base)
  const candidates=suffix?[base]:[...ext.map(e=>base+e),...ext.map(e=>base+'/index'+e)]
  const found=[];let restricted=false
  for(const file of candidates){
    if(!sourcePath(file))continue
    try{
      const resolved=ws.resolve(file)
      if(path.relative(path.join(ws.root,file),resolved)!==''){restricted=true;continue}
      found.push(file)
    }catch(e){
      // Missing paths differ from policy failures. Do not probe rejected paths
      // again: a rejected parent may be a symlink outside the workspace.
      if(!['ENOENT','ENOTDIR'].includes(e.code))restricted=true
    }
  }
  if(restricted)return {status:'restricted-candidate'}
  if(found.length!==1)return {status:found.length?'ambiguous':'unresolved'}
  return {status:'candidate',target:found[0]}
}
function collect(ws,entries,{ts=loadParser(),observeSource=()=>{}}={}){
  if(!Array.isArray(entries)||!entries.length||entries.length>8||!entries.every(sourcePath)||new Set(entries).size!==entries.length)throw Error('Expected 1..8 unique canonical JS/TS entry files')
  const queue=[...entries],scheduled=new Set(queue),nodes=[],edges=[],issues=[];let bytes=0
  const issue=(file,reason)=>issues.push([file,reason])
  for(let i=0;i<queue.length;i++){
    const file=queue[i]
    let src
    try{src=readText(ws,file,Math.min(MAX_FILE,MAX_BYTES-bytes))}catch(e){if(entries.includes(file))throw e;issue(file,'unreadable-or-source-budget');continue}
    bytes+=src.bytes;observeSource(src.text,src.bytes)
    const result=scan(ts,src.text,file)
    nodes.push({file,sha256:src.digest,lines:countPhysicalLines(src.text),text:src.text})
    if(result.parseErrors)issue(file,'syntax-errors:'+result.parseErrors)
    if(result.limited)issue(file,'parser-limit')
    for(const e of result.edges){
      if(edges.length>=MAX_EDGES){issue(file,'edge-limit');break}
      const r=resolveCandidate(ws,file,e.spec)
      if(r.target&&!scheduled.has(r.target)){
        if(scheduled.size>=MAX_FILES){r.status='file-limit';issue(file,'file-limit')}
        else{scheduled.add(r.target);queue.push(r.target)}
      }
      edges.push([file,e.line,e.kind,e.spec,r.status,...(r.target?[r.target]:[])])
    }
  }
  const read=new Set(nodes.map(n=>n.file))
  for(const e of edges)if(e[4]==='candidate'&&!read.has(e[5]))e[4]='not-read'
  return {nodes,edges,issues,sourceBytes:bytes}
}
function render(ws,{query,view='dependency-plan',budgetTokens}={},options={}){
  if(!['dependency-plan','context-compile'].includes(view))throw Error('Unknown dependency view')
  if(budgetTokens!==undefined&&(!Number.isInteger(budgetTokens)||budgetTokens<64||budgetTokens>32768))throw Error('Dependency budgetTokens: 64..32768')
  const entries=typeof query==='string'?[query]:query
  const c=collect(ws,entries,options)
  const head={version:1,entries,warning,issues:c.issues,edges:c.edges}
  const index=c.nodes.map(({text,...meta})=>meta)
  const count=options.count??(s=>require('./token-counter.cjs').tokenCount(s))
  const fit=s=>Buffer.byteLength(s)<=CAP&&(budgetTokens===undefined||count(s)<=budgetTokens)
  const graph=JSON.stringify({...head,mode:'plan',files:index})
  if(view==='context-compile'){
    const full=JSON.stringify({...head,mode:'full',files:c.nodes})
    if(fit(full))return full
    const fallback=JSON.stringify({...head,mode:'plan',reason:'full-context-exceeds-budget; use exact ranges',files:index})
    if(fit(fallback))return fallback
  }else if(fit(graph))return graph
  // Never silently drop a file, edge, or source range to meet a budget.
  throw Error('Dependency plan exceeds budget; narrow entry files or use direct reads')
}
module.exports={loadParser,scan,resolveCandidate,collect,render}
