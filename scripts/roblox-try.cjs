'use strict'
// Runs the build scripts of a recipe in make/mock.luau, a tiny stand-in for Roblox, and gives back what they made as a
// scene, so that the parts and the copies can be counted and drawn. It proves the scripts, not the real Studio.
// node scripts/roblox-try.cjs RECIPE.js OUT.png [parts|import|mesh] [view] (needs the luau program: LUAU=/path/luau)
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process'),R=require('../make/roblox.cjs')
const LUAU=process.env.LUAU??'/tmp/luau/luau'
function attempt(scene,solid,{mode='parts',old=false,channels=true,...o}={}){
  const L=R.luau(scene,{version:'t',solid,...o}),src=[fs.readFileSync(path.join(__dirname,'../make/mock.luau'),'utf8').replace(/\r/g,'').replace('local made','local OLD_TERRAIN, NO_CHANNELS = '+old+', '+!channels+'\nlocal made'),'local results = {}'],add=x=>src.push('table.insert(results, (function()\n'+x.replace('--!strict','')+'\nend)())')
  // An import that turned everything around, moved it and gave each mesh other axes.
  if(mode==='import'){const one=(n,c,s)=>src.push(`do local p = Instance.new("MeshPart") p.Name = "${n}" p.Model = "${n}" p.Size = Vector3.new(${s[2]}, ${s[1]}, ${s[0]}) p.CFrame = IMPORT * CFrame.new(${c.join(', ')}) * AXES p.Parent = box end`)
    src.push('local IMPORT = CFrame.new(40, 6, -25) * CFrame.Angles(0, math.pi, 0)\nlocal AXES = CFrame.Angles(0, math.pi / 2, 0)\nlocal box = Instance.new("Model") box.Name = "import" box.Parent = workspace')
    for(const x of L.library.items)one(x.name,x.lo.map((a,i)=>(a+x.hi[i])/2),x.lo.map((a,i)=>x.hi[i]-a));for(const [n,c] of [['o',[0,0,0]],['x',[8,0,0]],['y',[0,8,0]],['z',[0,0,8]]])one('rtkx_'+n,c,[.2,.4,.6])}
  if(mode==='mesh'){R.models(L.library,scene).forEach(add);src.push('for _, p in services.ServerStorage:GetDescendants() do if p.ClassName == "MeshPart" then p.Model = p.Name end end')}
  L.files.forEach(add);if(mode==='import')src.push('box:Destroy()');src.push('report(results)')
  const f=path.join(os.tmpdir(),'rtkx-try-'+process.pid+'.luau');fs.writeFileSync(f,src.join('\n'));const q=spawnSync(LUAU,[f],{encoding:'utf8',maxBuffer:1e9});fs.rmSync(f,{force:true});if(q.error)throw Error('The Luau program did not run: '+q.error.message);if(q.status!==0)throw Error((q.stdout+q.stderr).slice(-1500))
  const parts=[],mats={},forms={},say=[],by=new Map(L.library.items.map(x=>[x.name,x]))
  for(const l of q.stdout.split('\n')){
    if(!l.startsWith('PART')){if(l)say.push(l);continue}
    const [,cls,sx,sy,sz,at,turn,col,mat,tr,group]=l.split('\t'),hex='#'+col.split(',').map(v=>(+v).toString(16).padStart(2,'0')).join(''),m=hex+mat,p=at.split(',').map(Number),r=turn.split(',').map(Number);mats[m]??={hex,mat:mat.replace('Material.','')};let size=[+sx,+sy,+sz];const more={m,g:0,group,...(+tr&&{a:+tr})}
    if(cls.startsWith('MeshPart')){const x=by.get(cls.split(':').at(-1)),c=x.lo.map((a,i)=>(a+x.hi[i])/2),h=x.lo.map((a,i)=>Math.max(1e-6,x.hi[i]-a)),k=x.name+mode
      if(!forms[k]){const v=[],n=[];for(let i=0;i<x.v.length;i+=3){const d=[0,1,2].map(j=>(x.v[i+j]-c[j])/h[j]),e=[x.n[i],x.n[i+1],x.n[i+2]];v.push(...(mode==='import'?[-d[2],d[1],d[0]]:d));n.push(...(mode==='import'?[-e[2],e[1],e[0]]:e))}forms[k]={v,n,f:x.f,c:Array.from({length:x.f.length/3},(_,i)=>(x.c[i*3+1]-1)/2.1),lo:[-.5,-.5,-.5],hi:[.5,.5,.5]}}
      parts.push({k:'mesh',form:k,s:size,box:[size.map(x=>-x/2),size.map(x=>x/2)],p,r,...more});continue}
    const k=/Wedge/.test(cls)?'wedge':/Cylinder/.test(cls)?'cyl':/Ball|mesh/.test(cls)?'ball':'box';let q2=r;if(k==='cyl'){size=[size[1],size[0],size[2]];q2=[-r[1],r[0],r[2],-r[4],r[3],r[5],-r[7],r[6],r[8]]}parts.push({k,size,p,r:q2,...more})
  }
  return {scene:{...scene,parts,mats:{...scene.mats,...mats},forms,uses:[],groups:['']},say,L}
}
module.exports={attempt,LUAU}
if(require.main===module){
  const {build:run}=require('../make/program.cjs'),render=require('../make/render.cjs'),im=require('../make/image.cjs'),[f,out,mode='parts',v='hero']=process.argv.slice(2),code=fs.readFileSync(f,'utf8'),pic=/\bphoto\('([^']+)'/.exec(code)?.[1],ph=require('../make/photo.cjs'),dir=path.dirname(path.resolve(f)),p0=pic&&im.read(path.join(dir,pic)),o={file:f,aspect:p0?p0.w/p0.h:undefined,trace:(n,k)=>ph.tracing(JSON.parse(fs.readFileSync(path.join(dir,n),'utf8')),k)},t=Date.now()
  const s=run(code,o),r=attempt(s,run(code,{...o,coarse:true}),{mode,withLight:true});console.log(r.say.join('\n'),'\n'+r.scene.parts.length,'parts,',r.L.files.length,'scripts,',r.L.files.reduce((a,x)=>a+x.length,0),'characters,',Date.now()-t,'ms',JSON.stringify(r.L.cost))
  const P=render.prepare(r.scene),d=render.draw(P,v==='photo'?render.lensCam(s.photo):v[0]==='@'?(([a,b,c])=>({pos:a.split(',').map(Number),to:b.split(',').map(Number),fov:+(c??40)}))(v.slice(1).split(':')):render.view(P,v,1.6),960,600);fs.writeFileSync(out,im.png(d))
}
