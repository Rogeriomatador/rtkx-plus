'use strict'
// One definition of a physical line: LF terminates a row. CR, BOM and other
// Unicode separators are literal content. No phantom row after a trailing LF.
const splitPhysicalLines=text=>text.match(/[^\n]*\n|[^\n]+$/g)||[]
function countPhysicalLines(text,limit=Infinity){
  let offset=0,n=0
  while(offset<text.length){
    if(++n>limit)return n // callers only need to know that their cap was exceeded
    const lf=text.indexOf('\n',offset)
    offset=lf===-1?text.length:lf+1
  }
  return n
}
// For sorted, disjoint inclusive ranges. Scan to EOF even after the final
// requested range, so a caller's source-line cap cannot be bypassed.
function physicalSpans(text,ranges,limit=100000){
  const spans=[];let offset=0,line=0,j=0,start=0
  while(offset<text.length){
    const nl=text.indexOf('\n',offset),end=nl===-1?text.length:nl+1
    if(++line>limit)throw Error('Batch source exceeds line limit')
    if(j<ranges.length){
      const [a,b]=ranges[j]
      if(line===a)start=offset
      if(line===b){spans.push([start,end]);j++}
    }
    offset=end
  }
  return spans
}
// Input range is inclusive and relative to a verified retained text range.
function slicePhysicalLines(text,a,b){
  if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<1||b<a)throw Error('Invalid physical range')
  let offset=0,start=0
  for(let line=1;line<=b;line++){
    if(offset>=text.length)throw Error('Invalid physical range')
    if(line===a)start=offset
    const nl=text.indexOf('\n',offset);offset=nl===-1?text.length:nl+1
  }
  return text.slice(start,offset)
}
module.exports={splitPhysicalLines,countPhysicalLines,physicalSpans,slicePhysicalLines}
