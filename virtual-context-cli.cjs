'use strict'
// Explicit local JSON-lines session. Not a remote service or arbitrary shell.
const {workspace}=require('./workspace.cjs')
const {createVirtualContext}=require('./virtual-context.cjs')
function session(root){
 const ws=workspace(root),engine=createVirtualContext()
 return req=>{
  if(!req||typeof req!=='object'||Array.isArray(req))throw Error('Invalid virtual request')
  const allowed={open:['op','paths','budgetTokens'],read:['op','catalog','selection','budgetTokens'],close:['op']}
  if(!Object.hasOwn(allowed,req.op)||Object.keys(req).some(k=>!allowed[req.op].includes(k)))throw Error('Invalid virtual operation')
  if(req.op==='open')return engine.open(ws,req.paths,req)
  if(req.op==='read')return engine.read(ws,req.catalog,req.selection,req)
  engine.close();return {closed:true}
 }
}
if(require.main===module){
 try{
  if(process.argv.length!==3)throw Error('Usage: node virtual-context-cli.cjs ROOT')
  const handle=session(process.argv[2]);let chunks=[],length=0,overflow=false
  // Bound input before accumulating it. Do not echo untrusted errors or paths.
  process.stdin.on('data',buf=>{
   let from=0
   for(let i=0;i<=buf.length;i++){
    if(i!==buf.length&&buf[i]!==10)continue
    const piece=buf.subarray(from,i);from=i+1
    if(!overflow){length+=piece.length;if(length>65536){overflow=true;chunks=[]}else chunks.push(piece)}
    if(i===buf.length)break
    try{if(overflow)throw Error('Input limit');const req=JSON.parse(Buffer.concat(chunks).toString('utf8'));console.log(JSON.stringify({ok:true,result:handle(req)}))}
    catch{console.log(JSON.stringify({ok:false,error:'Virtual request refused; review paths, ranges, budget or reopen catalog locally.'}))}
    chunks=[];length=0;overflow=false
   }
  })
 }catch{console.error('Virtual session could not start');process.exitCode=1}
}
module.exports={session}
