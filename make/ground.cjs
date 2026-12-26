'use strict'
// The ground of a recipe made of its own pieces, with no Terrain of Roblox: few large triangles where it is flat, small ones
// where it bends or changes material, and a slope around the map down to its lowest point, so that it has no wall at the edge.
// Right triangles that split only where they are wrong by more than `max` (RTIN). Neighbours always share their corners.
function mesh(N,z,extra,max,weight=()=>1){
  const S=N-1,E=new Float32Array(N*N),small=S*S,count=small*2-2,last=count-small,at=(x,y)=>y*N+x
  for(let i=count-1;i>=0;i--){
    let id=i+2,ax=0,ay=0,bx=0,by=0,cx=0,cy=0;if(id&1)bx=by=cx=S;else ax=ay=cy=S
    while((id>>=1)>1){const mx=(ax+bx)>>1,my=(ay+by)>>1;if(id&1){bx=ax;by=ay;ax=cx;ay=cy}else{ax=bx;ay=by;bx=cx;by=cy}cx=mx;cy=my}
    const mx=(ax+bx)>>1,my=(ay+by)>>1,m=at(mx,my);let e=Math.max(E[m],Math.abs((z(ax,ay)+z(bx,by))/2-z(mx,my))*weight(mx,my),extra(ax,ay,bx,by,cx,cy))
    if(i<last)e=Math.max(e,E[at((ax+cx)>>1,(ay+cy)>>1)],E[at((bx+cx)>>1,(by+cy)>>1)])
    E[m]=e
  }
  const out=[],go=(ax,ay,bx,by,cx,cy)=>{const mx=(ax+bx)>>1,my=(ay+by)>>1;if(Math.abs(ax-cx)+Math.abs(ay-cy)>1&&E[at(mx,my)]>max){go(cx,cy,ax,ay,mx,my);go(bx,by,cx,cy,mx,my)}else out.push([ax,ay,bx,by,cx,cy])}
  go(0,0,S,S,S,0);go(S,S,0,0,0,S);return out
}
// Is the point over this water?
function over(w,x,z){
  const dx=x-w.x,dz=z-w.z;if(w.k==='disc')return Math.hypot(dx,dz)<w.r
  if(w.k==='box'){const c=Math.cos(w.turn),s=Math.sin(w.turn);return Math.abs(dx*c-dz*s)<w.size[0]/2&&Math.abs(dx*s+dz*c)<w.size[1]/2}
  for(let i=0;i<w.pts.length-1;i++){const [a,b]=w.pts[i],u=w.pts[i+1][0]-a,v=w.pts[i+1][1]-b,t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)));if(Math.hypot(x-a-u*t,z-b-v*t)<w.w/2)return true}return false
}
function ground(land,{triangle,pools=[],parts=[],mats={},limit=Math.min(5000,1500+land.nx*land.sx*land.nz*land.sz/14),blades=520}){
  const {nx,nz,sx,sz,x0,z0,K}=land,H=[...land.H],W=nx*sx,D=nz*sz,side=Math.min(W,D),tx=Math.max(1,Math.round(W/side)),tz=Math.max(1,Math.round(D/side)),low=Math.min(...H),bottom=low-.3
  // Water that reaches the edge of the map ends in a bank, and does not hang in the air.
  for(const w of pools)for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const x=x0+i*sx,z=z0+j*sz,e=Math.min(x-x0,z-z0,x0+W-x,z0+D-z),k=j*(nx+1)+i,top=w.y+1.1;if(e<7&&H[k]<top&&over(w,x,z)){const t=1-e/7,q=Math.min(1,t*1.6);H[k]+=(top-H[k])*q*q*(3-2*q)}}
  const cell=(x,z)=>{const u=Math.max(0,Math.min(nx-1e-6,(x-x0)/sx)),w=Math.max(0,Math.min(nz-1e-6,(z-z0)/sz));return [u,w]}
  const high=(x,z)=>{const [u,w]=cell(x,z),i=Math.floor(u),j=Math.floor(w),a=u-i,c=w-j,q=(p,r)=>H[r*(nx+1)+p];return (q(i,j)*(1-a)+q(i+1,j)*a)*(1-c)+(q(i,j+1)*(1-a)+q(i+1,j+1)*a)*c}
  // How much of each material is around a point, softened, so that two materials meet in a smooth line and not in steps.
  const M=nx+1,share=land.kinds.map((_,k)=>{let a=Float32Array.from(K,v=>v===k?1:0);for(let t=0;t<2&&land.kinds.length>1;t++){const c=new Float32Array(a.length);for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){let s=0,n=0;for(let q=-1;q<2;q++)for(let p=-1;p<2;p++)if(i+p>=0&&i+p<=nx&&j+q>=0&&j+q<=nz){s+=a[(j+q)*M+i+p];n++}c[j*M+i]=s/n}a=c}return a})
  const much=(k,x,z)=>{const [u,w]=cell(x,z),i=Math.floor(u),j=Math.floor(w),a=u-i,c=w-j,A=share[k];return (A[j*M+i]*(1-a)+A[j*M+i+1]*a)*(1-c)+(A[(j+1)*M+i]*(1-a)+A[(j+1)*M+i+1]*a)*c}
  const kind=(x,z)=>{let best=0,most=-1;for(let k=0;k<share.length;k++){const v=much(k,x,z);if(v>most){most=v;best=k}}return best}
  // Where things stand the ground must be exact. Elsewhere a little less is not seen.
  const G=2,gx=Math.ceil(W/G)+1,gz=Math.ceil(D/G)+1,stand=new Uint8Array(gx*gz),mark=(x,z)=>Math.max(0,Math.min(gz-1,Math.floor((z-z0)/G)))*gx+Math.max(0,Math.min(gx-1,Math.floor((x-x0)/G)))
  for(const p of parts){
    if(p.soft||p.pool||!p.size)continue
    const e=[0,1,2].map(i=>(Math.abs(p.r[i*3])*p.size[0]+Math.abs(p.r[i*3+1])*p.size[1]+Math.abs(p.r[i*3+2])*p.size[2])/2);if(p.p[1]-e[1]>high(p.p[0],p.p[2])+2)continue
    for(let z=Math.max(z0,p.p[2]-e[2]-.5);z<=Math.min(z0+D,p.p[2]+e[2]+.5+G);z+=G)for(let x=Math.max(x0,p.p[0]-e[0]-.5);x<=Math.min(x0+W,p.p[0]+e[0]+.5+G);x+=G)stand[mark(x,z)]=1
  }
  // The shore too, or the water line would not be where the foam is. Under water it may be wrong by a third of the depth.
  const wet=new Float32Array((nx+1)*(nz+1)).fill(1),under=(x,z)=>{const [u,w]=cell(x,z);return wet[Math.round(w)*(nx+1)+Math.round(u)]}
  for(const w of pools)for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const k=j*(nx+1)+i;if(H[k]<w.y&&over(w,x0+i*sx,z0+j*sz))wet[k]=Math.min(1,.1/Math.max(.1,(w.y-H[k])/3))+1}
  for(const w of pools)for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++)if(Math.abs(H[j*(nx+1)+i]-w.y)<.8&&over(w,x0+i*sx,z0+j*sz))stand[mark(x0+i*sx,z0+j*sz)]=2
  const busy=(x,z)=>stand[mark(x,z)]>0
  const power=Math.max(3,Math.min(8,Math.ceil(Math.log2(Math.max(W/tx,D/tz)/2)))),N=2**power+1
  // A triangle that two materials share is cut along the line where they are equal.
  const cut=(P,t)=>{
    if(t[0]===t[1]&&t[1]===t[2])return [[P,t[0]]]
    const i=t[1]===t[2]?0:t[0]===t[2]?1:t[0]===t[1]?2:-1;if(i<0)return [[P,kind((P[0][0]+P[1][0]+P[2][0])/3,(P[0][2]+P[1][2]+P[2][2])/3)]]
    const a=P[i],b=P[(i+1)%3],c=P[(i+2)%3],one=t[i],two=t[(i+1)%3],f=q=>much(one,q[0],q[2])-much(two,q[0],q[2]),A=f(a),at=q=>{const B=f(q),s=Math.max(.06,Math.min(.94,A/(A-B||1)));return a.map((v,k)=>v+(q[k]-v)*s)},m=at(b),n=at(c)
    return [[[a,m,n],one],[[m,b,c],two],[[m,c,n],two]]
  }
  // As exact as the number of pieces allows.
  const make=(max,grain,far)=>{
    const tris=[],edge=[new Map(),new Map(),new Map(),new Map()]
    for(let a=0;a<tx;a++)for(let c=0;c<tz;c++){
      const X=i=>x0+(a+i/(N-1))*W/tx,Z=j=>z0+(c+j/(N-1))*D/tz,Y=new Float64Array(N*N),T=new Uint8Array(N*N);for(let j=0;j<N;j++)for(let i=0;i<N;i++){Y[j*N+i]=high(X(i),Z(j));T[j*N+i]=kind(X(i),Z(j))}
      const step=Math.max(W/tx,D/tz)/(N-1),extra=(ax,ay,bx,by,cx,cy)=>{const l=Math.hypot(ax-bx,ay-by)*step;if(l>400)return 1e6;const t=T[ay*N+ax];return l>grain&&(T[by*N+bx]!==t||T[cy*N+cx]!==t||T[((ay+by)>>1)*N+((ax+bx)>>1)]!==t)?1e6:0}
      for(const [ax,ay,bx,by,cx,cy] of mesh(N,(i,j)=>Y[j*N+i],extra,max,(i,j)=>{const x=X(i),z=Z(j),u=under(x,z);return busy(x,z)?1:u>1?u-1:far})){
        const P=[[ax,ay],[bx,by],[cx,cy]].map(([i,j])=>[X(i),Y[j*N+i],Z(j)]),T3=[T[ay*N+ax],T[by*N+bx],T[cy*N+cx]];tris.push(...cut(P,T3))
        for(const [[i,j],q] of [[[ax,ay],P[0]],[[bx,by],P[1]],[[cx,cy],P[2]]]){if(c===0&&j===0)edge[0].set(q[0],q);if(a===tx-1&&i===N-1)edge[1].set(q[2],q);if(c===tz-1&&j===N-1)edge[2].set(q[0],q);if(a===0&&i===0)edge[3].set(q[2],q)}
      }
    }
    return {tris,edge}
  }
  // First the free ground gives way, then the lines between materials, and only at the end the ground under things.
  let r,max=.1,grain=4.5,far=.28;for(let k=0;k<26;k++){r=make(max,grain,far);if(r.tris.length*2<=limit)break;if(k<4){far/=1.35;grain*=1.12}else{max*=1.18;grain*=1.12}}
  const {tris,edge}=r,line=(m,back)=>[...m.values()].sort((a,b)=>back?b[0]-a[0]||b[2]-a[2]:a[0]-b[0]||a[2]-b[2])
  // The slope around: gentle enough to walk on, unless the edge is very high.
  const sides=[[line(edge[0]),0,-1],[line(edge[1]),1,0],[line(edge[2],true),0,1],[line(edge[3],true),-1,0]],foot=(q,ox,oz)=>{const w=Math.min(28,Math.max(1.5,(q[1]-bottom)*1.7));return [q[0]+ox*w,bottom,q[2]+oz*w]}
  for(const [l,ox,oz] of sides)for(let i=0;i<l.length-1;i++){
    const p=l[i],q=l[i+1],a=foot(p,ox,oz),b=foot(q,ox,oz),k=kind((p[0]+q[0])/2,(p[2]+q[2])/2);tris.push([[p,q,b],k],[[p,b,a],k])
  }
  sides.forEach(([l,ox,oz],i)=>{const [,nx2,nz2]=sides[(i+1)%4],q=l.at(-1),k=kind(q[0],q[2]),a=foot(q,ox,oz),b=foot(q,nx2,nz2),c=foot(q,(ox+nx2)*.75,(oz+nz2)*.75);tris.push([[q,a,c],k],[[q,c,b],k])})
  const out=[];for(const [[a,b,c],k] of tris){
    const mx=(a[0]+b[0]+c[0])/3,mz=(a[2]+b[2]+c[2])/3,my=(a[1]+b[1]+c[1])/3,w=pools.find(w=>w.y>my&&over(w,mx,mz)),deep=w?Math.min(.24,(w.y-my)*.045):0
    const up=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);for(const q of up>=0?triangle(a,b,c,2):triangle(a,c,b,2))out.push({...q,m:land.kinds[k],...(deep&&{tone:-deep})})
  }
  // Foam where the water meets the shore: the line of the ground at that height.
  const foam=[];for(const w of pools)for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const X=x0+i*sx,Z=z0+j*sz;if(!over(w,X+sx/2,Z+sz/2))continue
    const c=[[X,Z,H[j*(nx+1)+i]],[X+sx,Z,H[j*(nx+1)+i+1]],[X+sx,Z+sz,H[(j+1)*(nx+1)+i+1]],[X,Z+sz,H[(j+1)*(nx+1)+i]]],hit=[]
    for(let q=0;q<4;q++){const a=c[q],b=c[(q+1)%4];if((a[2]<w.y)!==(b[2]<w.y)){const t=(w.y-a[2])/(b[2]-a[2]);hit.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])}}
    for(let q=0;q+1<hit.length;q+=2){const [a,b]=[hit[q],hit[q+1]],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.05)continue;const u=[(b[0]-a[0])/l,(b[1]-a[1])/l];foam.push({k:'box',size:[l+.35,.1,.55+((i*7+j*13)%5)*.12],p:[(a[0]+b[0])/2,w.y+.03,(a[1]+b[1])/2],r:[u[0],0,-u[1],0,1,0,u[1],0,u[0]],soft:1,a:.35})}
  }
  // Tufts of grass, thin wedges that nothing touches, where the ground is grass, dry, not steep and free.
  const grass=[],rnd=(i,s)=>{let h=Math.imul(i+1,374761393)+Math.imul(s,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296},tufts=Math.min(Math.floor(blades/3),Math.round(W*D/60))
  for(let i=0,tries=0;i<tufts&&tries<tufts*6;tries++){
    const x=x0+rnd(tries,1)*W,z=z0+rnd(tries,2)*D,k=kind(x,z);if(!/Grass/.test(mats[land.kinds[k]]?.mat)||busy(x,z)||much(k,x,z)<.9)continue
    const y=high(x,z);if(Math.abs(high(x+1,z)-high(x-1,z))+Math.abs(high(x,z+1)-high(x,z-1))>1.6||pools.some(w=>y<w.y+.4&&over(w,x,z)))continue
    i++
    for(let q=0;q<3;q++){const a=q*2.1+rnd(tries,3+q)*1.4,h=.8+rnd(tries,6+q)*1.1,c=Math.cos(a),s=Math.sin(a),l=.16+rnd(tries,9+q)*.22,C=Math.cos(l),S=Math.sin(l);grass.push({k:'wedge',size:[.09,h,.42],p:[x+s*.16,y+h*C/2-.12,z+c*.16],r:[c,s*S,s*C,0,C,-S,-s,c*S,c*C],m:land.kinds[k],soft:1,tone:.16+rnd(tries,12+q)*.24})}
  }
  // The shape of each water as a grid with the depth at its corners, for the surface that moves and for swimming.
  const sheets=[];for(const w of pools){
    const R=w.k==='disc'?[w.x-w.r,w.z-w.r,w.x+w.r,w.z+w.r]:w.k==='box'?(h=>[w.x-h,w.z-h,w.x+h,w.z+h])(Math.hypot(...w.size)/2):[Math.min(...w.pts.map(p=>p[0]))-w.w/2,Math.min(...w.pts.map(p=>p[1]))-w.w/2,Math.max(...w.pts.map(p=>p[0]))+w.w/2,Math.max(...w.pts.map(p=>p[1]))+w.w/2]
    const X=Math.max(x0,R[0]),Z=Math.max(z0,R[1]),A=Math.min(x0+W,R[2])-X,B=Math.min(z0+D,R[3])-Z;if(A<=0||B<=0)continue
    for(let c=1.4;;c*=1.2){
      const mx=Math.max(1,Math.floor(A/c)),mz=Math.max(1,Math.floor(B/c)),V=Buffer.alloc((mx+1)*(mz+1)),wetAt=(x,z)=>over(w,x,z)&&high(x,z)<w.y+.05;let n=0
      const put=(i,j)=>{const k=j*(mx+1)+i;if(!V[k]){V[k]=1+Math.max(0,Math.min(250,Math.round((w.y-high(X+i*c,Z+j*c))*10)));n++}}
      for(let j=0;j<mz;j++)for(let i=0;i<mx;i++){const x=X+i*c,z=Z+j*c;if([[0,0],[1,0],[0,1],[1,1],[.5,.5]].some(([p,q])=>wetAt(x+p*c,z+q*c)))for(const [p,q] of [[0,0],[1,0],[0,1],[1,1]])put(i+p,j+q)}
      if(n>1500&&c<40)continue;if(n)sheets.push({x:X,z:Z,cell:c,nx:mx,nz:mz,y:w.y,deep:V});break
    }
  }
  return {parts:out,foam,grass,sheets,lowest:low,error:max}
}
module.exports={ground,mesh}