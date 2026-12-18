'use strict'
// Independent release evidence. No publication, shell execution, or uploads.
// Default mode never installs dependencies; consumer installation is explicit.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {spawnSync}=require('node:child_process'),{createHash}=require('node:crypto')
const root=path.resolve(__dirname,'..'),pkg=require('../package.json')
const tokenJobs=[
 ['counter','scripts/counter-bench.cjs'],['core','scripts/token-bench.cjs',[],['sdk','node24']],
 ['skill-mcp','scripts/skill-mcp-bench.cjs',['--json'],['sdk','node24']],['pack-mcp','scripts/pack-mcp-bench.cjs',['--json'],['sdk','node24']],
 ['skills','scripts/skill-adaptive-bench.cjs',['--local-tokens']],['skills-challenge','scripts/skill-adaptive-bench.cjs',['--local-tokens','--challenge']],
 ['next-context','scripts/next-context-bench.cjs'],['bundle','scripts/context-bundle-bench.cjs'],['range-batch','scripts/range-batch-bench.cjs'],
 ['learning','scripts/learning-bench.cjs'],['dependency','scripts/dependency-context-bench.cjs',['--tokens'],['parser']],['symbol','scripts/symbol-context-bench.cjs',['--tokens'],['parser']],
 ['router','scripts/context-router-bench.cjs',['--tokens'],['parser']],['firewall','scripts/context-firewall-bench.cjs',['--tokens']],
 ['shared-evidence','scripts/shared-evidence-bench.cjs',['--tokens']],['virtual','scripts/virtual-context-bench.cjs',['--tokens']],
 ['gateway','gateway/bench.cjs'],['scope','gateway/scope-bench.cjs'],['plan','gateway/plan-bench.cjs'],['recovery','gateway/task-bench.cjs']
]
function readiness(){
 const exists=id=>{try{require.resolve(id);return true}catch{return false}}
 const node24=Number(process.versions.node.split('.')[0])>=24
 const sdk=['@modelcontextprotocol/sdk/client/index.js','@modelcontextprotocol/sdk/server/index.js','@modelcontextprotocol/sdk/server/stdio.js'].every(exists)
 let tokenizer=false,parser=false
 try{const count=require('../token-counter.cjs').tokenCount,ref=require('js-tiktoken').getEncoding('o200k_base');tokenizer=['','ação 🚀','<|endoftext|>\r\n','日本語'].every(s=>count(s)===ref.encode(s,[],[]).length)}catch{}
 try{parser=typeof require(process.env.RTKX_CONTEXT_PARSER).createSourceFile==='function'}catch{}
 return {node24,sdk,tokenizer,parser}
}
function plan(ready,consumer){
 return [{id:'strict-suite',file:'scripts/release-check.cjs',needs:['node24','sdk','tokenizer','parser']},
  ...tokenJobs.map(([id,file,args=[],extra=[],format='json'])=>({id:'tokens-'+id,file,args,needs:['tokenizer',...extra],format})),
  {id:'package',kind:'package',needs:[]},{id:'consumer',kind:'consumer',needs:['node24'],enabled:consumer}]
}
function blocked(job,ready){return job.enabled===false?['consumer install not requested']:job.needs.filter(k=>ready[k]!==true)}
function parseEvidence(text,format,id){
 if(!text.trim())throw Error('Empty evidence')
 if(format!=='json')throw Error('Unknown evidence format')
 return require('./benchmark-evidence.cjs').validate(id,JSON.parse(text))
}
function packageManifest(report,pkg){
 if(!Array.isArray(report)||report.length!==1)throw Error('Expected one npm pack report')
 const p=report[0];if(p.name!==pkg.name||p.version!==pkg.version||!Array.isArray(p.files)||!Number.isSafeInteger(p.size)||p.size<=0)throw Error('Wrong package identity')
 const paths=new Set();for(const f of p.files){if(typeof f.path!=='string'||f.path.includes('\\')||f.path.split('/').some(s=>!s||s==='.'||s==='..')||paths.has(f.path)||/(^|\/)(?:\.env(?:\..*)?|\.npmrc|node_modules|\.git)(\/|$)/i.test(f.path)||/\.(?:pem|key|sqlite|db)$/i.test(f.path))throw Error('Unexpected or unsafe packed path');paths.add(f.path)}
 const required=['package.json','rtkx.cjs','token-counter.cjs','mcp.cjs','gateway/host.cjs','gateway/launch-reviewed.cjs','vendor/tree-sitter-luau.wasm','plugins/rtkx-plus/plugin.json','scripts/release-check.cjs','scripts/validation-matrix.cjs','scripts/benchmark-evidence.cjs',...tokenJobs.map(j=>j[1]),...pkg.scripts.test.split(' ').slice(2)]
 const missing=required.filter(f=>!paths.has(f));if(missing.length)throw Error('Missing packed files: '+missing.join(', '))
 return {files:paths.size,packedBytes:p.size,unpackedBytes:p.unpackedSize}
}
function npmCli(){
 const candidates=[process.env.npm_execpath,path.join(path.dirname(process.execPath),'node_modules/npm/bin/npm-cli.js'),path.join(path.dirname(process.execPath),'../lib/node_modules/npm/bin/npm-cli.js')]
 const file=candidates.find(f=>f&&fs.existsSync(f));if(!file)throw Error('Run via npm run validation:matrix');return file
}
function main(args){
 const i=args.indexOf('--out'),consumer=args.includes('--consumer-install')
 if(i<0||!args[i+1]||args.length!==(consumer?3:2)||args.filter(a=>a==='--out').length!==1||args[i+1].startsWith('--'))throw Error('Use --out NEW_DIRECTORY [--consumer-install]')
 const out=path.resolve(args[i+1]);fs.mkdirSync(out,{mode:0o700})
 const ready=readiness(),results=[];let archive
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-release-'))
 const save=(id,ext,data)=>fs.writeFileSync(path.join(out,id+'.'+ext),data,{flag:'wx',mode:0o600})
 function run(id,argv,cwd=root){
  const start=Date.now(),r=spawnSync(process.execPath,argv,{cwd,encoding:'utf8',timeout:300000,maxBuffer:32*1024*1024,windowsHide:true})
  save(id,'stdout',r.stdout??'');save(id,'stderr',r.stderr??'')
  if(r.error||r.status!==0||r.signal)throw Error('Process failed: '+(r.error?.code??r.signal??r.status))
  return {text:r.stdout,elapsedMs:Date.now()-start}
 }
 try{for(const job of plan(ready,consumer)){
  const missing=blocked(job,ready);if(missing.length){results.push({id:job.id,status:'blocked',reason:missing});continue}
  try{
   let detail={}
   if(job.kind==='package'){
    const r=run(job.id,[npmCli(),'pack','--ignore-scripts','--json','--pack-destination',temp]);const report=JSON.parse(r.text);detail=packageManifest(report,pkg)
    const filename=report[0].filename;if(filename!==`${pkg.name}-${pkg.version}.tgz`)throw Error('Unexpected archive filename')
    archive=path.join(temp,filename);const data=fs.readFileSync(archive);if(data.length!==detail.packedBytes||'sha512-'+createHash('sha512').update(data).digest('base64')!==report[0].integrity)throw Error('Archive integrity mismatch')
    detail.sha256=createHash('sha256').update(data).digest('hex');detail.elapsedMs=r.elapsedMs
   }else if(job.kind==='consumer'){
    if(!archive||!results.some(x=>x.id==='package'&&x.status==='passed'))throw Error('Verified package unavailable')
    const dir=path.join(temp,'consumer');fs.mkdirSync(dir);fs.writeFileSync(path.join(dir,'package.json'),'{"private":true}\n')
    // Explicit opt-in; normal consumer installation may use the network. No lifecycle scripts.
    run('consumer-install',[npmCli(),'install','--ignore-scripts','--no-audit','--no-fund',archive],dir)
    const entry=path.join(dir,'node_modules',pkg.name,'rtkx.cjs'),fixture=path.join(dir,'sample.txt');fs.writeFileSync(fixture,'RTKX release smoke\n')
    if(run('consumer-version',[entry,'--version'],dir).text.trim()!==pkg.version)throw Error('Installed version mismatch')
    if(!run('consumer-read',[entry,'full',fixture],dir).text.includes('RTKX release smoke'))throw Error('Installed read mismatch')
    run('consumer-mcp',[entry,'connect','--tools','compact','--root',dir],dir)
    detail={installed:true,stdio:true}
   }else{
    const r=run(job.id,[path.join(root,job.file),...(job.args??[])]);detail={elapsedMs:r.elapsedMs};if(job.format){detail.evidence=parseEvidence(r.text,job.format,job.id.slice(7));detail.evidence.stdoutSha256=createHash('sha256').update(r.text).digest('hex')}
   }
   results.push({id:job.id,status:'passed',...detail})
  }catch(e){results.push({id:job.id,status:'failed',reason:e.message.slice(0,300)})}
 }}finally{fs.rmSync(temp,{recursive:true,force:true})}
 const report={version:pkg.version,node:process.version,platform:process.platform,ready,preflight:require('./release-check.cjs').preflight(),results,ok:results.every(r=>r.status==='passed'),note:'Synthetic benchmarks only; no model, billing or real assistant validation. Consumer installation requires explicit opt-in.'}
 save('summary','json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));return report.ok
}
if(require.main===module)try{if(!main(process.argv.slice(2)))process.exitCode=1}catch(e){console.error(e.message);process.exitCode=1}
module.exports={plan,blocked,parseEvidence,packageManifest,readiness}
