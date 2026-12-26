'use strict'
// Moves the numbers of a recipe until the drawing meets the picture. It is this computer that tries, hundreds of times,
// so the model neither reads nor writes anything for it. Only shapes and places move: counts, seeds and logic stay.
const SKIP=/(?:\b(?:sides|steps|detail|seed|n|floors|rows|seats|gap|tone|a|vary|twist|smooth|every|depth|bevel|tile|sun|sky|fog|power|clock|step|lights|crowd|chimney|door|posts|rail)\s*:\s*|\b(?:repeat|ring|scatter|seed|rand|pick|trace|knob|noise|look)\s*\([^()]*|[*/%<>=?&|]\s*|\brad\s*\*?\s*)$/
function numbers(code){
  const out=[],re=/\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`|(?<![\w$.#])(?:\d+\.\d+|\.\d+|\d+)(?![\w$.])/g;let m
  const line=[0];for(let i=0;i<code.length;i++)if(code[i]==='\n')line.push(i+1)
  while((m=re.exec(code)))if(/^[\d.]/.test(m[0])){
    const before=code.slice(Math.max(0,m.index-90),m.index).split('\n').at(-1),after=code.slice(m.index+m[0].length,m.index+m[0].length+3)
    if(SKIP.test(before)||/^\s*[*/%<>=?&|]/.test(after)||/^\s*(?:for|while|if|const \w+\s*=\s*\(?\w*\)?\s*=>|return)\b/.test(before)&&!/[[(,]\s*-?$/.test(before)||/\.\w*\[$/.test(before)||/\w\[$/.test(before))continue
    // Only numbers that are a place or a size: in a list, after an option, or an argument.
    if(!/[[,(:]\s*-?$/.test(before))continue
    out.push({at:m.index,len:m[0].length,value:Number(m[0]),whole:!m[0].includes('.')})
  }
  return out
}
// Points that follow each other in one outline: [[x,y],[x,y],...]. Gives threes of numbers, the same coordinate in a row.
function rows(code,list){
  const at=new Map(list.map((q,i)=>[q.at,i])),open=[],out=[];let k=0
  const skip=/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|\/\/[^\n]*/y
  while(k<code.length){
    skip.lastIndex=k;const m=skip.exec(code);if(m){k+=m[0].length;continue}
    const c=code[k]
    if(at.has(k)){const i=at.get(k),l=open.at(-1);if(l)l.own[l.n]=i;k+=list[i].len;continue}
    if(c==='['||c==='('||c==='{')open.push({c,n:0,own:[],kids:[]})
    else if(c===','&&open.length)open.at(-1).n++
    else if((c===']'||c===')'||c==='}')&&open.length){const l=open.pop(),up=open.at(-1);if(l.c==='['){if(up?.c==='[')up.kids.push(l.own);for(let j=1;j<l.kids.length-1;j++)for(let a=0;a<4;a++){const t=[l.kids[j-1][a],l.kids[j][a],l.kids[j+1][a]];if(t.every(x=>x!==undefined))out.push(t)}}}
    k++
  }
  return out
}
const BEND=1
const show=x=>{const s=String(Math.round(x*1e3)/1e3);return s.replace(/^0\./,'.')}
const splice=(code,list,values)=>{let o='',p=0;list.forEach((q,i)=>{o+=code.slice(p,q.at)+(values[i]===q.value?code.slice(q.at,q.at+q.len):show(values[i]));p=q.at+q.len});return o+code.slice(p)}
// loss(code) gives a number, or throws for a recipe that no longer builds.
function fit(code,loss,{seconds=30,scale=1,log}={}){
  const list=numbers(code),v=list.map(q=>q.value),start=Date.now(),left=()=>Date.now()-start<seconds*1e3
  // A number at zero is a middle line or the point of a blade. It stays.
  // Each number has room of its own, and leaving its place costs a little: the design stays the one of the recipe.
  const from=[...v],room=from.map(x=>Math.abs(x)<scale*.004?1e-9:Math.min(Math.max(Math.abs(x)*.3,scale*.008),scale*.04)),line=rows(code,list),off=(x,i)=>(x[i]-from[i])/room[i]
  // A line that was even stays even: one point does not leave alone for a flaw in the picture.
  const pull=x=>x.reduce((s,q,i)=>s+((q-from[i])/room[i])**2,0)*.03+line.reduce((s,[a,b,c])=>s+(off(x,a)-2*off(x,b)+off(x,c))**2,0)*BEND
  const at=x=>{for(let i=0;i<x.length;i++)if(Math.abs(x[i]-from[i])>room[i]*1.001)return Infinity;try{const l=loss(splice(code,list,x));return Number.isFinite(l)?l+pull(x):Infinity}catch{return Infinity}}
  let best=at(v);const first=best;let tries=1,moved=0
  if(best===Infinity)throw Error('The recipe does not build, so there is nothing to fit')
  // Numbers that change nothing in the picture are left alone after one look.
  const live=new Set([...list.keys()].filter(i=>room[i]>1e-6)),size=room.map(r=>r*.45)
  for(let round=0;round<9&&left()&&live.size;round++){
    let any=0
    for(const i of [...live]){
      if(!left())break
      const old=v[i],s=size[i];let ok=false,flat=true
      for(const d of [1,-1]){
        const x=[...v];x[i]=old+d*s;if(list[i].value>0&&x[i]<=0)continue
        const l=at(x);tries++;if(Math.abs(l-best)>1e-9)flat=false
        if(l<best-1e-4){best=l;v[i]=x[i];ok=true;any++;moved++
          // Keep going while it helps.
          for(let k=0;k<4&&left();k++){const y=[...v];y[i]+=d*s*(k+1);if(list[i].value>0&&y[i]<=0)break;const m=at(y);tries++;if(m<best-1e-4){best=m;v[i]=y[i]}else break}
          break}
      }
      if(flat&&round===0&&Math.abs(best-first)>=0)live.delete(i)
      size[i]=ok?s*1.1:s*.45
    }
    log?.(round,best);if(!any&&round>3)break
  }
  return {code:splice(code,list,v),first,best,tries,moved:list.filter((q,i)=>v[i]!==q.value).length,numbers:list.length,ms:Date.now()-start}
}
// New colors go into the mat(...) lines of the recipe.
function colors(code,list,{least=6}={}){
  let n=0;for(const c of list){if(c.off<least)continue;const name=c.m[0]==='#'?null:c.m
    if(name){const re=new RegExp('(\\bmat\\(\\s*[\'"]'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'[\'"]\\s*,\\s*[\'"])#[0-9a-fA-F]{6}');if(re.test(code)){code=code.replace(re,(_,a)=>a+c.fix);n++}}
    else{const was=c.m.slice(0,7);if(code.includes(was)){code=code.replaceAll(c.m,c.fix+c.m.slice(7));n++}}
  }
  return {code,n}
}
module.exports={rows,fit,numbers,colors,splice}
