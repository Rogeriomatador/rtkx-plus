'use strict'
// Folds Luau source that arrives whole: every signature stays, long bodies become `⋯from-to`.
// Rows shown are exact. The full text is kept by the caller, so a body opens by name or rows.
const SMALL=8,NEST=60
const strip=s=>s.replace(/^\s*\d+→/,'')
// `=====Name`, `==Hud` or `### x` between scripts printed by one command. Not code, so each side parses alone.
const divider=/^\s*(?:={2,}|#{2,}|\*{3,}|~{3,})[^=]*$|^={2,}.*={2,}$/
function pieces(rows){
  const out=[];let from=0
  for(let i=0;i<=rows.length;i++){
    if(i===rows.length||divider.test(rows[i])){if(i>from)out.push([from,i]);from=i+1}
    // `return Module` closes a script. Code after it belongs to the next one.
    else if(/^return\s+[\w.]+\s*$/.test(rows[i])){out.push([from,i+1]);from=i+1}
  }
  return out
}
// Functions with their own `end`, as a tree. Rows are 1-based in the whole text.
async function functions(rows){
  const {relations}=require('./relations.cjs'),all=[]
  for(const [a,b] of pieces(rows)){
    const r=await relations({type:'lines',rows:rows.slice(a,b).map(s=>s+'\n')})
    for(const e of r.edges)if(e[2]==='defines'&&r.ends.has(e[0]))all.push({from:e[0]+a,to:r.ends.get(e[0])+a,name:e[3],inner:[]})
  }
  all.sort((x,y)=>x.from-y.from||y.to-x.to)
  const top=[],open=[]
  for(const f of all){
    while(open.length&&f.from>open.at(-1).to)open.pop()
    const up=open.at(-1)
    if(up&&f.from===up.from)continue
    ;(up?up.inner:top).push(f);open.push(f)
  }
  return top
}
// Tables of numbers (poses, keys of an animation, a list of places): the name and the first row of each one stay. Settings
// with words in them are code to read, so they stay whole.
const quiet=s=>s.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g,'""').replace(/--.*$/,'')
function tables(rows){
  const bare=rows.map(quiet),closed=[]
  const depth=s=>{let n=0;for(const c of s)if(c==='{')n++;else if(c==='}')n--;return n}
  for(let i=0;i<rows.length;i++){
    if(!/[=({,]\s*\{\s*$|^\s*\{\s*$/.test(bare[i]))continue
    let j=i,d=0
    do d+=depth(bare[j++]);while(j<rows.length&&d>0&&j-i<2000)
    // j is now the row after the closing brace, 0-based.
    if(d>0)continue
    const body=bare.slice(i+1,j-1),size=body.length,all=body.join('')
    if(size<4||all.length<300||all.replace(/[\d\s{}.,=\-]/g,'').length>all.length*.3)continue
    if(size>40&&body.some(s=>/=\s*\{\s*$/.test(s)))continue
    closed.push([i+3,j-1]);i=j-1
  }
  return closed
}
// Rows with the closed ones left out: `⋯from-to` ends the row above.
function print(rows,hide,first=1){
  const out=[];let i=first
  for(const [a,b] of hide){
    for(;i<a;i++)out.push(rows[i-first])
    if(out.length&&!/⋯\d+-\d+$/.test(out.at(-1)))out.push(out.pop()+' ⋯'+a+'-'+b)
    else out.push('⋯'+a+'-'+b)
    i=b+1
  }
  for(;i<first+rows.length;i++)out.push(rows[i-first])
  return out.join('\n')
}
async function fold(text){
  const raw=String(text).split('\n'),rows=raw.map(strip),top=await functions(rows),hide=[]
  let count=0,folded=0
  const cut=(from,to)=>{if(to>=from)hide.push([from,to])}
  const walk=f=>{
    count++
    const size=f.to-f.from+1
    if(size<=SMALL)return
    folded++
    // A signature can take several rows.
    let head=f.from,depth=0
    for(;head<f.to&&head<f.from+12;head++){
      for(const c of rows[head-1].replace(/--.*$/,''))if(c==='(')depth++;else if(c===')')depth--
      if(depth<=0)break
    }
    const inside=size>NEST?f.inner.filter(g=>g.to-g.from+1>SMALL):[]
    let at=head+1
    for(const g of inside){cut(at,g.from-1);at=g.to+1;walk(g)}
    cut(at,f.to)
  }
  top.forEach(walk)
  let numbers=0
  for(const t of tables(rows))if(!hide.some(h=>h[0]<=t[1]&&t[0]<=h[1])){hide.push(t);numbers++}
  hide.sort((a,b)=>a[0]-b[0])
  return {text:print(rows,hide),rows,hide,functions:count,folded,numbers}
}
// Bodies by name (`Hud.update`, `update`) or rows (`73:98`), exact.
async function open(rows,query,shown=[]){
  const asked=(Array.isArray(query)?query:String(query).split(',')).map(s=>String(s).trim()).filter(Boolean)
  if(!asked.length||asked.length>24)throw Error('Use 1..24 names or rows such as 73:98')
  const flat=[],add=f=>{flat.push(f);f.inner.forEach(add)};if(asked.some(q=>!/^\d+(?:[:-]\d+)?$/.test(q)))(await functions(rows)).forEach(add)
  const bare=s=>s.replace(/:/g,'.'),spans=[],missing=[]
  for(const q of asked){
    const m=/^(\d+)(?:[:-](\d+))?$/.exec(q)
    if(m){const a=+m[1],b=+(m[2]??m[1]);if(a<1||b<a||a>rows.length)missing.push(q);else spans.push([a,Math.min(b,rows.length)]);continue}
    const same=flat.filter(f=>bare(f.name)===bare(q)),tail=same.length?same:flat.filter(f=>bare(f.name).endsWith('.'+bare(q)))
    if(tail.length)tail.forEach(f=>spans.push([f.from,f.to]));else missing.push(q)
  }
  spans.sort((a,b)=>a[0]-b[0]||b[1]-a[1])
  const merged=[]
  for(const s of spans)if(merged.length&&s[0]<=merged.at(-1)[1]+1)merged.at(-1)[1]=Math.max(merged.at(-1)[1],s[1]);else merged.push([...s])
  // Long runs that the short view already has are named, not sent again.
  const out=[];let left=null,size=0
  for(const [a,b] of merged){
    const have=shown.map(([x,y])=>[Math.max(a,x),Math.min(b,y)]).filter(([x,y])=>y-x>=9)
    let text='@'+a+'-'+b,at=a
    for(const [x,y] of [...have,[b+1,b+1]]){
      let end=x-1
      if(at<=end&&!left){
        let n=size+text.length;for(let i=at;i<=end;i++)if((n+=rows[i-1].length+1)>MOST&&i>at){left=[i,b];end=i-1;break}
        text+='\n'+rows.slice(at-1,end).join('\n')
      }
      if(left||x>b)break
      text+='\n⋯'+x+'-'+y+' exact in the short view above';at=y+1
    }
    out.push(text);size+=text.length+1
    if(left)break
  }
  const end=left?merged.filter(m=>m[1]>=left[0]).map(([a,b])=>Math.max(a,left[0])+':'+b).join(','):''
  return {text:out.join('\n')+(end?'\nNOT SENT, one reply holds '+MOST+' characters. Next: '+end:''),missing,spans:merged,rows:merged.reduce((n,[a,b])=>n+b-a+1,0)}
}
// A larger reply is kept by Claude Code in a file and read again from there, with row numbers: more tokens for the same text.
const MOST=47000
// A whole Luau read worth folding, or null when the original is already the better answer.
const LEAST=6000
async function shorten(text){
  if(typeof text!=='string'||text.length<LEAST||!/\bfunction\b[\s\S]*\bend\b/.test(text))return null
  // Rows such as `70: code` were picked one by one. They are the answer, not a dump.
  if((text.match(/^\d+: /gm)??[]).length>20)return null
  const first=/^\s*(\d+)→/.exec(text)
  if(first&&first[1]!=='1')return null
  const f=await fold(text)
  return f.folded+f.numbers>=3&&f.text.length<text.length*0.65?f:null
}
const about=(id,f)=>'RTKX fold '+id+': '+f.folded+' of '+f.functions+' functions'+(f.numbers?' and '+f.numbers+' tables of numbers':'')+' are closed as ⋯from-to. Rows shown are exact. Open every body you need in one call, before editing it: rtkx '+
  JSON.stringify({op:'recall',id,query:'NAME,NAME,73:98'})+'. Repeating the same read returns it whole.\n'
module.exports={fold,open,tables,print,MOST,functions,shorten,about,strip,LEAST}
