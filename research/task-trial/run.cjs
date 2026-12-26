'use strict'
// Logged shell used by both arms: `run.cjs LOG 'command'`. Records what the model asked and what it received.
const fs=require('node:fs'),{spawnSync}=require('node:child_process'),{tokenCount}=require('../../token-counter.cjs')
const [log,command]=process.argv.slice(2)
if(!log||!command){console.error("Uso: run LOG 'comando'");process.exit(2)}
const r=spawnSync('/bin/bash',['-c',command],{encoding:'utf8',maxBuffer:64*1024*1024,timeout:60000})
let out=(r.stdout??'')+(r.stderr??'')
// Same visible limit in both arms, close to what coding clients return.
if(out.length>30000)out=out.slice(0,30000)+'\n[saída cortada em 30000 caracteres]\n'
fs.appendFileSync(log,JSON.stringify({command,request:tokenCount(command),reply:tokenCount(out),status:r.status})+'\n')
process.stdout.write(out)
process.exitCode=r.status??1
