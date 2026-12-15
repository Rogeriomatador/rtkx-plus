'use strict'
const {diffArrays}=require('diff')
const bytes=Buffer.byteLength
const note=d=>d.note?' '+d.note:''
function delta(before,after) {
  if(before.scope!==after.scope || before.type!==after.type) throw Error('Different sources or formats')
  const head=after.id+note(after)
  if(before.id===after.id) return head+' unchanged'
  const edits=diffArrays(before.rows,after.rows,{maxEditLength:512,timeout:100})
  const fallback=head+' changed; refresh or recall raw'
  if(!edits) return fallback
  const result=[]
  let old=1, next=1
  for (const edit of edits) {
    if(edit.removed) {
      result.push(['-',old,edit.count])
      old+=edit.count
    } else if(edit.added) {
      result.push(['+',next,edit.value])
      next+=edit.count
    } else {
      old+=edit.count
      next+=edit.count
    }
  }
  const changes=JSON.stringify(result)
  if(bytes(changes)>8192) return fallback
  const headers=JSON.stringify(before.header)===JSON.stringify(after.header)?'':' header changed; recall header'
  if(!result.length && !headers) return fallback
  return head+headers+' -old +new (1-based records)\n'+changes
}
function audit(d,limit=5) {
  if(!Number.isInteger(limit)||limit<1||limit>25) throw Error('Expected limit 1..25')
  const head=d.id+' '+d.rows.length+' rows'+note(d)
  if(d.type==='blender'){
    const meshes=[]
    let base=0,evaluated=0,missing=0,empty=0,triangles=0,triCount=0
    d.rows.forEach((row,i)=>{
      const o=JSON.parse(row)
      if(!o?.mesh)return
      base+=o.mesh.faces
      if(o.uv_layers===0) missing++
      if(!o.materials?.length) empty++
      if(o.evaluated) evaluated+=o.evaluated.faces
      const geometry=o.evaluated||o.mesh
      if(Number.isInteger(geometry.triangles)){triangles+=geometry.triangles;triCount++}
      meshes.push([i+1,o.name,o.mesh.faces,o.evaluated?.faces??null,geometry.triangles??null])
    })
    meshes.sort((a,b)=>(b[3]??b[2])-(a[3]??a[2]))
    return head+'\n'+JSON.stringify({meshObjects:meshes.length,baseFaces:base,evaluatedFaces:evaluated,
      evaluatedObjects:meshes.filter(m=>m[3]!==null).length,triangles,triangleObjects:triCount,
      noBaseUV:missing,noMaterial:empty,topByFaces:['row,name,base,evaluated,triangles',...meshes.slice(0,limit)]})
  }
  const counts=new Map(), refs=[]
  function add(k,i){
    counts.set(k,(counts.get(k)||0)+1)
    if(refs.length<limit)refs.push([i+1,k])
  }
  d.rows.forEach((s,i)=>{
    if(d.type==='tree') return add(JSON.parse(s).className,i)
    const code=s.replace(/^\s*\d+→/,'').trim()
    if(/^(--|#|\/\/)/.test(code))return
    const imp=code.match(/\brequire\s*\(\s*([^)\n]{1,100})\)/)
    if(imp)add('require '+imp[1],i)
    for(const match of code.matchAll(/\b(ParticleEmitter|Beam|Trail|TweenService|RenderStepped|ScreenGui|UIStroke|RemoteEvent|OnServerEvent|FireServer|Connect|Disconnect|Destroy|task\.spawn)\b/g)) add(match[1],i)
  })
  return head+'\n'+JSON.stringify({scope:d.type==='tree'?'returned classes':'lexical hints only',
    unique:counts.size,frequent:[...counts].sort((a,b)=>b[1]-a[1]).slice(0,limit),examples:refs})
}
module.exports={delta,audit}
