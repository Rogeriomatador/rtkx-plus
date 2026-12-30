'use strict'
// Local/CI release gate, never publishes or installs packages. Strict tests use
// the real dependencies; no mocked tokenizer or success when the runtime is absent.
const path=require('node:path'),{spawnSync}=require('node:child_process')
const root=path.resolve(__dirname,'..')
const allowedSkips=new Set(['live probe fails explicitly if runtime is unavailable',...(process.platform==='win32'?['bounded snapshot rejects replacement of pathname during read','bounded snapshot refuses FIFO without opening it','canonical mode refuses symbolic aliases but local config can use one','symlink target is not read even when it points to an allowed file','source restrictions reject traversal, secret paths, binary and aliases','existing symlink is never replaced or followed by export','absolute symlink inside the root that leaves it is still refused']:[])])
function parseTap(tap){
  const summary={};for(const key of ['tests','pass','fail','cancelled','skipped','todo']){const m=tap.match(new RegExp('^# '+key+' (\\d+)\\r?$','gm'));if(!m||m.length!==1)throw Error('Missing or duplicate TAP summary: '+key);summary[key]=Number(m[0].match(/\d+/)[0])}
  const skips=[...tap.matchAll(/^ok \d+ - (.*?) # SKIP(?:[^\r\n]*)/gm)].map(m=>m[1].trim())
  const unexpected=skips.filter(s=>!allowedSkips.has(s))
  const ok=summary.tests>0&&summary.pass>0&&summary.fail===0&&summary.cancelled===0&&summary.todo===0&&summary.tests===summary.pass+summary.skipped&&summary.skipped===skips.length&&unexpected.length===0
  return {ok,...summary,skips,unexpected}
}
function preflight(){
  const issues=[];if(Number(process.versions.node.split('.')[0])<24)issues.push('Node >=24 required')
  for(const id of ['@modelcontextprotocol/sdk/client/index.js','@modelcontextprotocol/sdk/server/stdio.js','@modelcontextprotocol/sdk/server/index.js','diff','js-tiktoken','js-tiktoken/ranks/o200k_base','web-tree-sitter','jpeg-js'])try{require.resolve(id)}catch{issues.push('Missing '+id)}
  const parser=process.env.RTKX_CONTEXT_PARSER;try{if(!parser)throw Error();const ts=require(parser);if(typeof ts.createSourceFile!=='function')throw Error()}catch{issues.push('RTKX_CONTEXT_PARSER must point to TypeScript')}
  if(!issues.length)try{const count=require('../token-counter.cjs').tokenCount,ref=require('js-tiktoken').getEncoding('o200k_base');for(const s of ['','RTKX ação 🚀','<|endoftext|>\r\n','日本語 e\u0301'])if(count(s)!==ref.encode(s,[],[]).length)throw Error('Mismatch')}catch(e){issues.push('Tokenizer smoke test failed: '+e.message)}
  return {ok:!issues.length,node:process.version,issues}
}
function main(args){
  if(args.length>1||args[0]&&args[0]!=='--preflight')throw Error('Usage: node scripts/release-check.cjs [--preflight]')
  const check=preflight();if(!check.ok||args[0]){console.log(JSON.stringify({stage:'preflight',...check},null,2));return check.ok}
  // Derive the exact explicit test list from package.json, without invoking a shell.
  const script=require('../package.json').scripts.test,parts=script.split(' ')
  if(parts.shift()!=='node'||parts.shift()!=='--test'||!parts.length||parts.some(p=>!/^([a-z0-9_-]+\/)?[a-z0-9_-]+(?:\.test)?\.cjs$/i.test(p)))throw Error('Unexpected test script')
  const child=spawnSync(process.execPath,['--test','--test-reporter=tap','--test-concurrency=3',...parts],{cwd:root,encoding:'utf8',timeout:300000,maxBuffer:32*1024*1024})
  if(child.stdout)process.stdout.write(child.stdout);if(child.stderr)process.stderr.write(child.stderr)
  const result=parseTap(child.stdout??'');const ok=child.status===0&&result.ok
  console.log(JSON.stringify({stage:'suite',...result,ok},null,2));return ok
}
if(require.main===module)try{if(!main(process.argv.slice(2)))process.exitCode=1}catch(e){console.error(e.message);process.exitCode=1}
module.exports={parseTap,preflight}
