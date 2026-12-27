'use strict'
// A scene as Roblox parts. Everything becomes blocks, cylinders, balls and wedges, so nothing has to be uploaded.
// The same script also knows the smooth models of the scene (leaves, carved roofs, windows, blades). When they are in the
// place, imported once from NAME.models.gltf or made by the scripts of --mesh, it copies them in place of those parts.
const fs=require('node:fs'),path=require('node:path'),{add,app,mul,bounds}=require('./geom.cjs'),{library,cost,bury,pack:packed}=require('./library.cjs')
const SIZE=32,LIMIT=150000,METAL=new Set(['Metal','Foil','DiamondPlate','CorrodedMetal'])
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
function trim({a,b,r,normal,depth}){
  const Y=unit(sub(b,a)),X=unit(cross(Y,normal))
  return {k:'box',size:[r*2,len(sub(b,a)),depth],p:a.map((x,i)=>(x+b[i])/2),r:cols(X,Y,normal)}
}
function solids(p){
  const out=[]
  if(p.solids)for(const s of p.solids){const q=s.k==='trim'?trim(s):s.k==='ball'?{k:'ball',size:[s.r*2,s.r*2,s.r*2],p:s.a,r:[1,0,0,0,1,0,0,0,1]}:rod(s.a,s.b,s.r);if(q)out.push(q)}
  else if(p.flat){const {a,n,t}=p.flat,d=len(n),A=a.map(q=>add(q,n));for(let i=0;i<t.length;i+=3)out.push(...triangle(A[t[i]],A[t[i+1]],A[t[i+2]],d))}
  else{
    const P=i=>[p.v[i*3],p.v[i*3+1],p.v[i*3+2]],{lo,hi}=bounds([{...p,p:[0,0,0],r:[1,0,0,0,1,0,0,0,1]}]),depth=Math.max(.05,Math.min(.4,Math.min(...lo.map((x,i)=>hi[i]-x).filter(x=>x>1e-6))*.3))
    for(let i=0;i<p.f.length;i+=3){const [a,b,c]=[p.f[i],p.f[i+1],p.f[i+2]],[d,e,f]=[p.f[i+3],p.f[i+4],p.f[i+5]];if(d===a&&e===c){const q=plate(P(a),P(b),P(c),P(f),depth);if(q){out.push(q);i+=3;continue}}out.push(...triangle(P(a),P(b),P(c),depth))}
  }
  return out.map(q=>({...q,p:add(p.p,app(p.r,q.p)),r:mul(p.r,q.r),m:p.m,g:p.g,tone:p.tone,a:p.a,soft:p.soft,alt:1,...(p.pool&&{pool:1})}))
}
const native=scene=>scene.parts.flatMap(p=>p.form?[]:p.k==='mesh'?solids(p):[p])
function quaternion(r){const t=r[0]+r[4]+r[8];let q;if(t>0){const s=Math.sqrt(t+1)*2;q=[(r[7]-r[5])/s,(r[2]-r[6])/s,(r[3]-r[1])/s,s/4]}else if(r[0]>r[4]&&r[0]>r[8]){const s=Math.sqrt(1+r[0]-r[4]-r[8])*2;q=[s/4,(r[1]+r[3])/s,(r[2]+r[6])/s,(r[7]-r[5])/s]}else if(r[4]>r[8]){const s=Math.sqrt(1+r[4]-r[0]-r[8])*2;q=[(r[1]+r[3])/s,s/4,(r[5]+r[7])/s,(r[2]-r[6])/s]}else{const s=Math.sqrt(1+r[8]-r[0]-r[4])*2;q=[(r[2]+r[6])/s,(r[5]+r[7])/s,s/4,(r[3]-r[1])/s]}
  const l=Math.hypot(...q);q=q.map(x=>x/l);return q[3]<0?q.map(x=>-x):q}
const TURN=[0,-1,0,1,0,0,0,0,1] // a Roblox cylinder lies along X
const GROUND=new Set(['Grass','Sand','Rock','Slate','Snow','Mud','Ground','Basalt','Asphalt','LeafyGrass','Limestone','Sandstone','Glacier','Salt','Pavement','Cobblestone','Brick','Concrete','WoodPlanks','Ice','CrackedLava'])
const quote=s=>'"'+s.replace(/[\\"]/g,'\\$&').replace(/[^\x20-\x7e]/g,c=>[...Buffer.from(c)].map(b=>'\\'+String(b).padStart(3,'0')).join(''))+'"'
const color=h=>'Color3.fromRGB('+[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)).join(', ')+')'
function encode(parts,mats){
  const b=Buffer.alloc(parts.length*SIZE);let big=0
  parts.forEach((p,i)=>{
    const o=i*SIZE;let {k,size,r}=p;if(k==='cyl'&&!p.ray){size=[size[1],size[0],size[2]];r=mul(r,TURN)}
    const even=k==='ball'&&Math.max(...size)-Math.min(...size)<.004,kind=p.ray?5:k==='box'?0:k==='cyl'?1:k==='ball'?(even?2:4):3,L=Math.max(...size)>130,u=L?.04:.002,q=quaternion(r)
    if(L)big++
    b[o]=kind|(p.soft?8:0)|(L?16:0)|(p.light?32:0)|(p.alt?64:0)|(p.pool?128:0);b[o+1]=mats.indexOf(p.m);b.writeInt8(Math.max(-90,Math.min(90,Math.round((p.tone??0)*170))),o+2);b[o+3]=Math.round((p.a??0)*100)|(p.only?128:0);b.writeUInt16LE(p.g,o+4)
    size.forEach((x,j)=>b.writeUInt16LE(Math.max(25,Math.min(L?51200:65535,Math.round(Math.max(.05,x)/u))),o+6+j*2));p.p.forEach((x,j)=>b.writeInt32LE(Math.round(x*1000),o+12+j*4));for(let j=0;j<3;j++)b.writeInt16LE(Math.round(q[j]*32767),o+24+j*2)
    if(p.ray)b[o+31]=Math.round((p.top??1)*100)
    if(p.light){b[o+30]=Math.min(60,p.light[0]);b[o+31]=Math.min(255,Math.round((p.light[1]??1)*20))}
  })
  return b
}
// Two grounds of different color cannot share one terrain material, because its color is one for the whole place.
const NEAR={Grass:['LeafyGrass','Ground'],Rock:['Slate','Basalt','Limestone'],Ground:['Mud','Sandstone','Pavement'],Sand:['Sandstone','Salt'],Snow:['Glacier','Salt'],Slate:['Rock','Basalt'],Basalt:['Slate','Rock'],Mud:['Ground','Asphalt']}
function grounds(scene){const taken=new Map();return scene.land.kinds.map(k=>{const {mat,hex}=scene.mats[k],first=GROUND.has(mat)?mat:'Ground';for(const m of [first,...(NEAR[first]??[])]){if(!taken.has(m)){taken.set(m,hex);return m}if(taken.get(m)===hex)return m}return first})}
// Round water in rows of blocks: FillCylinder rounds the height up to a whole cell of 4 studs, FillBlock keeps it.
const round=(p,h,n)=>`	for row = math.floor((${n(p.z-p.r)} + ORIGIN.Z) / 4) * 4 + 2, ${n(p.z+p.r)} + ORIGIN.Z, 4 do
		local half = math.sqrt(math.max(0, ${n(p.r*p.r)} - (row - ORIGIN.Z - ${n(p.z)}) ^ 2))
		if half > 0 then
			terrain:FillBlock(CFrame.new(${n(p.x)} + ORIGIN.X, ${n(p.y-h/2)} + ORIGIN.Y, row), Vector3.new(half * 2, ${n(h)}, 4), Enum.Material.Water)
		end
	end`
// Terrain of Roblox from land(...), only with --terrain. It writes over what is there.
function terrain(scene){
  const l=scene.land,pools=scene.pools??[];if(!l&&!pools.length)return ''
  const n=x=>Math.round(x*100)/100,water=pools.length?`
	terrain.WaterColor = ${color(scene.mats[scene.parts.find(p=>p.pool)?.m]?.hex??'#2c8296')}
	terrain.WaterTransparency, terrain.WaterReflectance = 0.4, 0.75
	terrain.WaterWaveSize, terrain.WaterWaveSpeed = 0.12, 9`:''
  if(!l)return `
if WET then
	local terrain = workspace.Terrain${water}
${pools.map(p=>{const h=Math.max(4,p.depth),at=`CFrame.new(${n(p.x)} + ORIGIN.X, ${n(p.y-h/2)} + ORIGIN.Y, ${n(p.z)} + ORIGIN.Z)`;return p.k==='box'?`	terrain:FillBlock(${at} * CFrame.Angles(0, ${n(p.turn)}, 0), Vector3.new(${n(Math.min(4000,p.size[0]))}, ${n(h)}, ${n(Math.min(4000,p.size[1]))}), Enum.Material.Water)`:round(p,h,n)}).join('\n')}
end
`
  const lo=Math.min(...l.H),hi=Math.max(...l.H),kinds=grounds(scene),H=Buffer.alloc(l.H.length*3);l.H.forEach((y,i)=>{H.writeUInt16LE(Math.round((y-lo)/(hi-lo||1)*65535),i*3);H[i*3+2]=l.K[i]})
  const top=Math.max(hi,...pools.map(p=>p.y))
  return `
if WET then
	local terrain = workspace.Terrain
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
	-- Height of the water over a point, or nothing.
	local pools: { any } = {${pools.map(p=>`\n		{ y = ${n(p.y)}, x = ${n(p.x)}, z = ${n(p.z)}${p.k==='disc'?`, r = ${n(p.r)}`:p.k==='box'?`, w = ${n(p.size[0]/2)}, d = ${n(p.size[1]/2)}, c = ${Math.cos(p.turn).toFixed(4)}, s = ${Math.sin(p.turn).toFixed(4)}`:`, w = ${n(p.w/2)}, line = { ${p.pts.map(q=>q.join(', ')).join(', ')} }`} },`).join('')}
	}
	local function level(x: number, z: number): number?
		for _, p in pools do
			local dx, dz = x - p.x, z - p.z
			if p.r then
				if dx * dx + dz * dz < p.r * p.r then
					return p.y
				end
			elseif p.line then
				local l: { number } = p.line
				for i = 1, #l - 3, 2 do
					local ux, uz = l[i + 2] - l[i], l[i + 3] - l[i + 1]
					local t = math.clamp(((x - l[i]) * ux + (z - l[i + 1]) * uz) / math.max(ux * ux + uz * uz, 0.001), 0, 1)
					if (x - l[i] - ux * t) ^ 2 + (z - l[i + 1] - uz * t) ^ 2 < p.w * p.w then
						return p.y
					end
				end
			elseif math.abs(dx * p.c - dz * p.s) < p.w and math.abs(dx * p.s + dz * p.c) < p.d then
				return p.y
			end
		end
		return nil
	end
	local floor = math.floor((LOW - 12 + ORIGIN.Y) / 4) * 4
	local top = math.ceil((${n(top)} + 4 + ORIGIN.Y) / 4) * 4
	local x0, z0 = math.floor((${l.x0} + ORIGIN.X) / 4) * 4, math.floor((${l.z0} + ORIGIN.Z) / 4) * 4
	local wide, long, tall = math.ceil(NX * SX / 4), math.ceil(NZ * SZ / 4), (top - floor) / 4
	for bx = 0, wide - 1, 64 do
		for bz = 0, long - 1, 64 do
			local w, d = math.min(64, wide - bx), math.min(64, long - bz)
			local material, occupancy, liquid = table.create(w), table.create(w), table.create(w)
			for i = 1, w do
				material[i], occupancy[i], liquid[i] = table.create(tall), table.create(tall), table.create(tall)
				for y = 1, tall do
					material[i][y], occupancy[i][y], liquid[i][y] = table.create(d, Enum.Material.Air), table.create(d, 0), table.create(d, 0)
				end
				for k = 1, d do
					local x, z = (bx + i - 0.5) * 4, (bz + k - 0.5) * 4
					local h, m = sample(x, z)
					local wet = level(x + (${l.x0}), z + (${l.z0}))
					for y = 1, tall do
						local low = floor + (y - 1) * 4 - ORIGIN.Y
						-- Measured in Studio: solid ground is drawn 2 studs above the top of its last full cell. Water is not.
						local fill = math.clamp((h - 2 - low) / 4, 0, 1)
						if fill > 0 then
							material[i][y][k], occupancy[i][y][k] = m, fill
						end
						if wet and wet > h then
							liquid[i][y][k] = math.clamp((wet - low) / 4, 0, 1)
						end
					end
				end
			end
			local corner = Vector3.new(x0 + bx * 4, floor, z0 + bz * 4)
			local region = Region3.new(corner, corner + Vector3.new(w * 4, tall * 4, d * 4))
			local done = pcall(function()
				terrain:WriteVoxelChannels(region, 4, { SolidMaterial = material, SolidOccupancy = occupancy, LiquidOccupancy = liquid })
			end)
			if not done then
				-- An older way, with one thing in each cell: water only where the ground does not reach.
				for i = 1, w do
					for y = 1, tall do
						for k = 1, d do
							if occupancy[i][y][k] < 0.5 and liquid[i][y][k] > occupancy[i][y][k] then
								material[i][y][k], occupancy[i][y][k] = Enum.Material.Water, liquid[i][y][k]
							end
						end
					end
				end
				terrain:WriteVoxels(region, 4, material, occupancy)
			end
		end
	end
${[...new Map(l.kinds.map((k,i)=>[kinds[i],scene.mats[k].hex]))].map(([k,h])=>'\tterrain:SetMaterialColor(Enum.Material.'+k+', '+color(h)+')').join('\n')}${water}
	local loose: any = terrain
	pcall(function()
		loose.Decoration = true
		loose.GrassLength = 0.45
	end)
end
`}
// The hour and the latitude that put the sun of Roblox where the recipe has it, so that shadows fall as in the drawing. The
// orbit was measured in Studio: it leans 23.5 degrees less the latitude. The moon, that lights the night, is on the other side.
function sky([yaw,height],moon){
  const r=Math.PI/180,k=moon?-1:1,x=Math.sin(yaw*r)*Math.cos(height*r)*k,y=Math.sin(height*r)*k,z=Math.cos(yaw*r)*Math.cos(height*r),lean=Math.max(-66.5,Math.min(90,Math.asin(-z)/r)),n=v=>Math.round(v*1e3)/1e3
  return {clock:n(((Math.atan2(x,-y)/r+360)%360)/15),latitude:n(23.5-lean)}
}
// Light and sky of the recipe.
function light(scene){
  const L=scene.look,c=h=>color(h),night=L.power<.6&&L.clock<6,n=x=>Math.round(x*100)/100,neon=Object.values(scene.mats).some(m=>m.mat==='Neon'),at=sky(L.sun,L.clock<5||L.clock>19),dim=h=>'#'+[1,3,5].map(i=>Math.round(parseInt(h.slice(i,i+2),16)*.54).toString(16).padStart(2,'0')).join('')
  // A dark place takes little light from its sky, as in the drawing.
  const open=L.sky.flatMap(h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16))).reduce((a,b)=>a+b,0)/6/170,keep=night||L.stars,diffuse=keep?.9:n(Math.max(0,Math.min(.9,(open-.2)*1.6)))
  // The air of Roblox puts blue light of the sky over what is in the shade. In a dark place it only covers the sky, and the
  // light that comes from everywhere is a little stronger instead.
  const gloom=!keep&&open<.4,all=h=>gloom?'#'+[1,3,5].map(i=>Math.min(255,Math.round(parseInt(h.slice(i,i+2),16)*1.45)).toString(16).padStart(2,'0')).join(''):h
  return `
if PART == OF then
	local lighting = game:GetService("Lighting")
	lighting.ClockTime, lighting.GeographicLatitude = ${at.clock}, ${at.latitude}
	lighting.Ambient = ${night?'Color3.fromRGB(38, 44, 66)':c(dim(L.shade))}
	lighting.OutdoorAmbient = ${c(all(L.shade))}
	lighting.ColorShift_Top = ${c(L.light)}
	lighting.Brightness = ${Math.round(Math.min(3.2,L.power*2.4)*10)/10}
	lighting.EnvironmentDiffuseScale, lighting.EnvironmentSpecularScale = ${diffuse}, ${keep?1:n(Math.min(1,diffuse*1.12))}
	lighting.GlobalShadows = true
	local function effect(class: string, name: string, parent: Instance, values: { [string]: any })
		local it = parent:FindFirstChild(name) or Instance.new(class)
		it.Name = name
		local loose: any = it
		for key, value in values do
			loose[key] = value
		end
		it.Parent = parent
	end
	local air = lighting:FindFirstChildOfClass("Atmosphere")
	effect("Atmosphere", air and air.Name or "Atmosphere", lighting, { Offset = ${gloom?0:.25}, Density = ${gloom?.02:n(Math.min(.45,.2+L.fog[0]*70))}, Color = ${c(L.fog[1])}, Decay = ${c(L.sky[1])}, Haze = ${gloom?10:n(Math.min(3,L.fog[0]*700))}, Glare = ${gloom?0:n(L.sun[1]<30?.4:.1)} })
	effect("BloomEffect", "RTKX Bloom", lighting, { Intensity = ${neon?.7:.35}, Size = 28, Threshold = 1.6 })
	effect("SunRaysEffect", "RTKX SunRays", lighting, { Intensity = ${n(L.sun[1]<30?.16:.06)}, Spread = 0.8 })
	effect("ColorCorrectionEffect", "RTKX Color", lighting, { Saturation = ${gloom?0:.12}, Contrast = 0.08, TintColor = Color3.new(1, 1, 1) })
	local sky = workspace.Terrain:FindFirstChildOfClass("Clouds")
	effect("Clouds", sky and sky.Name or "Clouds", workspace.Terrain, { Cover = ${n(Math.min(.95,.35+(L.clouds??.45)*.6))}, Density = ${n(.25+(L.clouds??.45)*.6)}, Color = ${c(L.power<.6?L.sky[1]:'#ffffff')} })
end
`}
const COPY=40
// solid is the same recipe run with plain parts only. Without it every free shape is cut into wedges here.
const FOAM='shore foam'
// The script that moves the water of the model and lets people swim, inside a small mark at the origin of the map.
function lakes(sheets,hex){
  if(!sheets?.length)return ''
  const n=x=>Math.round(x*1e3)/1e3,base=b=>Buffer.concat([b,Buffer.alloc((3-b.length%3)%3)]).toString('base64'),src=fs.readFileSync(path.join(__dirname,'Lake.luau'),'utf8').replace(/\r/g,'').replace('__SHEETS__',()=>sheets.map(s=>'{ '+[s.x,s.z,s.cell,s.nx,s.nz,s.y].map(n).join(', ')+', '+color(hex)+', "'+base(s.deep)+'" }').join(', '))
  let e='=';while(src.includes(']'+e+']'))e+='='
  return `
do
	local mark = Instance.new("Part")
	mark.Name, mark.Size, mark.CFrame, mark.Transparency = "Water mark", Vector3.new(0.05, 0.05, 0.05), CFrame.new(ORIGIN), 1
	mark.Anchored, mark.CanCollide, mark.CanTouch, mark.CanQuery, mark.CastShadow = true, false, false, false, false
	local living = Instance.new("Script")
	living.Name = "Living water"
	local loose: any = living
	local done = pcall(function()
		loose.RunContext = Enum.RunContext.Client
		loose.Source = [${e}[
${src}]${e}]
	end)
	if done then
		living.Parent = mark
		mark.Parent = root
	else
		warn("RTKX: this Studio did not let a script be written, so the water stays still")
	end
end
`}
function luau(scene,{version='0',origin=[0,0,0],withLight=false,withTerrain=false,fixed=false,phone=false,solid=scene}={}){
  const B=bury(native(solid),solid.mats),L=library(scene),plain=B.parts,extra=[]
  // Two builds in one script. With the smooth models in the place it shows what the scene has beside them (rest), and
  // without them the plain version. A part of both is written once; the others say to which one they belong.
  const id=(p,S)=>[p.k,p.m,S.groups[p.g],p.a??0,p.soft?1:0,p.light?p.light.join():'',p.ray?1:0,...p.size.map(x=>Math.round(x*50)),...p.p.map(x=>Math.round(x*50)),...p.r.map(x=>Math.round(x*50))].join(),have=new Map(),both=new Set()
  if(L.items.length){plain.forEach((p,i)=>{const k=id(p,solid);(have.get(k)??have.set(k,[]).get(k)).push(i)});for(const p of bury(native({parts:L.rest}),scene.mats).parts){const i=have.get(id(p,scene))?.shift();if(i===undefined)extra.push(p);else both.add(i)}}
  // Water outside of the map would hang in the air.
  const l=scene.land;if(l&&!withTerrain)for(const list of [plain,extra])for(let i=list.length-1;i>=0;i--){const p=list[i];if(!p.pool||!p.size)continue;const e=[0,2].map(a=>(Math.abs(p.r[a*3])*p.size[0]+Math.abs(p.r[a*3+1])*p.size[1]+Math.abs(p.r[a*3+2])*p.size[2])/2),d=Math.min(p.p[0]-l.x0,p.p[2]-l.z0,l.x0+l.nx*l.sx-p.p[0],l.z0+l.nz*l.sz-p.p[2]),out=Math.max(l.x0-p.p[0]+e[0],l.z0-p.p[2]+e[1],p.p[0]+e[0]-l.x0-l.nx*l.sx,p.p[2]+e[1]-l.z0-l.nz*l.sz);if(d<-.2||out>1&&d<3.5)list.splice(i,1)}
  const own=scene.land&&!withTerrain?require('./ground.cjs').ground(scene.land,{triangle,pools:scene.pools,parts:plain,mats:scene.mats,...(phone&&{limit:1100}),blades:phone||scene.look.small===0||scene.look.plain?0:520}):null
  const G=own?[...own.parts,...own.grass,...own.foam.map(p=>({...p,m:FOAM}))]:[],parts=[...plain,...extra,...G],mats=[...new Set([...parts.map(p=>p.m),...L.places.map(p=>p.m)])];if(mats.length>255)throw Error('Roblox: over 255 materials')
  const shade=m=>m===FOAM?{hex:'#eef8fb',mat:'SmoothPlastic'}:solid.mats[m]??scene.mats[m]
  const names=new Map(),group=(s,g)=>{const n=s.groups[g]??'';if(!names.has(n))names.set(n,names.size);return names.get(n)}
  const text=fs.readFileSync(path.join(__dirname,'Build.luau'),'utf8').replace(/\r/g,''),max=Math.floor(LIMIT*3/4/SIZE/3)*3,out=[]
  const mark=parts.map((p,i)=>({...p,g:i>=plain.length+extra.length?group({groups:['ground']},0):group(i<plain.length?solid:scene,p.g),alt:L.items.length>0&&i<plain.length&&!both.has(i),only:i>=plain.length&&i<plain.length+extra.length}))
  const copies=Buffer.alloc(L.places.length*COPY),index=new Map(L.items.map((x,i)=>[x.name,i]))
  L.places.forEach((p,i)=>{const o=i*COPY,q=quaternion(p.r);copies[o]=(p.soft?8:0)|(p.solid?16:0);copies[o+1]=mats.indexOf(p.m);copies.writeInt8(Math.max(-90,Math.min(90,Math.round((p.tone??0)*170))),o+2);copies[o+3]=Math.round((p.a??0)*100);copies.writeUInt16LE(group(scene,p.g),o+4);copies.writeUInt16LE(index.get(p.item),o+6);p.s.forEach((x,j)=>copies.writeFloatLE(x,o+8+j*4));p.p.forEach((x,j)=>copies.writeFloatLE(x,o+20+j*4));for(let j=0;j<3;j++)copies.writeInt16LE(Math.round(q[j]*32767),o+32+j*2)})
  const base=b=>Buffer.concat([b,Buffer.alloc((3-b.length%3)%3)]).toString('base64'),n=x=>Math.round(x*1e3)/1e3
  const chunk=Math.floor(LIMIT*3/4/COPY),jobs=[];for(let k=0;k<mark.length;k+=max)jobs.push([mark.slice(k,k+max),Buffer.alloc(0)]);if(!jobs.length)jobs.push([[],Buffer.alloc(0)])
  for(let k=0;k<L.places.length;k+=chunk){const c=copies.subarray(k*COPY,(k+chunk)*COPY);if(jobs.at(-1)[1].length===0&&jobs.at(-1)[0].length*SIZE+c.length<LIMIT*3/4)jobs.at(-1)[1]=c;else jobs.push([[],c])}
  const REFLECT={Metal:.18,Foil:.4,Glass:.2,Ice:.1,Water:.3,Marble:.05,CeramicTiles:.08},shown=m=>m==='Water'?'Glass':m,of=jobs.length
  jobs.forEach(([list,c],k)=>{
    const fill={TITLE:scene.name,NAME:scene.name,VERSION:version,ORIGIN:origin.join(', '),GROUPS:[...names.keys()].map(quote).join(', '),MATERIALS:mats.map(m=>{const x=shade(m);return '{ '+color(x.hex)+', Enum.Material.'+shown(x.mat)+', '+(REFLECT[x.mat]??0)+', '+(x.mat==='Water'?.35:0)+' }'}).join(', '),DATA:base(encode(list,mats)),PART:k+1,OF:of,SIZE,COPY,COPIES:base(c),MODELS:L.items.map(x=>'{ "'+x.name+'", '+[...x.lo.map((a,i)=>n((a+x.hi[i])/2)),...x.lo.map((a,i)=>n(x.hi[i]-a))].join(', ')+' }').join(', '),FORCE:withTerrain?'true':'false',LOWEST:own?own.lowest:scene.land?Math.min(...scene.land.H):0,LIFT:scene.land&&!fixed?'true':'false',LAND:withTerrain&&(scene.land||scene.pools?.length)?'true':'false',EXTRA:k===of-1?((withTerrain?terrain(scene):lakes(own?.sheets,shade(scene.parts.find(p=>p.pool)?.m)?.hex??'#2c8296'))+(withLight?light(scene):'')).trim():''}
    out.push(text.replace(/"__NAME__"/,()=>quote(fill.NAME)).replace(/__(TITLE|VERSION|ORIGIN|GROUPS|MATERIALS|DATA|PART|OF|SIZE|COPY|COPIES|MODELS|FORCE|LAND|LOWEST|LIFT|EXTRA)__/g,(_,n)=>String(fill[n])))
  })
  return {files:out,parts:plain.length,ground:G.length,hidden:B.hidden,meshes:scene.parts.filter(p=>p.k==='mesh').length,library:L,cost:cost(scene,L),solid:cost({...solid,parts:solid.parts})}
}
// Scripts that make the models inside Studio, with no import: each mesh goes to ServerStorage, and the build copies it.
function models(L,scene,{version='0'}={}){
  const text=fs.readFileSync(path.join(__dirname,'Models.luau'),'utf8').replace(/\r/g,''),out=[];let now=[],size=0
  const pack=x=>({name:x.name,m:x.m,...packed(x)})
  const flush=()=>{if(now.length)out.push(now);now=[];size=0}
  for(const x of L.items){if(x.v.length/3>60000)throw Error('model too large');const p=pack(x);if(size+p.data.length>LIMIT*1.6)flush();now.push(p);size+=p.data.length}flush()
  const n=x=>Math.round(x*1e4)/1e4
  return out.map((l,i)=>text.replace(/__(TITLE|VERSION|PART|OF|ITEMS)__/g,(_,k)=>String({TITLE:scene.name,VERSION:version,PART:i+1,OF:out.length,ITEMS:l.map(x=>'{ "'+x.name+'", '+x.h.map(n).join(', ')+', '+color(scene.mats[x.m].hex)+', "'+x.data+'" }').join(',\n\t')}[k])))
}
// glTF. Models that repeat are one mesh with many nodes. textures: the generated materials go inside, for Blender and others.
// only 'models': each model once, at its own origin, with four small marks that tell the build script how the import turned them.
function gltf(scene,{only,textures=!only}={}){
  const {triangles}=require('./render.cjs'),{weld}=require('./library.cjs'),L=library(scene),lin=h=>[1,3,5].map(i=>{const x=parseInt(h.slice(i,i+2),16)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4})
  const bin=[],views=[],acc=[],meshes=[],nodes=[],materials=[],images=[],tex=[],byMat=new Map();let at=0,tris=0
  const put=(arr,type,comp,target,min,max)=>{const b=Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength),pad=(4-b.length%4)%4;bin.push(b,Buffer.alloc(pad));views.push({buffer:0,byteOffset:at,byteLength:b.length,...(target&&{target})});at+=b.length+pad;if(!type)return views.length-1;acc.push({bufferView:views.length-1,componentType:comp,count:arr.length/{SCALAR:1,VEC2:2,VEC3:3}[type],type,...(min&&{min,max})});return acc.length-1}
  const picture=(name,data)=>{images.push({name,mimeType:'image/png',bufferView:put(new Uint8Array(data))});tex.push({source:images.length-1,sampler:0});return tex.length-1}
  const material=m=>{
    if(byMat.has(m))return byMat.get(m);const {hex,mat}=scene.mats[m],metal=METAL.has(mat),c=lin(hex),{tile,roughOf}=require('./surface.cjs'),t=textures?tile(mat):null,o={name:m.replace('#','c'),doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[...c,mat==='Water'?.6:mat==='Glass'?.55:1],metallicFactor:metal?1:0,roughnessFactor:metal?.3:mat==='Water'?.05:t?.85:roughOf(mat)},...((mat==='Water'||mat==='Glass')&&{alphaMode:'BLEND'}),...(mat==='Neon'&&{emissiveFactor:c})}
    if(t){const {pages}=require('./textures.cjs'),p=pages(mat);o.pbrMetallicRoughness.baseColorTexture={index:p.color??=picture(mat+' color',p.png.color)};o.normalTexture={index:p.normal??=picture(mat+' relief',p.png.normal)};shared.push(p)}
    materials.push(o);byMat.set(m,materials.length-1);return materials.length-1},shared=[]
  const mesh=(name,x,m)=>{
    let {v,n,f,c}=x;const t=textures?require('./surface.cjs').tile(scene.mats[m].mat):null,V=[],N=[],C=[],U=[],F=[],seen=new Map()
    for(let i=0;i<f.length/3;i++){const k=c.slice(i*3,i*3+3),q=k.map(z=>Math.round(Math.min(1,z)*40)).join(),a=[0,1,2].map(j=>Math.abs(n[f[i*3]*3+j]+n[f[i*3+1]*3+j]+n[f[i*3+2]*3+j])),ax=a[0]>a[1]&&a[0]>a[2]?0:a[1]>a[2]?1:2
      for(let j=0;j<3;j++){const p=f[i*3+j],key=p+'|'+q+(t?'|'+ax:'');let s=seen.get(key);if(s===undefined){s=V.length/3;seen.set(key,s);V.push(v[p*3],v[p*3+1],v[p*3+2]);N.push(n[p*3],n[p*3+1],n[p*3+2]);C.push(...k.map(z=>Math.min(1,z)));if(t)U.push((ax===0?v[p*3+2]:v[p*3])/t.studs,(ax===1?v[p*3+2]:-v[p*3+1])/t.studs)}F.push(s)}}
    const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];V.forEach((z,i)=>{const a=i%3;if(z<lo[a])lo[a]=z;if(z>hi[a])hi[a]=z})
    return meshes.push({name,primitives:[{attributes:{POSITION:put(new Float32Array(V),'VEC3',5126,34962,lo.map(Math.fround),hi.map(Math.fround)),NORMAL:put(new Float32Array(N),'VEC3',5126,34962),COLOR_0:put(new Float32Array(C),'VEC3',5126,34962),...(t&&{TEXCOORD_0:put(new Float32Array(U),'VEC2',5126,34962)})},indices:put(new Uint32Array(F),'SCALAR',5125,34963),material:material(m)}]})-1
  }
  if(only==='models'){
    for(const x of L.items){nodes.push({name:x.name,mesh:mesh(x.name,x,x.m)});tris+=x.f.length/3}
    const s=.2,mark=(name,o)=>{const m=Object.keys(scene.mats)[0],T=triangles({parts:[{k:'box',size:[s,s*2,s*3],p:o,r:[1,0,0,0,1,0,0,0,1],m,g:0}],mats:scene.mats});nodes.push({name,mesh:mesh(name,weld(T,[1,1,1]),m)})};mark('rtkx_o',[0,0,0]);mark('rtkx_x',[8,0,0]);mark('rtkx_y',[0,8,0]);mark('rtkx_z',[0,0,8])
  }else{
    const own=new Map(),by=new Map(L.items.map(x=>[x.name,x])),title=g=>(scene.groups[g]||scene.name).replaceAll('/','_')
    for(const p of L.places){const x=by.get(p.item),k=p.item+p.m;if(!own.has(k))own.set(k,mesh(p.item,x,p.m));tris+=x.f.length/3;const q=quaternion(p.r);nodes.push({name:title(p.g)+' '+p.m,mesh:own.get(k),translation:p.p,rotation:q,scale:p.s})}
    const groups=new Map();for(const p of L.rest){const k=p.g+'|'+p.m;(groups.get(k)??groups.set(k,[]).get(k)).push(p)}
    for(const [k,parts] of groups){const m=k.slice(k.indexOf('|')+1),T=triangles({parts,mats:scene.mats}),w=weld(T,lin(scene.mats[m].hex));tris+=T.id.length;nodes.push({name:title(parts[0].g)+' '+m,mesh:mesh(title(parts[0].g)+' '+m,w,m)})}
    if(scene.land){const T=triangles({parts:[],land:scene.land,mats:scene.mats}),by=new Map();for(let t=0;t<T.id.length;t++){const k=T.kind[t];(by.get(k)??by.set(k,[]).get(k)).push(t)}
      for(const [k,l] of by){const m=scene.land.kinds[k],sub=(A,n)=>{const B=new A.constructor(l.length*n);l.forEach((t,i)=>B.set(A.subarray(t*n,t*n+n),i*n));return B};nodes.push({name:'land '+m,mesh:mesh('land '+m,weld({V:sub(T.V,9),N:sub(T.N,9),C:sub(T.C,3),id:sub(T.id,1)},lin(scene.mats[m].hex)),m)});tris+=l.length}}
  }
  for(const p of shared){delete p.color;delete p.normal}
  const data=Buffer.concat(bin)
  return {text:JSON.stringify({asset:{version:'2.0',generator:'RTKX Plus'},scene:0,scenes:[{name:scene.name,nodes:nodes.map((_,i)=>i)}],nodes,meshes,materials,...(images.length&&{images,textures:tex,samplers:[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}]}),accessors:acc,bufferViews:views,buffers:[{byteLength:data.length,uri:'data:application/octet-stream;base64,'+data.toString('base64')}]}),triangles:tris,meshes:meshes.length,nodes:nodes.length}
}
module.exports={luau,models,gltf,native,triangle,encode,terrain,SIZE,COPY,sky}
