'use strict'
// Films a block of blocks/ on this computer: the real Luau runs in blocks/stage.luau, each frame is drawn here.
// node scripts/film.cjs SCENE.luau OUTDIR [w h fps] (needs the luau program: LUAU=/path/luau). SCENE.luau is a script that
// may use Block.Name, set camera and calls film(seconds). A line "-- set: FILE.js" gives a place made with a recipe.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process')
const {run}=require('../make/program.cjs'),render=require('../make/render.cjs'),im=require('../make/image.cjs'),{fbm}=require('../make/surface.cjs')
const LUAU=process.env.LUAU??'/tmp/luau/luau',BLOCKS=path.join(__dirname,'../blocks')
function play(file,fps=24,base){
  const read=n=>fs.readFileSync(path.join(BLOCKS,n),'utf8').replace(/\r/g,''),code=fs.readFileSync(file,'utf8'),names=fs.readdirSync(BLOCKS).filter(f=>/^[A-Z]\w*\.luau$/.test(f)).map(f=>f.slice(0,-5))
  const src=[read('stage.luau'),read('film.luau'),'local Folder = I.new("Folder")\nFolder.Name = "Blocks"\nFolder.Parent = services.ReplicatedStorage']
  for(const n of names)src.push('module("'+n+'", Folder, function(script)\n'+read(n+'.luau').replace(/^--!\w+/,'')+'\nend)')
  src.push('ctx.side = "client"\nlocal Block = setmetatable({}, { __index = function(_, n) return require(Folder:FindFirstChild(n)) end })\nlocal FPS, acc = '+fps+', 0\nlocal rolling = false\nonFrame = function(dt)\n\tlive(dt)\n\tif rolling then\n\t\tacc += dt\n\t\tif acc >= 1 / FPS - 1e-6 then\n\t\t\tacc -= 1 / FPS\n\t\t\tput("CAM", n3(camera.CFrame.Position), n3(camera.CFrame.LookVector), camera.FieldOfView)\n\t\t\tframe()\n\t\tend\n\tend\nend\nlocal function film(s)\n\trolling = true\n\trun(s)\n\trolling = false\nend',...((base?.parts??[]).map((p,i)=>p.form&&/Leafy/.test(base.mats[p.m].mat)&&p.s[1]>1.2?`do local p = Instance.new("MeshPart") p.Material, p.Anchored, p.Size = Enum.Material.LeafyGrass, true, Vector3.new(${p.box[1].map((x,j)=>(x-p.box[0][j]).toFixed(3)).join(', ')}) local d = data(p) d.source = "${i}" p.CFrame = CF(V3(${p.p.join(', ')}), { ${p.r.join(', ')} }) * CFrame.new(${p.box[1].map((x,j)=>((x+p.box[0][j])/2).toFixed(4)).join(', ')}) p.Parent = workspace end`:'').filter(Boolean)),code,'for _, e in errors do real_print("ERROR " .. e) end\nfor _, l in logs do real_print("LOG " .. l) end\nreal_print(table.concat(out, "\\n"))')
  const f=path.join(os.tmpdir(),'rtkx-film-'+process.pid+'.luau');fs.writeFileSync(f,src.join('\n'));const q=spawnSync(LUAU,[f],{encoding:'utf8',maxBuffer:2e9});fs.rmSync(f,{force:true});if(q.status!==0)throw Error((q.stdout+q.stderr).slice(-1500))
  const shots=[];let cam=null;for(const l of q.stdout.split('\n')){const c=l.split('\t');if(c[0]==='CAM')cam={pos:c[1].split(',').map(Number),dir:c[2].split(',').map(Number),fov:+c[3]};else if(c[0]==='FRAME')shots.push({t:+c[1],cam,items:[]});else if(/^ERROR|^LOG/.test(l))console.error(l);else if(shots.length&&c.length>1)shots.at(-1).items.push(c)}
  return {shots}
}
const nums=s=>s.split(',').map(Number),MATS={}
// The solid things of a frame, as parts of a scene.
function solids(items,mats){
  const parts=[];for(const c of items){
    if(c[0]==='PART'){const [,k,size,at,m,col,mat,a]=c,hex='#'+nums(col).map(v=>Math.round(Math.max(0,Math.min(1,v))*255).toString(16).padStart(2,'0')).join(''),key=hex+mat;mats[key]??={hex,mat};let s=nums(size),r=nums(m);const kind=k==='Ball'?'ball':k==='Cylinder'?'cyl':k==='WedgePart'?'wedge':'box';if(kind==='cyl'){s=[s[1],s[0],s[2]];r=[-r[1],r[0],r[2],-r[4],r[3],r[5],-r[7],r[6],r[8]]}parts.push({k:kind,size:s,p:nums(at),r,m:key,g:0,tone:0,soft:1,...(+a&&{a:+a})})}
    else if(c[0]==='MESH'){const [,col,mat,a,v,f]=c,hex='#'+nums(col).map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join(''),key=hex+'Water';mats[key]??={hex,mat:'Water'};void mat;void a;parts.push({k:'mesh',live:1,v:v.split(';').flatMap(nums),f:f.split(';').flatMap(nums).map(i=>i-1),p:[0,0,0],r:[1,0,0,0,1,0,0,0,1],m:key,g:0,smooth:80,tone:0})}
    else if(c[0]==='LAMP'){const hex='#'+nums(c[4]).map(x=>Math.round(Math.min(1,x)*255).toString(16).padStart(2,'0')).join('');mats[hex+'Neon']??={hex,mat:'Neon'};parts.push({k:'ball',size:[.001,.001,.001],p:nums(c[1]),r:[1,0,0,0,1,0,0,0,1],m:hex+'Neon',g:0,tone:0,soft:1,light:[+c[2],+c[3]*.55]})}
  }return parts
}
// Light in the air: ribbons and dots, drawn over the solid picture with its depth, added or mixed as LightEmission says.
function shine(pic,Z,cam,items,w,h,ss){
  const W=w*ss,H=h*ss,B=render.basis(cam),k=H/2/Math.tan(cam.fov*Math.PI/360),col=new Float32Array(W*H*3),keep=new Float32Array(W*H).fill(1)
  const eye=p=>{const d=[p[0]-cam.pos[0],p[1]-cam.pos[1],p[2]-cam.pos[2]],z=d[0]*B.F[0]+d[1]*B.F[1]+d[2]*B.F[2];return [d[0]*B.R[0]+d[1]*B.R[1]+d[2]*B.R[2],d[0]*B.U[0]+d[1]*B.U[1]+d[2]*B.U[2],z]}
  const put=(i,c,a,e,b)=>{const f=1-a*(1-e);for(let j=0;j<3;j++)col[i*3+j]=col[i*3+j]*f+c[j]*c[j]*a*b;keep[i]*=f}
  const tri=(A,b,c,e,br,push)=>{const P=[A,b,c].map(v=>[W/2+v.p[0]/v.p[2]*k,H/2-v.p[1]/v.p[2]*k,v.p[2]]);if(P.some(p=>p[2]<.1))return;const d=(P[1][0]-P[0][0])*(P[2][1]-P[0][1])-(P[1][1]-P[0][1])*(P[2][0]-P[0][0]);if(Math.abs(d)<1e-6)return
    const x0=Math.max(0,Math.floor(Math.min(P[0][0],P[1][0],P[2][0]))),x1=Math.min(W-1,Math.ceil(Math.max(P[0][0],P[1][0],P[2][0]))),y0=Math.max(0,Math.floor(Math.min(P[0][1],P[1][1],P[2][1]))),y1=Math.min(H-1,Math.ceil(Math.max(P[0][1],P[1][1],P[2][1])))
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const u=((x+.5-P[0][0])*(P[2][1]-P[0][1])-(y+.5-P[0][1])*(P[2][0]-P[0][0]))/d,v=((P[1][0]-P[0][0])*(y+.5-P[0][1])-(P[1][1]-P[0][1])*(x+.5-P[0][0]))/d;if(u<0||v<0||u+v>1)continue;const z=P[0][2]*(1-u-v)+P[1][2]*u+P[2][2]*v-push,i=y*W+x;if(z>=Z[i])continue;const m=1-u-v;put(i,[0,1,2].map(j=>A.c[j]*m+b.c[j]*u+c.c[j]*v),A.a*m+b.a*u+c.a*v,e,br)}}
  // Farther first, then by ZOffset, as the engine sorts them.
  const jobs=[]
  for(const it of items){
    if(it[0]==='RIBBON'||it[0]==='TRAILF'||it[0]==='TRAIL'){
      const [,e,b,zo,list]=it,pts=list.split(';').map(nums);const V=pts.map((q,i)=>{if(it[0]==='RIBBON')return {c:q.slice(4,7),a:q[7],at:eye(q),w:q[3]};const L=eye(q),R=eye(q.slice(3));return {c:q.slice(6,9),a:q[9],L,R,cut:q[10]}})
      if(V[0].at)V.forEach((v,i)=>{const a=V[Math.max(0,i-1)].at,c=V[Math.min(V.length-1,i+1)].at,dx=c[0]/c[2]-a[0]/a[2],dy=c[1]/c[2]-a[1]/a[2],l=Math.hypot(dx,dy)||1,n=[-dy/l*v.w/2,dx/l*v.w/2,0];v.L=v.at.map((x,j)=>x-n[j]);v.R=v.at.map((x,j)=>x+n[j])})
      if(it[0]==='TRAILF')V.forEach((v,i)=>{const mid=v.L.map((x,j)=>(x+v.R[j])/2),w=Math.hypot(...v.L.map((x,j)=>x-v.R[j]))/2,q=j=>{const s=V[j];return s.L.map((x,g)=>(x+s.R[g])/2)},a=q(Math.max(0,i-1)),c=q(Math.min(V.length-1,i+1)),dx=c[0]/c[2]-a[0]/a[2],dy=c[1]/c[2]-a[1]/a[2],l=Math.hypot(dx,dy)||1;v.L2=[mid[0]+dy/l*w,mid[1]-dx/l*w,mid[2]];v.R2=[mid[0]-dy/l*w,mid[1]+dx/l*w,mid[2]]}),V.forEach(v=>{v.L=v.L2;v.R=v.R2})
      jobs.push({z:V.reduce((s,v)=>s+v.L[2],0)/V.length-+zo,go:()=>{for(let i=1;i<V.length;i++){const a=V[i-1],c=V[i];if(c.cut)continue;const p=(v,q)=>({p:q,c:v.c,a:v.a});tri(p(a,a.L),p(a,a.R),p(c,c.R),+e,+b,+zo);tri(p(a,a.L),p(c,c.R),p(c,c.L),+e,+b,+zo)}}})
    }else if(it[0]==='DOTS'){
      const [,e,b,zo,tex,ori,list]=it,smoke=/smoke/.test(tex);for(const q of list.split(';').map(nums)){const at=eye(q),size=q[6],sq=q[7];if(at[2]<.2||size<=.002||q[11]<=.01)continue
        jobs.push({z:at[2]-+zo,go:()=>{const cx=W/2+at[0]/at[2]*k,cy=H/2-at[1]/at[2]*k,r=size*k/at[2]*.5;let ax=0,ay=1;if(/Velocity/.test(ori)){const v=eye([q[0]+q[3]*.05,q[1]+q[4]*.05,q[2]+q[5]*.05]),dx=v[0]/v[2]-at[0]/at[2],dy=v[1]/v[2]-at[1]/at[2],l=Math.hypot(dx,dy)||1;ax=dx/l;ay=dy/l}else{const g=q[12]*Math.PI/180;ax=Math.sin(g);ay=Math.cos(g)}
          const ly=r*(sq>=0?1+sq:1/(1-sq)),lx=r*(sq>=0?1/(1+sq):1-sq),R=Math.max(lx,ly,1)+1;for(let y=Math.max(0,Math.floor(cy-R));y<=Math.min(H-1,cy+R);y++)for(let x=Math.max(0,Math.floor(cx-R));x<=Math.min(W-1,cx+R);x++){const i=y*W+x;if(at[2]-+zo>=Z[i])continue;const dx=x+.5-cx,dy=-(y+.5-cy),v=(dx*ax+dy*ay)/Math.max(ly,.6),u=(dx*ay-dy*ax)/Math.max(lx,.6),d=u*u+v*v;if(d>1)continue
            const f=smoke?(1-d)**1.3*Math.max(0,fbm(u*.22+q[13]*.137,v*.22+q[13]*.071,5,4,3)*2.2-.35):Math.min(1,(1-d)**3*.75+Math.exp(-(u*u*60+v*v*2.2))*.9+Math.exp(-(v*v*60+u*u*2.2))*.9)*(1-d);put(i,q.slice(8,11),Math.max(0,Math.min(1,f*q[11]*Math.min(1,r*1.6))),+e,+b)}}})}
    }
  }
  jobs.sort((a,b)=>b.z-a.z);for(const j of jobs)j.go()
  // Down to the asked size, with a glow around what is bright.
  const small=new Float32Array(w*h*3),k2=new Float32Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const o=y*w+x;for(let a=0;a<ss;a++)for(let b=0;b<ss;b++){const i=(y*ss+a)*W+x*ss+b;for(let j=0;j<3;j++)small[o*3+j]+=col[i*3+j]/ss/ss;k2[o]+=keep[i]/ss/ss}}
  const glow=blur(small.map(x=>Math.min(3,x)),w,h,Math.round(h/90)),wide=blur(glow,w,h,Math.round(h/26)),out={w,h,rgb:new Uint8Array(pic.rgb)}
  for(let i=0;i<w*h;i++)for(let j=0;j<3;j++){const d=(pic.rgb[i*3+j]/255)**2.2*k2[i]+small[i*3+j]+glow[i*3+j]*.35+wide[i*3+j]*.4,t=d<.7?d:.7+.3*(1-Math.exp(-(d-.7)/.3));out.rgb[i*3+j]=Math.round(Math.min(1,t)**(1/2.2)*255)}
  return out
}
function blur(a,w,h,r){r=Math.max(1,r);let s=a;for(let p=0;p<2;p++){const t=new Float32Array(a.length);for(let y=0;y<h;y++)for(let j=0;j<3;j++){let c=0;for(let x=-r;x<w;x++){if(x+r<w)c+=s[(y*w+x+r)*3+j];if(x-r-1>=0)c-=s[(y*w+x-r-1)*3+j];if(x>=0)t[(y*w+x)*3+j]=c/(2*r+1)}}const u=new Float32Array(a.length);for(let x=0;x<w;x++)for(let j=0;j<3;j++){let c=0;for(let y=-r;y<h;y++){if(y+r<h)c+=t[((y+r)*w+x)*3+j];if(y-r-1>=0)c-=t[((y-r-1)*w+x)*3+j];if(y>=0)u[(y*w+x)*3+j]=c/(2*r+1)}}s=u}return s}
function draw(shot,base,w,h,ss=2){
  const mats={...base.mats},own=[...base.parts],rest=shot.items.filter(c=>{if(c[0]!=='PART'||c[8]===undefined||c[8]==='')return true;const p=base.parts[+c[8]],m=nums(c[4]),q=p.box[1].map((x,j)=>(x+p.box[0][j])/2);own[+c[8]]={...p,r:m,p:nums(c[3]).map((x,i)=>x-(m[i*3]*q[0]+m[i*3+1]*q[1]+m[i*3+2]*q[2]))};return false}),parts=[...own,...solids(rest,mats)],scene={...base,mats,parts},P=render.prepare(scene),cam={...shot.cam},pic=render.draw(P,cam,w,h),Z=render.raster(P.T,cam,w*ss,h*ss,{buffers:false,skip:i=>i>=0&&(P.see[i])}).Z
  const near=Z.map?Z:Z;return shine(pic,near,cam,shot.items,w,h,ss)
}
const stage=(set,dir)=>set?run(fs.readFileSync(path.resolve(dir,set),'utf8'),{file:set}):run("look('studio');box([.01,.01,.01],[0,-999,0],'dark')")
module.exports={play,draw,stage}
if(require.main===module){
  const [file,out,w='640',h='360',fps='24',only]=process.argv.slice(2),t=Date.now(),set=/^-- set: (.+)$/m.exec(fs.readFileSync(file,'utf8'))?.[1],base=stage(set,path.dirname(file)),{shots}=play(file,+fps,base);fs.mkdirSync(out,{recursive:true})
  const list=only?only.split(',').map(Number):shots.map((_,i)=>i);for(const i of list){const p=draw(shots[i],base,+w,+h);fs.writeFileSync(path.join(out,String(i).padStart(4,'0')+'.png'),im.png(p))}
  console.log(shots.length,'frames,',list.length,'drawn,',Date.now()-t,'ms')
}
