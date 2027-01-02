'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
function temp(t){
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'plus9-'))
 t.after(()=>fs.rmSync(home,{force:true,recursive:true,maxRetries:4}))
 return home
}
test('custom skills survive install and automatic refresh',t=>{
 assert.ok(!process.env.CODEX_HOME)
 const home=temp(t),{install,refreshSkills}=require('./install.cjs')
 const run=()=>assert.deepEqual(install(['codex'],{home,log:()=>{}}).failed,[])
 run()
 const file=path.join(home,'.codex/skills/rtkx/SKILL.md')
 fs.appendFileSync(file,'\nCUSTOM')
 run(); refreshSkills({home})
 assert.ok(fs.readFileSync(file,'utf8').endsWith('CUSTOM'))
})
test('resume checks revisions, file changes and isolates projects',t=>{
 const home=temp(t),root=temp(t),other=temp(t)
 const cmd=(cwd,args,input)=>spawnSync(process.execPath,[path.join(__dirname,'rtkx.cjs'),'task',...args.split(' ')],{cwd,env:{...process.env,HOME:home,USERPROFILE:home},encoding:'utf8',input:JSON.stringify(input)})
 const note={goal:'test',files:['example.js'],next:['verify']}
 const file=path.join(root,'example.js')
 fs.writeFileSync(file,'original')
 const a=cmd(root,'save check 0',note)
 assert.equal(a.status,0,a.stderr)
 assert.equal(JSON.parse(cmd(root,'resume check').stdout).reviewRequired,false)
 assert.notEqual(cmd(root,'save check 0',note).status,0)
 assert.deepEqual(JSON.parse(cmd(other,'list').stdout),[])
 fs.appendFileSync(file,'x')
 assert.equal(JSON.parse(cmd(root,'resume check').stdout).reviewRequired,true)
 fs.unlinkSync(file)
 assert.equal(JSON.parse(cmd(root,'resume check').stdout).files[0].state,'unavailable')
})
test('doctor probes real local MCP without Studio',async()=>{
 const r=await require('./maintenance.cjs').doctor([])
 assert.equal(r.mcp,'ok',r.error)
 assert.deepEqual(r.development.missing,[])
})
