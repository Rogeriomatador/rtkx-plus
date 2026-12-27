'use strict'
// Draws a scene in plain Node: no Blender, no Studio, no graphics card. Sun shadows, sky light, materials with relief,
// metal that mirrors its surroundings, water that mirrors the scene and lets the bottom through, fog and a soft glow.
// Every pixel also knows which piece made it, so a comparison can say the name of what is wrong.
const {mid,mul,add,app,taken,over}=require('./geom.cjs'),{tile,sample,roughOf,noise}=require('./surface.cjs')
const rad=Math.PI/180
const lin=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4,LIN=Float32Array.from({length:256},(_,i)=>lin(i/255))
const srgb=x=>x<=0?0:x>=1?255:Math.round((x<=.0031308?x*12.92:1.055*x**(1/2.4)-.055)*255)
const hex=h=>[1,3,5].map(i=>LIN[parseInt(h.slice(i,i+2),16)])
const METAL=new Set(['Metal','Foil','DiamondPlate','CorrodedMetal'])
const CUBE=(()=>{const f=[];for(const [n,u,w] of [[[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[0,0,1],[1,0,0]],[[0,-1,0],[1,0,0],[0,0,1]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[0,1,0],[1,0,0]]]){const p=(a,b)=>[0,1,2].map(i=>(n[i]+u[i]*a+w[i]*b)/2);f.push([p(-1,-1),p(1,-1),p(1,1)],[p(-1,-1),p(1,1),p(-1,1)])}return f})()
// Tall at +Z, as a WedgePart.
const WEDGE=(()=>{const a=[-.5,-.5,-.5],b=[.5,-.5,-.5],c=[-.5,-.5,.5],d=[.5,-.5,.5],e=[-.5,.5,.5],f=[.5,.5,.5];return [[a,b,d],[a,d,c],[c,d,f],[c,f,e],[a,e,f],[a,f,b],[a,c,e],[b,f,d]]})()
const round=(sides)=>{const t=[],n=[];const P=(i,y)=>{const a=i/sides*2*Math.PI;return [Math.sin(a)/2,y,Math.cos(a)/2]},N=i=>{const a=i/sides*2*Math.PI;return [Math.sin(a),0,Math.cos(a)]};for(let i=0;i<sides;i++){t.push([P(i,-.5),P(i+1,-.5),P(i+1,.5)],[P(i,-.5),P(i+1,.5),P(i,.5)]);n.push([N(i),N(i+1),N(i+1)],[N(i),N(i+1),N(i)]);t.push([[0,.5,0],P(i,.5),P(i+1,.5)],[[0,-.5,0],P(i+1,-.5),P(i,-.5)]);n.push(null,null)}return {t,n}}
const sphere=(a,b)=>{const t=[],n=[],P=(i,j)=>{const u=i/a*2*Math.PI,v=j/b*Math.PI;return [Math.sin(u)*Math.sin(v)/2,-Math.cos(v)/2,Math.cos(u)*Math.sin(v)/2]};for(let j=0;j<b;j++)for(let i=0;i<a;i++){const q=[P(i,j),P(i+1,j),P(i+1,j+1),P(i,j+1)];if(j)t.push([q[0],q[1],q[2]]),n.push([q[0],q[1],q[2]]);if(j<b-1)t.push([q[0],q[2],q[3]]),n.push([q[0],q[2],q[3]])}return {t,n}}
const SHAPES={box:{t:CUBE,n:[]},wedge:{t:WEDGE,n:[]},cyl8:round(10),cyl:round(24),ball8:sphere(10,6),ball:sphere(20,12)}
const hexOf=x=>typeof x==='string'?hex(x):x
// The ground with a point between every two, on a soft curve: shores and hills are round, as real terrain is.
function gentle(l){
  const {nx,nz}=l,X=nx*2,Z=nz*2,q=(i,j)=>l.H[Math.max(0,Math.min(nz,j))*(nx+1)+Math.max(0,Math.min(nx,i))],H=new Float64Array((X+1)*(Z+1)),K=new Array((X+1)*(Z+1))
  for(let j=0;j<=nz;j++)for(let i=0;i<=X;i++)H[j*2*(X+1)+i]=i%2?mid(q((i>>1)-1,j),q(i>>1,j),q((i>>1)+1,j),q((i>>1)+2,j)):q(i>>1,j)
  const h=(i,j)=>H[Math.max(0,Math.min(Z,j))*(X+1)+i];for(let j=1;j<Z;j+=2)for(let i=0;i<=X;i++)H[j*(X+1)+i]=mid(h(i,j-3),h(i,j-1),h(i,j+1),h(i,j+3))
  for(let j=0;j<=Z;j++)for(let i=0;i<=X;i++)K[j*(X+1)+i]=l.K[(j>>1)*(nx+1)+(i>>1)]
  return {...l,nx:X,nz:Z,sx:l.sx/2,sz:l.sz/2,H,K}
}
// A list of triangles that grows without copying one by one.
class Pile{
  constructor(n=4096){this.n=0;this.room=n;this.V=new Float64Array(n*9);this.N=new Float32Array(n*9);this.C=new Float32Array(n*3);this.id=new Int32Array(n);this.kind=new Uint8Array(n)}
  grow(k){if(this.n+k<=this.room)return;let m=this.room;while(this.n+k>m)m*=2;for(const [a,s,T] of [['V',9,Float64Array],['N',9,Float32Array],['C',3,Float32Array],['id',1,Int32Array],['kind',1,Uint8Array]]){const b=new T(m*s);b.set(this[a].subarray(0,this.n*s));this[a]=b}this.room=m}
  push(a,b,c,na,nb,nc,col,part,kind=0){
    if(this.n===this.room)this.grow(1);const i=this.n++,v=i*9,V=this.V,N=this.N
    V[v]=a[0];V[v+1]=a[1];V[v+2]=a[2];V[v+3]=b[0];V[v+4]=b[1];V[v+5]=b[2];V[v+6]=c[0];V[v+7]=c[1];V[v+8]=c[2]
    N[v]=na[0];N[v+1]=na[1];N[v+2]=na[2];N[v+3]=nb[0];N[v+4]=nb[1];N[v+5]=nb[2];N[v+6]=nc[0];N[v+7]=nc[1];N[v+8]=nc[2]
    this.C[i*3]=col[0];this.C[i*3+1]=col[1];this.C[i*3+2]=col[2];this.id[i]=part;this.kind[i]=kind
  }
  end(){const n=this.n;return {V:this.V.subarray(0,n*9),N:this.N.subarray(0,n*9),C:this.C.subarray(0,n*3),id:this.id.subarray(0,n),kind:this.kind.subarray(0,n)}}
}
const clip1=x=>x<0?0:x>1?1:x
// Triangles of the whole scene, once. Views and shadows read the same list.
function triangles(scene,{fast=false}={}){
  const T=new Pile(),tone={},parts=scene.parts,UP=[0,1,0]
  const paint=(m,t)=>{const k=m+'|'+(t?Math.round(t*100):0);return tone[k]??=hex(scene.mats[m].hex).map(x=>clip1(x*(1+(t??0)*2.1)))}
  parts.forEach((p,i)=>{
    const col=paint(p.m,p.tone)
    if(p.form){
      const F=scene.forms[p.form],[sx,sy,sz]=p.s,r=p.r,n=F.v.length/3,W=new Float64Array(n*3),M=new Float32Array(n*3),o=T.n,k=F.f.length/3
      for(let j=0;j<n;j++){const x=F.v[j*3]*sx,y=F.v[j*3+1]*sy,z=F.v[j*3+2]*sz;W[j*3]=p.p[0]+r[0]*x+r[1]*y+r[2]*z;W[j*3+1]=p.p[1]+r[3]*x+r[4]*y+r[5]*z;W[j*3+2]=p.p[2]+r[6]*x+r[7]*y+r[8]*z
        if(!fast){const a=F.n[j*3]/sx,b=F.n[j*3+1]/sy,c=F.n[j*3+2]/sz,l=Math.hypot(a,b,c)||1;M[j*3]=(r[0]*a+r[1]*b+r[2]*c)/l;M[j*3+1]=(r[3]*a+r[4]*b+r[5]*c)/l;M[j*3+2]=(r[6]*a+r[7]*b+r[8]*c)/l}}
      T.grow(k);T.n+=k
      for(let j=0;j<k;j++){const t=o+j,q=1+F.c[j]*2.1;for(let c=0;c<3;c++){const a=F.f[j*3+c]*3,b=t*9+c*3;T.V[b]=W[a];T.V[b+1]=W[a+1];T.V[b+2]=W[a+2];T.N[b]=M[a];T.N[b+1]=M[a+1];T.N[b+2]=M[a+2]}T.C[t*3]=clip1(col[0]*q);T.C[t*3+1]=clip1(col[1]*q);T.C[t*3+2]=clip1(col[2]*q);T.id[t]=i}
      return
    }
    if(p.k==='mesh'){
      const n=p.v.length/3,W=Array(n);for(let k=0;k<n;k++)W[k]=add(p.p,app(p.r,[p.v[k*3],p.v[k*3+1],p.v[k*3+2]]))
      if(fast){for(let k=0;k<p.f.length;k+=3)T.push(W[p.f[k]],W[p.f[k+1]],W[p.f[k+2]],UP,UP,UP,col,i);return}
      const face=[],near=p.smooth?Math.cos(p.smooth*rad):2,spots=new Map(),key=k=>Math.round(W[k][0]*2e3)+','+Math.round(W[k][1]*2e3)+','+Math.round(W[k][2]*2e3)
      for(let k=0;k<p.f.length;k+=3){const [a,b,c]=[W[p.f[k]],W[p.f[k+1]],W[p.f[k+2]]],u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],w=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],q=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],l=Math.hypot(...q);face.push(l>1e-12?[q[0]/l,q[1]/l,q[2]/l,l]:null);if(p.smooth&&l>1e-12)for(const j of [0,1,2]){const s=key(p.f[k+j]);(spots.get(s)??spots.set(s,[]).get(s)).push(k/3)}}
      for(let k=0;k<p.f.length;k+=3){const f=face[k/3];if(!f)continue;const nn=[0,1,2].map(j=>{if(!p.smooth)return f;let s=[0,0,0];for(const g of spots.get(key(p.f[k+j]))){const h=face[g];if(h[0]*f[0]+h[1]*f[1]+h[2]*f[2]>=near)for(const a of [0,1,2])s[a]+=h[a]*h[3]}const l=Math.hypot(...s)||1;return s.map(x=>x/l)});T.push(W[p.f[k]],W[p.f[k+1]],W[p.f[k+2]],nn[0],nn[1],nn[2],p.paint?hexOf(p.paint[k/3]):col,i)}
      return
    }
    const [w,h,d]=p.size,g=p.k==='cyl'||p.k==='ball'?SHAPES[p.k+(fast||parts.length>400&&Math.max(w,h)<.6?'8':'')]:SHAPES[p.k],r=p.r
    if(!g)throw Error('unknown solid '+p.k)
    g.t.forEach((t,k)=>{
      const q=t.map(v=>{const k=p.ray?1+((p.top??1)-1)*(v[1]+.5):1;return add(p.p,app(r,[v[0]*w*k,v[1]*h,v[2]*d*k]))});let nn=g.n[k]
      if(nn)nn=nn.map(v=>{const x=app(r,[v[0]/(w||1),v[1]/(h||1),v[2]/(d||1)]),l=Math.hypot(...x)||1;return x.map(a=>a/l)})
      else{const u=[0,1,2].map(a=>q[1][a]-q[0][a]),s=[0,1,2].map(a=>q[2][a]-q[0][a]),x=[u[1]*s[2]-u[2]*s[1],u[2]*s[0]-u[0]*s[2],u[0]*s[1]-u[1]*s[0]],l=Math.hypot(...x);if(l<1e-12)return;const m=x.map(a=>a/l);nn=[m,m,m]}
      T.push(q[0],q[1],q[2],nn[0],nn[1],nn[2],col,i)
    })
  })
  if(scene.land){
    const {nx,nz,sx,sz,x0,z0,H,kinds,K}=fast||scene.land.nx*scene.land.nz>3e4?scene.land:gentle(scene.land),at=(i,j)=>[x0+i*sx,H[j*(nx+1)+i],z0+j*sz],nm=(i,j)=>{const a=Math.max(0,i-1),b=Math.min(nx,i+1),c=Math.max(0,j-1),d=Math.min(nz,j+1),x=(H[j*(nx+1)+a]-H[j*(nx+1)+b])/((b-a)*sx),z=(H[c*(nx+1)+i]-H[d*(nx+1)+i])/((d-c)*sz),l=Math.hypot(x,1,z);return [x/l,1/l,z/l]}
    for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const k=K[j*(nx+1)+i],c=paint(kinds[k],((i*7919+j*104729)%97/97-.5)*.03),a=at(i,j),b=at(i+1,j),d=at(i,j+1),e=at(i+1,j+1);T.push(a,d,e,nm(i,j),nm(i,j+1),nm(i+1,j+1),c,-1,k);T.push(a,e,b,nm(i,j),nm(i+1,j+1),nm(i+1,j),c,-1,k)}
  }
  return T.end()
}
// cam: {pos, dir, up, fov (vertical degrees)} or {pos,to,fov}. ortho: height seen, for shadows and flat views.
function basis(cam){
  if(cam.axes)return cam.axes
  const f=cam.dir??[cam.to[0]-cam.pos[0],cam.to[1]-cam.pos[1],cam.to[2]-cam.pos[2]],l=Math.hypot(...f),F=f.map(x=>x/l),U=cam.up??(Math.abs(F[1])>.999?[0,0,-1]:[0,1,0]),c=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
  let R=c(F,U);const q=Math.hypot(...R);R=R.map(x=>x/q);return {F,R,U:c(R,F)}
}
// above: nothing under this height is drawn, for the mirror of the water.
function raster(T,cam,w,h,{skip,buffers=true,above}={}){
  const {F,R,U}=basis(cam),[px,py,pz]=cam.pos,n=T.id.length,Z=new Float32Array(w*h).fill(Infinity),I=new Int32Array(w*h).fill(-1),B1=buffers&&new Float32Array(w*h),B2=buffers&&new Float32Array(w*h)
  const O=cam.ortho,k=O?h/O:h/2/Math.tan(cam.fov/2*rad),near=O?-Infinity:.05,x0=w*(cam.cx??.5),y0=h*(cam.cy??.5),V=T.V,cut=above!==undefined
  const X=new Float64Array(4),Y=new Float64Array(4),D=new Float64Array(4),P=new Float64Array(12),bw=new Float64Array(12),wy=new Float64Array(4)
  for(let t=0;t<n;t++){
    if(skip&&skip(T.id[t]))continue
    const o=t*9;let front=0
    if(cut&&V[o+1]<above&&V[o+4]<above&&V[o+7]<above)continue
    for(let j=0;j<3;j++){const x=V[o+j*3]-px,y=V[o+j*3+1]-py,z=V[o+j*3+2]-pz;P[j*3]=x*R[0]+y*R[1]+z*R[2];P[j*3+1]=x*U[0]+y*U[1]+z*U[2];P[j*3+2]=x*F[0]+y*F[1]+z*F[2];if(P[j*3+2]>near)front++}
    if(!front)continue
    let m=3
    if(front===3){for(let j=0;j<3;j++){const q=O?1:1/P[j*3+2];X[j]=x0+P[j*3]*k*q;Y[j]=y0-P[j*3+1]*k*q;D[j]=O?P[j*3+2]:q;bw[j*3]=j===0?1:0;bw[j*3+1]=j===1?1:0;bw[j*3+2]=j===2?1:0}}
    else{ // cut by the near plane
      m=0
      for(let j=0;j<3;j++){const a=j*3,b=(j+1)%3*3,za=P[a+2],zb=P[b+2],put=(x,y,z,u)=>{X[m]=x0+x*k/z;Y[m]=y0-y*k/z;D[m]=1/z;for(let c=0;c<3;c++)bw[m*3+c]=(c===j?1-u:0)+(c===(j+1)%3?u:0);m++}
        if(za>near)put(P[a],P[a+1],za,0)
        if(za>near!==zb>near){const u=(near+1e-6-za)/(zb-za);put(P[a]+(P[b]-P[a])*u,P[a+1]+(P[b+1]-P[a+1])*u,near+1e-6,u)}}
    }
    if(cut)for(let j=0;j<m;j++)wy[j]=V[o+1]*bw[j*3]+V[o+4]*bw[j*3+1]+V[o+7]*bw[j*3+2]
    for(let s=1;s<m-1;s++){
      const a=0,b=s,c=s+1,ax=X[a],ay=Y[a],bx=X[b],by=Y[b],cx=X[c],cy=Y[c],A=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
      if(A===0||A!==A)continue
      let y1=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),y2=Math.min(h-1,Math.floor(Math.max(ay,by,cy)-.5));if(y1>y2)continue
      const xa=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),xb=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)-.5));if(xa>xb)continue
      const iA=1/A,dw1x=(cy-ay)*iA,dw1y=-(cx-ax)*iA,dw2x=-(by-ay)*iA,dw2y=(bx-ax)*iA
      for(let y=y1;y<=y2;y++){
        const qy=y+.5-ay
        let u=(xa+.5-ax)*dw1x+qy*dw1y,v=(xa+.5-ax)*dw2x+qy*dw2y,i=y*w+xa
        for(let x=xa;x<=xb;x++,i++,u+=dw1x,v+=dw2x){
          if(u<0||v<0||u+v>1)continue
          const g=1-u-v,d=D[a]*g+D[b]*u+D[c]*v,z=O?d:1/d
          if(z<Z[i]){const q=O?1:z,wa=O?g:D[a]*g*q,wb=O?u:D[b]*u*q,wc=O?v:D[c]*v*q;if(cut&&wy[a]*wa+wy[b]*wb+wy[c]*wc<above)continue
            Z[i]=z;I[i]=t;if(buffers){B1[i]=bw[a*3+1]*wa+bw[b*3+1]*wb+bw[c*3+1]*wc;B2[i]=bw[a*3+2]*wa+bw[b*3+2]*wb+bw[c*3+2]*wc}}
        }
      }
    }
  }
  return {Z,I,B1,B2,F,R,U,k}
}
const sunDir=([az,el])=>[Math.sin(az*rad)*Math.cos(el*rad),Math.sin(el*rad),Math.cos(az*rad)*Math.cos(el*rad)]
const smooth=(a,b,x)=>{const t=clip1((x-a)/(b-a));return t*t*(3-2*t)}
// Prepared once for a scene: triangles, sun shadow, materials.
function prepare(scene,{shadow=2048}={}){
  const T=triangles(scene),L=scene.look,S=sunDir(L.sun),mats=scene.parts.map(p=>scene.mats[p.m]),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
  for(let i=0;i<T.V.length;i++){const a=i%3;if(T.V[i]<lo[a])lo[a]=T.V[i];if(T.V[i]>hi[a])hi[a]=T.V[i]}
  const mid=lo.map((x,i)=>(x+hi[i])/2),R=Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])/2||1
  const see=scene.parts.map((p,i)=>!!p.a||mats[i].mat==='Water'),clear=i=>i>=0&&(see[i]||mats[i].mat==='Neon')
  const P={scene,T,S,mats,lo,hi,mid,R,see,suns:[]}
  // One shadow for everything and, when the scene is wide, a sharper one for what matters.
  const cast=(c,r)=>{const cam={pos:c.map((x,i)=>x+S[i]*R*2.2),to:c,ortho:r*2.02};P.suns.push({cam,axes:basis(cam),size:shadow,r,k:shadow/cam.ortho,map:raster(T,cam,shadow,shadow,{skip:clear,buffers:false}).Z})}
  if(shadow){const near=heart(P);if(near){const a=[1e9,1e9,1e9],b=[-1e9,-1e9,-1e9];near.forEach((x,i)=>{const k=i%3;if(x<a[k])a[k]=x;if(x>b[k])b[k]=x});const r=Math.hypot(...a.map((x,i)=>b[i]-x))/2;if(r*1.5<R)cast(a.map((x,i)=>(x+b[i])/2),r*1.2)}cast(mid,R)}
  P.lamps=scene.parts.map((p,i)=>p.light&&{p:p.p,range:p.light[0],power:p.light[1]??1,c:hex(mats[i].hex)}).filter(Boolean).slice(0,60)
  // How each piece takes its material: its own axes, so a leaning plank keeps its grain.
  P.skin=scene.parts.map((p,i)=>{
    const m=mats[i].mat,t=tile(m),r=p.r,s=p.size,o={t,metal:METAL.has(m),rough:roughOf(m),leaf:!!p.form&&m==='LeafyGrass',free:p.k==='mesh'||p.k==='ball',turn:p.k==='cyl',swap:[0,0,0],flip:[1,1,1],off:0,bump:p.form&&m==='LeafyGrass'?.3:1,tiles:p.k==='mesh'&&(m==='ClayRoofTiles'||m==='RoofShingles')}
    if(!t)return o
    const long=m==='Wood'||m==='WoodPlanks',roof=m==='ClayRoofTiles'||m==='RoofShingles'
    if(p.k==='box'||p.k==='wedge')for(let a=0;a<3;a++){const [u,v]=[[2,1],[0,2],[0,1]][a];if(long)o.swap[a]=s[u]>s[v]?1:0;else if(roof){o.swap[a]=Math.abs(r[3+u])>Math.abs(r[3+v])+.05?1:0;o.flip[a]=r[3+(o.swap[a]?u:v)]>0?-1:1}else o.flip[a]=v===1?-1:1}
    if(long&&p.k==='box'){o.off=((i*7919)%97)/97*t.studs;if(Math.min(s[0],s[1],s[2])<1.4&&m==='WoodPlanks')o.t=tile('Wood')}
    return o
  })
  P.skinLand=scene.land?scene.land.kinds.map(k=>{const m=scene.mats[k].mat;return {t:tile(m),rough:roughOf(m),metal:false,free:true,world:true,swap:[0,0,0],flip:[1,1,1],off:0,bump:1,leaf:false}}):[]
  P.ground=hex(scene.land?scene.mats[scene.land.kinds[0]].hex:L.sky[1])
  return P
}
// The sky in a direction: colors, sun, clouds. rough blurs what a dull surface would mirror.
function heaven(L,S,cover,d,rough=0,sun=true){
  const y=d[1],t=y<=0?0:Math.sqrt(Math.min(1,y)),out=[L.b[0]+(L.a[0]-L.b[0])*t,L.b[1]+(L.a[1]-L.b[1])*t,L.b[2]+(L.a[2]-L.b[2])*t],s=Math.max(0,d[0]*S[0]+d[1]*S[1]+d[2]*S[2])
  if(y<0&&L.floor){const g=smooth(0,-.3,y)*.8;for(let a=0;a<3;a++)out[a]+=(L.floor[a]-out[a])*g}
  if(cover>0&&y>.012){
    // Heaps of vapor: a bent noise gives the outline, a second look towards the sun says which side is in the shade.
    const k=1/(y+.14),X=d[0]*k*1.35+40.3,Z=d[2]*k*1.35+17.7,fine=rough>.3?0:1,f=(x,z)=>{const u=x/16,v=z/16,b=noise(u,v,20,20,31)*.55+noise(u,v,40,40,37)*.25,p=u+(b-.4)*.035,q=v+(noise(u,v,22,22,41)-.5)*.045;return noise(p,q,14,14,3)*.52+noise(p,q,28,28,5)*.26+noise(p,q,60,60,7)*.14+(fine?noise(p,q,130,130,9)*.07+noise(p,q,270,270,11)*.035:.05)},v=f(X,Z),lo=.7-cover*.44,c=smooth(lo,lo+.17,v)*smooth(.012,.13,y)*(1-rough*.4)
    if(c>0){const e=f(X+S[0]*.55,Z+S[2]*.55),deep=clip1((e-lo)*2.6),lit=Math.exp(-deep*1.15)*(.86+.14*smooth(lo+.3,lo,v)),rim=(1-c)*s**5*.9;for(let a=0;a<3;a++){const g=L.a[a]*.3+L.b[a]*.36+L.light[a]*.08;out[a]+=((g+(L.light[a]*.95+.05-g)*lit)*L.high*1.02+rim*L.light[a]-out[a])*Math.min(.97,c)}}
  }
  if(L.stars&&y>-.2){const u=d[0]*90+d[2]*57,v=y*140,h=Math.sin(Math.floor(u*2)*127.1+Math.floor(v*2)*311.7)*43758.5,q=h-Math.floor(h);if(q>.9965)for(let a=0;a<3;a++)out[a]+=.5+(q-.9965)*140}
  if(sun){const p=L.power,g=s**14*.13*p,q=(rough>.2?0:s**1400*9)+s**180*.5*(1-rough);out[0]+=(g+q)*L.light[0];out[1]+=(g*.86+q)*L.light[1];out[2]+=(g*.64+q)*L.light[2]}
  return out
}
// A photo studio: a dark room, a wide lamp above, a tall one at the left and a thin one at the right. Metal needs it to look like metal.
function room(x,y,z,rough){
  const e=.05+rough*.5,box=(v,a,b)=>smooth(a-e,a+e,v)*(1-smooth(b-e,b+e,v))
  let c=.12+.4*smooth(-.9,.9,y);c+=2.4*box(y,.56,1.2)*(1-rough*.3);c+=5.4*box(x,-.95,-.24)*box(y,-.62,.86)*(.22+1.05*smooth(-.55,.4,y))*(1-rough*.3);c+=1.1*box(x,.84,.99)*box(y,-.2,.95)*(1-rough*.3);c+=.5*Math.exp(-(x*x*9+(y-.1)**2*3));c-=.3*box(x,.1,.8)*(1-rough);void z;return Math.max(.03,c)
}
function lookOf(L){const light=hex(L.light);return {a:hex(L.sky[0]),b:hex(L.sky[1]),light,power:L.power,high:L.power<.6?.22:Math.min(1.15,.8+L.power*.2),shade:hex(L.shade),stars:L.stars}}
// Blades of grass near the camera, on ground that is Grass. Roblox grows its own (Terrain.Decoration), so they are only drawn here.
function turf(P,cam,axes){
  const L=P.scene.land;if(!L||cam.ortho)return null;const kinds=L.kinds.map(k=>P.scene.mats[k].mat==='Grass');if(!kinds.some(Boolean))return null
  const [cx,cy,cz]=cam.pos,W1=L.nx+1,at=(x,z)=>{const u=(x-L.x0)/L.sx,v=(z-L.z0)/L.sz;if(u<0||v<0||u>=L.nx||v>=L.nz)return null;const i=u|0,j=v|0,a=u-i,c=v-j,q=(p,r)=>L.H[r*W1+p];return [(q(i,j)*(1-a)+q(i+1,j)*a)*(1-c)+(q(i,j+1)*(1-a)+q(i+1,j+1)*a)*c,L.K[Math.round(v)*W1+Math.round(u)]]}
  const y0=at(cx,cz)?.[0]??0;if(cy-y0>45)return null
  const F=axes.F,l=Math.hypot(F[0],F[2])||1,fx=F[0]/l,fz=F[2]/l,half=Math.cos(Math.min(1.5,cam.fov*rad*.95)),busy=P.busy??=taken(P.scene.parts.filter(p=>!p.soft),.06),pools=P.scene.pools??[],T=new Pile(1<<15),rnd=(i,j,s)=>{let h=Math.imul(i,374761393)+Math.imul(j,668265263)+Math.imul(s,1440662683)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296},pal=L.kinds.map(k=>hex(P.scene.mats[k].hex))
  for(const [cell,from,to,wide] of [[.19,0,13,.055],[.34,13,30,.1],[.62,30,64,.19]])for(let i=Math.floor((cx-to)/cell);i<=(cx+to)/cell;i++)for(let j=Math.floor((cz-to)/cell);j<=(cz+to)/cell;j++){
    const x=(i+rnd(i,j,1))*cell,z=(j+rnd(i,j,2))*cell,dx=x-cx,dz=z-cz,d=Math.hypot(dx,dz);if(d<from||d>=to||d>4&&(dx*fx+dz*fz)/d<half)continue
    const g=at(x,z);if(!g||!kinds[g[1]]||pools.some(w=>g[0]<w.y+.3&&over(w,x,z))||busy(x,z))continue
    const patch=noise(x*.13,z*.13,512,512,9),h=(.2+.34*rnd(i,j,3))*(.55+patch*.9)*(1-.35*smooth(40,64,d)),a=rnd(i,j,4)*6.283,b=a+1.57+(rnd(i,j,5)-.5),w=wide*(.7+.6*rnd(i,j,6)),k=h*(.2+.55*rnd(i,j,7)),t=.78+patch*.42+(rnd(i,j,8)-.5)*.3,c=pal[g[1]],sx=Math.cos(a)*w,sz=-Math.sin(a)*w,ex=Math.cos(b)*k,ez=-Math.sin(b)*k,N=[ex*.5,1,ez*.5]
    const col=[c[0]*t*.86,c[1]*t*.92,c[2]*t*.62];T.push([x-sx,g[0]-.05,z-sz],[x+sx,g[0]-.05,z+sz],[x+ex,g[0]+h,z+ez],N,N,N,col,-3)
  }
  return T.n?T.end():null
}
function joined(A,B){const o={};for(const k of ['V','N','C','id','kind']){o[k]=new A[k].constructor(A[k].length+B[k].length);o[k].set(A[k]);o[k].set(B[k],A[k].length)}return o}
const BLADE={t:null,rough:.8,metal:false,leaf:true},GREEN={mat:'LeafyGrass'}
function draw(P0,cam,w,h,{ss=2,ids=false,bare=false,ao=true,mirror,seenBy}={}){
  const blades=mirror===undefined&&!bare&&!ids?turf(P0,cam,basis(cam)):null,P=blades?{...P0,T:joined(P0.T,blades)}:P0
  const W=w*ss,H=h*ss,{T,scene,S,mats,see,lamps,skin,skinLand,ground}=P,L=scene.look,K=lookOf(L),wet=mirror!==undefined,buf=raster(T,cam,W,H,{skip:i=>i>=0&&see[i],above:mirror}),out=new Float32Array(W*H*3)
  if(P.R>25)if(!L.stars)K.floor=ground.map((x,a)=>x*(K.light[a]*L.power*.5+K.shade[a]*.3)*.55+K.b[a]*.3)
  const cover=L.plain?0:L.clouds??.45,lc=K.light.map(x=>x*L.power*1.32),fogc=hex(L.fog[1]),fog=L.fog[0]*(P.R>40?1:0)*(cam.pos[1]>P.hi[1]?.35:1),{F,R,U,k}=buf,V=T.V,N=T.N,C=T.C
  const lit=(x0,y0,z0,nx,ny,nz)=>{ // share of the sun that arrives, softened over nine texels
    for(const s of P.suns){
      const A=s.axes,e=1/s.k*2.2,x=x0+nx*e-s.cam.pos[0],y=y0+ny*e-s.cam.pos[1],z=z0+nz*e-s.cam.pos[2],u=s.size/2+(x*A.R[0]+y*A.R[1]+z*A.R[2])*s.k,v=s.size/2-(x*A.U[0]+y*A.U[1]+z*A.U[2])*s.k
      if(s!==P.suns.at(-1)&&(u<3||v<3||u>s.size-4||v>s.size-4))continue
      const d=x*A.F[0]+y*A.F[1]+z*A.F[2]-e*.5;let q=0;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const a=Math.floor(u+i*1.25),b=Math.floor(v+j*1.25);if(a<0||b<0||a>=s.size||b>=s.size||s.map[b*s.size+a]>=d)q++}
      return q/9
    }
    return 1
  }
  const col=[0,0,0],n=[0,0,0],q=[0,0,0],base=[0,0,0],o=[1,0,0,0,.8,0],o2=[1,0,0,0,.8,0],one=[1,0,0,0,1,0,0,0,1]
  // The material on this spot: color, small relief, how dull it is. Gives the roughness.
  const dress=(s,p,wide)=>{
    const t=s.t;if(!t)return s.rough
    const r=s.world?one:p.r,x=s.world?q[0]:q[0]-p.p[0],y=s.world?q[1]:q[1]-p.p[1],z=s.world?q[2]:q[2]-p.p[2],l=s.world?q:[r[0]*x+r[3]*y+r[6]*z,r[1]*x+r[4]*y+r[7]*z,r[2]*x+r[5]*y+r[8]*z],m=s.world?n:[r[0]*n[0]+r[3]*n[1]+r[6]*n[2],r[1]*n[0]+r[4]*n[1]+r[7]*n[2],r[2]*n[0]+r[5]*n[1]+r[8]*n[2]],A=Math.abs(m[0]),B=Math.abs(m[1]),D=Math.abs(m[2])
    let a=A>B&&A>D?0:B>D?1:2,dx,dy,ua,va,fu=1,fv=1
    if(s.turn&&a!==1){ // around a cylinder
      const R0=Math.max(p.size[0],p.size[2])/2,g=Math.atan2(l[0],l[2]);sample(t,g*R0,-l[1],wide,o);dx=o[2];dy=-o[3];const cs=Math.cos(g),sn=Math.sin(g),e=s.bump
      const tx=r[0]*cs-r[2]*sn,ty=r[3]*cs-r[5]*sn,tz=r[6]*cs-r[8]*sn;n[0]-=(dx*tx+dy*r[1])*e;n[1]-=(dx*ty+dy*r[4])*e;n[2]-=(dx*tz+dy*r[7])*e
    }else{
      const pick=(a,o)=>{ua=a===0?2:0;va=a===1?2:1;if(s.tiles?a===1&&A>D:s.swap[a]){const c=ua;ua=va;va=c}fv=s.tiles?(a===1?((A>D?m[0]:m[2])>0?1:-1):-1):s.flip[a];sample(t,l[ua]+s.off,l[va]*fv+s.off*.37,wide,o)}
      pick(a,o);dx=o[2];dy=o[3]*fv
      if(s.free){ // two sides meet softly on round things
        const M=[A,B,D],b=a===0?(B>D?1:2):a===1?(A>D?0:2):A>B?0:1,f=smooth(.55,1,M[b]/M[a])*.5
        if(f>.02){const u0=ua,v0=va;pick(b,o2);for(const i of [0,1,4,5])o[i]+=(o2[i]-o[i])*f;const e=s.bump*f,gx=o2[2],gy=o2[3]*fv;for(let i=0;i<3;i++)n[i]-=(gx*r[i*3+ua]+gy*r[i*3+va])*e;dx*=1-f;dy*=1-f;ua=u0;va=v0}
      }
      void fu;for(let i=0;i<3;i++)n[i]-=(dx*r[i*3+ua]+dy*r[i*3+va])*s.bump
    }
    const c=Math.hypot(n[0],n[1],n[2])||1;n[0]/=c;n[1]/=c;n[2]/=c
    base[0]*=o[0]*(1+o[1]*.13);base[1]*=o[0]*(1+o[1]*.02);base[2]*=o[0]*(1-o[1]*.15);if(o[5]>0){base[0]+=o[5]*2.2;base[1]+=o[5]*.75;base[2]+=o[5]*.12}
    return o[4]
  }
  const around=(x,y,z,rough)=>{ // what is seen in that direction from a shiny surface
    if(L.plain){const dx=q[0]-P.mid[0],dy=q[1]-P.mid[1],dz=q[2]-P.mid[2],a=x*R[0]+y*R[1]+z*R[2]+(dx*R[0]+dy*R[1]+dz*R[2])/P.R*.22,b=x*U[0]+y*U[1]+z*U[2]-(dx*U[0]+dy*U[1]+dz*U[2])/P.R*.42,c=-(x*F[0]+y*F[1]+z*F[2]),e=room(a/Math.max(1,Math.hypot(a,b)),b/Math.max(1,Math.hypot(a,b)),c,rough);return [e*(.4+K.b[0]*.7),e*(.4+K.b[1]*.7),e*(.42+K.b[2]*.7)]}
    const e=heaven(K,S,cover,[x,Math.max(0,y),z],rough,true),g=smooth(.06+rough*.5,-.1-rough*.5,y);if(g>0)for(let a=0;a<3;a++)e[a]+=(ground[a]*(lc[a]*.45+K.shade[a]*.25)-e[a])*g;return e
  }
  const shade=(view,m,s,shadow,occ,rough)=>{
    if(m.mat==='Neon'||m.glow){for(let a=0;a<3;a++)col[a]=base[a]*1.7+.08;return}
    const nl0=n[0]*S[0]+n[1]*S[1]+n[2]*S[2],nl=(s.leaf?Math.max(0,(nl0+.3)/1.3):Math.max(0,nl0))*shadow,up=n[1]*.5+.5,metal=s.metal,through=s.leaf?Math.max(0,.25-nl0*.8)*shadow*.5:0
    const dv=Math.min(0,n[0]*view[0]+n[1]*view[1]+n[2]*view[2]),rx=view[0]-2*dv*n[0],ry=view[1]-2*dv*n[1],rz=view[2]-2*dv*n[2],fr=(1+dv)**5,f0=metal?1:.04+(m.mat==='Glass'?.05:0),gloss=metal?1:clip1(1-rough*1.12)
    const hx=S[0]-view[0],hy=S[1]-view[1],hz=S[2]-view[2],hl=Math.hypot(hx,hy,hz)||1,nh=Math.max(0,(n[0]*hx+n[1]*hy+n[2]*hz)/hl),e=2/Math.max(.004,rough**3)-2,spec=nl0>0?nh**Math.min(900,e)*Math.min(7,(e+8)*.02)*shadow:0
    const env=metal||gloss>.12?around(rx,ry,rz,rough):null
    for(let a=0;a<3;a++){
      const amb=(K.shade[a]*(.17+up*.47)+ground[a]*lc[a]*.17*(1-up)+.022)*occ,b=base[a]
      if(metal){col[a]=b*(env[a]*(.95-rough*.35)*(.35+.65*occ)+amb*.22+nl*lc[a]*.16)+spec*lc[a]*(b*.75+.2)*.55;continue}
      const f=f0+(1-f0)*fr*gloss;col[a]=b*(nl*lc[a]+amb)*(1-f*.6)+(env?Math.min(m.mat==='Glass'?1.1:2.6,env[a])*f*gloss*occ*1.3:0)+spec*lc[a]*f0*6*gloss
      if(through)col[a]+=b*through*lc[a]*[.9,1.1,.45][a]
    }
    // Accumulate incident radiance before compressing it. A bright lamp behind
    // the surface should not consume the light budget of the next lamp.
    let red=0,green=0,blue=0
    for(const lamp of lamps){
      const dx=lamp.p[0]-q[0],dy=lamp.p[1]-q[1],dz=lamp.p[2]-q[2]
      const d2=dx*dx+dy*dy+dz*dz
      if(lamp.range<=0||d2>=lamp.range*lamp.range)continue
      const d=Math.sqrt(d2),cos=(n[0]*dx+n[1]*dy+n[2]*dz)/(d||1)
      const diffuse=s.leaf?.28+.72*Math.abs(cos):Math.max(0,cos)
      const f=(1-d/lamp.range)**2*Math.max(0,lamp.power)*diffuse*2.7
      red+=lamp.c[0]*f;green+=lamp.c[1]*f;blue+=lamp.c[2]*f
    }
    const scale=1/(1+.18*Math.max(red,green,blue))
    col[0]+=base[0]*red*scale;col[1]+=base[1]*green*scale;col[2]+=base[2]*blue*scale
  }
  // Two materials of the ground meet along a loose line, not along the squares of the grid.
  const G=scene.land,kindAt=G&&(()=>{const pal=G.kinds.map(k=>hex(scene.mats[k].hex)),W1=G.nx+1,w=new Float32Array(G.kinds.length);return (x,z)=>{
    const j1=(noise(x*.11,z*.11,512,512,3)-.5)*1.5+(noise(x*.6,z*.6,2048,2048,4)-.5)*.7,j2=(noise(x*.11+9,z*.11+5,512,512,5)-.5)*1.5+(noise(x*.6+3,z*.6+7,2048,2048,6)-.5)*.7,u=Math.max(0,Math.min(G.nx-.001,(x-G.x0)/G.sx+j1*.6)),v=Math.max(0,Math.min(G.nz-.001,(z-G.z0)/G.sz+j2*.6)),i=u|0,j=v|0,a=u-i,b=v-j,k0=G.K[j*W1+i],k1=G.K[j*W1+i+1],k2=G.K[(j+1)*W1+i],k3=G.K[(j+1)*W1+i+1];let k=k0
    if(k1!==k0||k2!==k0||k3!==k0){w.fill(0);w[k0]+=(1-a)*(1-b);w[k1]+=a*(1-b);w[k2]+=(1-a)*b;w[k3]+=a*b;for(const q of [k1,k2,k3])if(w[q]>w[k])k=q;const f=smooth(.5,.8,w[k]);let r=0,g=0,c=0;for(const q of new Set([k0,k1,k2,k3])){r+=pal[q][0]*w[q];g+=pal[q][1]*w[q];c+=pal[q][2]*w[q]}base[0]=r+(pal[k][0]-r)*f;base[1]=g+(pal[k][1]-g)*f;base[2]=c+(pal[k][2]-c)*f}
    else{base[0]=pal[k][0];base[1]=pal[k][1];base[2]=pal[k][2]}
    const t=1+(noise(x*.05,z*.05,512,512,8)-.5)*.3;base[0]*=t;base[1]*=t;base[2]*=t;return k}})()
  const ray=[0,0,0],scan=(x,y)=>{const a=(x+.5-W*(cam.cx??.5))/k,b=(H*(cam.cy??.5)-y-.5)/k;if(cam.ortho){ray[0]=F[0];ray[1]=F[1];ray[2]=F[2];return 1}const d0=F[0]+R[0]*a+U[0]*b,d1=F[1]+R[1]*a+U[1]*b,d2=F[2]+R[2]*a+U[2]*b,l=Math.sqrt(d0*d0+d1*d1+d2*d2);ray[0]=d0/l;ray[1]=d1/l;ray[2]=d2/l;return l}
  // Corners and joints get less sky. Read from the depth picture.
  const step=Math.max(2,Math.round(H/110)),spots=[[1,0],[-1,0],[0,1],[0,-1],[.7,.7],[-.7,.7],[.7,-.7],[-.7,-.7]],reach=Math.max(Math.min(P.R*.035,3),.02)
  const occlude=(i,x,y,z)=>{let c=0;for(let s=0;s<8;s++){const f=s%2?step:step*2.4,a=Math.round(x+spots[s][0]*f),b=Math.round(y+spots[s][1]*f);if(a<0||b<0||a>=W||b>=H)continue;const e=z-buf.Z[b*W+a]-z*.0025;if(e>0&&e<reach*3)c+=Math.min(1,e/reach)*(1-e/(reach*3))}return 1-Math.min(.75,c*.15)}
  const spot=(t,i,B)=>{const b=B.B1[i],c=B.B2[i],a=1-b-c,v=t*9;for(let j=0;j<3;j++){n[j]=N[v+j]*a+N[v+3+j]*b+N[v+6+j]*c;q[j]=V[v+j]*a+V[v+3+j]*b+V[v+6+j]*c;base[j]=C[t*3+j]}const l=Math.hypot(n[0],n[1],n[2])||1;n[0]/=l;n[1]/=l;n[2]/=l;if(n[0]*ray[0]+n[1]*ray[1]+n[2]*ray[2]>.15&&!(T.id[t]===-3||T.id[t]>=0&&skin[T.id[t]].leaf)){n[0]=-n[0];n[1]=-n[1];n[2]=-n[2]}}
  const fogIt=d=>{if(!fog)return;const f=1-Math.exp(-d*fog),g=Math.max(0,ray[0]*S[0]+ray[1]*S[1]+ray[2]*S[2])**8*.25;for(let a=0;a<3;a++)col[a]+=(fogc[a]*(1+g)-col[a])*f}
  for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++){
    const t=buf.I[i],p=i*3
    if(seenBy&&!seenBy[i])continue
    if(t<0){
      if(bare){out[p]=out[p+1]=out[p+2]=-1;continue}
      if(L.plain){const g=clip1(.5-(y/H-.5)*.9)**.5;for(let a=0;a<3;a++)out[p+a]=K.b[a]+(K.a[a]-K.b[a])*g}
      else{scan(x,y);const c=heaven(K,S,cover,ray);out[p]=c[0];out[p+1]=c[1];out[p+2]=c[2]}
      continue
    }
    const l=scan(x,y);spot(t,i,buf)
    const part=T.id[t],blade=part===-3,kd=part===-1?kindAt(q[0],q[2]):0,s=blade?BLADE:part<0?skinLand[kd]:skin[part],m=blade?GREEN:part<0?scene.mats[G.kinds[kd]]:mats[part],dist=cam.ortho?1:buf.Z[i]*l,nl=n[0]*S[0]+n[1]*S[1]+n[2]*S[2],sh=nl>0||s.leaf?lit(q[0],q[1],q[2],n[0],n[1],n[2]):0,face=Math.max(.25,Math.abs(n[0]*ray[0]+n[1]*ray[1]+n[2]*ray[2]))
    const rough=dress(s,scene.parts[part],(cam.ortho?1/k:dist/k)/face*(wet?2:1))
    shade(ray,m,s,sh,ao?occlude(i,x,y,buf.Z[i]):1,rough);fogIt(dist)
    out[p]=col[0];out[p+1]=col[1];out[p+2]=col[2]
  }
  if(wet)return {out,W,H,I:buf.I}
  // See-through pieces, the nearest one of each kind over what is behind it: water, then glass, then light in the air.
  if(see.some(Boolean)){
    const isWater=t=>mats[T.id[t]].mat==='Water',type=i=>mats[i].mat==='Water'?0:scene.parts[i].ray?2:1,some=[0,1,2].map(k=>see.some((s,i)=>s&&type(i)===k)),of=k=>some[k]?raster(T,cam,W,H,{skip:i=>i<0||!see[i]||type(i)!==k}):null,sea=of(0),g=sea??{I:[],Z:[]},count=new Map();let mir=null,level=0
    // The mirror of the largest water: the scene drawn once more from under it.
    for(let i=0;i<g.I.length;i+=7){const t=g.I[i];if(t>=0&&g.Z[i]<buf.Z[i]&&isWater(t)&&N[t*9+1]>.95){const y=Math.round(V[t*9+1]*10)/10;count.set(y,(count.get(y)??0)+1)}}
    const top=[...count].sort((a,b)=>b[1]-a[1])[0]
    if(top&&top[1]*7>W*H*.004&&!cam.ortho&&cam.pos[1]>top[0]){
      level=top[0];const flip=([a,b,c])=>[a,-b,c],half=2,mw=Math.ceil(W/half),mh=Math.ceil(H/half),want=new Uint8Array(mw*mh)
      for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x,t=g.I[i];if(t>=0&&g.Z[i]<buf.Z[i]&&isWater(t))for(let b=-6;b<=6;b+=3)for(let a=-3;a<=3;a+=3){const X=(x/half|0)+a,Y=(y/half|0)+b;if(X>=0&&Y>=0&&X<mw&&Y<mh)want[Y*mw+X]=1}}
      mir=draw(P0,{pos:[cam.pos[0],2*level-cam.pos[1],cam.pos[2]],fov:cam.fov,cx:cam.cx,cy:cam.cy,axes:{F:flip(F),R:flip(R),U:flip(U)}},mw,mh,{ss:1,ao:false,mirror:level+.02,seenBy:want})
    }
    const wave=tile('Water'),deep=[0,0,0]
    for(const g of [sea,of(1),of(2)])if(g)for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++){
      const t=g.I[i];if(t<0||g.Z[i]>=buf.Z[i])continue;const under=sea&&g!==sea&&sea.I[i]>=0&&g.Z[i]>sea.Z[i]
      const l=scan(x,y),part=T.id[t],m=mats[part],p=i*3,dist=cam.ortho?1:g.Z[i]*l;spot(t,i,g)
      if(m.mat==='Water'){
        const live=scene.parts[part].live,flat=!live&&n[1]>.9,sh=lit(q[0],q[1],q[2],0,1,0);let sx=0,sz=0
        if(flat){const wide=(cam.ortho?1/k:dist/k)/Math.max(.12,-ray[1]);sample(wave,q[0],q[2],wide,o);sample(wave,q[0]*.31+5,-q[2]*.31,wide,o2);const f=1/(1+dist*.004);sx=(o[2]+o2[2]*1.4)*f;sz=(o[3]-o2[3]*1.4)*f;n[0]=-sx;n[1]=1;n[2]=-sz;const c=Math.hypot(sx,1,sz);n[0]/=c;n[1]/=c;n[2]/=c}
        if(live){const wide=(dist/k)/Math.max(.12,-ray[1]);sample(wave,q[0]*1.3,q[2]*1.3,wide,o);sample(wave,q[0]*.31+5,-q[2]*.31,wide,o2);sx=-n[0]/n[1]*.8+o[2]*.3;sz=-n[2]/n[1]*.8+o[3]*.3;n[0]-=o[2]*.4+o2[2]*.3;n[2]-=o[3]*.4-o2[3]*.3;const c=Math.hypot(n[0],n[1],n[2]);n[0]/=c;n[1]/=c;n[2]/=c}
        const dv=Math.min(0,n[0]*ray[0]+n[1]*ray[1]+n[2]*ray[2]),f=Math.min(.92,.03+.97*(1+dv)**5),back=buf.I[i],thick=back<0?60:(buf.Z[i]-g.Z[i])*l,down=thick*Math.abs(ray[1])
        let r;const rx=ray[0]-2*dv*n[0],ry=ray[1]-2*dv*n[1],rz=ray[2]-2*dv*n[2]
        if(mir&&flat&&Math.abs(q[1]-level)<.3){const X=Math.max(0,Math.min(mir.W-1,(x/2+(sx*R[0]+sz*R[2])*mir.H*.35/Math.max(1,dist*.012))|0)),Y=Math.max(0,Math.min(mir.H-1,(y/2+Math.abs(sx*F[0]+sz*F[2])*mir.H*.5/Math.max(1,dist*.012))|0)),j=(Y*mir.W+X)*3;r=[mir.out[j],mir.out[j+1],mir.out[j+2]];if(r[0]+r[1]+r[2]===0)r=around(rx,Math.abs(ry),rz,.05)}
        else r=around(rx,Math.abs(ry),rz,.05)
        const hx=S[0]-ray[0],hy=S[1]-ray[1],hz=S[2]-ray[2],hl=Math.hypot(hx,hy,hz)||1,nh=Math.max(0,(n[0]*hx+n[1]*hy+n[2]*hz)/hl),glint=nh**420*sh*5
        // Foam where the ground is just under the surface.
        const touch=back>=0&&T.id[back]<0,fo=touch?smooth(.42,.02,down+(o[0]-1)*.55+(o2[0]-1)*.3)*.62:0
        const tilt=live?Math.max(.45,1+(n[0]*S[0]+n[2]*S[2])*1.5):1;for(let a=0;a<3;a++){const e=Math.exp(-thick*[.3,.115,.09][a]);deep[a]=tilt*base[a]*(lc[a]*.3*(.62+.38*sh)*Math.max(.15,S[1])+K.shade[a]*.42);let c=Math.max(0,out[p+a])*e*(1-.22*(1-e))+deep[a]*(1-e);c=c*(1-f)+r[a]*f+glint*lc[a];c+=((lc[a]*.55*(.3+.7*sh)+K.shade[a]*.5)-c)*fo;col[a]=c}
        fogIt(dist);out[p]=col[0];out[p+1]=col[1];out[p+2]=col[2];buf.I[i]=t;continue
      }
      const own=scene.parts[part]
      if(own.ray){
        // Work along the shaft's local Y axis, including tilted and tapered beams.
        const axis=v=>v[0]*own.r[1]+v[1]*own.r[4]+v[2]*own.r[7]
        const dx=q[0]-own.p[0],dy=q[1]-own.p[1],dz=q[2]-own.p[2]
        const t=axis(ray),side=Math.sqrt(Math.max(.0001,1-t*t)),along=axis(q)-axis(own.p)
        // Closest approach to the axis, clipped by the first opaque surface.
        const travel=Math.max(0,Math.min((buf.Z[i]-g.Z[i])*l,(along*t-dx*ray[0]-dy*ray[1]-dz*ray[2])/(side*side)))
        const u=clip1((along+travel*t)/own.size[1]+.5)
        const radius=own.size[0]*.5*(1+u*((own.top??1)-1))
        const transverse=(dx*(ray[1]*own.r[7]-ray[2]*own.r[4])+dy*(ray[2]*own.r[1]-ray[0]*own.r[7])+dz*(ray[0]*own.r[4]-ray[1]*own.r[1]))/side
        const offset=Math.abs(transverse)/Math.max(.001,radius)
        const wisps=noise(transverse*.14,u,51,28,54)*.28+noise(transverse*.26,u,23,95,17)*.24+noise(transverse,u,19,620,19)*.26
        // Fade the visible optical path against opaque surfaces. A hard depth
        // test alone produces a straight cut through a tilted column of light.
        const blend=smooth(0,Math.max(.01,radius*1.65),(buf.Z[i]-g.Z[i])*l)
        // As bright as the same beam in Roblox: a clear core with soft sides, strong near the ground.
        const c=Math.sqrt(clip1(1-offset**2)),f=(.2*c**2+.55*c**7+.5*c**40)*(1-u)**1.4*Math.min(1,u/.07)**1.5*own.ray*(.61+wisps)*blend
        for(let j=0;j<3;j++)out[p+j]+=(base[j]*1.5+.25*c**30)*f
        continue
      }
      const s=skin[part],nl=n[0]*S[0]+n[1]*S[1]+n[2]*S[2];shade(ray,m,s,nl>0?lit(q[0],q[1],q[2],n[0],n[1],n[2]):0,1,s.t?dress(s,scene.parts[part],dist/k):s.rough);fogIt(dist)
      // Each side of a cut stone takes the light in its own way, and its edges shine.
      if(!s.leaf&&/Glass|Ice/.test(m.mat)){const v=Math.abs(n[0]*ray[0]+n[1]*ray[1]+n[2]*ray[2]),e=(1-v)**3,hx=S[0]-ray[0],hy=S[1]-ray[1],hz=S[2]-ray[2],z=Math.max(0,(n[0]*hx+n[1]*hy+n[2]*hz)/(Math.hypot(hx,hy,hz)||1))**50,up=n[1]*.5+.5;for(let j=0;j<3;j++)col[j]=(col[j]*.75+base[j]*(.12+.5*(1-v)))*(.45+.6*v+.3*up*up)+(K.shade[j]*.3+lc[j]*.1)*e+lc[j]*z*.6}
      let f=scene.parts[part].a??.4;if(under)f=1-(1-f)*.35;for(let j=0;j<3;j++)out[p+j]=out[p+j]<0?col[j]:out[p+j]*f+col[j]*(1-f);if(f<.6)buf.I[i]=t
    }
  }
  // Tone: soft shoulder, then back to normal colors at the asked size. Bright things spill a little light around them.
  const sum=new Float32Array(w*h*3),rgb=new Uint8Array(w*h*3),mask=new Uint8Array(w*h),tone=x=>x<.6?Math.max(0,x):.6+.4*(1-Math.exp(-(x-.6)/.4)),rich=!L.plain,id=ids&&new Int32Array(w*h).fill(-2),glow=!bare&&!L.plain||mats.some(m=>m.mat==='Neon')?halo(out,W,H,bare):null
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const s=[0,0,0];let on=0
    for(let b=0;b<ss;b++)for(let a=0;a<ss;a++){const p=((y*ss+b)*W+x*ss+a)*3;if(out[p]<0)continue;on++;let r=out[p],g=out[p+1],c=out[p+2];if(glow){r+=glow(x*ss+a,y*ss+b,0);g+=glow(x*ss+a,y*ss+b,1);c+=glow(x*ss+a,y*ss+b,2)}
      // Outdoors a little more color and depth, as a camera gives.
      if(rich){const l=r*.3+g*.59+c*.11;r=l+(r-l)*1.14;g=l+(g-l)*1.14;c=l+(c-l)*1.14;const k=l<=0?1:(l/.35)**.1*1.02;r*=k;g*=k;c*=k}
      s[0]+=tone(r);s[1]+=tone(g);s[2]+=tone(c)}
    const p=(y*w+x)*3;for(let j=0;j<3;j++)rgb[p+j]=on?srgb(sum[p+j]=s[j]/on):0
    const t=buf.I[(y*ss+(ss>>1))*W+x*ss+(ss>>1)];mask[y*w+x]=on*2>=ss*ss&&t>=0||bare&&on*2>=ss*ss?1:0;if(id)id[y*w+x]=t<0?-2:T.id[t]
  }
  return {w,h,rgb,mask,id}
}
function halo(out,W,H,bare){
  const f=8,w=Math.ceil(W/f),h=Math.ceil(H/f);let A=new Float32Array(w*h*3),any=false;for(let y=0;y<H;y++)for(let x=0;x<W;x++){const p=(y*W+x)*3,q=((y/f|0)*w+(x/f|0))*3;for(let a=0;a<3;a++){const v=out[p+a]-1;if(v>0){A[q+a]+=Math.min(3,v)/64;any=true}}}
  if(!any||bare)return null
  const r=Math.max(1,Math.round(h/22));for(let k=0;k<2;k++)for(const [dx,dy] of [[1,0],[0,1]]){const B=new Float32Array(A.length);for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let i=-r;i<=r;i++){const X=Math.max(0,Math.min(w-1,x+i*dx)),Y=Math.max(0,Math.min(h-1,y+i*dy)),g=(1-Math.abs(i)/(r+1))/(r+1);for(let a=0;a<3;a++)B[(y*w+x)*3+a]+=A[(Y*w+X)*3+a]*g}A=B}
  return (x,y,a)=>{const u=Math.max(0,x/f-.5),v=Math.max(0,y/f-.5),i=Math.min(w-1,u|0),j=Math.min(h-1,v|0),i1=Math.min(w-1,i+1),j1=Math.min(h-1,j+1),s=u-i,t=v-j;return ((A[(j*w+i)*3+a]*(1-s)+A[(j*w+i1)*3+a]*s)*(1-t)+(A[(j1*w+i)*3+a]*(1-s)+A[(j1*w+i1)*3+a]*s)*t)*.55}
}
// Where to stand for a view of the whole thing.
function view(P,kind='hero',aspect=16/9){
  const {lo,hi,mid,R}=P,d=[hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]],object=d[1]>Math.max(d[0],d[2])*.45||R<30,fov=object?30:42
  const from={hero:[object?28:32,object?14:27],front:[0,object?3:16],side:[90,object?3:16],back:[180,object?6:22],left:[-38,object?12:24],top:[0,89.5],low:[-20,object?-14:7]}[kind]
  if(!from)throw Error('view is hero, front, side, back, left, top, low, photo, or yaw,pitch such as 30,20')
  return look(P,from,fov,aspect,mid,object||kind==='top'||kind==='back'?undefined:heart(P))
}
// What was built, without the ground, the trees and the hills around it: a map is seen from close enough to be judged.
const AROUND=/^(?:tree|crown|bush|rock|grass|flowers|mushroom|cloud|mountain|cliff|water|path|floor|garland|lake|river|crater|hill|cracks|Small things|)(?:\/|$)/
function heart(P){
  if(P.heart!==undefined)return P.heart
  const {parts,groups}=P.scene,keep=parts.map(p=>!AROUND.test(groups[p.g]??'')),out=[],V=P.T.V;let R=0
  if(parts.length>150&&keep.filter(Boolean).length>60)for(let t=0;t<P.T.id.length;t++){const i=P.T.id[t];if(i>=0&&keep[i])for(let j=0;j<3;j++)out.push(V[t*9+j*3],V[t*9+j*3+1],V[t*9+j*3+2])}
  if(out.length){const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];out.forEach((x,i)=>{const a=i%3;if(x<lo[a])lo[a]=x;if(x>hi[a])hi[a]=x});R=Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])/2}
  return P.heart=R>8&&R<P.R*.85?out:null
}
function look(P,[yaw,pitch],fov,aspect,mid=P.mid,points){
  const dir=[Math.sin(yaw*rad)*Math.cos(pitch*rad),Math.sin(pitch*rad),Math.cos(yaw*rad)*Math.cos(pitch*rad)],cam={pos:mid.map((x,i)=>x+dir[i]),to:mid,fov},b=basis(cam),T=Math.tan(fov/2*rad);let far=0
  // Just far enough for every corner of the box to fit.
  // Then the middle of what is seen goes to the middle of the picture.
  const V=points??P.T.V,n=V.length/3,jump=Math.max(1,Math.floor(n/20000));let to=mid
  for(let k=0;k<3;k++){
    let l=Infinity,r=-Infinity,t=Infinity,u=-Infinity;far=0
    for(let i=0;i<n;i+=jump){const x=V[i*3]-to[0],y=V[i*3+1]-to[1],z=V[i*3+2]-to[2],a=x*b.R[0]+y*b.R[1]+z*b.R[2],c=x*b.U[0]+y*b.U[1]+z*b.U[2],d=x*b.F[0]+y*b.F[1]+z*b.F[2];far=Math.max(far,Math.abs(a)/(T*aspect)-d,Math.abs(c)/T-d)}
    for(let i=0;i<n;i+=jump){const x=V[i*3]-to[0],y=V[i*3+1]-to[1],z=V[i*3+2]-to[2],d=far+x*b.F[0]+y*b.F[1]+z*b.F[2],a=(x*b.R[0]+y*b.R[1]+z*b.R[2])/d,c=(x*b.U[0]+y*b.U[1]+z*b.U[2])/d;l=Math.min(l,a);r=Math.max(r,a);t=Math.min(t,c);u=Math.max(u,c)}
    if(k<2)to=to.map((x,i)=>x+(b.R[i]*(l+r)/2+b.U[i]*(t+u)/2)*far)
  }
  const D=far*(points?1.1:1.06);return {...cam,to,pos:to.map((x,i)=>x+dir[i]*D)}
}
const lensCam=(p)=>{const c=Math.cos((p.roll??0)*rad),s=Math.sin((p.roll??0)*rad),pitch=Math.atan((p.horizon-.5)*2*Math.tan(p.fov/2*rad));return {pos:[0,p.eye,0],dir:[0,Math.sin(pitch),-Math.cos(pitch)],up:p.roll?[-s,c*Math.cos(pitch),c*Math.sin(pitch)]:undefined,fov:p.fov}}
module.exports={prepare,draw,view,look,lensCam,raster,triangles,basis,hex,srgb,LIN,mul,sunDir}
