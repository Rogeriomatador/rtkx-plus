'use strict'
// A read-only project root. Any text file inside it can be captured by relative path,
// except likely secrets and vendored folders. Symlinks that leave the root are refused.
const fs=require('node:fs')
const path=require('node:path')
const skipDir=new Set(['.git','node_modules','.ssh','.aws','.gnupg','.venv','venv','__pycache__','dist','build','target','.next','.cache','.godot','.import'])
const secret=/(^|[\\/])(\.env(\.[^\\/]*)?|id_(rsa|dsa|ecdsa|ed25519)(\.pub)?|credentials(\.json)?|\.npmrc|\.netrc|\.pypirc|\.git|\.git-credentials)$|\.(pem|key|p12|pfx|keystore|jks|kdbx|sqlite|db)$/i
const blocked=rel=>secret.test(rel)||rel.split(/[\\/]/).slice(0,-1).some(p=>skipDir.has(p.toLowerCase()))
// Fast path is scoped to unmodified workspace objects, never custom resolvers.
const readers=new WeakMap()
function canonicalReader(ws){
  const rec=readers.get(ws)
  return rec&&ws.resolve===rec.resolve&&ws.root===rec.root?rec.read:null
}
function workspace(dir) {
  const root=fs.realpathSync(dir)
  if(!fs.statSync(root).isDirectory())throw Error('--root expects a directory')
  function validateName(rel) {
    if(typeof rel!=='string'||!rel.trim()||rel.length>512||path.isAbsolute(rel)||rel.includes('\0'))
      throw Error('Use a path relative to the root')
    if(blocked(rel))throw Error('Blocked: possible secret or vendored path')
  }
  function validateTarget(file){
    const inside=path.relative(root,file)
    if(!inside||inside.startsWith('..')||path.isAbsolute(inside))throw Error('Outside the root')
    if(blocked(inside))throw Error('Blocked: possible secret or vendored path')
  }
  // Models often pass the absolute path they already know. Inside the root it becomes relative
  // and then meets the same checks; anywhere else it is still refused.
  function relativeName(name){
    if(typeof name!=='string'||!path.isAbsolute(name)||name.includes('\0'))return name
    const inside=path.relative(root,path.resolve(name))
    if(!inside||inside.startsWith('..')||path.isAbsolute(inside))throw Error('Outside the root '+path.basename(root)+'. Use a path relative to it')
    return inside
  }
  function resolve(name){
    const rel=relativeName(name)
    validateName(rel)
    const file=fs.realpathSync(path.join(root,rel))
    validateTarget(file)
    const st=fs.statSync(file)
    if(!st.isFile()||st.size>4194304)throw Error('Expected a file up to 4 MiB')
    return file
  }
  // Compact listing: one line per folder, names separated by spaces. Pattern is a glob or a substring.
  function list(pattern='',limit=300) {
    if(typeof pattern!=='string'||pattern.length>256)throw Error('Invalid pattern')
    const glob=/[*?[]/.test(pattern), needle=pattern.toLowerCase()
    const byDir=new Map(), queue=['']
    let found=0, seen=0, more=false
    while(queue.length&&!more) {
      const rel=queue.shift()
      let entries
      try{entries=fs.readdirSync(path.join(root,rel),{withFileTypes:true})}catch{continue}
      entries.sort((a,b)=>a.name.localeCompare(b.name))
      for(const e of entries) {
        if(++seen>20000){more=true;break}
        const child=rel?rel+'/'+e.name:e.name
        if(e.isDirectory()){if(!skipDir.has(e.name.toLowerCase()))queue.push(child);continue}
        if(!e.isFile()||blocked(child))continue
        const ok=!pattern||(glob?path.matchesGlob(child,pattern)||path.matchesGlob(e.name,pattern):child.toLowerCase().includes(needle))
        if(!ok)continue
        if(found>=limit){more=true;break}
        found++
        if(!byDir.has(rel))byDir.set(rel,[])
        byDir.get(rel).push(/[\s"]/.test(e.name)?JSON.stringify(e.name):e.name)
      }
    }
    const out=[...byDir].map(([d,names])=>(d?d+'/':'./')+' '+names.join(' '))
    return found+' files'+(more?'+ (narrow the pattern)':'')+'\n'+out.join('\n')
  }
  const ws={root,resolve,list}
  readers.set(ws,{root,resolve,read(rel,max,options){
    validateName(rel)
    return require('./bounded-file.cjs').readBoundedBytes(path.join(root,rel),max,{
      ...options,canonical:true,validateTarget
    })
  }})
  return ws
}
// --root auto: the folder where the client opened the session, never a home folder or a whole drive.
function automaticRoot(env=process.env,cwd=process.cwd(),homedir=require('node:os').homedir()){
  const dir=fs.realpathSync(env.CLAUDE_PROJECT_DIR||cwd),inside=path.relative(dir,fs.realpathSync(homedir))
  if(dir===path.parse(dir).root||!inside||(!inside.startsWith('..')&&!path.isAbsolute(inside)))
    throw Error('--root auto needs a project folder. Open the session inside a project or pass --root DIR')
  return dir
}
module.exports={automaticRoot,workspace,blocked,canonicalReader}
