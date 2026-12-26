'use strict'
// Draws a scene of `rtkx make` with WebGL 2 and shows it being built, piece by piece. No libraries, no network.
// The same file runs in the panel (follows the recipe) and in the public page (plays a saved example).
function palco(canvas){
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:false});if(!gl)return null
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches,rad=Math.PI/180
  const VS=`#version 300 es
layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=8) in vec4 e;layout(location=2) in vec3 c0;layout(location=3) in vec3 c1;layout(location=4) in vec3 c2;
layout(location=5) in vec3 o;layout(location=6) in vec4 color;layout(location=7) in vec4 kind; // metal, glow, birth, texture
uniform mat4 view,sun;uniform float now,size,flat_;out vec3 W,N,L,M;out vec4 C,S;out vec2 K;flat out float T;flat out vec3 A0,A1,A2;
void main(){
  float t=clamp((now-kind.z)/.45,0.,1.),u=1.-pow(1.-t,3.),k=u*(1.+.18*sin(t*3.1416));
  vec3 l=vec3(length(c0),length(c1),length(c2));vec3 q=mat3(c0,c1,c2)*p;vec3 w=o+q*k+vec3(0,(1.-u)*size*.05,0);A0=c0/l.x;A1=c1/l.y;A2=c2/l.z;
  W=w;L=p*l;M=n/l;N=mat3(A0,A1,A2)*M;C=vec4(color.rgb*e.rgb*(1.+(1.-t)*1.4),color.a);S=sun*vec4(w,1);K=kind.xy;T=e.a>-5.?e.a:kind.w;gl_Position=flat_>.5?S:view*vec4(w,1);
}`
  const SKY=`uniform vec3 low,high,light,sunDir;uniform float cover,plain;
float h2(vec2 p){p=mod(p,512.);return fract(sin(dot(p,vec2(12.99,78.23)))*43758.5);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
vec3 sky(vec3 d,float r){vec3 c=mix(low,high,sqrt(clamp(d.y,0.,1.)));if(plain<.5){if(d.y>.015&&cover>0.){vec2 u=d.xz/(d.y+.12)*1.5+40.;float f=ns(u)*.5+ns(u*2.)*.27+ns(u*4.)*.15+ns(u*8.)*.08,k=smoothstep(.68-cover*.42,.86-cover*.34,f)*smoothstep(.015,.16,d.y)*(1.-r*.4);c=mix(c,(light*.55+high*.12+.2)*(.62+.38*smoothstep(.95,.45,f)),k*.92);}
  float s=max(0.,dot(d,sunDir));c+=light*(pow(s,14.)*.12+pow(s,180.)*.4*(1.-r)+(r<.2?pow(s,1400.)*7.:0.));}return c;}`
  const FS=`#version 300 es
precision highp float;precision highp sampler2DArray;in vec3 W,N,L,M;in vec4 C,S;in vec2 K;flat in float T;flat in vec3 A0,A1,A2;uniform vec3 eye,shade,fogc,ground;uniform float fog,flat_,now;uniform highp sampler2DShadow map;uniform sampler2DArray tex;uniform float studs[48];out vec4 f;
${SKY}
float room(vec3 r){float b=smoothstep(.55,.72,r.y)*1.4,k=smoothstep(-1.,-.86,r.x)*smoothstep(-.42,-.6,r.x)*smoothstep(-.8,-.6,r.y)*1.8;return .22+.3*smoothstep(-.9,.9,r.y)+b+k+.55*exp(-dot(r.xy,r.xy)*6.);}
void main(){
  if(flat_>.5){f=vec4(1);return;}
  vec3 n=normalize(N),v=normalize(W-eye);if(dot(n,v)>.2)n=-n;vec3 q=S.xyz*.5+.5;float e=.0014+.004*(1.-abs(dot(n,sunDir))),s=0.;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture(map,vec3(q.xy+vec2(i,j)/1600.,q.z-e));s=q.z>1.?1.:s/9.;
  vec3 b=C.rgb;float rough=.4,alpha=C.a;bool wet=T<-1.5;
  if(T>-.5){float d=studs[int(T+.5)];vec3 a=abs(normalize(M));bvec3 w=bvec3(a.x>a.y&&a.x>a.z,a.y>=a.x&&a.y>a.z,false);vec2 uv=w.x?vec2(L.z,-L.y):w.y?L.xz:vec2(L.x,-L.y);vec4 c=texture(tex,vec3(uv/d,T*2.)),g=texture(tex,vec3(uv/d,T*2.+1.));vec2 k=(g.rg-.502)*4.;vec3 U=w.x?A2:A0,V=w.y?A2:-A1;n=normalize(n-(U*k.x+V*k.y));float warm=(c.g-.5)*2.;b*=c.r*2.*vec3(1.+warm*.13,1.+warm*.02,1.-warm*.15);rough=c.b;b+=c.a*vec3(2.2,.75,.12);}
  if(wet){vec2 u=W.xz*.35;float t=now*.35;n=normalize(vec3((ns(u+t)-ns(u+vec2(.35,0)+t))*.5+(ns(u*2.7-t)-ns(u*2.7+vec2(.35,0)-t))*.3,1.,(ns(u+t)-ns(u+vec2(0,.35)+t))*.5+(ns(u*2.7-t)-ns(u*2.7+vec2(0,.35)-t))*.3));rough=.03;}
  float nl=max(0.,dot(n,sunDir))*s,up=n.y*.5+.5;vec3 amb=shade*(.17+up*.47)+ground*light*.17*(1.-up)+.022,r=reflect(v,n);float F=pow(1.+min(0.,dot(n,v)),5.);vec3 c;
  if(K.y>.5)c=C.rgb*1.6+.08;
  else if(K.x>.5){vec3 x=normalize(cross(vec3(0,1,0),-v));vec3 env=plain>.5?vec3(room(vec3(dot(r,x),r.y,0)))*(.4+low*.7):mix(sky(vec3(r.x,max(r.y,0.),r.z),rough),ground*.4,smoothstep(.1,-.2,r.y));c=b*(env*.9+amb*.22+nl*light*.16)+pow(max(0.,dot(r,sunDir)),60.)*s*light*(b*.75+.2);}
  else if(wet){F=.03+.97*F;c=mix(b*(light*.3*(.6+.4*s)+shade*.42),sky(vec3(r.x,abs(r.y),r.z),0.),F)+pow(max(0.,dot(r,sunDir)),300.)*s*light*3.;alpha=mix(.72,.98,F);}
  else{float g=clamp(1.-rough*1.12,0.,1.);c=b*(nl*light+amb);if(g>.12)c+=sky(vec3(r.x,abs(r.y),r.z),rough)*(.04+.96*F*g)*g+pow(max(0.,dot(r,sunDir)),40.)*s*light*g*.25;}
  float d=length(W-eye);c=mix(c,fogc,1.-exp(-d*fog));if(plain<.5){float l=dot(c,vec3(.3,.59,.11));c=(l+(c-l)*1.14)*pow(max(l,1e-4)/.35,.1)*1.02;}c=mix(c,1.-exp(-(c-.6)/.4)*.4,step(.6,c));f=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),alpha);
}`
  const BG=`#version 300 es
in vec2 p;out vec2 q;void main(){q=p;gl_Position=vec4(p,.9999,1);}`,BF=`#version 300 es
precision highp float;in vec2 q;uniform vec3 X,Y,Z,ground;uniform vec2 lens;out vec4 f;${SKY}
void main(){vec3 d=normalize(Z+X*q.x*lens.x+Y*q.y*lens.y),c=plain>.5?mix(low,high,smoothstep(-.6,1.,q.y)):sky(d,0.);if(plain<.5&&d.y<0.)c=mix(c,ground*.35+low*.3,smoothstep(0.,-.3,d.y)*.8);c=mix(c,1.-exp(-(c-.6)/.4)*.4,step(.6,c));f=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1);}`
  const make=(a,b)=>{const p=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,a],[gl.FRAGMENT_SHADER,b]]){const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(x));gl.attachShader(p,x)}gl.linkProgram(p);const u={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const n=gl.getActiveUniform(p,i).name;u[n]=gl.getUniformLocation(p,n)}return {p,u}}
  const main=make(VS,FS),back=make(BG,BF)
  const quad=gl.createVertexArray();gl.bindVertexArray(quad);const qb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,qb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const qa=gl.getAttribLocation(back.p,'p');gl.enableVertexAttribArray(qa);gl.vertexAttribPointer(qa,2,gl.FLOAT,false,0,0)
  const map=gl.createTexture(),fb=gl.createFramebuffer();gl.bindTexture(gl.TEXTURE_2D,map);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,2048,2048,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE]])gl.texParameteri(gl.TEXTURE_2D,k,v);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,map,0);gl.drawBuffers([gl.NONE]);gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  // Unit solids, the same ones as in the drawing.
  const solid=(()=>{
    const box=[],P=(q,n)=>box.push(...q,...n);for(const [n,u,w] of [[[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[0,0,1],[1,0,0]],[[0,-1,0],[1,0,0],[0,0,1]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[0,1,0],[1,0,0]]])for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])P([0,1,2].map(i=>(n[i]+u[i]*a+w[i]*b)/2),n)
    const wedge=[],a=[-.5,-.5,-.5],b=[.5,-.5,-.5],c=[-.5,-.5,.5],d=[.5,-.5,.5],e=[-.5,.5,.5],f=[.5,.5,.5],r=Math.SQRT1_2;for(const [t,n] of [[[a,b,d,a,d,c],[0,-1,0]],[[c,d,f,c,f,e],[0,0,1]],[[a,e,f,a,f,b],[0,r,-r]],[[a,c,e],[-1,0,0]],[[b,f,d],[1,0,0]]])for(const q of t)wedge.push(...q,...n)
    const cyl=[],N=18,at=i=>[Math.sin(i/N*2*Math.PI),Math.cos(i/N*2*Math.PI)];for(let i=0;i<N;i++){const [x,z]=at(i),[u,w]=at(i+1),q=(s,y,n)=>cyl.push(s[0]/2,y,s[1]/2,...n);for(const [s,y] of [[[x,z],-.5],[[u,w],-.5],[[u,w],.5],[[x,z],-.5],[[u,w],.5],[[x,z],.5]])q(s,y,[s[0],0,s[1]]);for(const y of [.5,-.5]){cyl.push(0,y,0,0,y*2,0);for(const s of y>0?[[x,z],[u,w]]:[[u,w],[x,z]])q(s,y,[0,y*2,0])}}
    const ball=[],A=16,B=10,S=(i,j)=>{const u=i/A*2*Math.PI,v=j/B*Math.PI;return [Math.sin(u)*Math.sin(v),-Math.cos(v),Math.cos(u)*Math.sin(v)]};for(let j=0;j<B;j++)for(let i=0;i<A;i++)for(const [x,y] of [[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]]){const q=S(x,y);ball.push(q[0]/2,q[1]/2,q[2]/2,...q)}
    return {box,wedge,cyl,ball}
  })()
  const lin=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4,rgb=h=>[1,3,5].map(i=>lin(parseInt(h.slice(i,i+2),16)/255))
  // Six numbers a point become ten: how light it is, and no texture of its own.
  const wide=l=>{const o=new Float32Array(l.length/6*10);for(let i=0;i<l.length/6;i++){for(let j=0;j<6;j++)o[i*10+j]=l[i*6+j];o[i*10+6]=o[i*10+7]=o[i*10+8]=1;o[i*10+9]=-9}return o}
  const shapes={};for(const k of Object.keys(solid)){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,wide(solid[k]),gl.STATIC_DRAW);shapes[k]={b,n:solid[k].length/6}}
  let sets=[],scene=null,old=new Map(),center=[0,0,0],R=10,yaw=30*rad,pitch=16*rad,zoom=1,move=[0,0,0],spin=!still,end=0,look,tex=null,paper='-',scale=new Float32Array(48),soil=[1,1,1],start=performance.now(),dirty=true,span=0
  const clock=()=>(performance.now()-start)/1e3
  // Bytes of a shared shape: points in a box of -1 to 1, directions, faces, light of each face.
  const unpack=t=>{const raw=atob(t),b=new DataView(new ArrayBuffer(raw.length));for(let i=0;i<raw.length;i++)b.setUint8(i,raw.charCodeAt(i));const n=b.getUint32(0,true),f=b.getUint32(4,true),o=new Float32Array(f*30);for(let i=0;i<f;i++){const at=8+n*9+i*7,c=b.getUint8(at+6)/128;for(let j=0;j<3;j++){const p=8+b.getUint16(at+j*2,true)*9,q=(i*3+j)*10;for(let a=0;a<3;a++){o[q+a]=b.getInt16(p+a*2,true)/32767;o[q+3+a]=b.getInt8(p+6+a)/127;o[q+6+a]=c}o[q+9]=-9}}return o}
  const METAL=/^(Metal|Foil|DiamondPlate|CorrodedMetal)$/
  function show(s,{build=true}={}){
    scene=s;look=s.look;const now=clock(),keys=new Map(),fresh=[],lo=[1/0,1/0,1/0],hi=[-1/0,-1/0,-1/0]
    const items=s.parts.map(p=>{const k=p.k+'|'+p.m+s.mats[p.m].hex+'|'+(p.tone??0)+'|'+p.p+'|'+p.r+'|'+(p.size??p.s??(p.v.length+':'+p.v.slice(0,9)+p.v.slice(-6)));let u=k;while(keys.has(u))u+='+';keys.set(u,1);return {p,k:u}})
    if(s.land){const l=s.land,v=[],f=[],w=l.nx+1;for(let j=0;j<=l.nz;j++)for(let i=0;i<=l.nx;i++)v.push(l.x0+i*l.sx,l.H[j*w+i],l.z0+j*l.sz);for(let j=0;j<l.nz;j++)for(let i=0;i<l.nx;i++){const a=j*w+i;f.push(a,a+w,a+w+1,a,a+w+1,a+1)}items.unshift({p:{k:'mesh',v,f,p:[0,0,0],r:[1,0,0,0,1,0,0,0,1],m:l.kinds[0],smooth:80,kinds:l.K},k:'land'+l.H.length+l.H.slice(0,50)})}
    items.forEach(q=>{q.birth=old.get(q.k);if(q.birth===undefined)fresh.push(q)})
    // New pieces enter in the order in which the recipe makes them.
    span=!build||still?0:Math.min(old.size?2.2:6.5,.6+fresh.length*.02);fresh.forEach((q,i)=>q.birth=build&&!still?now+i/fresh.length*span:-9);old=new Map(items.map(q=>[q.k,q.birth]));end=now+span+1
    for(const x of sets){gl.deleteVertexArray(x.vao);gl.deleteBuffer(x.b);if(x.own)gl.deleteBuffer(x.own)}sets=[]
    // The textures of the materials in use, made here, with their smaller copies.
    const layer=new Map(),studs=new Float32Array(48);if(globalThis.surface){const list=[...new Set([...Object.values(s.mats).map(m=>m.mat)])].filter(m=>m!=='Water'&&surface.tile(m)).slice(0,48);list.forEach((m,i)=>{layer.set(m,i);studs[i]=surface.tile(m).studs});const names=list.join();if(names!==paper){paper=names;gl.deleteTexture(tex);tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D_ARRAY,tex);const Q=surface.N;gl.texStorage3D(gl.TEXTURE_2D_ARRAY,9,gl.RGBA8,Q,Q,Math.max(2,list.length*2));const byte=x=>x<0?0:x>1?255:x*255
      list.forEach((m,i)=>{const t=surface.tile(m).levels[0],A=new Uint8Array(Q*Q*4),B=new Uint8Array(Q*Q*4);for(let k=0;k<Q*Q;k++){A[k*4]=byte(t.L[k]/2);A[k*4+1]=byte(t.W[k]*.5+.5);A[k*4+2]=byte(t.G[k]);A[k*4+3]=t.E?byte(t.E[k]):0;B[k*4]=byte(t.X[k]*.25+.5);B[k*4+1]=byte(t.Y[k]*.25+.5)}gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,i*2,Q,Q,1,gl.RGBA,gl.UNSIGNED_BYTE,A);gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,i*2+1,Q,Q,1,gl.RGBA,gl.UNSIGNED_BYTE,B)});gl.generateMipmap(gl.TEXTURE_2D_ARRAY);for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.REPEAT],[gl.TEXTURE_WRAP_T,gl.REPEAT]])gl.texParameteri(gl.TEXTURE_2D_ARRAY,k,v);const an=gl.getExtension('EXT_texture_filter_anisotropic');if(an)gl.texParameterf(gl.TEXTURE_2D_ARRAY,an.TEXTURE_MAX_ANISOTROPY_EXT,4)}}
    scale=studs
    // One set for each shape: a geometry, and a row for each copy.
    const by={},geo={},grow=q=>{for(let i=0;i<3;i++){if(q[i]<lo[i])lo[i]=q[i];if(q[i]>hi[i])hi[i]=q[i]}};let free=0
    const add=(k,p,birth,sx,sy,sz)=>{const m=s.mats[p.m],t=1+(p.tone??0)*2.1,c=rgb(m.hex).map(x=>Math.min(1,x*t)),water=m.mat==='Water',a=p.a?1-p.a:water?.9:1,r=p.r;(by[k+(a<1?'|1':'|0')]??=[]).push(r[0]*sx,r[3]*sx,r[6]*sx,r[1]*sy,r[4]*sy,r[7]*sy,r[2]*sz,r[5]*sz,r[8]*sz,...p.p,...c,a,METAL.test(m.mat)?1:0,m.mat==='Neon'?1:0,birth,water?-2:layer.get(m.mat)??-1)}
    for(const {p,birth} of items){
      if(p.form){const F=s.forms[p.form];if(!F)continue;const k='form '+p.form;geo[k]??=()=>unpack(F.data);const h=F.h.map((x,i)=>x*p.s[i]),c=F.c.map((x,i)=>x*p.s[i]),at=[0,1,2].map(i=>p.p[i]+p.r[i*3]*c[0]+p.r[i*3+1]*c[1]+p.r[i*3+2]*c[2]);add(k,{...p,p:at},birth,h[0],h[1],h[2]);for(let i=0;i<3;i++){const e=Math.abs(p.r[i*3])*h[0]+Math.abs(p.r[i*3+1])*h[1]+Math.abs(p.r[i*3+2])*h[2];lo[i]=Math.min(lo[i],at[i]-e);hi[i]=Math.max(hi[i],at[i]+e)}continue}
      if(p.k==='mesh'){
        const O=[0,0,0],n=p.v.length/3,V=[];for(let i=0;i<p.v.length;i++)O[i%3]+=p.v[i]/n;for(let i=0;i<p.v.length;i+=3){const x=p.v[i],y=p.v[i+1],z=p.v[i+2];V.push([x-O[0],y-O[1],z-O[2]]);grow([0,1,2].map(j=>p.p[j]+p.r[j*3]*x+p.r[j*3+1]*y+p.r[j*3+2]*z))}
        const k='free '+free++;geo[k]=()=>{const F=[],near=p.smooth?Math.cos(p.smooth*rad):2,spots=new Map(),K=v=>Math.round(v[0]*500)+','+Math.round(v[1]*500)+','+Math.round(v[2]*500),out=new Float32Array(p.f.length*10)
          for(let i=0;i<p.f.length;i+=3){const [A,B,C]=[V[p.f[i]],V[p.f[i+1]],V[p.f[i+2]]],u=B.map((x,k)=>x-A[k]),w=C.map((x,k)=>x-A[k]),n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],l=Math.hypot(...n)||1e-9;F.push([n[0]/l,n[1]/l,n[2]/l,l]);if(p.smooth)for(const v of [A,B,C]){const k=K(v);(spots.get(k)??spots.set(k,[]).get(k)).push(F.length-1)}}
          for(let i=0;i<p.f.length;i++){const v=V[p.f[i]],f=F[i/3|0];let n=f;if(p.smooth){n=[0,0,0];for(const g of spots.get(K(v))){const h=F[g];if(h[0]*f[0]+h[1]*f[1]+h[2]*f[2]>=near)for(let k=0;k<3;k++)n[k]+=h[k]*h[3]}const l=Math.hypot(...n)||1;n=n.map(x=>x/l)}const j=(i/3|0),e=p.kinds?[...p.kinds.colors[p.f[i]],p.kinds.layer[j]]:[1,1,1,-9];out.set([...v,n[0],n[1],n[2],...e],i*10)}return out}
        if(p.kinds)p.kinds={colors:p.kinds.map(k=>rgb(s.mats[s.land.kinds[k]].hex)),layer:Array.from({length:p.f.length/3},(_,i)=>layer.get(s.mats[s.land.kinds[p.kinds[p.f[i*3]]]].mat)??-1)}
        add(k,{...p,p:[0,1,2].map(j=>p.p[j]+p.r[j*3]*O[0]+p.r[j*3+1]*O[1]+p.r[j*3+2]*O[2]),...(p.kinds&&{white:1})},birth,1,1,1);if(p.kinds){const l=by[k+'|0'];l[12]=l[13]=l[14]=1}
        continue
      }
      const [w,h,d]=p.size,r=p.r;if(p.ray)for(const [q,a] of [[1,.95],[.78,.94],[.58,.92],[.4,.87],[.22,.7]])add(p.k,{...p,a},birth,w*q,h,d*q);else add(p.k,p,birth,w,h,d)
      for(let i=0;i<3;i++){const e=(Math.abs(r[i*3])*w+Math.abs(r[i*3+1])*h+Math.abs(r[i*3+2])*d)/2;lo[i]=Math.min(lo[i],p.p[i]-e);hi[i]=Math.max(hi[i],p.p[i]+e)}
    }
    const attr=(i,n,st,at,div)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,st*4,at*4);gl.vertexAttribDivisor(i,div)}
    for(const [key,l] of Object.entries(by)){const k=key.slice(0,-2),vao=gl.createVertexArray(),b=gl.createBuffer();let g=shapes[k],own;gl.bindVertexArray(vao);if(!g){const d=geo[k]();own=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,own);gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);g={b:own,n:d.length/10}}
      gl.bindBuffer(gl.ARRAY_BUFFER,g.b);attr(0,3,10,0,0);attr(1,3,10,3,0);attr(8,4,10,6,0);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(l),gl.STATIC_DRAW);attr(2,3,20,0,1);attr(3,3,20,3,1);attr(4,3,20,6,1);attr(5,3,20,9,1);attr(6,4,20,12,1);attr(7,4,20,16,1);sets.push({vao,b,own,n:g.n,count:l.length/20,clear:key.endsWith('1')})}
    soil=rgb(s.land?s.mats[s.land.kinds[0]].hex:look.sky[1])
    const c=lo.map((x,i)=>(x+hi[i])/2),r=Math.hypot(...lo.map((x,i)=>hi[i]-x))/2||1;center=c;R=r
    // A picture of a place has a far shore and a sky. The page looks at what matters: the middle of the mass.
    if((s.photo||s.land)&&s.parts.length>200){const wild=/^(?:tree|crown|bush|rock|grass|flowers|cloud|mountain|cliff|water|path|floor|beam|cracks|Small things)(?:\/|$)/,own=s.land?s.parts.filter(p=>!wild.test(s.groups?.[p.g]??'')):s.parts,q=(own.length>60?own:s.parts).map(p=>p.p),m=[0,1,2].map(i=>q.map(p=>p[i]).sort((a,b)=>a-b)),mid=m.map(l=>l[l.length>>1]);center=[mid[0],mid[1],mid[2]];const d=q.map(p=>Math.hypot(p[0]-mid[0],p[1]-mid[1],p[2]-mid[2])).sort((a,b)=>a-b);R=d[Math.floor(d.length*.86)]*1.08}
    dirty=true
  }
  const mul=(a,b)=>{const o=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let k=0;k<4;k++)o[j*4+i]+=a[k*4+i]*b[j*4+k];return o}
  const lookAt=(e,t)=>{const f=t.map((x,i)=>x-e[i]),l=Math.hypot(...f),F=f.map(x=>x/l),U=Math.abs(F[1])>.999?[0,0,-1]:[0,1,0],c=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];let S=c(F,U);const q=Math.hypot(...S);S=S.map(x=>x/q);const V=c(S,F),d=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];return {m:new Float32Array([S[0],V[0],-F[0],0,S[1],V[1],-F[1],0,S[2],V[2],-F[2],0,-d(S,e),-d(V,e),d(F,e),1]),S,V}}
  let last=performance.now(),axes
  function frame(t){
    requestAnimationFrame(frame);const dt=Math.min(.05,(t-last)/1e3);last=t;const box=canvas.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1),w=Math.round(box.width*dpr),h=Math.round(box.height*dpr)
    if(!w||!h||!scene||box.bottom<0||box.top>innerHeight||document.hidden)return
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;dirty=true}
    if(spin&&!drag)yaw+=dt*.22;if(!spin&&!dirty&&clock()>end)return;dirty=false
    const fov=34*rad,asp=w/h,D=R/Math.sin(fov/2)/Math.min(1,Math.sqrt(asp))*1.02/zoom,T=center.map((x,i)=>x+move[i]),E=[T[0]+Math.sin(yaw)*Math.cos(pitch)*D,T[1]+Math.sin(pitch)*D,T[2]+Math.cos(yaw)*Math.cos(pitch)*D],a=lookAt(E,T);axes=a
    const n=Math.max(D*.01,D-R*8),f=D+R*40,k=1/Math.tan(fov/2),P=new Float32Array([k/asp,0,0,0,0,k,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0]),view=mul(P,a.m)
    const [az,el]=look.sun,S=[Math.sin(az*rad)*Math.cos(el*rad),Math.sin(el*rad),Math.cos(az*rad)*Math.cos(el*rad)],r=R*1.25,L=lookAt(center.map((x,i)=>x+S[i]*r*3),center),sun=mul(new Float32Array([1/r,0,0,0,0,1/r,0,0,0,0,-2/(r*5.6),0,0,0,-(r*5.8)/(r*5.6)+.0,1]),L.m)
    const u=main.u,low=rgb(look.sky[1]),high=rgb(look.sky[0]),set=u=>{gl.uniform3fv(u.low,low);gl.uniform3fv(u.high,high);gl.uniform3fv(u.light,rgb(look.light).map(x=>x*look.power*1.32));gl.uniform3fv(u.sunDir,S);gl.uniform1f(u.cover,look.clouds??.45);gl.uniform1f(u.plain,look.plain?1:0);gl.uniform3fv(u.ground,soil)}
    gl.useProgram(main.p);set(u);gl.uniformMatrix4fv(u.view,false,view);gl.uniformMatrix4fv(u.sun,false,sun);gl.uniform1f(u.now,clock());gl.uniform1f(u.size,R);gl.uniform3fv(u.eye,E);gl.uniform3fv(u.shade,rgb(look.shade));gl.uniform3fv(u.fogc,rgb(look.fog[1]));gl.uniform1f(u.fog,R>40?look.fog[0]*.6:0);gl.uniform1i(u.map,0);gl.uniform1i(u.tex,1);gl.uniform1fv(u['studs[0]'],scale);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D_ARRAY,tex);gl.activeTexture(gl.TEXTURE0)
    const draw=c=>{for(const s of sets)if(s.clear===c){gl.bindVertexArray(s.vao);gl.drawArraysInstanced(gl.TRIANGLES,0,s.n,s.count)}}
    gl.enable(gl.DEPTH_TEST);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,2048,2048);gl.clear(gl.DEPTH_BUFFER_BIT);gl.uniform1f(u.flat_,1);gl.bindTexture(gl.TEXTURE_2D,null);draw(false)
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(back.p);set(back.u);const tan=Math.tan(fov/2);gl.uniform3fv(back.u.X,a.S);gl.uniform3fv(back.u.Y,a.V);gl.uniform3fv(back.u.Z,T.map((x,i)=>(x-E[i])/D));gl.uniform2f(back.u.lens,tan*asp,tan);gl.depthMask(false);gl.bindVertexArray(quad);gl.drawArrays(gl.TRIANGLES,0,3);gl.depthMask(true)
    gl.useProgram(main.p);gl.bindTexture(gl.TEXTURE_2D,map);gl.uniform1f(u.flat_,0);draw(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);draw(true);gl.depthMask(true);gl.disable(gl.BLEND)
  }
  let drag=null;const fingers=new Map()
  canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,e);drag={x:e.clientX,y:e.clientY,pan:e.button===2||e.shiftKey}})
  canvas.addEventListener('pointermove',e=>{if(!drag)return;const was=fingers.get(e.pointerId);if(fingers.size===2&&was){const [a,b]=[...fingers.values()],d=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);fingers.set(e.pointerId,e);const [c,g]=[...fingers.values()];zoom=Math.max(.3,Math.min(12,zoom*Math.hypot(c.clientX-g.clientX,c.clientY-g.clientY)/(d||1)));dirty=true;return}
    const x=e.clientX-drag.x,y=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;fingers.set(e.pointerId,e);if(drag.pan&&axes){const k=R*2/canvas.clientHeight/zoom;move=move.map((v,i)=>v-axes.S[i]*x*k+axes.V[i]*y*k)}else{yaw-=x*.008;pitch=Math.max(-.4,Math.min(1.5,pitch+y*.006))}dirty=true})
  for(const n of ['pointerup','pointercancel'])canvas.addEventListener(n,e=>{fingers.delete(e.pointerId);if(!fingers.size)drag=null})
  canvas.addEventListener('contextmenu',e=>e.preventDefault())
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.3,Math.min(12,zoom*Math.exp(-e.deltaY*.0012)));dirty=true},{passive:false})
  canvas.addEventListener('keydown',e=>{const k={ArrowLeft:()=>yaw+=.12,ArrowRight:()=>yaw-=.12,ArrowUp:()=>pitch=Math.min(1.5,pitch+.08),ArrowDown:()=>pitch=Math.max(-.4,pitch-.08),'+':()=>zoom*=1.15,'-':()=>zoom/=1.15}[e.key];if(k){e.preventDefault();k();dirty=true}})
  requestAnimationFrame(frame)
  return {show,replay(){old=new Map();if(scene)show(scene)},spin(v){spin=v??!spin;dirty=true;return spin},home(){zoom=1;move=[0,0,0];pitch=16*rad;dirty=true},from(y,p){yaw=y*rad;pitch=p*rad;dirty=true},progress:()=>span?Math.max(0,Math.min(1,(clock()-(end-span-1))/span)):1}
}
if(typeof module!=='undefined')module.exports={palco}
