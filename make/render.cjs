'use strict'
// Draws a scene in plain Node: no Blender, no Studio, no graphics card. Sun shadows, soft light, shine, fog, water.
// Every pixel also knows which piece made it, so a comparison can say the name of what is wrong.
const {mul,add,app}=require('./geom.cjs')
const rad=Math.PI/180
const lin=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4,LIN=Float32Array.from({length:256},(_,i)=>lin(i/255))
const srgb=x=>x<=0?0:x>=1?255:Math.round((x<=.0031308?x*12.92:1.055*x**(1/2.4)-.055)*255)
const hex=h=>[1,3,5].map(i=>LIN[parseInt(h.slice(i,i+2),16)])
const SHINE={Metal:[.75,40],DiamondPlate:[.6,30],Foil:[.9,60],CorrodedMetal:[.25,12],Glass:[.6,90],Ice:[.5,60],SmoothPlastic:[.12,24],Plastic:[.1,18],Marble:[.25,40],CeramicTiles:[.25,40],Leather:[.12,16]}
const CUBE=(()=>{const f=[];for(const [n,u,w] of [[[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[0,0,1],[1,0,0]],[[0,-1,0],[1,0,0],[0,0,1]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[0,1,0],[1,0,0]]]){const p=(a,b)=>[0,1,2].map(i=>(n[i]+u[i]*a+w[i]*b)/2);f.push([p(-1,-1),p(1,-1),p(1,1)],[p(-1,-1),p(1,1),p(-1,1)])}return f})()
// Tall at +Z, as a WedgePart.
const WEDGE=(()=>{const a=[-.5,-.5,-.5],b=[.5,-.5,-.5],c=[-.5,-.5,.5],d=[.5,-.5,.5],e=[-.5,.5,.5],f=[.5,.5,.5];return [[a,b,d],[a,d,c],[c,d,f],[c,f,e],[a,e,f],[a,f,b],[a,c,e],[b,f,d]]})()
const round=(sides)=>{const t=[],n=[];const P=(i,y)=>{const a=i/sides*2*Math.PI;return [Math.sin(a)/2,y,Math.cos(a)/2]},N=i=>{const a=i/sides*2*Math.PI;return [Math.sin(a),0,Math.cos(a)]};for(let i=0;i<sides;i++){t.push([P(i,-.5),P(i+1,-.5),P(i+1,.5)],[P(i,-.5),P(i+1,.5),P(i,.5)]);n.push([N(i),N(i+1),N(i+1)],[N(i),N(i+1),N(i)]);t.push([[0,.5,0],P(i,.5),P(i+1,.5)],[[0,-.5,0],P(i+1,-.5),P(i,-.5)]);n.push(null,null)}return {t,n}}
const sphere=(a,b)=>{const t=[],n=[],P=(i,j)=>{const u=i/a*2*Math.PI,v=j/b*Math.PI;return [Math.sin(u)*Math.sin(v)/2,-Math.cos(v)/2,Math.cos(u)*Math.sin(v)/2]};for(let j=0;j<b;j++)for(let i=0;i<a;i++){const q=[P(i,j),P(i+1,j),P(i+1,j+1),P(i,j+1)];if(j)t.push([q[0],q[1],q[2]]),n.push([q[0],q[1],q[2]]);if(j<b-1)t.push([q[0],q[2],q[3]]),n.push([q[0],q[2],q[3]])}return {t,n}}
const SHAPES={box:{t:CUBE,n:[]},wedge:{t:WEDGE,n:[]},cyl8:round(10),cyl:round(20),ball8:sphere(10,6),ball:sphere(20,12)}
const UP=[0,1,0]
// Triangles of the whole scene, once. Views and shadows read the same list.
function triangles(scene,{fast=false}={}){
  const V=[],N=[],C=[],id=[],mats=Object.entries(scene.mats),tone={},parts=scene.parts,order=[]
  const push=(a,b,c,na,nb,nc,col,part)=>{V.push(...a,...b,...c);N.push(...na,...nb,...nc);C.push(col[0],col[1],col[2]);id.push(part)}
  const paint=(m,t)=>{const k=m+'|'+(t?Math.round(t*100):0);return tone[k]??=hex(scene.mats[m].hex).map(x=>Math.min(1,Math.max(0,x*(1+(t??0)*2.1))))}
  parts.forEach((p,i)=>{
    const col=paint(p.m,p.tone)
    if(p.k==='mesh'){
      const n=p.v.length/3,W=Array(n);for(let k=0;k<n;k++)W[k]=add(p.p,app(p.r,[p.v[k*3],p.v[k*3+1],p.v[k*3+2]]))
      if(fast){for(let k=0;k<p.f.length;k+=3)push(W[p.f[k]],W[p.f[k+1]],W[p.f[k+2]],UP,UP,UP,col,i);return}
      const face=[],near=p.smooth?Math.cos(p.smooth*rad):2,spots=new Map(),key=k=>Math.round(W[k][0]*2e3)+','+Math.round(W[k][1]*2e3)+','+Math.round(W[k][2]*2e3)
      for(let k=0;k<p.f.length;k+=3){const [a,b,c]=[W[p.f[k]],W[p.f[k+1]],W[p.f[k+2]]],u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],w=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],q=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],l=Math.hypot(...q);face.push(l>1e-12?[q[0]/l,q[1]/l,q[2]/l,l]:null);if(p.smooth&&l>1e-12)for(const j of [0,1,2]){const s=key(p.f[k+j]);(spots.get(s)??spots.set(s,[]).get(s)).push(k/3)}}
      for(let k=0;k<p.f.length;k+=3){const f=face[k/3];if(!f)continue;const nn=[0,1,2].map(j=>{if(!p.smooth)return f;let s=[0,0,0];for(const g of spots.get(key(p.f[k+j]))){const h=face[g];if(h[0]*f[0]+h[1]*f[1]+h[2]*f[2]>=near)for(const a of [0,1,2])s[a]+=h[a]*h[3]}const l=Math.hypot(...s)||1;return s.map(x=>x/l)});push(W[p.f[k]],W[p.f[k+1]],W[p.f[k+2]],nn[0].slice(0,3),nn[1].slice(0,3),nn[2].slice(0,3),p.paint?hexOf(p.paint[k/3]):col,i)}
      return
    }
    const [w,h,d]=p.size,g=p.k==='cyl'||p.k==='ball'?SHAPES[p.k+(fast||parts.length>2500||Math.max(w,h)<.6?'8':'')]:SHAPES[p.k],r=p.r
    if(!g)throw Error('unknown solid '+p.k)
    g.t.forEach((t,k)=>{
      const q=t.map(v=>add(p.p,app(r,[v[0]*w,v[1]*h,v[2]*d])));let nn=g.n[k]
      if(nn)nn=nn.map(v=>{const x=app(r,[v[0]/(w||1),v[1]/(h||1),v[2]/(d||1)]),l=Math.hypot(...x)||1;return x.map(a=>a/l)})
      else{const u=[0,1,2].map(a=>q[1][a]-q[0][a]),s=[0,1,2].map(a=>q[2][a]-q[0][a]),x=[u[1]*s[2]-u[2]*s[1],u[2]*s[0]-u[0]*s[2],u[0]*s[1]-u[1]*s[0]],l=Math.hypot(...x);if(l<1e-12)return;const m=x.map(a=>a/l);nn=[m,m,m]}
      push(...q,...nn,col,i)
    })
  })
  if(scene.land){
    const {nx,nz,sx,sz,x0,z0,H,kinds,K}=scene.land,at=(i,j)=>[x0+i*sx,H[j*(nx+1)+i],z0+j*sz],nm=(i,j)=>{const a=Math.max(0,i-1),b=Math.min(nx,i+1),c=Math.max(0,j-1),d=Math.min(nz,j+1),x=(H[j*(nx+1)+a]-H[j*(nx+1)+b])/((b-a)*sx),z=(H[c*(nx+1)+i]-H[d*(nx+1)+i])/((d-c)*sz),l=Math.hypot(x,1,z);return [x/l,1/l,z/l]}
    for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const m=kinds[K[j*(nx+1)+i]],c=paint(m,((i*7919+j*104729)%97/97-.5)*.05),a=at(i,j),b=at(i+1,j),d=at(i,j+1),e=at(i+1,j+1);push(a,d,e,nm(i,j),nm(i,j+1),nm(i+1,j+1),c,-1);push(a,e,b,nm(i,j),nm(i+1,j+1),nm(i+1,j),c,-1)}
  }
  void mats;void order
  return {V:Float64Array.from(V),N:Float32Array.from(N),C:Float32Array.from(C),id:Int32Array.from(id)}
}
const hexOf=x=>typeof x==='string'?hex(x):x
// cam: {pos, dir, up, fov (vertical degrees)} or {pos,to,fov}. ortho: height seen, for shadows and flat views.
function basis(cam){
  const f=cam.dir??[cam.to[0]-cam.pos[0],cam.to[1]-cam.pos[1],cam.to[2]-cam.pos[2]],l=Math.hypot(...f),F=f.map(x=>x/l),U=cam.up??(Math.abs(F[1])>.999?[0,0,-1]:[0,1,0]),c=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
  let R=c(F,U);const q=Math.hypot(...R);R=R.map(x=>x/q);return {F,R,U:c(R,F)}
}
function raster(T,cam,w,h,{skip,buffers=true}={}){
  const {F,R,U}=basis(cam),[px,py,pz]=cam.pos,n=T.id.length,Z=new Float32Array(w*h).fill(Infinity),I=new Int32Array(w*h).fill(-1),B1=buffers&&new Float32Array(w*h),B2=buffers&&new Float32Array(w*h)
  const O=cam.ortho,k=O?h/O:h/2/Math.tan(cam.fov/2*rad),near=O?-Infinity:.05,x0=w/2,y0=h/2,V=T.V
  const X=new Float64Array(4),Y=new Float64Array(4),D=new Float64Array(4),P=new Float64Array(12),bw=new Float64Array(12)
  for(let t=0;t<n;t++){
    if(skip&&skip(T.id[t]))continue
    const o=t*9;let front=0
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
          if(z<Z[i]){Z[i]=z;I[i]=t;if(buffers){const q=O?1:z,wa=D[a]*g*q,wb=D[b]*u*q,wc=D[c]*v*q;if(O){B1[i]=bw[a*3+1]*g+bw[b*3+1]*u+bw[c*3+1]*v;B2[i]=bw[a*3+2]*g+bw[b*3+2]*u+bw[c*3+2]*v}else{B1[i]=bw[a*3+1]*wa+bw[b*3+1]*wb+bw[c*3+1]*wc;B2[i]=bw[a*3+2]*wa+bw[b*3+2]*wb+bw[c*3+2]*wc}}}
        }
      }
    }
  }
  return {Z,I,B1,B2,F,R,U,k}
}
const sunDir=([az,el])=>[Math.sin(az*rad)*Math.cos(el*rad),Math.sin(el*rad),Math.cos(az*rad)*Math.cos(el*rad)]
const grain=(x,y,z)=>{let h=Math.imul(Math.floor(x),374761393)+Math.imul(Math.floor(y),668265263)+Math.imul(Math.floor(z),1440662683)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296-.5}
const ROUGH={Grass:[.16,1.3],LeafyGrass:[.34,2.6],Rock:[.14,1.5],Slate:[.1,2],Sand:[.05,3],Ground:[.12,1.6],Mud:[.12,1.6],Cobblestone:[.16,1.2],Brick:[.12,1.5],Wood:[.09,2.4],WoodPlanks:[.1,1.6],Concrete:[.05,2],Granite:[.1,3],Snow:[.03,1.6],Fabric:[.04,5],ClayRoofTiles:[.1,1.6],RoofShingles:[.1,1.6],Pebble:[.16,1.8],Limestone:[.06,1.6],Plaster:[.03,2],Asphalt:[.07,3],Basalt:[.12,1.6],Pavement:[.07,1.5],Sandstone:[.07,1.6]}
// Prepared once for a scene: triangles, sun shadow, materials.
function prepare(scene,{shadow=2048}={}){
  const T=triangles(scene),L=scene.look,S=sunDir(L.sun),mats=scene.parts.map(p=>scene.mats[p.m]),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
  for(let i=0;i<T.V.length;i++){const a=i%3;if(T.V[i]<lo[a])lo[a]=T.V[i];if(T.V[i]>hi[a])hi[a]=T.V[i]}
  const mid=lo.map((x,i)=>(x+hi[i])/2),R=Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])/2||1
  const see=scene.parts.map(p=>!!(p.a||(scene.mats[p.m].mat==='Glass'&&p.k!=='mesh'&&p.a===undefined&&p.m!=='glass'&&false))),clear=i=>i>=0&&(see[i]||scene.mats[scene.parts[i].m].mat==='Neon')
  const sun=shadow?{cam:{pos:mid.map((x,i)=>x+S[i]*R*2),to:mid,ortho:R*2.02},size:shadow}:null
  if(sun)sun.map=raster(T,sun.cam,shadow,shadow,{skip:clear,buffers:false})
  const lamps=scene.parts.map((p,i)=>p.light&&{p:p.p,range:p.light[0],power:p.light[1]??1,c:hex(mats[i].hex)}).filter(Boolean).slice(0,40)
  return {scene,T,S,mats,lo,hi,mid,R,sun,see,lamps}
}
function sky(L,y,sunny){const a=hex(L.sky[0]),b=hex(L.sky[1]),t=Math.max(0,Math.min(1,y))**.5;return [0,1,2].map(i=>b[i]+(a[i]-b[i])*t+sunny*[1,.85,.6][i])}
function draw(P,cam,w,h,{ss=2,ids=false,bare=false,ao=true}={}){
  const W=w*ss,H=h*ss,{T,scene,S,sun,mats,see,lamps}=P,L=scene.look,buf=raster(T,cam,W,H,{skip:i=>i>=0&&see[i]}),out=new Float32Array(W*H*3)
  const lc=hex(L.light).map(x=>x*L.power*1.22),shadeC=hex(L.shade),bounce=hex(L.sky[1]),fogc=hex(L.fog[1]),fog=L.fog[0]*(P.R>40?1:0)*(cam.pos[1]>P.hi[1]?.35:1)
  const {F,R,U,k}=buf,V=T.V,sB=sun&&basis(sun.cam),sk=sun&&sun.size/sun.cam.ortho,ex=scene.parts.length&&P.R<40?1:1
  const lit=(q,n)=>{ // share of the sun that arrives, softened over nine texels
    if(!sun)return 1
    const e=P.R*2.02/sun.size*1.8,x=q[0]+n[0]*e-sun.cam.pos[0],y=q[1]+n[1]*e-sun.cam.pos[1],z=q[2]+n[2]*e-sun.cam.pos[2],u=sun.size/2+(x*sB.R[0]+y*sB.R[1]+z*sB.R[2])*sk,v=sun.size/2-(x*sB.U[0]+y*sB.U[1]+z*sB.U[2])*sk,d=x*sB.F[0]+y*sB.F[1]+z*sB.F[2]-e*.6;let s=0
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const a=Math.floor(u+i*.9),b=Math.floor(v+j*.9);s+=a<0||b<0||a>=sun.size||b>=sun.size||sun.map.Z[b*sun.size+a]>=d?1:0}
    return s/9
  }
  const col=[0,0,0],shade=(q,n,view,base,m,shadow,occ)=>{
    if(m?.mat==='Neon'||m?.glow){for(let a=0;a<3;a++)col[a]=base[a]*1.25+.06;return}
    let g=1;const ro=ROUGH[m?.mat];if(ro){const s=ro[1]*(P.R<12?12/P.R:1);g=1+ro[0]*2*(grain(q[0]*s+n[0]*.01,q[1]*s*(m.mat==='Wood'?.25:1),q[2]*s)*.6+grain(q[0]*s*3.1,q[1]*s*3.1,q[2]*s*3.1)*.4)}
    const nl=Math.max(0,n[0]*S[0]+n[1]*S[1]+n[2]*S[2])*shadow,up=n[1]*.5+.5,sh=SHINE[m?.mat]
    let spec=0,mir=0,ry=0,rx=0
    if(sh){const hx=S[0]-view[0],hy=S[1]-view[1],hz=S[2]-view[2],l=Math.hypot(hx,hy,hz)||1,nh=Math.max(0,(n[0]*hx+n[1]*hy+n[2]*hz)/l);spec=nh**sh[1]*sh[0]*shadow*1.6;const dv=n[0]*view[0]+n[1]*view[1]+n[2]*view[2];ry=view[1]-2*dv*n[1];rx=(view[0]-2*dv*n[0])*F[2]-(view[2]-2*dv*n[2])*F[0];mir=sh[0]*(.35+.65*(1+Math.min(0,dv))**3)}
    const metal=m?.mat==='Metal'||m?.mat==='Foil'||m?.mat==='DiamondPlate'
    for(let a=0;a<3;a++){
      const amb=(shadeC[a]*(.2+up*.4)+bounce[a]*(1-up)*.07+.03)*occ
      let c=base[a]*g*(nl*lc[a]*(metal?.8:1)+amb)
      if(mir){const up=Math.min(1,Math.max(0,ry/.5+.5)),mix=up*up*(3-2*up);let e=(bounce[a]+(hex0[a]-bounce[a])*Math.sqrt(Math.max(0,ry)))*mix+bounce[a]*(.18+.45*(1+Math.min(0,ry)))*(1-mix);if(metal)e=e*.8+.75*Math.exp(-(((ry-.35)/.22)**2))+.5*Math.exp(-(((Math.abs(rx)-.55)/.16)**2));c=c*(1-mir*.35)+e*mir*(metal?base[a]*1.25:.35)*occ}
      col[a]=c+spec*(metal?base[a]*.6+.4:1)*lc[a]*.8
    }
    for(const l of lamps){const dx=l.p[0]-q[0],dy=l.p[1]-q[1],dz=l.p[2]-q[2],d=Math.hypot(dx,dy,dz);if(d<l.range){const f=(1-d/l.range)**2*l.power*(.35+.65*Math.max(0,(n[0]*dx+n[1]*dy+n[2]*dz)/(d||1)))*1.5;for(let a=0;a<3;a++)col[a]+=base[a]*l.c[a]*f}}
  },hex0=hex(L.sky[0])
  const scan=(x,y)=>{const a=(x+.5-W/2)/k,b=(H/2-y-.5)/k;if(cam.ortho)return F;const d=[F[0]+R[0]*a+U[0]*b,F[1]+R[1]*a+U[1]*b,F[2]+R[2]*a+U[2]*b],l=Math.hypot(...d);return d.map(v=>v/l)}
  // Corners and joints get less sky. Read from the depth picture.
  const step=Math.max(2,Math.round(H/110)),spots=[[1,0],[-1,0],[0,1],[0,-1],[.7,.7],[-.7,.7],[.7,-.7],[-.7,-.7]],reach=Math.max(Math.min(P.R*.035,3),.02)
  const occlude=(i,x,y,z)=>{let o=0;for(let s=0;s<8;s++){const f=s%2?step:step*2.4,a=Math.round(x+spots[s][0]*f),b=Math.round(y+spots[s][1]*f);if(a<0||b<0||a>=W||b>=H)continue;const e=z-buf.Z[b*W+a]-z*.0025;if(e>0&&e<reach*3)o+=Math.min(1,e/reach)*(1-e/(reach*3))}return 1-Math.min(.72,o*.14)}
  const N=T.N,n=[0,0,0],q=[0,0,0],fogIt=(d,view)=>{if(!fog)return;const f=1-Math.exp(-d*fog),g=Math.max(0,view[0]*S[0]+view[1]*S[1]+view[2]*S[2])**8*.25;for(let a=0;a<3;a++)col[a]+=(fogc[a]*(1+g)-col[a])*f}
  for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++){
    const t=buf.I[i],o=i*3
    if(t<0){
      if(bare){out[o]=out[o+1]=out[o+2]=-1;continue}
      const d=scan(x,y)
      if(L.plain){const c=sky(L,.5-(y/H-.5)*.9,0);out[o]=c[0];out[o+1]=c[1];out[o+2]=c[2]}
      else{const s=Math.max(0,d[0]*S[0]+d[1]*S[1]+d[2]*S[2]),c=sky(L,d[1],s**220*1.2+s**14*.12*L.power);out[o]=c[0];out[o+1]=c[1];out[o+2]=c[2]}
      continue
    }
    const b=buf.B1[i],c=buf.B2[i],a=1-b-c,v=t*9;for(let j=0;j<3;j++){n[j]=N[v+j]*a+N[v+3+j]*b+N[v+6+j]*c;q[j]=V[v+j]*a+V[v+3+j]*b+V[v+6+j]*c}
    const l=Math.hypot(n[0],n[1],n[2])||1;n[0]/=l;n[1]/=l;n[2]/=l
    const view=scan(x,y);if(n[0]*view[0]+n[1]*view[1]+n[2]*view[2]>.15){n[0]=-n[0];n[1]=-n[1];n[2]=-n[2]}
    const part=T.id[t],m=part<0?scene.mats[scene.land.kinds[0]]:mats[part],nl=n[0]*S[0]+n[1]*S[1]+n[2]*S[2]
    shade(q,n,view,[T.C[t*3],T.C[t*3+1],T.C[t*3+2]],m,nl>0?lit(q,n):0,ao?occlude(i,x,y,buf.Z[i]):1)
    fogIt(Math.hypot(q[0]-cam.pos[0],q[1]-cam.pos[1],q[2]-cam.pos[2]),view)
    out[o]=col[0];out[o+1]=col[1];out[o+2]=col[2]
  }
  // See-through pieces: nearest one over what is behind. Enough for water, glass and mist.
  if(see.some(Boolean)){
    const g=raster(T,cam,W,H,{skip:i=>i<0||!see[i]})
    for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++){
      const t=g.I[i];if(t<0||g.Z[i]>=buf.Z[i])continue
      const b=g.B1[i],c=g.B2[i],a=1-b-c,v=t*9;for(let j=0;j<3;j++){n[j]=N[v+j]*a+N[v+3+j]*b+N[v+6+j]*c;q[j]=V[v+j]*a+V[v+3+j]*b+V[v+6+j]*c}
      const part=T.id[t],m=mats[part],view=scan(x,y),o=i*3
      if(m.mat==='Glass'&&n[1]>.9){const w=.05;n[0]+=grain(q[0]*.7,1,q[2]*1.6)*w;n[2]+=grain(q[0]*.9,7,q[2]*1.3)*w}
      shade(q,n,view,[T.C[t*3],T.C[t*3+1],T.C[t*3+2]],m,lit(q,n),1);fogIt(Math.hypot(q[0]-cam.pos[0],q[1]-cam.pos[1],q[2]-cam.pos[2]),view)
      const f=scene.parts[part].a??.4;for(let j=0;j<3;j++)out[o+j]=out[o+j]<0?col[j]:out[o+j]*f+col[j]*(1-f)
      if(f<.6)buf.I[i]=t
    }
  }
  // Tone: soft shoulder, then back to normal colors at the asked size.
  const rgb=new Uint8Array(w*h*3),mask=new Uint8Array(w*h),tone=x=>{x=Math.max(0,x)*ex;return x<.6?x:.6+.4*(1-Math.exp(-(x-.6)/.4))},id=ids&&new Int32Array(w*h).fill(-2)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const s=[0,0,0];let on=0
    for(let b=0;b<ss;b++)for(let a=0;a<ss;a++){const o=((y*ss+b)*W+x*ss+a)*3;if(out[o]<0)continue;on++;for(let j=0;j<3;j++)s[j]+=tone(out[o+j])}
    const o=(y*w+x)*3;for(let j=0;j<3;j++)rgb[o+j]=on?srgb(s[j]/on):0
    mask[y*w+x]=on*2>=ss*ss&&buf.I[(y*ss+(ss>>1))*W+x*ss+(ss>>1)]>=0||bare&&on*2>=ss*ss?1:0
    if(id){const t=buf.I[(y*ss+(ss>>1))*W+x*ss+(ss>>1)];id[y*w+x]=t<0?-2:T.id[t]}
  }
  return {w,h,rgb,mask,id}
}
// Where to stand for a view of the whole thing.
function view(P,kind='hero',aspect=16/9){
  const {lo,hi,mid,R}=P,d=[hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]],object=d[1]>Math.max(d[0],d[2])*.45||R<30,fov=object?30:42
  const from={hero:[object?28:32,object?14:27],front:[0,object?3:16],side:[90,object?3:16],back:[180,object?6:22],left:[-38,object?12:24],top:[0,89.5],low:[-20,object?-14:7]}[kind]
  if(!from)throw Error('view is hero, front, side, back, left, top, low, photo, or yaw,pitch such as 30,20')
  return look(P,from,fov,aspect,mid,object||kind==='top'||kind==='back'?undefined:heart(P))
}
// What was built, without the ground, the trees and the hills around it: a map is seen from close enough to be judged.
const AROUND=/^(?:tree|crown|bush|rock|grass|flowers|mushroom|cloud|mountain|cliff|water|path|floor|garland|)(?:\/|$)/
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
const lensCam=(p)=>{const c=Math.cos(p.roll*rad),s=Math.sin(p.roll*rad),pitch=Math.atan((p.horizon-.5)*2*Math.tan(p.fov/2*rad));void c;return {pos:[0,p.eye,0],dir:[0,Math.sin(pitch),-Math.cos(pitch)],up:p.roll?[s,Math.cos(p.roll*rad),0]:undefined,fov:p.fov}}
module.exports={prepare,draw,view,look,lensCam,raster,triangles,basis,hex,srgb,LIN,mul,sunDir}
