'use strict'
// Local operator CLI. Not a tool exposed to MCP agents.
const fs=require('node:fs')
const {journal}=require('./task-journal.cjs')
function main([db,root,op,id,...args]){
  if(!db||!root||!['checkpoint','recover','reconcile','list'].includes(op)||(op!=='list'&&!id))throw Error('Use task-cli.cjs DB ROOT list | checkpoint ID REV JSON_FILE | recover ID [OFFSET] | reconcile ID EFFECT RESOLUTION --hosts-stopped')
  const j=journal(db,root)
  try{
    if(op==='list'&&id===undefined)return j.tasks()
    if(op==='checkpoint'&&args.length===2){if(fs.statSync(args[1]).size>65536)throw Error('Checkpoint input too large');return j.checkpoint(id,Number(args[0]),JSON.parse(fs.readFileSync(args[1],'utf8')))}
    if(op==='recover'&&args.length<=1)return j.recovery(id,args.length?Number(args[0]):0)
    if(op==='reconcile'&&args.length===3&&args[2]==='--hosts-stopped'){j.reconcile(id,args[0],args[1]);return {reconciled:true,warning:'No permission or retry granted.'}}
    throw Error('Invalid command; reconciliation requires stopped hosts and local review')
  }finally{j.close()}
}
if(require.main===module){try{console.log(JSON.stringify(main(process.argv.slice(2))))}catch(e){console.error(e.message);process.exitCode=1}}
module.exports={main}
