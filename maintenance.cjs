'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto')
function task([op,id,rev,...rest],root=process.cwd(),home=os.homedir()){
  if(rest.length||!(op==='list'&&!id||op==='resume'&&id&&!rev||op==='save'&&id&&/^(0|[1-9]\d*)$/.test(rev)))throw Error('task list | resume ID | save ID REV < JSON')
  root=fs.realpathSync(root)
  const dir=path.join(home,'.rtkx','tasks'),file=path.join(dir,crypto.createHash('sha256').update(root).digest('hex')+'.sqlite')
  if(!fs.existsSync(file)&&op!=='save'){
    if(op==='list')return []
    throw Error('No task journal for this project')
  }
  fs.mkdirSync(dir,{recursive:true,mode:0o700})
  const db=require('./gateway/task-journal.cjs').journal(file,root)
  try{
    if(op==='list')return db.tasks()
    if(op==='save'){
      const b=Buffer.alloc(65537)
      let n=0,k
      while(n<b.length&&(k=fs.readSync(0,b,n,b.length-n,null)))n+=k
      if(n===b.length)throw Error('Checkpoint exceeds 64 KiB')
      return db.checkpoint(id,Number(rev),JSON.parse(b.toString('utf8',0,n).replace(/^\uFEFF/,'')))
    }
    const r=db.recovery(id)
    return {...r,reviewRequired:!!r.unresolvedInJournal||r.files.some(f=>f.state!=='unchanged')}
  }finally{db.close()}
}
async function doctor(args){
  if(args.some(a=>a!=='--studio'))throw Error('doctor [--studio]')
  const check=require('./scripts/release-check.cjs').preflight()
  const luau=fs.existsSync(require('./scripts/play.cjs').LUAU)
  const fsNeeded=['scripts/fake-studio.cjs','scripts/studio-test.cjs','scripts/random-things.cjs','research/session/neutral-place.cjs','make/mock.luau']
  const missing=fsNeeded.filter(f=>!fs.existsSync(path.join(__dirname,f)))
  let status
  try{status=await require('./connect.cjs')(['--root',process.cwd(),...(args.includes('--studio')?['--studio','auto']:[])],true)}
  catch(e){status={mcp:'error',error:e.message}}
  const ok=status.mcp==='ok'&&!status.studio?.error&&(!args.includes('--studio')||status.studio?.sessions>0)
  return {version:require('./package.json').version,ok,mcp:status.mcp,studio:status.studio,error:status.error,skill:status.skill,development:{...check,luau,missing,ok:check.ok&&luau&&!missing.length}}
}
async function main([cmd,...args]){
  const result=cmd==='doctor'?await doctor(args):task(args)
  console.log(JSON.stringify(result,null,2))
  if(result.ok===false)process.exitCode=1
}
module.exports={task,doctor,main}
