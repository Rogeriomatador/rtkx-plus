'use strict'
// What every material looks like up close, made by this computer: brick, tiles, planks, stone, sand, cloth, brushed metal.
// One tile of each repeats without a seam. The drawing, the live page and the glTF read the same tile, so the recipe only
// says "Brick". Roblox has its own picture for each of these names: this one is close to it, not a copy of it.
{
const N=256
const fr=x=>x-Math.floor(x),mix=(a,b,t)=>a+(b-a)*t,step=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
const h2=(x,y,s)=>{let h=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(s,1440662683)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296}
// Smooth noise that repeats after fx by fy cells.
function noise(u,v,fx,fy,s){const x=u*fx,y=v*fy,i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,p=a*a*(3-2*a),q=b*b*(3-2*b),m=(k,n)=>((k%n)+n)%n,A=m(i,fx),B=m(i+1,fx),C=m(j,fy),D=m(j+1,fy);return mix(mix(h2(A,C,s),h2(B,C,s),p),mix(h2(A,D,s),h2(B,D,s),p),q)}
function fbm(u,v,f,o,s,k=1){let a=0,w=.5,t=0;for(let i=0;i<o;i++){a+=noise(u,v,f<<i,Math.max(1,Math.round(f*k))<<i,s+i)*w;t+=w;w*=.5}return a/t}
// Cells: distance to the nearest point, to the second one, and which cell it is.
function cells(u,v,f,s,jit=.9){const x=u*f,y=v*f,i=Math.floor(x),j=Math.floor(y);let a=9,b=9,id=0;for(let q=-1;q<=1;q++)for(let p=-1;p<=1;p++){const X=((i+p)%f+f)%f,Y=((j+q)%f+f)%f,dx=i+p+.5+(h2(X,Y,s)-.5)*jit-x,dy=j+q+.5+(h2(X,Y,s+9)-.5)*jit-y,d=Math.sqrt(dx*dx+dy*dy);if(d<a){b=a;a=d;id=h2(X,Y,s+5)}else if(d<b)b=d}return [a,b,id]}
// Rows of blocks with joints: gives [edge 0..1, id, x in block, y in block].
function blocks(u,v,nx,ny,shift,gap,s,skew=0){const y=v*ny,j=Math.floor(y),o=(j%2)*shift+(skew?(h2(0,((j%ny)+ny)%ny,s)-.5)*skew:0),x=u*nx+o,i=Math.floor(x),a=x-i,b=y-j,gx=gap*nx,gy=gap*ny,e=Math.min(step(0,gx,a),step(0,gx,1-a),step(0,gy,b),step(0,gy,1-b));return [e,h2(((i%nx)+nx)%nx,((j%ny)+ny)%ny,s+3),a,b]}
/* Each: studs of one tile, and f(u,v,o): o[0] light 0..2, o[1] warm -1..1, o[2] height in studs, o[3] roughness. */
const grainy=(f,k,amp,rough)=>(u,v,o)=>{const a=fbm(u,v,f,4,3),b=noise(u,v,f*13,f*13,8);o[0]=1+(a-.5)*amp+(b-.5)*amp*.35;o[1]=(a-.5)*k;o[2]=a*.12+b*.02;o[3]=rough}
const wood=(u,v,o,s)=>{const w=noise(u,v,4,2,s)*.35,g=noise(u+w*.12,v,46,3,s+1),r=Math.sin((u*9+w*3+noise(u,v,3,2,s+4)*1.4)*6.283)*.5+.5;o[0]=.86+g*.2+r*.12;o[1]=(g-.5)*.35;o[2]=g*.035+r*.012;o[3]=.72}
const SURFACE={
  Grass:[12,(u,v,o)=>{
    const patch=fbm(u,v,4,4,2),tuft=noise(u,v,35,36,86)
    const blade=noise(u+tuft*.013,v,123,32,6)*noise(u,v+patch*.02,34,112,7)
    const moss=step(.39,.63,fbm(u+tuft*.015,v,5,4,71,1.4))-.5
    o[0]=.51+patch*.55+tuft*.16+blade*.52+moss*.32
    o[1]=(patch-.5)*1.1+(tuft-.5)*.55-moss*.28
    o[2]=patch*.1+blade*.072+tuft*.02;o[3]=.95
  }],
  LeafyGrass:[6,(u,v,o)=>{const [a,b,id]=cells(u,v,13,4),[c,,k]=cells(u,v,7,8);o[0]=.62+id*.42+(b-a)*.3-c*.2;o[1]=(id-.5)*.8+(k-.5)*.3;o[2]=(.8-a)*.22+(1-c)*.12;o[3]=.85}],
  Ground:[8,grainy(5,.4,.5,.95)],Mud:[8,(u,v,o)=>{const a=fbm(u,v,5,4,3);o[0]=.8+a*.35;o[1]=(a-.5)*.3;o[2]=a*.2;o[3]=mix(.35,.9,step(.42,.6,a))}],
  Sand:[8,(u,v,o)=>{const w=fbm(u,v,3,3,5),r=Math.sin((v*9+w*2.2+Math.sin(u*6.283)*.22)*6.283),g=noise(u,v,120,120,3);o[0]=.95+r*.035+(g-.5)*.12+(w-.5)*.12;o[1]=(w-.5)*.2;o[2]=r*.016+g*.006;o[3]=.93}],
  Rock:[10,(u,v,o)=>{const a=fbm(u,v,3,5,11),b=1-Math.abs(fbm(u,v,4,4,21)*2-1),[c,d]=cells(u,v,5,31);const k=step(.02,.12,d-c);o[0]=.68+a*.46+b*.14-(1-k)*.1;o[1]=(a-.5)*.35;o[2]=a*.55+b*.2-(1-k)*.05;o[3]=.92}],
  Basalt:[8,(u,v,o)=>{const [a,b,id]=cells(u,v,5,4),k=step(.03,.12,b-a),n=noise(u,v,60,60,5);o[0]=.7+k*.26+id*.12+(n-.5)*.16;o[1]=(id-.5)*.15;o[2]=k*.09+id*.07;o[3]=.9}],
  Slate:[8,(u,v,o)=>{const a=fbm(u,v,4,5,7,2),[c,d,id]=cells(u,v,4,13),k=step(.015,.07,d-c);o[0]=.74+a*.34+(id-.5)*.16-(1-k)*.22;o[1]=(id-.5)*.22;o[2]=a*.16+id*.07-(1-k)*.08;o[3]=.78}],
  Cobblestone:[8,(u,v,o)=>{const [a,b,id]=cells(u,v,8,6,.7),k=step(.04,.24,b-a),n=noise(u,v,48,48,3);o[0]=(.42+k*.56)*(.86+id*.26)+(n-.5)*.1;o[1]=(id-.5)*.35;o[2]=k*.2+(1-a)*.05+n*.01;o[3]=.85}],
  Pebble:[6,(u,v,o)=>{const [a,b,id]=cells(u,v,14,6),k=step(.04,.3,b-a);o[0]=(.45+k*.55)*(.76+id*.44);o[1]=(id-.5)*.5;o[2]=k*.1;o[3]=.7}],
  Brick:[8,(u,v,o)=>{const [e,id]=blocks(u,v,5,12,.5,.011,2),n=fbm(u,v,24,2,5);o[0]=e>.5?.82+id*.26+(n-.5)*.22:1.12+(n-.5)*.2;o[1]=e>.5?(id-.5)*.5:-.6;o[2]=e*.07+n*.02;o[3]=.9}],
  Concrete:[10,(u,v,o)=>{const a=fbm(u,v,3,4,4),b=noise(u,v,110,110,6);o[0]=.9+a*.18+(b-.5)*.07;o[1]=0;o[2]=b*.01;o[3]=.86}],
  Asphalt:[8,(u,v,o)=>{const b=noise(u,v,120,120,6),a=fbm(u,v,3,3,2);o[0]=.8+b*.3+a*.12;o[1]=0;o[2]=b*.03;o[3]=.93}],
  Pavement:[8,(u,v,o)=>{const [e,id]=blocks(u,v,3,3,0,.008,2),n=fbm(u,v,20,2,5);o[0]=(.62+e*.38)*(.92+id*.12)+(n-.5)*.12;o[1]=0;o[2]=e*.06+n*.01;o[3]=.86}],
  Limestone:[12,(u,v,o)=>{
    const [e,id]=blocks(u,v,4,9,.5,.006,8,.35)
    const grain=fbm(u,v,22,3,5),stain=fbm(u,v,3,4,42,1.7),pore=step(.73,.93,noise(u,v,123,118,77))
    const wear=step(.6,.8,grain)*(1-e)
    const weather=(stain-.5)*.27+(grain-.5)*.21-pore*.16-wear*.12
    o[0]=(.81+e*.19)*(.93+id*.14)+weather
    o[1]=(id-.5)*.24+(stain-.5)*.54
    o[2]=e*.038+grain*.035-pore*.009-wear*.019;o[3]=.79+stain*.16
  }],
  Sandstone:[8,(u,v,o)=>{const w=fbm(u,v,3,3,5),r=noise(u*.02,v+w*.05,1,26,7),n=noise(u,v,90,90,5);o[0]=.86+r*.24+(n-.5)*.1;o[1]=(r-.5)*.6;o[2]=r*.09+n*.01;o[3]=.92}],
  Granite:[6,(u,v,o)=>{const a=noise(u,v,60,60,2),b=noise(u,v,130,130,3);o[0]=.78+a*.28+(b>.72?.22:0)-(b<.2?.22:0);o[1]=(a-.5)*.3;o[2]=0;o[3]=.55}],
  Marble:[10,(u,v,o)=>{const w=fbm(u,v,3,5,9),k=1-Math.abs(Math.sin((u+v*2+w*1.7)*6.283)),q=k**9;o[0]=1.02-q*.3+(w-.5)*.08;o[1]=-q*.2;o[2]=0;o[3]=.25}],
  Plaster:[10,(u,v,o)=>{const a=fbm(u,v,4,4,4),b=noise(u,v,70,70,5);o[0]=.95+a*.09+(b-.5)*.05;o[1]=(a-.5)*.15;o[2]=a*.05+b*.012;o[3]=.93}],
  Wood:[6,(u,v,o)=>wood(u,v,o,3)],
  WoodPlanks:[8,(u,v,o)=>{const x=u*6,i=Math.floor(x),a=x-i,y=fr(v+h2(i,1,4)),k=Math.min(step(0,.05,a),step(0,.05,1-a),step(0,.006,y),step(0,.006,1-y)),id=h2(i,2,4);wood(fr(u+id*.37),fr(v+id),o,3);o[0]=o[0]*(.84+id*.3)*(.4+k*.6);o[1]+=(id-.5)*.4;o[2]+=k*.06;o[3]=.74}],
  ClayRoofTiles:[8,(u,v,o)=>{const x=u*8,y=v*7,i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,c=Math.sin(a*Math.PI),id=h2(i%8,j%7,3),n=noise(u,v,60,60,5);o[0]=(.42+.62*Math.sqrt(c))*(.84+id*.3)*(.74+.26*step(0,.14,b))+(n-.5)*.1;o[1]=(id-.5)*.55;o[2]=c*.24+b*.1;o[3]=.78}],
  RoofShingles:[8,(u,v,o)=>{const [,id,a,b]=blocks(u,v,9,9,.5,.01,6),n=noise(u,v,20,90,5),g=step(0,.05,a)*step(0,.05,1-a);o[0]=(.8+id*.3)*(.62+.38*step(0,.16,b))*(.7+.3*g)+(n-.5)*.1;o[1]=(id-.5)*.3;o[2]=b*.1+g*.02;o[3]=.86}],
  Fabric:[4,(u,v,o)=>{const a=Math.sin(u*64*6.283),b=Math.sin(v*64*6.283),k=(Math.floor(u*64)+Math.floor(v*64))%2,n=fbm(u,v,3,3,3);o[0]=.9+(k?a:b)*.05+(n-.5)*.16;o[1]=0;o[2]=(k?a*a:b*b)*.008+n*.02;o[3]=.98}],
  Carpet:[4,(u,v,o)=>{const n=noise(u,v,90,90,3),a=fbm(u,v,4,3,5);o[0]=.8+n*.3+(a-.5)*.14;o[1]=0;o[2]=n*.05;o[3]=1}],
  Leather:[3,(u,v,o)=>{const [a,b,id]=cells(u,v,22,5),k=step(.02,.22,b-a),n=fbm(u,v,4,3,8);o[0]=.72+k*.24+(id-.5)*.08+(n-.5)*.2;o[1]=(n-.5)*.2;o[2]=k*.018;o[3]=.52}],
  Metal:[6,(u,v,o)=>{const a=noise(u,v,150,2,4),b=noise(u,v,64,1,6),c=fbm(u,v,4,3,8);o[0]=.96+(a-.5)*.07+(b-.5)*.04+(c-.5)*.06;o[1]=0;o[2]=(a-.5)*.0012;o[3]=.24+c*.12}],
  Foil:[5,(u,v,o)=>{const [a,b,id]=cells(u,v,9,5);o[0]=1;o[1]=0;o[2]=(id-.5)*.05+(b-a)*.04;o[3]=.14}],
  CorrodedMetal:[8,(u,v,o)=>{const a=fbm(u,v,4,5,4),k=step(.44,.6,a),n=noise(u,v,70,70,4);o[0]=mix(.95,.72,k)+(n-.5)*.18;o[1]=k*1.6;o[2]=k*.03+n*.01*k;o[3]=mix(.4,.95,k)}],
  DiamondPlate:[4,(u,v,o)=>{const x=u*8,y=v*8,i=Math.floor(x),j=Math.floor(y),a=fr(x)-.5,b=fr(y)-.5,s=(i+j)%2?1:-1,p=(a+b*s)*.7,q=(a-b*s)*.7,k=step(1,.75,Math.sqrt((p/.33)**2+(q/.1)**2));o[0]=.92+k*.16;o[1]=0;o[2]=k*.05;o[3]=.32}],
  CeramicTiles:[8,(u,v,o)=>{const [e,id]=blocks(u,v,6,6,0,.007,2);o[0]=e>.5?.95+id*.08:.7;o[1]=0;o[2]=e*.03;o[3]=e>.5?.12:.8}],
  Snow:[8,(u,v,o)=>{const a=fbm(u,v,3,4,4),b=noise(u,v,120,120,5);o[0]=.96+a*.06+(b>.93?.1:0);o[1]=-.05;o[2]=a*.18;o[3]=.7}],
  Ice:[8,(u,v,o)=>{const [a,b]=cells(u,v,4,6),k=step(.05,0,b-a),n=fbm(u,v,3,4,4);o[0]=.92+n*.14+k*.16;o[1]=-.1;o[2]=n*.05;o[3]=.12}],
  Glacier:[10,(u,v,o)=>{const a=fbm(u,v,3,5,9),b=1-Math.abs(a*2-1);o[0]=.86+b*.2;o[1]=-.2;o[2]=b*.3;o[3]=.4}],
  Salt:[8,(u,v,o)=>{const [a,b]=cells(u,v,6,6),k=step(.04,.1,b-a);o[0]=.86+k*.14;o[1]=0;o[2]=-k*.04;o[3]=.85}],
  CrackedLava:[8,(u,v,o)=>{const w=noise(u,v,8,8,3)*.02,[a,b,id]=cells(fr(u+w),v,5,6),k=step(.03,.13,b-a);o[0]=k?(.3+id*.12)*k:0;o[1]=0;o[2]=k*.2;o[3]=.9;o[4]=1-k}],
  Water:[14,(u,v,o)=>{const a=fbm(u,v,4,4,21),b=fbm(v,u,7,3,33);o[0]=.7+b*.6;o[1]=0;o[2]=a*.26+b*.1;o[3]=.02}],
  Cardboard:[4,(u,v,o)=>{const n=noise(u,v,90,20,5);o[0]=.93+n*.1;o[1]=0;o[2]=0;o[3]=.95}],Rubber:[4,grainy(20,0,.08,.7)],
  Plastic:[4,(u,v,o)=>{const n=noise(u,v,110,110,5);o[0]=1;o[1]=0;o[2]=n*.006;o[3]=.5}]
}
const plain={SmoothPlastic:.34,Glass:.04,Neon:1,ForceField:1,Water:.02}
const cache=new Map()
/* One tile with its smaller copies. Each level: n pixels, light, warm, nx, ny (slope), rough, glow. */
function tile(name){
  if(cache.has(name))return cache.get(name)
  const s=SURFACE[name];if(!s){cache.set(name,null);return null}
  const [studs,f]=s,o=[1,0,0,.8,0],L=new Float32Array(N*N),W=new Float32Array(N*N),H=new Float32Array(N*N),G=new Float32Array(N*N);let E=null
  for(let y=0,i=0;y<N;y++)for(let x=0;x<N;x++,i++){o[4]=0;f((x+.5)/N,(y+.5)/N,o);L[i]=o[0];W[i]=o[1];H[i]=o[2];G[i]=o[3];if(o[4]){E??=new Float32Array(N*N);E[i]=o[4]}}
  const X=new Float32Array(N*N),Y=new Float32Array(N*N),k=N/studs/2;for(let y=0,i=0;y<N;y++)for(let x=0;x<N;x++,i++){X[i]=(H[y*N+(x+1)%N]-H[y*N+(x+N-1)%N])*k;Y[i]=(H[((y+1)%N)*N+x]-H[((y+N-1)%N)*N+x])*k}
  const levels=[{n:N,L,W,X,Y,G,E}]
  for(let n=N;n>2;n>>=1){const a=levels.at(-1),m=n>>1,down=A=>{if(!A)return null;const B=new Float32Array(m*m);for(let y=0;y<m;y++)for(let x=0;x<m;x++)B[y*m+x]=(A[(y*2)*n+x*2]+A[(y*2)*n+x*2+1]+A[(y*2+1)*n+x*2]+A[(y*2+1)*n+x*2+1])/4;return B};levels.push({n:m,L:down(a.L),W:down(a.W),X:down(a.X),Y:down(a.Y),G:down(a.G),E:down(a.E)})}
  const t={name,studs,levels,H};cache.set(name,t);return t
}
// Light, warm, slope x, slope y, roughness, glow at a place of the tile. wide: studs that one pixel covers.
function sample(t,u,v,wide,out){
  const l=Math.max(0,Math.min(t.levels.length-1,Math.log2(Math.max(1e-6,wide*N/t.studs))+.35|0)),q=t.levels[l],n=q.n,x=u/t.studs*n-.5,y=v/t.studs*n-.5,i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,m=n-1,x0=i&m,x1=i+1&m,y0=(j&m)*n,y1=(j+1&m)*n,p=(1-a)*(1-b),r=a*(1-b),s=(1-a)*b,w=a*b,A=y0+x0,B=y0+x1,C=y1+x0,D=y1+x1
  out[0]=q.L[A]*p+q.L[B]*r+q.L[C]*s+q.L[D]*w;out[1]=q.W[A]*p+q.W[B]*r+q.W[C]*s+q.W[D]*w;out[2]=q.X[A]*p+q.X[B]*r+q.X[C]*s+q.X[D]*w;out[3]=q.Y[A]*p+q.Y[B]*r+q.Y[C]*s+q.Y[D]*w;out[4]=q.G[A]*p+q.G[B]*r+q.G[C]*s+q.G[D]*w;out[5]=q.E?q.E[A]*p+q.E[B]*r+q.E[C]*s+q.E[D]*w:0
}
const roughOf=name=>plain[name]??.8
const kit={tile,sample,roughOf,fbm,noise,cells,SURFACE,N}
if(typeof module!=='undefined')module.exports=kit;else globalThis.surface=kit
}
