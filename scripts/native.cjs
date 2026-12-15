'use strict'
// Separate CLI measurements. Compare stdout only. Do not publish file contents or paths.
const {execFileSync}=require('node:child_process')
const fs=require('node:fs')
const file=process.argv[2]
const source=fs.readFileSync(file,'utf8')
const encoder=require('js-tiktoken').getEncoding('o200k_base')
const count=s=>encoder.encode(s,[],[]).length
const run=(cmd,...args)=>execFileSync(cmd,args,{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','inherit']})
const expected=Array.from(source.matchAll(/\brequire\s*\(([^)\r\n]+)\)/g),x=>x[1])
if(!expected.length)throw Error('Use a fixture with single-line imports')
const measure=s=>({tokens:count(s),found:expected.filter(key=>s.includes(key)).length})
const results={
  version:run('rtk','--version').trim(),
  imports:expected.length,
  raw:count(source),
  rtkPreview:measure(run('rtk','read','-m','40',file)),
  rtkSearch:measure(run('rtk','rg','-n','require\\(',file)),
  rtkxImports:measure(run(process.execPath,require.resolve('../rtkx.cjs'),'imports',file)),
  rtkxGraph:measure(run(process.execPath,require.resolve('../rtkx.cjs'),'graph',file,'requires'))
}
console.log(JSON.stringify(results,null,2))
