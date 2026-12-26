'use strict'
// Runs a scene of scripts in blocks/stage.luau and gives back what it printed. Needs the luau program: LUAU=/path/luau.
// play(code, {sources:{Name: text}}) : code uses Blocks (the folder with every module), as(player, fn), join, leave, run(seconds).
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process')
const LUAU=process.env.LUAU??'/tmp/luau/luau',DIR=path.join(__dirname,'../blocks'),clean=s=>s.replace(/\r/g,'').replace(/^--!\w+.*$/m,'')
const names=()=>fs.readdirSync(DIR).filter(f=>/^[A-Z]\w*\.luau$/.test(f)).map(f=>f.slice(0,-5))
function play(code,{scripts={}}={}){
  const src=[clean(fs.readFileSync(path.join(DIR,'stage.luau'),'utf8')),'local Blocks = I.new("Folder")\nBlocks.Name = "Blocks"\nBlocks.Parent = services.ReplicatedStorage']
  for(const n of names())src.push('module("'+n+'", Blocks, function(script)\n'+clean(fs.readFileSync(path.join(DIR,n+'.luau'),'utf8'))+'\nend)')
  src.push('local Scripts = {}');for(const [n,t] of Object.entries(scripts))src.push('Scripts["'+n+'"] = function(script)\n'+clean(t)+'\nend')
  src.push(code,'for _, l in logs do real_print("LOG " .. l) end\nfor _, e in errors do real_print("ERROR " .. e) end')
  const f=path.join(os.tmpdir(),'rtkx-play-'+process.pid+'-'+Math.random().toString(36).slice(2)+'.luau');fs.writeFileSync(f,src.join('\n'));const q=spawnSync(LUAU,[f],{encoding:'utf8',maxBuffer:1e8});if(q.status===0)fs.rmSync(f,{force:true})
  if(q.error)throw Error('The Luau program did not run: '+q.error.message);if(q.status!==0)throw Error((q.stdout+q.stderr).slice(-1800));return q.stdout.trim().split('\n')
}
module.exports={play,names,LUAU,has:()=>fs.existsSync(LUAU)}
if(require.main===module)console.log(play(fs.readFileSync(process.argv[2],'utf8')).join('\n'))
