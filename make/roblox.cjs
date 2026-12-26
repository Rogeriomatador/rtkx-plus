'use strict'
// A scene as Roblox parts. Everything becomes blocks, cylinders, balls and wedges, so nothing has to be uploaded.
// The same scene also leaves as glTF, for a smooth mesh through the 3D Importer.
const fs=require('node:fs'),path=require('node:path'),{add,app,mul,bounds}=require('./geom.cjs')
const SIZE=32,LIMIT=150000
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=a=>Math.hypot(...a),unit=a=>{const l=len(a)||1;return a.map(x=>x/l)},cols=(x,y,z)=>[x[0],y[0],z[0],x[1],y[1],z[1],x[2],y[2],z[2]]
// Two wedges for any triangle. depth is added to the inside, so the face stays where it is.
function triangle(a,b,c,depth){
  const ab=sub(b,a),ac=sub(c,a),bc=sub(c,b),[x,y,z]=[dot(ab,ab),dot(ac,ac),dot(bc,bc)]
  if(x>y&&x>z)[a,b,c]=[c,a,b];else if(y>z&&y>x)[a,b,c]=[b,c,a]
  const n=cross(sub(b,a),sub(c,a));if(len(n)<1e-7)return []
  const N=unit(n),back=unit(sub(c,b)),up=unit(cross(back,N)),A=sub(a,b),h=Math.abs(dot(A,up)),m=dot(A,back),L=len(sub(c,b)),U=dot(A,up)<0?up.map(v=>-v):up,out=[]
  // The tall side of a wedge is +Z. The right angle is under the top corner.
  for(const [w,from,dir] of [[m,b,back],[L-m,c,back.map(v=>-v)]]){if(w<.004||h<.004)continue;const Z=dir,Y=U,X=cross(Y,Z),mid=add(from,add(Z.map(v=>v*w/2),Y.map(v=>v*h/2))),q=add(mid,N.map(v=>-v*depth/2));out.push({k:'wedge',size:[depth,h,w],p:q,r:cols(X,Y,Z)})}
  return out
}
// Two triangles that make a rectangle are one plate.
function plate(a,b,c,d,depth){
  const u=sub(b,a),w=sub(d,a),e=sub(sub(c,b),w);if(len(e)>.02*Math.max(len(u),len(w))||Math.abs(dot(unit(u),unit(w)))>.03)return null
  const N=unit(cross(u,w)),X=unit(u),Y=cross(N,X);return {k:'box',size:[len(u),len(w),depth],p:add(add(a,add(u.map(v=>v/2),w.map(v=>v/2))),N.map(v=>-v*depth/2)),r:cols(X,Y,N)}
}
function rod(a,b,r){const d=sub(b,a),l=len(d);if(l<1e-6)return null;const Y=unit(d),X=unit(cross(Math.abs(Y[1])>.95?[1,0,0]:[0,1,0],Y)),Z=cross(X,Y);return {k:'cyl',size:[r*2,l,r*2],p:a.map((x,i)=>(x+b[i])/2),r:cols(X,Y,Z)}}
function solids(p){
  const out=[]
  if(p.solids)for(const s of p.solids){const q=s.k==='ball'?{k:'ball',size:[s.r*2,s.r*2,s.r*2],p:s.a,r:[1,0,0,0,1,0,0,0,1]}:rod(s.a,s.b,s.r);if(q)out.push(q)}
  else if(p.flat){const {a,n,t}=p.flat,d=len(n),A=a.map(q=>add(q,n));for(let i=0;i<t.length;i+=3)out.push(...triangle(A[t[i]],A[t[i+1]],A[t[i+2]],d))}
  else{
    const P=i=>[p.v[i*3],p.v[i*3+1],p.v[i*3+2]],{lo,hi}=bounds([{...p,p:[0,0,0],r:[1,0,0,0,1,0,0,0,1]}]),depth=Math.max(.05,Math.min(.4,Math.min(...lo.map((x,i)=>hi[i]-x).filter(x=>x>1e-6))*.3))
    for(let i=0;i<p.f.length;i+=3){const [a,b,c]=[p.f[i],p.f[i+1],p.f[i+2]],[d,e,f]=[p.f[i+3],p.f[i+4],p.f[i+5]];if(d===a&&e===c){const q=plate(P(a),P(b),P(c),P(f),depth);if(q){out.push(q);i+=3;continue}}out.push(...triangle(P(a),P(b),P(c),depth))}
  }
  return out.map(q=>({...q,p:add(p.p,app(p.r,q.p)),r:mul(p.r,q.r),m:p.m,g:p.g,tone:p.tone,a:p.a,soft:p.soft}))
}
const native=scene=>scene.parts.flatMap(p=>p.k==='mesh'?solids(p):[p])
function quaternion(r){const t=r[0]+r[4]+r[8];let q;if(t>0){const s=Math.sqrt(t+1)*2;q=[(r[7]-r[5])/s,(r[2]-r[6])/s,(r[3]-r[1])/s,s/4]}else if(r[0]>r[4]&&r[0]>r[8]){const s=Math.sqrt(1+r[0]-r[4]-r[8])*2;q=[s/4,(r[1]+r[3])/s,(r[2]+r[6])/s,(r[7]-r[5])/s]}else if(r[4]>r[8]){const s=Math.sqrt(1+r[4]-r[0]-r[8])*2;q=[(r[1]+r[3])/s,s/4,(r[5]+r[7])/s,(r[2]-r[6])/s]}else{const s=Math.sqrt(1+r[8]-r[0]-r[4])*2;q=[(r[2]+r[6])/s,(r[5]+r[7])/s,s/4,(r[3]-r[1])/s]}
  const l=Math.hypot(...q);q=q.map(x=>x/l);return q[3]<0?q.map(x=>-x):q}
const TURN=[0,-1,0,1,0,0,0,0,1] // a Roblox cylinder lies along X
const GROUND=new Set(['Grass','Sand','Rock','Slate','Snow','Mud','Ground','Basalt','Asphalt','LeafyGrass','Limestone','Sandstone','Glacier','Salt','Pavement','Cobblestone','Brick','Concrete','WoodPlanks','Ice','CrackedLava'])
const quote=s=>'"'+s.replace(/[\\"]/g,'\\$&').replace(/[^\x20-\x7e]/g,c=>[...Buffer.from(c)].map(b=>'\\'+String(b).padStart(3,'0')).join(''))+'"'
const color=h=>'Color3.fromRGB('+[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)).join(', ')+')'
function encode(parts,mats){
  const b=Buffer.alloc(parts.length*SIZE);let big=0
  parts.forEach((p,i)=>{
    const o=i*SIZE;let {k,size,r}=p;if(k==='cyl'){size=[size[1],size[0],size[2]];r=mul(r,TURN)}
    const even=k==='ball'&&Math.max(...size)-Math.min(...size)<.004,kind=k==='box'?0:k==='cyl'?1:k==='ball'?(even?2:4):3,L=Math.max(...size)>130,u=L?.04:.002,q=quaternion(r)
    if(L)big++
    b[o]=kind|(p.soft?8:0)|(L?16:0)|(p.light?32:0);b[o+1]=mats.indexOf(p.m);b.writeInt8(Math.max(-90,Math.min(90,Math.round((p.tone??0)*170))),o+2);b[o+3]=Math.round((p.a??0)*100);b.writeUInt16LE(p.g,o+4)
    size.forEach((x,j)=>b.writeUInt16LE(Math.max(25,Math.min(L?51200:65535,Math.round(Math.max(.05,x)/u))),o+6+j*2));p.p.forEach((x,j)=>b.writeInt32LE(Math.round(x*1000),o+12+j*4));for(let j=0;j<3;j++)b.writeInt16LE(Math.round(q[j]*32767),o+24+j*2)
    if(p.light){b[o+30]=Math.min(60,p.light[0]);b[o+31]=Math.min(255,Math.round((p.light[1]??1)*20))}
  })
  return b
}
// Real terrain from land(...). It never writes over terrain that is already there unless that was asked for.
function terrain(scene,force){
  const l=scene.land;if(!l)return '';const lo=Math.min(...l.H),hi=Math.max(...l.H),kinds=l.kinds.map(k=>GROUND.has(scene.mats[k].mat)?scene.mats[k].mat:'Grass'),H=Buffer.alloc(l.H.length*3);l.H.forEach((y,i)=>{H.writeUInt16LE(Math.round((y-lo)/(hi-lo||1)*65535),i*3);H[i*3+2]=l.K[i]})
  return `
if PART == OF then
	local terrain = workspace.Terrain
	if not ${!!force} and terrain:CountCells() > 0 then
		warn("RTKX: this place already has terrain, so the ground of the recipe was left out. Ask for --terrain to write it")
	else
		local heights = decode("${H.toString('base64')}")
		local kinds = { ${kinds.map(k=>'Enum.Material.'+k).join(', ')} }
		local NX, NZ, SX, SZ, LOW, HIGH = ${l.nx}, ${l.nz}, ${l.sx}, ${l.sz}, ${lo}, ${hi}
		local function sample(x: number, z: number): (number, any)
			local u, w = math.clamp(x / SX, 0, NX - 0.001), math.clamp(z / SZ, 0, NZ - 0.001)
			local i, j = math.floor(u), math.floor(w)
			local a, c = u - i, w - j
			local function read(p: number, q: number): number
				return buffer.readu16(heights, (q * (NX + 1) + p) * 3)
			end
			local h = (read(i, j) * (1 - a) + read(i + 1, j) * a) * (1 - c) + (read(i, j + 1) * (1 - a) + read(i + 1, j + 1) * a) * c
			return LOW + h / 65535 * (HIGH - LOW), kinds[buffer.readu8(heights, (math.round(w) * (NX + 1) + math.round(u)) * 3 + 2) + 1]
		end
		local floor = math.floor((LOW - 12 + ORIGIN.Y) / 4) * 4
		local top = math.ceil((HIGH + 4 + ORIGIN.Y) / 4) * 4
		local x0, z0 = math.floor((${l.x0} + ORIGIN.X) / 4) * 4, math.floor((${l.z0} + ORIGIN.Z) / 4) * 4
		local wide, long, tall = math.ceil(NX * SX / 4), math.ceil(NZ * SZ / 4), (top - floor) / 4
		for bx = 0, wide - 1, 64 do
			for bz = 0, long - 1, 64 do
				local w, d = math.min(64, wide - bx), math.min(64, long - bz)
				local material, occupancy = table.create(w), table.create(w)
				for i = 1, w do
					material[i], occupancy[i] = table.create(tall), table.create(tall)
					for y = 1, tall do
						material[i][y], occupancy[i][y] = table.create(d, Enum.Material.Air), table.create(d, 0)
					end
					for k = 1, d do
						local h, m = sample((bx + i - 0.5) * 4, (bz + k - 0.5) * 4)
						for y = 1, tall do
							local fill = math.clamp((h + ORIGIN.Y - (floor + (y - 1) * 4)) / 4, 0, 1)
							if fill > 0 then
								material[i][y][k], occupancy[i][y][k] = m, fill
							end
						end
					end
				end
				local corner = Vector3.new(x0 + bx * 4, floor, z0 + bz * 4)
				terrain:WriteVoxels(Region3.new(corner, corner + Vector3.new(w * 4, tall * 4, d * 4)), 4, material, occupancy)
			end
		end
${[...new Map(l.kinds.map((k,i)=>[kinds[i],scene.mats[k].hex]))].map(([k,h])=>'\t\tterrain:SetMaterialColor(Enum.Material.'+k+', '+color(h)+')').join('\n')}
	end
end
`}
// Light and sky of the recipe. The old values stay as attributes of the model.
function light(scene){
  const L=scene.look,c=h=>color(h),night=L.power<.6
  return `
if PART == OF then
	local lighting = game:GetService("Lighting")
	lighting.ClockTime = ${L.clock}
	lighting.Ambient = ${night?'Color3.fromRGB(38, 44, 66)':'Color3.fromRGB(92, 98, 110)'}
	lighting.OutdoorAmbient = ${c(L.shade)}
	lighting.ColorShift_Top = ${c(L.light)}
	lighting.Brightness = ${Math.round(Math.min(3,L.power*2.4)*10)/10}
	lighting.GlobalShadows = true
	local air = lighting:FindFirstChildOfClass("Atmosphere") or Instance.new("Atmosphere")
	air.Density = ${Math.round(Math.min(.45,.24+L.fog[0]*45)*100)/100}
	air.Color = ${c(L.fog[1])}
	air.Decay = ${c(L.sky[1])}
	air.Haze = ${Math.round(Math.min(3,L.fog[0]*500)*10)/10}
	air.Parent = lighting
end
`}
function luau(scene,{version='0',origin=[0,0,0],withLight=false,withTerrain=false}={}){
  const parts=native(scene),mats=[...new Set(parts.map(p=>p.m))];if(mats.length>255)throw Error('Roblox: over 255 materials')
  const used=[...new Set(parts.map(p=>p.g))],groups=used.map(g=>scene.groups[g]),text=fs.readFileSync(path.join(__dirname,'Build.luau'),'utf8').replace(/\r/g,''),max=Math.floor(LIMIT*3/4/SIZE/3)*3,out=[],of=Math.max(1,Math.ceil(parts.length/max))
  const REFLECT={Metal:.12,Foil:.35,Glass:.12,Ice:.06}
  for(let k=0;k<of;k++){
    const list=parts.slice(k*max,(k+1)*max).map(p=>({...p,g:used.indexOf(p.g)})),raw=encode(list,mats),data=Buffer.concat([raw,Buffer.alloc((3-raw.length%3)%3)]).toString('base64')
    const fill={TITLE:scene.name,NAME:scene.name,VERSION:version,ORIGIN:origin.join(', '),GROUPS:groups.map(quote).join(', '),MATERIALS:mats.map(m=>'{ '+color(scene.mats[m].hex)+', Enum.Material.'+scene.mats[m].mat+', '+(REFLECT[scene.mats[m].mat]??0)+' }').join(', '),DATA:data,PART:k+1,OF:of,SIZE,EXTRA:k===of-1?(terrain(scene,withTerrain)+(withLight?light(scene):'')).trim():''}
    out.push(text.replace(/"__NAME__"/,()=>quote(fill.NAME)).replace(/__(TITLE|VERSION|ORIGIN|GROUPS|MATERIALS|DATA|PART|OF|SIZE|EXTRA)__/g,(_,n)=>String(fill[n])))
  }
  return {files:out,parts:parts.length,meshes:scene.parts.filter(p=>p.k==='mesh').length,balls:0}
}
// Every group is one node, with one mesh for each material. Solids go too, so the file is the whole thing.
function gltf(scene,{onlyMeshes=false}={}){
  const {triangles,srgb}=require('./render.cjs');void srgb
  const T=triangles(scene),by=new Map(),mats=Object.keys(scene.mats),lin=h=>[1,3,5].map(i=>{const x=parseInt(h.slice(i,i+2),16)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4})
  for(let t=0;t<T.id.length;t++){const i=T.id[t];if(i<0)continue;const p=scene.parts[i];if(onlyMeshes&&p.k!=='mesh')continue;const k=p.g+'|'+p.m;(by.get(k)??by.set(k,[]).get(k)).push(t)}
  const bin=[],views=[],acc=[],meshes=[],nodes=[];let at=0,tris=0
  const put=(arr,type,min,max)=>{const b=Buffer.from(arr.buffer);bin.push(b);views.push({buffer:0,byteOffset:at,byteLength:b.length,target:34962});at+=b.length;acc.push({bufferView:views.length-1,componentType:5126,count:arr.length/3,type,...(min&&{min,max})});return acc.length-1}
  for(const [k,l] of by){
    const [g,m]=[k.slice(0,k.indexOf('|')),k.slice(k.indexOf('|')+1)],V=new Float32Array(l.length*9),N=new Float32Array(l.length*9),C=new Float32Array(l.length*9),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];tris+=l.length
    const base=lin(scene.mats[m].hex);l.forEach((t,j)=>{for(let a=0;a<9;a++){V[j*9+a]=T.V[t*9+a];N[j*9+a]=T.N[t*9+a];C[j*9+a]=Math.min(1,T.C[t*3+a%3]/(base[a%3]||1e-3));const c=a%3;min[c]=Math.min(min[c],V[j*9+a]);max[c]=Math.max(max[c],V[j*9+a])}})
    const name=(scene.groups[g]||scene.name)+' '+m,id=meshes.push({name,primitives:[{attributes:{POSITION:put(V,'VEC3',min,max),NORMAL:put(N,'VEC3'),COLOR_0:put(C,'VEC3')},material:mats.indexOf(m)}]})-1;nodes.push({name:name.replaceAll('/','_'),mesh:id})
  }
  const data=Buffer.concat(bin),METAL=new Set(['Metal','Foil','DiamondPlate','CorrodedMetal'])
  return {text:JSON.stringify({asset:{version:'2.0',generator:'RTKX Plus'},scene:0,scenes:[{name:scene.name,nodes:nodes.map((_,i)=>i)}],nodes,meshes,materials:mats.map(m=>({name:m.replace('#','c'),pbrMetallicRoughness:{baseColorFactor:[...lin(scene.mats[m].hex),1],metallicFactor:METAL.has(scene.mats[m].mat)?1:0,roughnessFactor:METAL.has(scene.mats[m].mat)?.35:.8},...(scene.mats[m].mat==='Neon'&&{emissiveFactor:lin(scene.mats[m].hex)})})),accessors:acc,bufferViews:views,buffers:[{byteLength:data.length,uri:'data:application/octet-stream;base64,'+data.toString('base64')}]}),triangles:tris}
}
module.exports={luau,gltf,native,triangle,encode,SIZE}
