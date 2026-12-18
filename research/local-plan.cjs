'use strict'
// Explicit files and literal queries only. No shell, dynamic code or implicit traversal.
const {readText}=require('../source-reader.cjs')
const {splitPhysicalLines}=require('../physical-lines.cjs')
function run(ws,plan){
 if(!plan||Object.keys(plan).some(k=>!['files','terms','includeDigests'].includes(k))||!Array.isArray(plan.files)||plan.files.length<1||plan.files.length>8||new Set(plan.files).size!==plan.files.length||!Array.isArray(plan.terms)||plan.terms.length<1||plan.terms.length>8||plan.terms.some(t=>typeof t!=='string'||!t||t.length>128))throw Error('Invalid plan')
 if(plan.includeDigests!==undefined&&typeof plan.includeDigests!=='boolean')throw Error('Invalid digest option')
 const files=[],matches=[]
 for(const file of plan.files){
  const {text,digest}=readText(ws,file,262144),lines=splitPhysicalLines(text)
  if(lines.length>10000)throw Error('Too many lines')
  files.push(plan.includeDigests===false?{file}:{file,digest})
  for(let i=0;i<lines.length;i++)if(plan.terms.some(t=>lines[i].includes(t))){
   if(matches.length>=200)throw Error('Too many matches')
   matches.push({file,line:i+1,text:lines[i]})
  }
 }
 return {files,matches}
}
module.exports={run}
