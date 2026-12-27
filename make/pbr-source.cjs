// node make/pbr-source.cjs recipe.js destination.json
const fs=require('fs'),path=require('node:path'),R=require('./render.cjs')
function extract(scene){
 const t=R.triangles(scene),parts=scene.parts.map(p=>({name:scene.groups[p.g]||scene.name,material:p.m,vertices:[],faces:[]}))
 const maps=parts.map(()=>new Map())
 for(let i=0;i<t.id.length;i++){
  const id=t.id[i],p=parts[id],m=maps[id],f=[]
  for(let j=i*9;j<i*9+9;j+=3){
   const a=[t.V[j],-t.V[j+2],t.V[j+1]],k=a.join(',')
   if(!a.every(Number.isFinite))throw Error('Invalid position')
   if(!m.has(k)){m.set(k,p.vertices.length);p.vertices.push(a)}
   f.push(m.get(k))
  }
  if(new Set(f).size===3)p.faces.push(f)
 }
 return {materials:scene.mats,parts:parts.filter(p=>p.faces.length)}
}
module.exports={extract}
if(require.main===module){
 const [src,out]=process.argv.slice(2)
 if(!src||!out)throw Error('Expected recipe.js and output.json')
 const {child,named}=require('../make.cjs')
 const file=path.resolve(src),code=fs.readFileSync(file,'utf8')
 const data=child({action:'pbr-source',file,code},named(code,path.dirname(file)))
 fs.writeFileSync(out,JSON.stringify(data))
 console.log(data.parts.length,'parts',data.parts.reduce((n,p)=>n+p.faces.length,0),'triangles')
}
