'use strict'
// Shortens the other long answers of Roblox Studio: the console, lists of objects, tables of numbers. Rows that repeat, equal
// or counting up by the same step, become one line that says so. A row that starts like the one above says so, and long
// decimals are cut. A number that says something new always stays. The full text is kept, by rows.
const LEAST=4000,HIDE=4
const INT=/(?<![\w.])-?\d+(?![\w.])|(?<=[A-Za-z_])\d+(?![\w.])/g
const part=s=>{s=s.replace(/^\s*\[?\d\d?:\d\d:\d\d(?:\.\d+)?\]?\s*/,'');return {k:s.replace(INT,'#'),n:(s.match(INT)??[]).map(Number)}}
function squeeze(text){
  if(typeof text!=='string'||text.length<LEAST)return null
  let raw=text;if(/^\s*[[{]/.test(raw))try{raw=JSON.stringify(JSON.parse(raw)).replace(/([}\]]),(?=[{[])/g,'$1,\n')}catch{}
  const rows=raw.split('\n'),key=rows.map(part),out=[];let hidden=0,shared=0,cut=0,was=''
  const show=r=>{
    let s=r.replace(/-?\d+\.\d{4,}(?:e-?\d+)?/g,n=>{cut++;return String(Math.round(Number(n)*100)/100)})
    // The start that it shares with the row above, up to a dot, a slash, a comma or a space.
    let k=0;while(k<s.length&&k<was.length&&s[k]===was[k])k++
    while(k&&!/[./,\s:|]/.test(s[k-1]))k--
    const full=s;if(k>=12&&s.length>k){s='″'+s.slice(k);shared++}
    was=full;out.push(s)
  }
  for(let i=0;i<rows.length;){
    // The same one to four rows again and again.
    let best=0,turn=0;for(let p=1;p<=4;p++){let n=p;const step=[];while(i+n<rows.length){const a=key[i+n],b=key[i+n-p],q=n%p;if(a.k!==b.k)break;const d=a.n.map((x,j)=>x-b.n[j]);if(step[q]){if(d.some((x,j)=>x!==step[q][j]))break}else step[q]=d;n++}n-=n%p;if(n>=p*2+HIDE&&n>best){best=n;turn=p}}
    if(best&&rows[i].trim()){for(let k=0;k<turn;k++)show(rows[i+k]);out.push('⋯'+(i+turn+1)+'-'+(i+best)+' the same '+(turn>1?turn+' rows ':'row ')+(best/turn-1)+' more times'+(rows[i]===rows[i+best-turn]?'':', counting on; the last:'));hidden+=best-turn;if(rows[i]!==rows[i+best-turn])for(let k=0;k<turn;k++)show(rows[i+best-turn+k]);was='';i+=best}
    else show(rows[i++])
  }
  const said=out.join('\n');return said.length<text.length*.75?{text:said,rows,hidden,shared,cut}:null
}
const about=(id,f)=>'RTKX short '+id+': '+[f.hidden&&f.hidden+' repeated rows are counted as ⋯from-to',f.shared&&'″ is the same start as the row above',f.cut&&'long decimals are cut to 2'].filter(Boolean).join(', ')+'. Exact rows: rtkx '+JSON.stringify({op:'recall',id,query:'1:40'})+'. The same call again returns it whole.\n'
module.exports={squeeze,about,LEAST}
