'use strict'
// Optional search encodings. Fix the directory and eligible strings once per
// scan so the start of an encoded prefix stays stable as more hits arrive.
function plans(hits){
  if(hits.length<2)return []
  const first=hits[0].file
  let dir=first.slice(0,first.lastIndexOf('/')+1),last,run=false,different=false
  const seen=new Set(),repeated=new Set()
  for(const hit of hits){
    if(first!==hit.file)different=true
    while(dir&&!hit.file.startsWith(dir))dir=dir.slice(0,dir.slice(0,-1).lastIndexOf('/')+1)
    if(last&&last.file===hit.file&&last.preview===hit.preview&&last.line+1===hit.line)run=true
    else if(seen.has(hit.preview))repeated.add(hit.preview)
    else seen.add(hit.preview)
    last=hit
  }
  if(!different)dir=''
  const choices=[]
  if(run||dir)choices.push({dir})
  if(repeated.size)choices.push({dir,repeated})
  return choices
}
function spans(hits,{dir,repeated}){
  const groups=[],texts=[],refs=new Map()
  for(const {file,line,preview} of hits){
    const path=file.slice(dir.length)
    if(groups.at(-1)?.[0]!==path)groups.push([path,[]])
    const rows=groups.at(-1)[1]
    let value=preview
    if(repeated?.has(preview)){
      if(!refs.has(preview))refs.set(preview,texts.push(preview)-1)
      value=refs.get(preview)
    }
    const prev=rows.at(-1)
    if(prev&&prev[1]===value&&(prev[2]??prev[0])+1===line)prev[2]=line
    else rows.push([line,value])
  }
  return {format:'spans',...(dir?{dir}:{}),...(texts.length?{texts}:{}),groups}
}
function expandSpans({dir='',texts=[],groups}){
  const invalid=()=>{throw Error('Invalid search spans')}
  if(typeof dir!=='string'||!Array.isArray(groups)||groups.length>100||
    !Array.isArray(texts)||texts.length>100||!texts.every(t=>typeof t==='string'))invalid()
  const hits=[]
  for(const group of groups){
    if(!Array.isArray(group)||group.length!==2||typeof group[0]!=='string'||!Array.isArray(group[1]))invalid()
    const file=dir+group[0]
    for(const row of group[1]){
      if(!Array.isArray(row)||(row.length!==2&&row.length!==3))invalid()
      const [start,value,end=start]=row
      const preview=Number.isSafeInteger(value)&&value>=0?texts[value]:value
      if(typeof preview!=='string'||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||
        start<1||end<start||end-start+1>100-hits.length)invalid()
      for(let line=start;line<=end;line++)hits.push({file,line,preview})
    }
  }
  return hits
}
module.exports={plans,spans,expandSpans}
