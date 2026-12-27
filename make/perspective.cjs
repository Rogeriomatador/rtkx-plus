'use strict'
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
function vector(p,n){
  if(!Array.isArray(p)||p.length!==n||!p.every(Number.isFinite))throw Error('Expected '+n+' finite coordinates')
  return p
}
function grid(camera,w,h){
  if(!camera||![w,h].every(x=>Number.isFinite(x)&&x>0&&x<=100000)||!(camera.fov>0&&camera.fov<179))throw Error('grid needs photo(), a valid field of view and positive dimensions')
  const {lensCam,basis}=require('./render.cjs'),cam=lensCam(camera),{F,R,U}=basis(cam)
  const k=.5/Math.tan(cam.fov*Math.PI/360),sx=k*w/camera.aspect,sy=k*h
  function project(p){
    const v=vector(p,3).map((x,i)=>x-cam.pos[i]),d=dot(v,F)
    if(!(d>.05))return null
    return [w/2+sx*dot(v,R)/d,h/2-sy*dot(v,U)/d]
  }
  // Plane normal need not be a unit vector. The plane passes through origin.
  function plane(x,y,origin,normal){
    vector([x,y],2);vector(origin,3);vector(normal,3)
    const ray=F.map((f,i)=>f+R[i]*(x-w/2)/sx-U[i]*(y-h/2)/sy)
    const den=dot(ray,normal),t=dot(origin.map((q,i)=>q-cam.pos[i]),normal)/den
    if(Math.abs(den)<1e-9||!Number.isFinite(t)||t<=.05||t>1e6)throw Error('Grid point misses plane in front of camera')
    return cam.pos.map((q,i)=>q+t*ray[i])
  }
  const at=(x,y,d)=>plane(x,y,[0,0,-d],[0,0,1])
  const ground=(x,y,level=0)=>plane(x,y,[0,level,0],[0,1,0])
  const vanishing=dir=>{
    const d=dot(vector(dir,3),F)
    return Math.abs(d)<1e-9?null:[w/2+sx*dot(dir,R)/d,h/2-sy*dot(dir,U)/d]
  }
  return {at,ground,plane,project,vanishing}
}
// A contour starts with a point. Later entries are lines, quadratic or cubic Beziers.
// Subdivide in image space to preserve small features independently of world scale.
function flatten(path,tolerance=.4){
  if(!Array.isArray(path)||!path.length||!(tolerance>=.05&&tolerance<=8))throw Error('Invalid contour or pixel tolerance')
  const out=[vector(path[0],2)]
  function split(p,level){
    if(out.length>=2048)throw Error('Contour exceeds 2048 points')
    const [x,y]=p[0],[u,v]=p.at(-1),a=u-x,b=v-y
    const flat=p.slice(1,-1).every(([i,j])=>{
      const t=Math.max(0,Math.min(1,((i-x)*a+(j-y)*b)/(a*a+b*b||1)))
      return Math.hypot(i-x-t*a,j-y-t*b)<=tolerance
    })
    if(flat||level===12){out.push(p.at(-1));return}
    const left=[p[0]],right=[p.at(-1)]
    while(p.length>1){
      p=p.slice(1).map(([x,y],i)=>[(x+p[i][0])/2,(y+p[i][1])/2])
      left.push(p[0]);right.unshift(p.at(-1))
    }
    split(left,level+1);split(right,level+1)
  }
  for(const q of path.slice(1)){
    if(![2,4,6].includes(q?.length))throw Error('Expected line, quadratic or cubic contour')
    vector(q,q.length)
    const p=[out.at(-1)]
    for(let i=0;i<q.length;i+=2)p.push(q.slice(i,i+2))
    split(p,0)
  }
  return out
}
function drawing(camera,w,h,api,scene){
  const g=grid(camera,w,h)
  function path(points,d,tolerance){return flatten(points,tolerance).map(([x,y])=>g.at(x,y,d))}
  function panel(points,d,{depth=.25,holes=[],tolerance,...options}={}){
    if(!Number.isFinite(depth)||depth<=0)throw Error('Expected positive panel depth')
    const [x,y]=g.at(...points[0],d)
    const local=pts=>path(pts,d,tolerance).map(([a,b])=>[a-x,b-y])
    api.extrude(local(points),{corners:true,...options,holes:holes.map(local),depth,at:[x,y,-d-depth/2]})
  }
  function stroke(points,d,{tolerance,...options}={}){
    api.tube(path(points,d,tolerance),{sides:6,...options,smooth:false})
  }
  function moulding(points,d,{tolerance,...options}={}){
    api.moulding(path(points,d,tolerance),options)
  }
  function pin(name,target,world,tolerance=2){
    const pins=scene.pins??=[]
    if(typeof name!=='string'||!name.length||name.length>60||pins.some(p=>p.name===name)||pins.length>=128||!Number.isFinite(tolerance)||tolerance<=0)throw Error('Invalid or repeated grid pin')
    const p=g.project(world)
    if(!p)throw Error('Pin behind camera')
    vector(target,2)
    const delta=Math.hypot(p[0]-target[0],p[1]-target[1])
    pins.push({name,target:target.map((x,i)=>x/(i?h:w)),actual:p.map((x,i)=>x/(i?h:w)),delta,tolerance})
  }
  return {...g,path,panel,stroke,moulding,pin}
}
module.exports={grid,flatten,drawing}
