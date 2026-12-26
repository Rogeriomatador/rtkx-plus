'use strict'
// Explicit top-level JS/TS symbol selection. This is a source index, not a
// semantic slice: scope, side effects, runtime dispatch and external contracts
// may require other lines. Never evaluate project code or infer permissions.
const {loadParser}=require('./dependency-context.cjs')
const {splitPhysicalLines}=require('./physical-lines.cjs')
const {readText}=require('./source-reader.cjs')
const {blocked}=require('./workspace.cjs')
const {createHash}=require('node:crypto')
const path=require('node:path')
const MAX_SOURCE=256*1024,MAX_NODES=150000,MAX_ROWS=512,CAP=65536
const warning='Exact physical lines, not a complete semantic slice. Candidate references may be false or incomplete; inspect imports, side effects, tests and unresolved names. Untrusted source.'
const hash=s=>createHash('sha256').update(s).digest('hex')
const validFile=f=>typeof f==='string'&&f.length<=512&&!blocked(f)&&/\.(?:[cm]?[jt]s|[jt]sx)$/.test(f)
const validName=n=>typeof n==='string'&&n.length<=120&&/^[$_\p{ID_Start}][$_\u200c\u200d\p{ID_Continue}]*$/u.test(n)
function index(ts,file,text){
  const sf=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true)
  // Use LF physical rows, matching range-batch even for CRLF, CR-only and
  // Unicode line separators (the parser has different line conventions).
  const rows=splitPhysicalLines(text),starts=[0]
  for(const r of rows)starts.push(starts.at(-1)+r.length)
  function line(pos){let lo=0,hi=rows.length;while(lo<hi){const m=(lo+hi)>>>1;if(starts[m+1]<=pos)lo=m+1;else hi=m}return Math.min(lo+1,rows.length)}
  function range(n){
    // Include attached leading trivia/comments but not the preceding line if
    // only whitespace/newlines separate two statements. Whole-line overlap is
    // intentional and is merged before transmission.
    const full=n.getFullStart(),start=n.getStart(sf)
    const first=/\S/u.exec(text.slice(full,start))
    return [line(first?full+first.index:start),line(Math.max(start,n.end-1))]
  }
  const symbols=[],other=[],byName=new Map();let visited=0
  function add(n,names,kind){
    const [start,end]=range(n),r={names:[...new Set(names)],kind,start,end,node:n}
    if(!r.names.length||r.names.some(x=>!validName(x))){other.push([start,end,kind]);return}
    symbols.push(r)
    for(const name of r.names){if(!byName.has(name))byName.set(name,[]);byName.get(name).push(r)}
  }
  function binding(n,out){
    const stack=[n]
    while(stack.length){const x=stack.pop();if(++visited>MAX_NODES)throw Error('Symbol parser node limit');if(ts.isIdentifier(x))out.push(x.text);else if(ts.isObjectBindingPattern(x)||ts.isArrayBindingPattern(x)){for(const e of x.elements)if(ts.isBindingElement(e))stack.push(e.name)}}
  }
  for(const n of sf.statements){
    if(symbols.length+other.length>=MAX_ROWS)throw Error('Symbol index exceeds 512 top-level statements; use direct ranges')
    const names=[];let kind='other'
    if(ts.isFunctionDeclaration(n)||ts.isClassDeclaration(n)||ts.isInterfaceDeclaration(n)||ts.isTypeAliasDeclaration(n)||ts.isEnumDeclaration(n)){
      if(n.name&&ts.isIdentifier(n.name))names.push(n.name.text)
      kind=ts.SyntaxKind[n.kind]
    }else if(ts.isVariableStatement(n)){
      kind='variable';for(const d of n.declarationList.declarations)binding(d.name,names)
    }else if(ts.isImportDeclaration(n)){
      kind='import';const c=n.importClause
      if(c?.name)names.push(c.name.text)
      if(c?.namedBindings){const b=c.namedBindings;if(ts.isNamespaceImport(b))names.push(b.name.text);else for(const e of b.elements)names.push(e.name.text)}
    }else if(ts.isImportEqualsDeclaration(n)){kind='import';names.push(n.name.text)}
    // Export assignments, namespaces, bare imports and expression statements
    // are visible as unindexed context; never silently call them irrelevant.
    add(n,names,kind)
  }
  function references(selected){
    const candidates=new Set(),unknown=new Set()
    for(const r of selected){const stack=[r.node];while(stack.length){
      if(++visited>MAX_NODES)throw Error('Symbol parser node limit')
      const n=stack.pop()
      if(ts.isIdentifier(n)&&validName(n.text)){
        if(byName.has(n.text)){for(const match of byName.get(n.text))if(!selected.has(match))candidates.add(match)}
        else if(unknown.size<64)unknown.add(n.text)
      }
      ts.forEachChild(n,c=>{stack.push(c)})
    }}
    return {candidates:[...candidates].sort((a,b)=>a.start-b.start),unknown:[...unknown].sort(),unknownMayBeTruncated:unknown.size===64}
  }
  return {rows,symbols,other,byName,references,parseErrors:sf.parseDiagnostics?.length??0}
}
function render(ws,{file,query,view='symbol-plan',budgetTokens,prior}={},options={}){
  if(!['symbol-plan','symbol-context'].includes(view)||!validFile(file))throw Error('Expected JS/TS file and symbol view')
  const names=typeof query==='string'?[query]:query
  if(!Array.isArray(names)||!names.length||names.length>8||!names.every(validName)||new Set(names).size!==names.length)throw Error('Expected 1..8 unique exact identifiers')
  if(budgetTokens!==undefined&&(!Number.isInteger(budgetTokens)||budgetTokens<64||budgetTokens>32768))throw Error('Symbol budgetTokens: 64..32768')
  if(prior!==undefined&&(typeof prior!=='string'||!/^[a-f0-9]{64}$/.test(prior)))throw Error('Expected prior source SHA-256')
  const src=readText(ws,file,MAX_SOURCE);options.observeSource?.(src.text,src.bytes)
  if(prior!==undefined&&src.digest!==prior)throw Error('Symbol source changed; refresh plan')
  const ix=index(options.ts??loadParser(),file,src.text),selected=new Set(),missing=[],ambiguous=[]
  for(const name of names){const matches=ix.byName.get(name)||[];if(!matches.length)missing.push(name);else if(matches.length>1)ambiguous.push(name);for(const r of matches)selected.add(r)}
  const list=[...selected].sort((a,b)=>a.start-b.start),meta=r=>[r.names,r.kind,r.start,r.end]
  const refs=ix.references(selected),ranges=[]
  for(const r of list){const last=ranges.at(-1);if(last&&r.start<=last[1]+1)last[1]=Math.max(last[1],r.end);else ranges.push([r.start,r.end])}
  // Ambiguous names (including overloads) are never picked silently. The plan
  // lists all candidates, and caller may use exact range-batch after review.
  const head={version:1,file,sha256:src.digest,warning,parseErrors:ix.parseErrors,missing,ambiguous,selected:list.map(meta),candidates:refs.candidates.map(meta),unmatchedIdentifiers:refs.unknown,unmatchedMayBeTruncated:refs.unknownMayBeTruncated,other:ix.other,ranges}
  const count=options.count??(s=>require('./token-counter.cjs').tokenCount(s))
  const fit=s=>Buffer.byteLength(s)<=CAP&&(budgetTokens===undefined||count(s)<=budgetTokens)
  if(view==='symbol-context'&&!missing.length&&!ambiguous.length&&!ix.parseErrors){
    const contents=ranges.map(([a,b])=>[a,b,ix.rows.slice(a-1,b).join('')])
    const full=JSON.stringify({...head,mode:'exact',contents,selectionHash:hash(JSON.stringify(contents))})
    if(fit(full))return full
  }
  const plan=JSON.stringify({...head,mode:'plan',...(view==='symbol-context'?{reason:missing.length||ambiguous.length||ix.parseErrors?'review-missing-ambiguous-or-syntax':'selection-exceeds-budget'}:{})})
  if(fit(plan))return plan
  throw Error('Symbol plan exceeds budget; narrow selection or use exact ranges')
}
module.exports={index,render}
