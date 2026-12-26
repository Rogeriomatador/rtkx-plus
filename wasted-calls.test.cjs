'use strict'
// Calls that used to fail and cost the model a retry, found in real session logs.
const {run,usage,errorText}=require('./rtkx.cjs')
const {workspace}=require('./workspace.cjs')
const assert=require('node:assert/strict')
const {test}=require('node:test')
const {spawnSync}=require('node:child_process')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const version=require('./package.json').version
function tmp(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-wasted-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  return dir
}
const cli=(...args)=>spawnSync(process.execPath,[path.join(__dirname,'rtkx.cjs'),...args],{encoding:'utf8'})

test('version flags print the version, not the 2 KB help',()=>{
  for(const flag of ['--version','-v','-V','version'])assert.equal(run([flag]),version+'\n')
  const r=cli('-v')
  assert.equal(r.status,0)
  assert.equal(r.stdout,version+'\n')
})

test('map and read on a directory list it within the same budgets',t=>{
  const dir=tmp(t)
  fs.mkdirSync(path.join(dir,'src'))
  fs.writeFileSync(path.join(dir,'a.lua'),'local function a() end\n')
  for(let i=0;i<200;i++)fs.writeFileSync(path.join(dir,'src','file-'+String(i).padStart(3,'0')+'.txt'),'x\n')
  const map=run(['map',dir,path.join(dir,'a.lua')])
  assert.match(map,/\/"\na\.lua\nsrc\/\n/)
  assert.match(map,/local function a/)
  const big=run(['map',path.join(dir,'src')])
  assert.ok(Buffer.byteLength(big)<=600+Buffer.byteLength(JSON.stringify(path.join(dir,'src')+'/'))+2,'map keeps 600 bytes per entry')
  assert.match(big,/\[preview 200 entries/)
  const read=run(['read',dir])
  assert.match(read,/^\[directory \| rtkx map FILE\.\.\.\]\na\.lua\nsrc\/\n$/)
  assert.ok(Buffer.byteLength(run(['read',path.join(dir,'src')]))<=1400+40)
  assert.throws(()=>run(['find',dir,'x']),/Directory\. Use rtkx ls DIR/)
})

test('usage mistakes show only the lines of that command',()=>{
  const full=run(['--help'])
  let message
  try{run(['show'])}catch(e){message=errorText(e,'show')}
  assert.match(message,/^rtkx show FILE N:M/)
  assert.match(message,/rtkx --help lists all commands$/)
  assert.ok(Buffer.byteLength(message)*5<Buffer.byteLength(full),'usage is a small part of help')
  assert.match(usage('project-find'),/--count for matching/,'continuation lines are kept')
  assert.match(usage('config'),/rtkx mcp \| config \| connect/)
  assert.match(usage('trace'),/rtkx graph FILE \[TEXT\] \| rtkx trace/)
  assert.doesNotMatch(usage('mcp'),/mcp-discover/)
  assert.equal(usage('nope'),'Unknown command: nope\nrtkx --help lists all commands')
  const r=cli('nope','x')
  assert.equal(r.status,1)
  assert.equal(r.stderr.trim(),'rtkx: Unknown command: nope\nrtkx --help lists all commands')
  assert.ok(Buffer.byteLength(cli('outline').stderr)<300,'inspect commands also get short usage')
})

test('workspace accepts absolute paths inside the root with the same checks',t=>{
  const root=tmp(t)
  fs.mkdirSync(path.join(root,'src'))
  fs.mkdirSync(path.join(root,'node_modules','x'),{recursive:true})
  fs.writeFileSync(path.join(root,'src','app.js'),'function a(){}\n')
  fs.writeFileSync(path.join(root,'.env'),'TOKEN=1\n')
  fs.writeFileSync(path.join(root,'node_modules','x','i.js'),'x\n')
  const outside=path.join(root,'..',path.basename(root)+'-out.txt')
  fs.writeFileSync(outside,'secret\n')
  t.after(()=>fs.rmSync(outside,{force:true}))
  const w=workspace(root)
  const real=fs.realpathSync(path.join(root,'src','app.js'))
  assert.equal(w.resolve(path.join(w.root,'src','app.js')),real)
  assert.equal(w.resolve(path.join(w.root,'src','..','src','app.js')),real)
  for(const bad of [path.join(w.root,'.env'),path.join(w.root,'node_modules','x','i.js'),w.root,path.join(w.root,'src')])
    assert.throws(()=>w.resolve(bad),undefined,bad)
  assert.throws(()=>w.resolve(outside),/Outside the root/)
  assert.throws(()=>w.resolve(path.parse(w.root).root),/Outside the root/)
})

test('absolute symlink inside the root that leaves it is still refused',t=>{
  const root=tmp(t), away=tmp(t)
  fs.writeFileSync(path.join(away,'s.txt'),'secret\n')
  try{fs.symlinkSync(path.join(away,'s.txt'),path.join(root,'link.txt'))}
  catch{t.skip('symlinks need extra rights here');return}
  const w=workspace(root)
  assert.throws(()=>w.resolve(path.join(w.root,'link.txt')),/Outside the root/)
})
