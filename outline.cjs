'use strict'
// Language-neutral views over a text snapshot. Every line keeps its 1-based row so recall stays exact.
const strip=s=>s.replace(/^\s*\d+→/,'').replace(/\r?\n$/,'')
const control=/^(?:if|for|foreach|while|switch|return|else|elif|elseif|catch|do|new|throw|case|await|yield|until|repeat|then|and|or|not|print|assert|delete|typeof|sizeof)\b/
const patterns=[
  /^#{1,6}\s+\S/,
  /^(?:export\s+(?:default\s+)?)?(?:declare\s+)?(?:async\s+)?function\b\*?\s*[\w$.:]+/,
  /^(?:local\s+)?function\s+[\w.:]+/,
  /^(?:export\s+(?:default\s+)?)?(?:abstract\s+)?class\s+[\w$]+/,
  /^(?:export\s+)?(?:declare\s+)?(?:interface|enum|namespace|module)\s+[\w$.]+/,
  /^(?:export\s+)?type\s+[\w$]+\s*(?:<[^>]*>)?\s*=/,
  /^(?:export\s+)?type\s+function\s+\w+/,
  /^(?:export\s+)?(?:const|let|var|local)\s+[\w$]+\s*(?::[^=]+)?=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*(?::[^=]+)?=>|[\w$]+\s*=>)/,
  /^[\w$]+(?:[.:][\w$]+)+\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>)/,
  /^(?:async\s+)?def\s+\w+|^class\s+\w+/,
  /^func\s+(?:\([^)]*\)\s*)?\w+|^type\s+\w+\s+(?:struct|interface)\b/,
  /^(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?(?:(?:fn|struct|enum|trait|impl|mod)\b|macro_rules!)\s*[\w<]/,
  /^(?:@\w+\s+)*(?:(?:public|private|protected|internal|static|final|override|virtual|abstract|async|sealed|partial|open|suspend|inline)\s+)+(?:fun\s+|[\w<>[\],.?]+\s+)?\w+\s*[(<]/,
  /^(?:static\s+|async\s+|get\s+|set\s+|#)*\*?\s*[\w$]+\s*\([^)]*\)\s*(?::\s*[^{]+)?\{\s*$/,
  /^(?:static\s+|inline\s+|extern\s+|const\s+|unsigned\s+)*[A-Za-z_](?:::|[\w<>,*&])*(?:\s+[*&]?[A-Za-z_](?:::|[\w<>,*&])*)*\s+[*&]?~?[A-Za-z_](?:::|\w)*\s*\([^;]*\)\s*(?:const\s*)?\{?\s*$/,
  /^fun\s+\w+|^object\s+\w+|^data\s+class\s+\w+/,
  /^\[[^\]]+\]\s*$/
]
function symbolic(t) {
  if(!t||control.test(t))return false
  return patterns.some(p=>p.test(t))
}
const width=s=>{let n=0;for(const c of s){if(c===' ')n++;else if(c==='\t')n+=4;else break}return n}
// Remove strings and comments well enough to balance braces on ordinary code.
const bare=s=>s.replace(/\\./g,'').replace(/"[^"]*"|'[^']*'|`[^`]*`/g,'').replace(/\/\/.*$|#(?![\w{[]).*$|--(?=[\s[]|$).*$/,'')
function blockEnd(lines,i,heading) {
  const t=lines[i].trim()
  if(heading){
    const level=t.match(/^#+/)[0].length
    for(let j=i+1;j<lines.length;j++){const m=lines[j].match(/^(#{1,6})\s/);if(m&&m[1].length<=level)return j}
    return lines.length
  }
  let open=bare(lines[i]), start=i
  if(!open.includes('{')&&i+1<lines.length&&/^\s*\{/.test(lines[i+1])){start=i+1;open=bare(lines[i+1])}
  if(open.includes('{')){
    let depth=0
    for(let j=start;j<lines.length&&j<start+20000;j++){
      for(const c of j===start?open:bare(lines[j])){if(c==='{')depth++;else if(c==='}')depth--}
      if(depth<=0&&j>=start)return j+1
    }
    return null
  }
  if(/:\s*(?:#.*)?$/.test(t)){
    const indent=width(lines[i])
    let last=i
    for(let j=i+1;j<lines.length;j++){
      if(!lines[j].trim())continue
      if(width(lines[j])<=indent)break
      last=j
    }
    return last+1
  }
  // A statement that does not open a block ends where the next line returns to its indentation.
  const next=lines.slice(i+1).find(s=>s.trim())
  if(next===undefined||width(next)<=width(lines[i]))return i+1
  return null
}
// Instances indented under their nearest shown ancestor. `path/` is a parent that is not in the result.
function tree(d,{limit=200,offset=0}) {
  if(!Number.isInteger(limit)||limit<1||limit>400||!Number.isInteger(offset)||offset<0)throw Error('Invalid outline page')
  const known=new Set(['name','className','fullPath','parentName','childSummary','unexploredChildCount']),other=new Set(),stack=[],out=[]
  const text=s=>/[\r\n]|^\s|\s$|^$/.test(s)?JSON.stringify(s):s
  const under=full=>{while(stack.length&&!full.startsWith(stack.at(-1)+'.'))stack.pop();return ' '.repeat(Math.min(stack.length,12))}
  const rest=full=>stack.length?full.slice(stack.at(-1).length+1):full
  for(const row of d.rows.slice(offset,offset+limit)){
    const x=JSON.parse(row),name=String(x.name??x.fullPath.split('.').at(-1)),parent=x.fullPath.endsWith('.'+name)?x.fullPath.slice(0,-name.length-1):''
    for(const k of Object.keys(x))if(!known.has(k))other.add(k)
    let pad=under(x.fullPath)
    if(parent&&stack.at(-1)!==parent){out.push(pad+text(rest(parent))+'/');stack.push(parent);pad=under(x.fullPath)}
    out.push(pad+text(rest(x.fullPath))+' '+x.className+(x.childSummary?' +'+x.childSummary:x.unexploredChildCount?' +'+x.unexploredChildCount+' children':''))
    stack.push(x.fullPath)
  }
  const end=Math.min(d.rows.length,offset+limit)
  return [d.id+' tree '+d.rows.length+' instances'+(d.note?' '+d.note:'')+(end<d.rows.length?' next='+end:'')+(other.size?' other fields: '+[...other].slice(0,8).join(',')+' (view auto)':''),...out].join('\n')
}
async function outline(d,a={}) {
  if(d.type==='tree')return tree(d,a)
  if(d.type!=='lines')throw Error('Outline reads text snapshots. Use view auto, or select and group with fields, on records.')
  const {limit=80,offset=0}=a
  if(!Number.isInteger(limit)||limit<1||limit>400||!Number.isInteger(offset)||offset<0)throw Error('Invalid outline page')
  const {items,ends}=await symbols(d)
  return render(d,items,ends,limit,offset)
}
// `on(name,function(){` opens a block inside its arguments: a call, not a definition.
function call(s) {
  if(!/\{\s*$/.test(s)||/^\s*(?:[\w@]+\s+)*(?:function|class|def|func|fn|fun|const|let|var|type|interface)\b|^[^(]*=/.test(s))return false
  let depth=0
  for(const c of s){if(c==='(')depth++;else if(c===')')depth--}
  return depth>0
}
async function symbols(d) {
  const godot=require('./godot.cjs')
  if(godot.isGodot(d)){
    let found
    try{found=godot.outlineItems(d)}catch{} // malformed text keeps the generic outline
    if(found)return {items:found,ends:' ends=scan'}
  }
  const lines=d.rows.map(strip)
  let exact=null,partial=false,values,safe=null
  if(/\.luau?\b|script_read/i.test(d.label)){
    try{
      const {edges,warnings,values:found,ends,types,safe:text}=await require('./relations.cjs').relations(d)
      values=found
      safe=text
      partial=!!warnings.length
      // One unreadable row does not discard the functions that the parser closed. Their ends stay marked ~.
      exact=new Map([...types,...(partial?ends:edges.filter(e=>e[2]==='defines').map(e=>[e[0],e[4]]))])
    }catch{}
  }
  const {family,mask,statementEnd,indentEnd}=require('./syntax.cjs')
  const lang=family(d.label),masked=lang?mask(lines.join('\n'),lang):null
  const items=[]
  lines.forEach((s,i)=>{
    const t=s.trim()
    // A name inside a string, template or comment is not a definition.
    if(!symbolic(safe?safe[i].trim():t)||(masked&&(!symbolic(masked[i].trim())||call(masked[i]))))return
    const heading=!masked&&/^#{1,6}\s/.test(t)
    let end=exact?.get(i+1)??(!masked?blockEnd(lines,i,heading):lang==='py'?indentEnd(masked,lines,i):statementEnd(masked,i))
    items.push({row:i+1,indent:heading?t.match(/^#+/)[0].length-1:width(s),text:t,end,exact:exact?.has(i+1)??false,...((partial||exact&&!exact.has(i+1))&&{guess:true})})
  })
  // Fallback end: up to the next symbol at the same or lower indentation.
  items.forEach((it,k)=>{
    if(it.end)return
    const next=items.slice(k+1).find(o=>o.indent<=it.indent)
    let end=next?next.row-1:lines.length
    while(end>it.row&&!lines[end-1].trim())end--
    it.end=end
    it.guess=true
  })
  const stack=[]
  for(const it of items){
    while(stack.length&&stack.at(-1).end<it.row)stack.pop()
    it.depth=stack.length
    stack.push(it)
  }
  return {items,masked,safe:safe??masked,lines,lang,values,partial,ends:exact&&!partial?' ends=syntax':' ends=heuristic(~)'}
}
function render(d,items,ends,limit,offset){
  const page=items.slice(offset,offset+limit)
  const {line,span}=require('./label.cjs')
  const head=d.id+' outline '+items.length+' symbols/'+d.rows.length+' rows'+ends+
    (offset+page.length<items.length?' next='+(offset+page.length):'')+' · recall id start end'
  return [head,...page.map(it=>' '.repeat(Math.min(it.depth,6))+span(it)+' '+line(it))].join('\n')
}
const flag=/\b(?:error|errors|err!|fail(?:ed|ure|s)?|exception|traceback|panic|fatal|assert(?:ion)?|warn(?:ing)?|denied|refused|cannot|unable|undefined|not found|timeout|timed out|segfault|exit code [1-9])\b|[✖✗×❌]|^\s*at\s+\S+\s*\(/i
// `0 errors` and `no warnings` report success. The rest of the line can still flag it.
const clean=s=>s.replace(/\b(?:0|no|zero|sem|nenhum(?:a)?)\s+(?:errors?|warnings?|failures?|failed|failing|erros?|avisos?|falhas?)\b|\b(?:errors?|warnings?|failures?|failed|erros?|avisos?|falhas?)\s*[:=]\s*0(?![\d.])/gi,'')
const template=s=>s.replace(/\x1b\[[0-9;]*[A-Za-z]/g,'').replace(/\b[0-9a-f]{7,}\b/gi,'#').replace(/\d+(?:[.,:]\d+)*/g,'#').replace(/\s+/g,' ').trim()
// Collapse repeated and near-identical lines (logs, test output, traces). Flagged lines are never dropped.
function digest(d,a={}) {
  if(d.type!=='lines')throw Error('Digest reads text snapshots')
  const {limit=60,offset=0}=a
  if(!Number.isInteger(limit)||limit<1||limit>400||!Number.isInteger(offset)||offset<0)throw Error('Invalid digest page')
  const groups=[]
  let blank=0,unlabelled=0
  const unmarked=[]
  d.rows.forEach((row,i)=>{
    const s=row.replace(/\r?\n$/,'')
    if(!s.trim()){blank++;return}
    const plain=s.replace(/\x1b\[[0-9;]*m/g,'')
    const alert=clean(plain)
    if(flag.test(alert)||/^\s*at\s+\S+|\b(?:erros?|avisos?|falhas?|exceção|critical|warns?|stack trace|trace|fatal|crash|severe|\w*(?:Error|Exception))\b/i.test(alert)){
      groups.push({start:i+1,end:i+1,count:1,text:s,flag:true})
      return
    }
    const unknown=!/^(?:\[[^\]]{1,40}\d\]|\d[\d:T.Z+-]*(?: \d[\d:.]*)?)?\s*\[?(?:info|debug|notice|verbose|success|pass|ok)\b/i.test(plain.trimStart())
    if(unknown)unlabelled++
    const key=template(s), last=groups.at(-1)
    if(last&&last.key===key&&last.end===i){last.end=i+1;last.count++;return}
    groups.push({key,start:i+1,end:i+1,count:1,text:s.trim(),flag:flag.test(clean(s))})
    if(unknown)unmarked.push(groups.at(-1))
  })
  const flagged=groups.filter(g=>g.flag)
  let chosen=groups
  let omitted=0
  if(groups.length>offset+limit){
    // Keep every flagged group, then the opening and closing groups for context.
    // With diagnostics present, a few ordinary rows are enough to show where the log starts and ends.
    const keep=new Set(flagged),cap=flagged.length?Math.min(limit,flagged.length+6):limit
    if(cap-keep.size>=3&&unmarked.length)keep.add(unmarked[Math.floor(unmarked.length/2)])
    for(let k=0;keep.size<cap&&k<groups.length;k++){keep.add(groups[k]);if(keep.size<cap)keep.add(groups[groups.length-1-k])}
    chosen=groups.filter(g=>keep.has(g))
    omitted=groups.length-chosen.length
  }
  const page=offset?groups.filter((g,i)=>g.flag||(i>=offset&&i<offset+limit)):chosen
  omitted=groups.length-page.length
  const clip=(s,n)=>s.length>n?s.slice(0,n).replace(/[\uD800-\uDBFF]$/,'')+'…':s
  const head=d.id+' digest '+d.rows.length+' rows→'+groups.length+' groups'+(blank?' blank='+blank:'')+
    ' flagged='+flagged.length+(flagged.length?' at '+flagged.slice(0,12).map(g=>g.start).join(','):'')+
    (omitted?' omitted='+omitted+' (offset pages in order)':'')+' · recall id start end for exact text'
  const visible=new Map()
  const out=[head+(omitted&&unlabelled?' unlabelled='+unlabelled:''),...page.map(g=>{
    const span=g.start===g.end?''+g.start:g.start+'-'+g.end
    if(g.flag)return span+' ! '+g.text
    if(visible.has(g.key))return span+(g.count>1?' ×'+g.count:'')+' ↺'+visible.get(g.key)
    visible.set(g.key,g.start)
    return span+(g.count>1?' ×'+g.count:'')+' '+clip(g.text,140)
  })].join('\n')
  // Without repetition a digest only adds row numbers. Send the original instead.
  if(!offset&&!omitted&&Buffer.byteLength(out)>=d.bytes)
    return d.id+' digest: no repetition, original '+d.rows.length+' rows'+(flagged.length?' flagged at '+flagged.slice(0,12).map(g=>g.start).join(','):'')+'\n'+d.raw
  return out
}
module.exports={outline,digest,symbolic,symbols,render}
