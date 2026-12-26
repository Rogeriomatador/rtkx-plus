'use strict'
// A text filter inside one definition: matching rows, the blocks around them and the names they use.
// It is not a semantic slice. Every kept row is exact and the header always says what is missing.
const {width}=require('./syntax.cjs')
const closer=/^\s*(?:end\b|[)}\]])/,middle=/^\s*(?:\}?\s*(?:else|catch|finally)\b|elseif\b|elif\b|except\b|case\b|default\s*:|until\b)/
const opener=/^\s*(?:if|switch|try|repeat|for|while|match|do)\b/
const leaves=/\b(?:return|throw|rethrow|raise|break|continue|goto|assert|co_return|panic!?)\b|\b(?:error|[Ee]xit|abort|die|fatalError)\s*\(/
const declared=/^\s*(?:export\s+)?(?:local|const|let|var)\s+(?!function\b)([\w$]+(?:\s*(?::[^,=]+)?,\s*[\w$]+)*|\{[^}]*\}|\[[^\]]*\])/
const eol=s=>s.replace(/\r?\n$/,'')
const balance=s=>{let n=0;for(const c of s){if(c==='('||c==='[')n++;else if(c===')'||c===']')n--}return n}
// rows: exact source rows of the definition. safe: the same rows without strings and comments, when known.
// blocks: [start,end] rows, relative to the definition, of syntax blocks from a parser, when known.
// max: rows with the text that are shown. The others are returned in `more`.
function focus(rows,term,{first=1,safe,blocks=[],luau=false,max=20}={}){
  const text=rows.map(eol),plain=safe??text.map(s=>s.replace(/^\s*(?:--(?!\[|\])|\/\/|#(?!\[)).*$/,''))
  const found=text.flatMap((s,i)=>s.includes(term)?[i]:[]),hits=found.slice(0,max)
  if(!hits.length){
    const other=text.filter(s=>s.toLowerCase().includes(term.toLowerCase())).length
    return {hits:0,other,total:rows.length}
  }
  const keep=new Set(hits)
  let depth=0
  for(let i=0;i<Math.min(text.length,40);i++){keep.add(i);depth+=balance(plain[i]);if(depth<=0)break}
  const readable=i=>plain[i].trim()&&plain[i][0]!=='\u0001'
  const header=(i,hit)=>{
    keep.add(i)
    // `{` alone belongs to the row above. A wrapped condition continues below.
    if(plain[i].trim()==='{')for(let j=i-1;j>=0;j--)if(readable(j)){keep.add(j);break}
    // A Luau condition ends at then or do.
    if(luau&&/^\s*(?:if|elseif|while)\b/.test(plain[i])&&!/\b(?:then|do)\b/.test(plain[i]))for(let j=i+1;j<Math.min(hit,i+8);j++){keep.add(j);if(/\b(?:then|do)\b/.test(plain[j]))break}
    if(!/\bfunction\b|(?:=>|\{)\s*$/.test(plain[i]))for(let j=i+1,n=balance(plain[i]);n>0&&j<Math.min(hit,i+7);j++){keep.add(j);n+=balance(plain[j])}
  }
  for(const hit of hits){
    let at=hit
    while(at>0&&!readable(at))at--
    let level=width(plain[at]),chain=middle.test(plain[at]),call=false
    // The hit is a comment or string: the last readable row above can be what encloses it.
    if(at<hit&&(level<width(text[hit])||plain[hit][0]==='\u0001')&&(!closer.test(plain[at])||chain))header(at,hit)
    const base=width(plain[0])
    for(let j=at-1;j>=0;j--){
      if(level<=base&&!chain&&!call)break
      if(!readable(j))continue
      const s=plain[j],w=width(s),closes=closer.test(s)&&!middle.test(s)
      // `}, async () => {` closes one block and opens the one around the hit. Its call starts above.
      if(closes){if(w<level&&/(?:=>|\{|\bfunction\b.*\))\s*$/.test(s)){header(j,hit);level=w;call=true}continue}
      if(call&&w===level){header(j,hit);call=false;continue}
      if(w<level){call=false;header(j,hit);level=w;chain=middle.test(s)}
      // else, catch and case also show the row that opened their block.
      else if(w===level&&chain&&(middle.test(s)||opener.test(s))){header(j,hit);chain=middle.test(s)}
    }
    for(const [a,b] of blocks)if(a>=0&&a<hit&&b>=hit)header(a,hit)
  }
  const at=new Map()
  text.forEach((s,i)=>{for(const n of plain[i].match(declared)?.[1].match(/[\w$]+/g)??[]){if(!at.has(n))at.set(n,[]);at.get(n).push(i)}})
  for(const hit of hits)for(const n of new Set(text[hit].match(/[A-Za-z_$][\w$]*/g)??[])){
    const row=at.get(n)?.filter(i=>i<hit).at(-1)
    if(row!==undefined)keep.add(row)
  }
  const kept=[...keep].sort((a,b)=>a-b),end=hits.at(-1)
  const exits=plain.flatMap((s,i)=>i<end&&!keep.has(i)&&leaves.test(s)?[first+i]:[])
  return {hits:found.length,more:found.slice(max).map(i=>first+i),total:rows.length,kept:kept.map(i=>first+i),exits,text:kept.map(i=>(first+i)+' '+text[i]).join('\n')}
}
module.exports={focus}
