'use strict'
// What a person would notice at once in the finished thing, found without a picture.
const {bounds,app,add}=require('./geom.cjs')
function advise(scene){
  const out=[],parts=scene.parts,boxes=parts.map(p=>bounds([p])),name=g=>scene.groups[g]||'(no group)',all=bounds(parts),size=all.hi.map((x,i)=>x-all.lo[i]),place=Math.max(size[0],size[2])>60
  // Faces of two pieces on the same plane, over each other, in different colors: they flicker in the game.
  const faces=new Map(),flat=[];parts.forEach((p,i)=>{
    if(p.k!=='box'||p.a||scene.mats[p.m]?.mat==='Water')return
    for(let a=0;a<3;a++){const n=[p.r[a],p.r[3+a],p.r[6+a]],ax=n.findIndex(x=>Math.abs(x)>.9999);if(ax<0)continue;for(const s of [-1,1]){const c=add(p.p,app(p.r,[0,1,2].map(k=>k===a?s*p.size[a]/2:0))),side=s*Math.sign(n[ax]);if(ax===1&&side<0)continue;const k=ax+'|'+side+'|'+Math.round(c[ax]*200),b=boxes[i],o=[0,1,2].filter(x=>x!==ax);const f={i,ax,r:[b.lo[o[0]],b.hi[o[0]],b.lo[o[1]],b.hi[o[1]]]};const l=faces.get(k)??faces.set(k,[]).get(k);for(const g of l.slice(-60)){const w=Math.min(f.r[1],g.r[1])-Math.max(f.r[0],g.r[0]),h=Math.min(f.r[3],g.r[3])-Math.max(f.r[2],g.r[2]);if(w>.08&&h>.08&&w*h>.05&&parts[g.i].m!==p.m)flat.push([w*h,g.i,i])}l.push(f)}}
  })
  if(flat.length){const by={};for(const [a,i,j] of flat){const k=name(parts[i].g)+' ('+parts[i].m+') and '+name(parts[j].g)+' ('+parts[j].m+')';by[k]=(by[k]??0)+a}const top=Object.entries(by).sort((a,b)=>b[1]-a[1]);if(top[0][1]>.4)out.push(flat.length+' faces share a plane and will flicker: '+top.slice(0,3).map(x=>x[0]).join('; ')+'. Move one of each by 0.05')}
  // A photo of a place shows one side: without ground, trees stand on poles for whoever walks around it.
  if(scene.photo&&place&&!scene.land&&!parts.some(p=>p.k==="box"&&!p.a&&p.size[0]>=size[0]*.8&&p.size[2]>=size[2]*.8&&Math.abs(p.r[4])>.999&&Math.abs(p.p[1]+p.size[1]/2)<.05))out.push('no land: from other sides the trees and buildings stand on nothing. Put land under all that the photo hides, then look with --view side,top')
  // A group that touches neither the ground nor anything else.
  if(place){
    const G=new Map();parts.forEach((p,i)=>{const top=name(p.g).split('/')[0];const b=G.get(top)??G.set(top,{lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity]}).get(top);for(let a=0;a<3;a++){b.lo[a]=Math.min(b.lo[a],boxes[i].lo[a]);b.hi[a]=Math.max(b.hi[a],boxes[i].hi[a])}})
    const L=[...G],lost=L.filter(([n,b])=>!/cloud|garland|nuvem|bird|star|moon|sun|float/i.test(n)&&b.lo[1]>1.2&&(!scene.land||b.lo[1]>Math.max(...scene.land.H)+1)&&!L.some(([m,c])=>m!==n&&[0,1,2].every(a=>b.lo[a]<c.hi[a]+.3&&b.hi[a]>c.lo[a]-.3)))
    if(lost.length)out.push('in the air, touching nothing: '+lost.slice(0,5).map(([n,b])=>n+' (starts at '+Math.round(b.lo[1]*10)/10+')').join(', '))
    // Wide walls with nothing on them.
    const plain=parts.map((p,i)=>({p,i,f:p.k==='box'?Math.max(p.size[0]*p.size[1],p.size[2]*p.size[1]):0})).filter(q=>q.f>900&&q.p.size[1]>8&&!parts.some((o,j)=>j!==q.i&&o.g===q.p.g&&[0,1,2].every(a=>boxes[j].lo[a]<boxes[q.i].hi[a]+.2&&boxes[j].hi[a]>boxes[q.i].lo[a]-.2)))
    if(plain.length)out.push('large plain faces: '+[...new Set(plain.map(q=>name(q.p.g)))].slice(0,4).join(', ')+'. Add windows, posts, trim or stones')
  }
  // What the joints of the recipe could not settle by themselves.
  for(const t of scene.check??[])if(!out.some(x=>x.includes(t.split(/:| /)[0]+' (starts')))out.push(t)
  const mats=new Set(parts.map(p=>p.m)).size;if(parts.length>6&&mats<3)out.push('only '+mats+' material'+(mats>1?'s':'')+'. Three or more tones make it read better')
  const wide=parts.filter(p=>p.size&&Math.max(...p.size)>2048);if(wide.length)out.push(name(wide[0].g)+': a piece is '+Math.round(Math.max(...wide[0].size))+' studs long, and Roblox stops at 2048. Make it of several')
  const {cost}=require('./library.cjs'),c=cost(scene);if(c.triangles>6e5||c.pieces>6000||c.draws>220)out.push('heavy for a weak phone: '+c.pieces+' pieces, '+Math.round(c.triangles/1e3)+' thousand triangles, about '+c.draws+' draws. Try --phone, fewer copies or detail .5')
  out.cost=c
  return out
}
module.exports={advise}
