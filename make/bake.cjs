'use strict'
const im=require('./image.cjs'),R=require('./render.cjs')

// Find a fully observed square inside the group using the maximal-square
// recurrence. Mirror at tile boundaries so the extrapolation has no jumps.
function swatch(p,seen){
  const row=new Uint16Array(p.w+1)
  let size=0,x=0,y=0
  for(let j=0;j<p.h;j++){
    let prev=0
    for(let i=0;i<p.w;i++){
      const up=row[i+1]
      const n=row[i+1]=seen[j*p.w+i]?1+Math.min(prev,up,row[i]):0
      prev=up
      if(n>size){size=n;x=i;y=j}
    }
  }
  if(size<8)return null
  const a=im.crop(p,[x-size+1,y-size+1,x+1,y+1])
  return {...a,mirror:true}
}
function mirror(x){
  const r=x-2*Math.floor(x/2)
  return r>1?2-r:r
}
// One cropped texture per visible group. Pad silhouettes into unused texels
// for bilinear filtering without copying foreground objects onto rear walls.
function atlas(photo,indices,owner,group,extend,patches,horizonFill=false,verticalFill=false){
  const {w,h}=photo
  let l=w,t=h,r=-1,b=-1
  for(let i=0;i<indices.length;i++)if(indices[i]>=0&&owner[indices[i]]===group){
    const x=i%w,y=Math.floor(i/w)
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
  }
  if(r<0)return null
  const W=r-l+1,H=b-t+1,p=im.blank(W,H),seen=new Uint8Array(W*H),q=new Int32Array(W*H)
  let n=0
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const k=(t+j)*w+l+i,v=j*W+i
    if(indices[k]<0||owner[indices[k]]!==group)continue
    seen[v]=1;q[n++]=v
    for(let c=0;c<3;c++)p.rgb[v*3+c]=photo.rgb[k*3+c]
  }
  const tile=extend?swatch(p,seen):null
  const valid=n,source=tile?new Int32Array(W*H):null
  for(let i=0;i<n;i++){
    const v=q[i]
    for(const u of [v-W,v+W,v%W?v-1:-1,(v+1)%W?v+1:-1]){
      if(u<0||u>=seen.length||seen[u])continue
      if(tile)source[u]=seen[v]===1?v:source[v]
      seen[u]=2;q[n++]=u
      for(let c=0;c<3;c++)p.rgb[u*3+c]=p.rgb[v*3+c]
    }
  }
  const filled=tile&&patches?require('./patches.cjs').complete(p,seen,q,valid):0
  if(tile&&!filled){
    for(let i=valid;i<n;i++){
      const v=q[i],x=v%W,y=Math.floor(v/W)
      const a=Math.floor(mirror((x+.5)/tile.w)*tile.w),b=Math.floor(mirror((y+.5)/tile.h)*tile.h)
      const o=source[v],rx=2*(o%W)-x,ry=2*Math.floor(o/W)-y
      const reflected=ry*W+rx
      const use=rx>=0&&rx<W&&ry>=0&&ry<H&&seen[reflected]===1
      const blend=Math.min(.84,Math.hypot(x-o%W,y-Math.floor(o/W))/24)
      for(let c=0;c<3;c++)p.rgb[v*3+c]=use?p.rgb[3*reflected+c]:
        Math.round(tile.rgb[3*(b*tile.w+a)+c]*blend+p.rgb[o*3+c]*(1-blend))
    }
  }
  // For skies and sea, estimate a scanline from interior samples only.
  // Discard the silhouette rim and leave measured texels unchanged.
  if(horizonFill||verticalFill){
    const width=verticalFill?H:W,height=verticalFill?W:H
    const at=(x,y)=>verticalFill?x*W+y:y*W+x
    const rows=new Array(height)
    for(let y=0;y<height;y++){
      const samples=[]
      let span=0
      for(let x=0;x<width;x++){
        const v=at(x,y)
        span=seen[v]===1?span+1:0
        if(span>=17&&span%3===0)samples.push(at(x-8,y)*3)
      }
      if(samples.length>=3){
        samples.sort((a,b)=>p.rgb[a+1]-p.rgb[b+1])
        const m=samples[samples.length>>1]
        rows[y]=p.rgb.slice(m,m+3)
      }
    }
    for(let y=0;y<height;y++){
      const sum=[0,0,0];let total=0
      for(let j=Math.max(0,y-5);j<=Math.min(height-1,y+5);j++)if(rows[j]){
        const a=6-Math.abs(y-j);total+=a
        for(let c=0;c<3;c++)sum[c]+=rows[j][c]*a
      }
      if(total)for(let x=0;x<width;x++){
        const v=at(x,y)
        if(seen[v]!==1)
        for(let c=0;c<3;c++)p.rgb[v*3+c]=Math.round(sum[c]/total)
      }
    }
  }
  return {...p,l,t,tile,mirror:extend,filled}
}
// Optional distant sky cap. Fit only low-frequency vertex colours to
// unoccupied rays. Exclude silhouette pixels from the estimate.
function atmosphere(photo,I,T,cam,skyFloor=0){
  const {w,h,rgb}=photo,{R:X,U,F}=R.basis(cam),k=h/2/Math.tan(cam.fov*Math.PI/360)
  const nx=Math.min(128,Math.max(8,Math.round(w/12))),ny=Math.min(128,Math.max(8,Math.round(h/12)))
  let radius=10
  for(let i=0;i<T.V.length;i+=3)radius=Math.max(radius,Math.hypot(...cam.pos.map((v,c)=>v-T.V[i+c]))*1.25)
  const pos=[],uv=[],idx=[],r=Math.max(6,Math.ceil(Math.max(w/nx,h/ny)*1.2))
  for(let j=-5;j<=ny+5;j++)for(let i=-10;i<=nx+10;i++){
    const x=w*Math.max(0,Math.min(1,i/nx)),y=h*Math.max(0,Math.min(1,j/ny)),dir=F.map((f,c)=>f+((w*i/nx-w/2)*X[c]-(h*j/ny-h/2)*U[c])/k)
    const d=radius/Math.hypot(...dir)
    pos.push(...dir.map((v,c)=>cam.pos[c]+v*d))
    const sum=[0,0,0],sx=[0,0,0],sy=[0,0,0]
    let n=0,mx=0,my=0,xx=0,yy=0,xy=0
    for(let b=Math.max(1,Math.round(y)-r);b<=Math.min(h-2,y+r);b++)for(let a=Math.max(1,Math.round(x)-r);a<=Math.min(w-2,x+r);a++){
      const q=b*w+a
      if(rgb[3*q+1]<skyFloor||I[q]>=0||I[q-1]>=0||I[q+1]>=0||I[q-w]>=0||I[q+w]>=0)continue
      const weight=Math.exp(-2*((a-x)**2+(b-y)**2)/r**2)
      const u=(a-x)/r,v=(b-y)/r
      mx+=weight*u;my+=weight*v;xx+=weight*u*u;yy+=weight*v*v;xy+=weight*u*v
      for(let c=0;c<3;c++){
        const l=weight*R.LIN[rgb[3*q+c]]
        sum[c]+=l;sx[c]+=l*u;sy[c]+=l*v
      }
      n+=weight
    }
    // Weighted local plane with a small ridge term for one-sided samples.
    if(n>0){
      mx/=n;my/=n;xx=xx/n-mx*mx+.003;yy=yy/n-my*my+.003;xy=xy/n-mx*my
      const det=xx*yy-xy*xy
      for(let c=0;c<3;c++){
        const l=sum[c]/n,dx=sx[c]/n-mx*l,dy=sy[c]/n-my*l
        const adjust=(mx*(dx*yy-dy*xy)+my*(dy*xx-dx*xy))/det
        uv.push(Math.min(1,Math.max(0,l-Math.min(.07,Math.max(-.07,adjust)))))
      }
    }else uv.push(-1,-1,-1)
    const p=pos.length/3-1,s=nx+21
    if(j>-5&&i>-10)idx.push(p-s-1,p-1,p,p-s-1,p,p-s)
  }
  // Continue the sky behind silhouettes from neighbouring samples.
  // A constant fallback would become a halo as the camera moves.
  const stride=nx+21,total=uv.length/3,queue=[]
  for(let i=0;i<total;i++)if(uv[3*i]>=0)queue.push(i)
  if(!queue.length)for(let i=0;i<total;i++)uv.splice(i*3,3,.72,.76,.84)
  for(let i=0;i<queue.length;i++){
    const v=queue[i]
    for(const j of [v-stride,v+stride,v%stride?v-1:-1,(v+1)%stride?v+1:-1]){
      if(j<0||j>=total||uv[j*3]>=0)continue
      for(let c=0;c<3;c++)uv[3*j+c]=uv[3*v+c]
      queue.push(j)
    }
  }
  return {name:'Atmosphere',map:null,pos:Float32Array.from(pos),uv:Float32Array.from(uv),idx:Uint32Array.from(idx)}
}
// Summed-area sky mask. Split only mixed screen rectangles, intersecting
// their boundaries with 3D edges in homogeneous camera coordinates.
function silhouette(mask,w,h,project){
  const stride=w+1,s=new Uint32Array(stride*(h+1))
  for(let y=0;y<h;y++){
    let row=0
    for(let x=0;x<w;x++){
      if(mask[y*w+x]===-2)row++
      s[(y+1)*stride+x+1]=row+s[y*stride+x+1]
    }
  }
  function cut(poly,emit){
    let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity
    for(const p of poly){
      l=Math.min(l,p[3]);r=Math.max(r,p[3]);t=Math.min(t,p[4]);b=Math.max(b,p[4])
    }
    l=Math.floor(l+1e-6);t=Math.floor(t+1e-6);r=Math.ceil(r-1e-6);b=Math.ceil(b-1e-6)
    const L=Math.max(0,l),T=Math.max(0,t),R=Math.min(w,r),B=Math.min(h,b)
    const n=L<R&&T<B?s[B*stride+R]-s[T*stride+R]-s[B*stride+L]+s[T*stride+L]:0
    if(l>=w&&t>=0&&b<=h&&s[b*stride+w]-s[t*stride+w]-s[b*stride+w-1]+s[t*stride+w-1]===b-t)return
    if(!n){
      for(let i=2;i<poly.length;i++)emit(poly[0],poly[i-1],poly[i])
      return
    }
    if(n===(r-l)*(b-t))return
    const axis=r-l>b-t?3:4,m=axis===3?Math.floor((l+r)/2):Math.floor((t+b)/2)
    const low=[],high=[]
    let a=poly.at(-1)
    for(const p of poly){
      const u=(a[axis]-m)*a[5],v=(p[axis]-m)*p[5]
      if(u*v<0){
        const f=u/(u-v),q=project(...[0,1,2].map(j=>a[j]+f*(p[j]-a[j])))
        q[axis]=m
        low.push(q);high.push(q)
      }
      if(v<=0)low.push(p)
      if(v>=0)high.push(p)
      a=p
    }
    if(low.length>=3)cut(low,emit)
    if(high.length>=3)cut(high,emit)
  }
  return cut
}
function bake(scene,photo){
  const {w,h}=photo,cam=R.lensCam(scene.photo),T=R.triangles(scene)
  if(w*h>6000000||T.id.length>600000)throw Error('Use at most 6 MP and 600000 triangles for bake')
  const {I,F,R:X,U,k}=R.raster(T,cam,w,h,{buffers:false})
  const shown=new Uint8Array(T.id.length),owner=new Int32Array(T.id.length),groups=new Map()
  for(const i of I)if(i>=0)shown[i]=1
  for(let i=0;i<T.id.length;i++){
    const group=scene.parts[T.id[i]]?.g??0
    if(!groups.has(group))groups.set(group,[])
    groups.get(group).push(i);owner[i]=group
  }
  if(groups.size>128)throw Error('Use at most 128 groups for bake')
  const project=(x,y,z)=>{
    const a=x-cam.pos[0],b=y-cam.pos[1],c=z-cam.pos[2],dot=v=>a*v[0]+b*v[1]+c*v[2]
    const d=dot(F)
    return [x,y,z,w/2+dot(X)*k/d,h/2-dot(U)*k/d,d]
  }
  // Grow an optional sky matte from uncovered rays. Keep the original
  // visibility buffer for geometry and sky fitting. Only mask donors.
  let donors=I
  if(scene.look.skyMatte>0){
    donors=I.slice()
    const q=new Int32Array(I.length)
    let end=0
    const visit=i=>{
      if(i<0||i>=I.length||donors[i]===-2||photo.rgb[3*i+1]<scene.look.skyMatte)return
      donors[i]=-2;q[end++]=i
    }
    for(let i=0;i<I.length;i++)if(I[i]<0)visit(i)
    for(let j=0;j<end;j++){
      const i=q[j]
      if(i%w)visit(i-1)
      if((i+1)%w)visit(i+1)
      visit(i-w);visit(i+w)
    }
  }
  const cut=scene.look.cutSky&&donors!==I?silhouette(donors,w,h,project):null
  const parts=[]
  let count=0,texels=0
  for(const [g,list] of groups){
    const keep=Array.isArray(scene.look.skyKeep)&&scene.look.skyKeep.includes(scene.groups[g])
    const map=atlas(photo,keep?I:donors,owner,g,scene.look.extendTextures===true,scene.look.patchFill===true,Array.isArray(scene.look.horizonFill)&&scene.look.horizonFill.includes(scene.groups[g]),
      Array.isArray(scene.look.verticalFill)&&scene.look.verticalFill.includes(scene.groups[g]))
    if(map&&scene.look.pixelSampling)map.nearest=true
    if(map)texels+=map.w*map.h
    if(texels>24000000)throw Error('Combined texture area exceeds 24 MP')
    for(const painted of [true,false]){
      const tile=!painted&&map?.tile
      // Match the projected texel density of visible surfaces in this group.
      let depthSum=0,samples=0
      if(tile)for(const t of list)if(shown[t]){
        for(let j=t*9;j<t*9+9;j+=3){
          const d=(T.V[j]-cam.pos[0])*F[0]+(T.V[j+1]-cam.pos[1])*F[1]+(T.V[j+2]-cam.pos[2])*F[2]
          if(d>0){depthSum+=d;samples++}
        }
      }
      const density=samples?Math.max(4,Math.min(64,k*samples/depthSum)):12
      let axis=0
      const pos=[],uv=[],idx=[],seen=new Map()
      const vertex=(p,color)=>{
        const key=p[0]+' '+p[1]+' '+p[2]+(painted?'':tile?' '+axis:' '+color)
        if(!seen.has(key)){
          seen.set(key,pos.length/3);pos.push(p[0],p[1],p[2])
          if(painted)uv.push((p[3]-map.l)/map.w,(p[4]-map.t)/map.h)
          else if(tile)uv.push(p[axis===0?2:0]*density/tile.w,-p[axis===1?2:1]*density/tile.h)
          else uv.push(...color)
        }
        idx.push(seen.get(key))
      }
      // Split at the edge with the largest perspective interpolation error.
      const error=(a,b)=>Math.hypot(a[3]-b[3],a[4]-b[4])*Math.abs(a[5]-b[5])/(2*(a[5]+b[5]))
      function emit(a,b,c,color,depth=0){
        if(painted&&depth<12){
          const u=error(a,b),v=error(b,c),z=error(c,a)
          if(Math.max(u,v,z)>.14){
            if(v>u&&v>=z)[a,b,c]=[b,c,a]
            else if(z>u)[a,b,c]=[c,a,b]
            const m=project((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2)
            emit(a,m,c,color,depth+1);emit(m,b,c,color,depth+1);return
          }
        }
        if(++count>900000)throw Error('Too many subdivisions for bake')
        vertex(a,color);vertex(b,color);vertex(c,color)
      }
      for(const i of list){
        const j=i*9,V=T.V
        const a=project(V[j],V[j+1],V[j+2]),b=project(V[j+3],V[j+4],V[j+5]),c=project(V[j+6],V[j+7],V[j+8])
        // At grazing incidence, a few source texels can stretch over a
        // whole wall. Switch to world-space sampling below this cosine.
        let visible=shown[i]&&Math.min(a[5],b[5],c[5])>.05
        if(visible&&map?.tile&&scene.look.minFacing>0){
          const x=a[0]-cam.pos[0],y=a[1]-cam.pos[1],z=a[2]-cam.pos[2]
          const N=T.N
          visible=Math.abs(x*N[j]+y*N[j+1]+z*N[j+2])>=Math.hypot(x,y,z)*scene.look.minFacing
        }
        // Continue the same chart across occlusion boundaries. Reject centers
        // that would copy another visible face of the same group.
        if(!shown[i]&&map?.tile&&scene.look.continueCharts&&Math.min(a[5],b[5],c[5])>.05){
          const x=(a[3]+b[3]+c[3])/3,y=(a[4]+b[4]+c[4])/3
          const inside=x>=map.l&&x<map.l+map.w&&y>=map.t&&y<map.t+map.h
          const outside=(x<0||x>=w||y<0||y>=h)&&x>-.2*w&&x<1.2*w&&y>-.2*h&&y<1.2*h
          const j0=inside?I[Math.floor(y)*w+Math.floor(x)]:-1
          const dx=a[0]-cam.pos[0],dy=a[1]-cam.pos[1],dz=a[2]-cam.pos[2]
          const cosine=Math.abs(dx*T.N[j]+dy*T.N[j+1]+dz*T.N[j+2])/Math.hypot(dx,dy,dz)
          // Tiny triangles can win a single sample after Float32 rounding
          // or retessellation. Keep the chart for subpixel details.
          const tiny=Math.max(Math.abs(a[3]-x),Math.abs(b[3]-x),Math.abs(c[3]-x),Math.abs(a[4]-y),Math.abs(b[4]-y),Math.abs(c[4]-y))<8
          visible=!!(cut&&inside&&tiny)||(outside||inside&&j0>=0&&owner[j0]!==g)&&cosine>=Math.max(.42,scene.look.minFacing||0)
        }
        if(painted!==!!visible)continue
        if(tile){
          const n=T.N
          axis=Math.abs(n[j])>Math.abs(n[j+1])?0:1
          if(Math.abs(n[j+2])>Math.abs(n[j+axis]))axis=2
        }
        const color=painted?null:Array.from(T.C.subarray(3*i,3*i+3))
        if(cut&&!keep&&Math.min(a[5],b[5],c[5])>.05)cut([a,b,c],(u,v,w)=>emit(u,v,w,color))
        else emit(a,b,c,color)
      }
      if(idx.length)parts.push({name:(scene.groups[g]||scene.name)+(painted?' / photo':' / base'),map:painted?map:tile||null,
        pos:Float32Array.from(pos),uv:Float32Array.from(uv),idx:Uint32Array.from(idx)})
    }
  }
  if(scene.look.bakeSky===true&&I.some(i=>i<0)){
    const sky=atmosphere(photo,I,T,cam,scene.look.skyFloor)
    if(scene.look.skyTexture){
      // Use a smooth sky estimate behind occluders, with observed detail
      // only on rays that actually reach the sky after silhouette clipping.
      if(texels+w*h>24000000)throw Error('Combined texture area exceeds 24 MP')
      const m=preview({parts:[sky],cam,report:{w,h,triangles:sky.idx.length/3}},scene.look.sky)
      m.l=m.t=0
      const final=buffers(parts,cam,w,h,count)
      for(let i=0;i<I.length;i++){
        const t=final.I[i]
        if(t>=0){
          // Reassign newly exposed texels after clipping, using the final
          // depth winner rather than the original triangle ownership.
          const p=parts[final.id[t]].map,x=i%w-p?.l,y=Math.floor(i/w)-p?.t
          if(p?.nearest&&x>=0&&y>=0&&x<p.w&&y<p.h){
            for(let c=0;c<3;c++)p.rgb[(y*p.w+x)*3+c]=photo.rgb[i*3+c]
          }
          continue
        }
        for(let c=0;c<3;c++)m.rgb[i*3+c]=photo.rgb[i*3+c]
      }
      const coords=new Float32Array(sky.pos.length/3*2)
      for(let i=0;i<sky.pos.length;i+=3){
        const p=project(...sky.pos.subarray(i,i+3))
        coords[i/3*2]=(p[3]-m.l)/m.w;coords[i/3*2+1]=(p[4]-m.t)/m.h
      }
      m.nearest=!!scene.look.pixelSampling
      sky.map=m;sky.uv=coords;texels+=m.w*m.h
    }
    parts.push(sky);count+=sky.idx.length/3
  }
  const report={w,h,triangles:count,filled:parts.reduce((n,p)=>n+(p.map?.filled||0),0),textures:parts.filter(p=>p.map).length,texels,groups:groups.size}
  return {parts,report,cam}
}
function encode({parts,report:{w,h},cam}){
  const {R:X,U,F}=R.basis(cam)
  const j={asset:{version:'2.0',generator:'RTKX Plus'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],accessors:[],materials:[],
    extensionsUsed:['KHR_materials_unlit'],bufferViews:[],buffers:[],cameras:[{type:'perspective',perspective:{aspectRatio:w/h,yfov:cam.fov*Math.PI/180,znear:.05}}]}
  const bin=[]
  let size=0
  function view(arr){
    const b=Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength),pad=(4-b.length%4)%4
    bin.push(b,Buffer.alloc(pad))
    const id=j.bufferViews.push({buffer:0,byteOffset:size,byteLength:b.length})-1
    size+=b.length+pad;return id
  }
  function accessor(arr,n,bounds=false){
    const a={bufferView:view(arr),componentType:n===1?5125:5126,type:n===1?'SCALAR':'VEC'+n,count:arr.length/n}
    if(bounds){
      a.min=[Infinity,Infinity,Infinity];a.max=a.min.map(x=>-x)
      arr.forEach((x,i)=>{const c=i%3;a.min[c]=Math.min(a.min[c],x);a.max[c]=Math.max(a.max[c],x)})
    }
    return j.accessors.push(a)-1
  }
  for(const {name,map,pos,uv,idx} of parts){
    const attributes={POSITION:accessor(pos,3,true)},pbr={metallicFactor:0,roughnessFactor:1}
    if(map){
      j.images??=[];j.textures??=[];j.samplers??=[{wrapS:33071,wrapT:33071,magFilter:9729,minFilter:9729}]
      if(map.mirror&&!j.samplers[1])j.samplers.push({wrapS:33648,wrapT:33648,magFilter:9729,minFilter:9729})
      if(map.nearest){
        if(!j.samplers[1])j.samplers.push({wrapS:33648,wrapT:33648,magFilter:9729,minFilter:9729})
        if(!j.samplers[2])j.samplers.push({wrapS:33071,wrapT:33071,magFilter:9728,minFilter:9728})
        if(map.mirror&&!j.samplers[3])j.samplers.push({wrapS:33648,wrapT:33648,magFilter:9728,minFilter:9728})
      }
      const source=j.images.push({name,mimeType:'image/png',bufferView:view(im.png(map))})-1
      pbr.baseColorTexture={index:j.textures.push({source,sampler:(map.nearest?2:0)+(map.mirror?1:0)})-1}
      attributes.TEXCOORD_0=accessor(uv,2)
    }else attributes.COLOR_0=accessor(uv,3)
    const material=j.materials.push({name,doubleSided:true,pbrMetallicRoughness:pbr,extensions:{KHR_materials_unlit:{}}})-1
    const mesh=j.meshes.push({name,primitives:[{attributes,indices:accessor(idx,1),material}]})-1
    j.nodes.push({name,mesh})
  }
  j.nodes.push({name:'Reference camera',camera:0,matrix:[...X,0,...U,0,...F.map(x=>-x),0,...cam.pos,1]})
  j.scenes[0].nodes=j.nodes.map((_,i)=>i)
  j.buffers.push({byteLength:size})
  const json=Buffer.from(JSON.stringify(j)),n=(json.length+3)&~3
  const head=Buffer.alloc(20),tail=Buffer.alloc(8)
  ;[0x46546c67,2,28+n+size,n,0x4e4f534a].forEach((x,i)=>head.writeUInt32LE(x,i*4))
  tail.writeUInt32LE(size);tail.writeUInt32LE(0x004e4942,4)
  return Buffer.concat([head,json,Buffer.alloc(n-json.length,32),tail,...bin])
}
// Draw the same mesh data written to GLB. Only the empty background
// uses the environment gradient. No source photograph is needed here.
function buffers(parts,cam,w,h,triangles){
  const V=new Float32Array(triangles*9),id=new Int32Array(triangles),first=[]
  let n=0
  parts.forEach(({pos,idx},p)=>{
    first.push(n)
    for(let i=0;i<idx.length;i++){
      const v=idx[i]*3
      V[n*3]=pos[v];V[n*3+1]=pos[v+1];V[n*3+2]=pos[v+2]
      id[Math.floor(n/3)]=p;n++
    }
  })
  return {...R.raster({V,id},cam,w,h),id,first}
}
function preview({parts,cam,report:{w,h,triangles}},sky){
  const {I,B1,B2,id,first}=buffers(parts,cam,w,h,triangles)
  const out=im.blank(w,h),colors=sky.map(s=>R.hex(s).map(R.srgb))
  for(let i=0;i<I.length;i++){
    const t=I[i],o=i*3
    if(t<0){
      const v=i/(w*h)
      for(let c=0;c<3;c++)out.rgb[o+c]=Math.round(colors[0][c]*(1-v)+colors[1][c]*v)
      continue
    }
    const p=id[t],{idx,map,uv}=parts[p],k=3*t-first[p],stride=map?2:3
    const a=B1[i],b=B2[i],get=j=>uv[idx[k]*stride+j]*(1-a-b)+uv[idx[k+1]*stride+j]*a+uv[idx[k+2]*stride+j]*b
    if(!map){for(let c=0;c<3;c++)out.rgb[o+c]=R.srgb(get(c));continue}
    const x=Math.min(map.w-1,Math.max(0,(map.mirror?mirror(get(0)):get(0))*map.w-.5)),y=Math.min(map.h-1,Math.max(0,(map.mirror?mirror(get(1)):get(1))*map.h-.5))
    if(map.nearest){
      const j=3*(Math.round(y)*map.w+Math.round(x))
      for(let c=0;c<3;c++)out.rgb[o+c]=map.rgb[j+c]
      continue
    }
    const X=Math.floor(x),Y=Math.floor(y),u=x-X,v=y-Y
    const m=3*(Y*map.w+X),r=X+1<map.w?3:0,s=Y+1<map.h?3*map.w:0
    for(let c=0;c<3;c++){
      const j=m+c,q=map.rgb
      out.rgb[o+c]=Math.round((q[j]*(1-u)+q[j+r]*u)*(1-v)+(q[j+s]*(1-u)+q[j+s+r]*u)*v)
    }
  }
  return out
}
module.exports={bake,encode,preview,buffers}
