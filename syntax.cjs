'use strict'
// Blank strings, comments and regular expressions so brackets and names can be read safely.
// Rows never move: masked line N always describes source line N. No parser, no evaluation.
const family=label=>{
  const ext=/\.([a-z0-9]+)$/i.exec(String(label).split(/[\\/ ]/).at(-1))?.[1]?.toLowerCase()
  if(['js','cjs','mjs','jsx','ts','cts','mts','tsx'].includes(ext))return 'js'
  if(['java','kt','kts','cs','go','rs','c','h','cc','cpp','cxx','hpp','swift','php','dart','scala'].includes(ext))return ext==='kts'?'kt':ext
  if(['py','pyi'].includes(ext))return 'py'
  return null
}
const beforeRegex=/(?:^|[(,=:[!&|?{};+\-*%~^<>]|\b(?:return|typeof|case|in|of|do|else|void|delete|throw|new|await|yield))\s*$/
function mask(text,lang){
  const out=[]
  // Template literals nest: `a ${ {b:`c`} } d`. Each entry is the brace depth where the code part ends.
  const templates=[]
  let line='',i=0,depth=0
  const n=text.length,py=lang==='py',js=lang==='js'
  const newline=()=>{out.push(line);line=''}
  // A row that starts inside a string carries this mark, so it is neither blank nor a new statement.
  const inside='\u0001'
  const skip=(end,keep='')=>{ // Drop text up to end but keep its line breaks.
    line+=keep
    for(;i<end&&i<n;i++)if(text[i]==='\n'){newline();if(keep==='""')line=inside}
  }
  const until=(needle,from)=>{const at=text.indexOf(needle,from);return at<0?n:at+needle.length}
  const quoted=(q,from,multiline)=>{
    let j=from
    for(;j<n;j++){
      if(text[j]==='\\'){j++;continue}
      if(text[j]===q)return j+1
      if(text[j]==='\n'&&!multiline)return j
    }
    return n
  }
  function template(){
    for(;i<n;i++){
      if(text[i]==='\\'){if(text[i+1]==='\n'){newline();line=inside}i++;continue}
      if(text[i]==='`'){i++;return}
      if(text[i]==='$'&&text[i+1]==='{'){i+=2;templates.push(depth);return}
      if(text[i]==='\n'){newline();line=inside}
    }
  }
  while(i<n){
    const c=text[i],d=text[i+1]
    if(c==='\n'){newline();i++;continue}
    if(py||lang==='php'){if(c==='#'&&d!=='['){const e=text.indexOf('\n',i);skip(e<0?n:e);continue}}
    if(!py&&c==='/'&&d==='/'){const e=text.indexOf('\n',i);skip(e<0?n:e);continue}
    if(!py&&c==='/'&&d==='*'){
      if(['rs','kt','swift','scala','dart'].includes(lang)){ // nested block comments
        let level=0,j=i
        do{
          if(text.startsWith('/*',j)){level++;j+=2}
          else if(text.startsWith('*/',j)){level--;j+=2}
          else j++
        }while(level&&j<n)
        skip(j,' ')
      }else skip(until('*/',i+2),' ')
      continue
    }
    if(c==='"'||c==="'"){
      const triple=c.repeat(3)
      if(!js&&text.startsWith(triple,i)&&(c==='"'||py||lang==='dart')){skip(until(triple,i+3),'""');continue}
      if(lang==='rs'&&c==='"'){
        const raw=/(?:^|[^\w])b?r(#*)$/.exec(line)
        if(raw){skip(until('"'+raw[1],i+1),'""');continue}
      }
      if(lang==='cs'&&c==='"'&&/(?:@\$?|\$@)$/.test(line)){
        let j=i+1
        for(;j<n;j++)if(text[j]==='"'){if(text[j+1]==='"')j++;else break}
        skip(j+1,'""');continue
      }
      if(c==="'"&&!py&&!js){
        // Rust lifetimes and C++ digit separators are not strings.
        if(lang==='rs'&&!/^'(?:\\[^\n]{1,10}?|[^\\'\n]{1,2})'/.test(text.slice(i,i+14))||/[0-9a-fA-F]$/.test(line)&&['c','cc','cpp','cxx','h','hpp'].includes(lang)){line+=' ';i++;continue}
      }
      skip(quoted(c,i+1,lang==='rs'||lang==='php'),'""')
      continue
    }
    if(c==='`'&&js){line+='""';i++;template();continue}
    if(c==='`'&&lang==='go'){skip(until('`',i+1),'""');continue}
    if(js&&c==='/'&&beforeRegex.test(line)){
      let j=i+1,set=false
      for(;j<n&&text[j]!=='\n';j++){
        if(text[j]==='\\')j++
        else if(text[j]==='[')set=true
        else if(text[j]===']')set=false
        else if(text[j]==='/'&&!set)break
      }
      if(text[j]==='/'){skip(j+1,'""');continue}
    }
    if(c==='{')depth++
    if(c==='}'){
      if(templates.length&&depth===templates.at(-1)){templates.pop();i++;template();continue}
      depth--
    }
    if(c!=='\r')line+=c
    i++
  }
  out.push(line)
  return out
}
const width=s=>{let n=0;for(const c of s){if(c===' ')n++;else if(c==='\t')n+=4;else break}return n}
const continues=/^\u0001|^\s*(?:[.?:&|+*/=<>)\]},{]|-[^-]|(?:where|extends|implements|throws|override|with|and|or)\b)/
const open=/(?:[=,(\[+*/&|?:<]|-|=>|->)\s*$/
// Last row (1-based) of the statement that starts at index i, or null when the text never closes it.
function statementEnd(lines,i){
  let depth=0,body=false,assigned=false
  for(let j=i;j<lines.length;j++){
    const s=lines[j]
    for(let k=0;k<s.length;k++){
      const c=s[k]
      if('([{'.includes(c)){if(c==='{'&&depth===0)body=true;depth++}
      else if(')]}'.includes(c)){
        if(--depth<0)return j+1
        if(c==='}'&&depth===0&&body){
          const rest=s.slice(k+1).trim()
          // A return type or a type alias can close a brace before the definition ends.
          if(/^(?:\{|=>|[|&[>])/.test(rest)||(assigned&&/^[.,?+(:]|^(?:as|satisfies)\b/.test(rest)))continue
          if(!rest&&(assigned||/^\s*(?:[|&]|=>)/.test(lines[j+1]??'')))continue
          return j+1
        }
      }else if(depth===0){
        if(c===';')return j+1
        if(c==='='&&s[k+1]!=='='&&s[k+1]!=='>'&&!/[=!<>]/.test(s[k-1]??''))assigned=true
      }
    }
    if(depth||!s.trim())continue
    let next=j+1
    while(next<lines.length&&!lines[next].trim())next++
    if(next>=lines.length)return j+1
    const t=lines[next].trim()
    if(t.startsWith('{')&&!assigned||open.test(s)||continues.test(t)&&!/^[})\]]/.test(t)&&!t.startsWith('{'))continue
    return j+1
  }
  return null
}
// Python: a block ends before the next logical line at the same or lower indentation.
function indentEnd(lines,source,i){
  const base=width(source[i])
  let depth=0,last=i+1
  for(let j=i;j<lines.length;j++){
    const fresh=depth===0&&!!lines[j].trim()&&lines[j][0]!=='\u0001'
    if(j>i&&fresh&&width(lines[j])<=base)return last
    for(const c of lines[j]){if('([{'.includes(c))depth++;else if(')]}'.includes(c))depth=Math.max(0,depth-1)}
    if(source[j].trim()&&(depth||lines[j].trim()))last=j+1
  }
  return last
}
module.exports={family,mask,statementEnd,indentEnd,width}
