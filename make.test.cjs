'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {run}=require('./make/program.cjs'),im=require('./make/image.cjs'),photo=require('./make/photo.cjs'),render=require('./make/render.cjs'),R=require('./make/roblox.cjs'),{advise}=require('./make/advise.cjs'),F=require('./make/fit.cjs'),make=require('./make.cjs'),{kit}=require('./make/pieces.cjs')
const folder=t=>{const d=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-make-')));t.after(()=>fs.rmSync(d,{recursive:true,force:true,maxRetries:5,retryDelay:100}));return d}
async function cli(dir,...args){const out=[];await make.command(args,{log:s=>out.push(s),home:path.join(dir,'home')});return out.join('\n')}
// A made-up picture: a flat shield shape with a bar, on a plain wall.
function picture(w=360,h=420){
  const p=im.blank(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*3,u=(x-w/2)/100,v=(h-30-y)/120,half=v<0||v>3?0:v<1.6?.95*Math.sqrt(Math.min(1,v/1.6)):.95,c=Math.abs(u)<half?(Math.abs(u)<.14?[214,170,70]:[150,40,45]):[205+x*.03,208,212];for(let a=0;a<3;a++)p.rgb[i+a]=c[a]}
  return im.png(p)
}
test('the same recipe gives the same scene, and each kind of piece builds with sane numbers',()=>{
  const code="scatter({n:9,area:[60,60]},(x,z)=>tree({at:[x,z],h:rand(9,14)}))"
  assert.deepEqual(run(code),run(code))
  for(const [name,k] of Object.entries(kit)){if(k.raw||['box','cyl','ball','wedge'].includes(name))continue
    for(const o of [{},{coarse:true},{phone:true}]){const s=run('land({size:[160,160]});'+name+'({at:[3,4],turn:30})',o);assert.ok(s.parts.length||name==='hill',name);for(const p of s.parts)assert.ok((p.size??p.s??p.v).every(Number.isFinite),name);if(o.coarse)assert.ok(!s.parts.some(p=>p.form),name+' has a version with plain parts')}}
})
test('mistakes in a recipe are answered with the line and the way out',()=>{
  assert.throws(()=>run('box([1,1,1],[0,0],"wall")\nhouze({at:[0,0]})'),/line 2.*Did you mean house\?/)
  assert.throws(()=>run('tree({kind:"pine"})'),/unknown option "kind".*style round\|pine/)
  assert.throws(()=>run('title("x")'),/nothing was built/)
  assert.throws(()=>run('for(;;)box([1,1,1],[0,0],"wall")'),/pieces|parts/)
})
test('trees keep away from houses, paths and water without being told',()=>{
  const s=run("house({at:[0,0],size:[20,16]});path({pts:[[0,10],[0,60]],w:8});water({size:[30,30],at:[60,0]});scatter({n:60,area:[180,140],gap:5},(x,z)=>box([.5,3,.5],[x,z],'trunk'))")
  const posts=s.parts.filter(p=>s.mats[p.m].hex==='#6b4a33'&&p.size[0]===.5&&p.size[1]===3);assert.ok(posts.length>40)
  for(const {p:[x,,z]} of posts){assert.ok(!(Math.abs(x)<11&&Math.abs(z)<9),'in the house');assert.ok(!(Math.abs(x)<5&&z>10&&z<61),'on the path');assert.ok(!(Math.abs(x-60)<16&&Math.abs(z)<16),'in the water')}
})
test('a house stands level on a hill, and a path follows it',()=>{
  const s=run("land({size:[160,160],h:(x,z)=>x*.12+noise(x/9,z/9)*3});house({at:[30,0]});path({pts:[[-70,40],[70,40]]})"),g=(x,z)=>{const {x0,z0,sx,sz,nx,H}=s.land;return H[Math.round((z-z0)/sz)*(nx+1)+Math.round((x-x0)/sx)]}
  const l=[[30,0],[36,4],[24,-4]].map(q=>g(...q));assert.ok(Math.max(...l)-Math.min(...l)<.05,String(l))
  const ways=s.parts.filter(p=>s.groups[p.g]==='path').map(p=>p.p[1]);assert.ok(Math.max(...ways)-Math.min(...ways)>10)
})
test('a recipe cannot reach files, programs or the network',async t=>{
  const dir=folder(t),f=path.join(dir,'a.js');fs.writeFileSync(path.join(dir,'secret.txt'),'hidden words')
  fs.writeFileSync(f,"box([1,1,1],[0,0],'wall');print(typeof process,typeof require,typeof fetch);for(const f of [box,print,Math.max,run=>run])try{print('OPEN',typeof f.constructor('return process')())}catch(e){print('closed')}".replace('Math.max,run=>run','noise'))
  const out=await cli(dir,'draw',f);assert.match(out,/> undefined undefined undefined/);assert.equal(out.match(/closed/g).length,3);assert.doesNotMatch(out,/OPEN/)
  fs.writeFileSync(f,"trace('../x.json')");await assert.rejects(cli(dir,'draw',f),/own folder/)
  fs.writeFileSync(f,"trace('secret.txt')");await assert.rejects(cli(dir,'draw',f),e=>!e.message.includes('hidden words'))
})
test('photo of an object: cut out, measured, drawn, fitted and built',async t=>{
  const dir=folder(t),f=path.join(dir,'escudo.js');fs.writeFileSync(path.join(dir,'escudo.png'),picture())
  const said=await cli(dir,'photo',path.join(dir,'escudo.png'),'--tall','4');assert.match(said,/object on a plain background, 4 tall/);assert.ok(fs.existsSync(path.join(dir,'escudo.trace.json')));assert.ok(fs.existsSync(path.join(dir,'escudo.paper.png')))
  const half=[[0,0],[.9,.75],[1.05,1.9],[1.05,4]],shape=JSON.stringify([...half,...half.slice(1).reverse().map(([x,y])=>[-x,y])])
  fs.writeFileSync(f,"look('studio')\nconst t=trace('escudo.trace.json',4)\nmat('red','#5a6a9a')\nmat('bar','#d6aa46')\nextrude("+shape+",{depth:.3,mat:'red'})\nbox([.36,3.8,.5],[0,.1,0],'bar')\n")
  const before=await cli(dir,'draw',f),a=Number(/outline (\d+)%/.exec(before)[1]),after=await cli(dir,'fit',f,'--seconds','12'),b=Number(/-> ([\d.]+)%/.exec(after)[1])
  assert.ok(a>60,before);assert.ok(b>a&&b>94,a+' then '+b);const code=fs.readFileSync(f,'utf8');assert.doesNotMatch(code,/#5a6a9a/);const [r,,bl]=/'red','#(..)(..)(..)/.exec(code).slice(1).map(x=>parseInt(x,16));assert.ok(r>bl+40,'the blue became red')
  const built=await cli(dir,'build',f,'--out',path.join(dir,'out'));assert.match(built,/Roblox parts in 1 script/);const luau=fs.readFileSync(path.join(dir,'out','escudo.luau'),'utf8');assert.match(luau,/ChangeHistoryService/);assert.doesNotMatch(luau,/HttpService|loadstring|require\(/)
  const g=JSON.parse(fs.readFileSync(path.join(dir,'out','escudo.models.gltf'),'utf8'));assert.equal(g.asset.version,'2.0');assert.ok(g.nodes.some(n=>n.name==='rtkx_x'))
})
test('a photo of a place gives ground points and heights from its rulers',()=>{
  const {lens}=require('./make/program.cjs'),L=lens({horizon:.4,fov:50,eye:6,aspect:1.5}),q=L.at(.5,.8);assert.ok(Math.abs(q[0])<.01&&q[1]<0)
  assert.ok(Math.abs(L.tall(.5,.4,q)-6)<.4,'the horizon passes at the height of the eye');assert.throws(()=>L.at(.5,.3),/above the horizon/)
  const s=L.spot([.4,.3,.6,.8]);assert.ok(s.w>0&&s.h>6)
})
test('PNG is read back exactly, and pictures that are not pictures are refused',()=>{
  const p=im.blank(17,9);p.rgb.forEach((_,i)=>p.rgb[i]=i*7%256);const d=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-png-')),f=path.join(d,'a.png');try{fs.writeFileSync(f,im.png(p));const q=im.read(f);assert.equal(q.w,17);assert.deepEqual([...q.rgb],[...p.rgb]);fs.writeFileSync(f,'nothing');assert.throws(()=>im.read(f))}finally{fs.rmSync(d,{recursive:true,force:true})}
})
test('the fit moves places and sizes only, and never counts, names or logic',()=>{
  const code="const q=[3.5,2]\nseed(7)\nmat('a','#112233 Wood')\nbox([1,2,3],[4,5],'a',{ry:30})\nrepeat(6,i=>ball(.5,[i*2,1.25,0],'a'))\ntree({at:[8,9],detail:.8})",v=F.numbers(code).map(q=>q.value)
  for(const x of [3.5,1,2,3,4,5,.5,1.25,8,9])assert.ok(v.includes(x),'moves '+x);for(const x of [7,6,.8])assert.ok(!v.includes(x),'leaves '+x)
  const goal=c=>{const s=run(c),b=s.parts[0];return Math.abs(b.size[0]-1.2)*20+Math.abs(b.p[0]-4.1)*20},r=F.fit("box([1,2,3],[4,5],'wall')",goal,{seconds:3,scale:10});assert.ok(r.best<r.first*.4,r.first+' '+r.best);run(r.code)
})
test('what would look wrong in the game is told before anyone looks',()=>{
  assert.doesNotMatch(advise(run("box([20,10,1],[0,0],'wall');box([6,6,1],[0,2,0],'wood');box([2,2,2],[0,20],'stone')")).join(),/share a plane/,'two faces on one plane are parted by themselves')
  assert.equal(advise(run("house({at:[0,0]})")).filter(x=>/plane/.test(x)).length,0)
  for(const n of ['house','tower','stall','fountain','cart','gate'])assert.equal(advise(run(n+'({at:[0,0]})')).filter(x=>/plane/.test(x)).length,0,n)
})
test('ground and round water land at the height of the recipe, as measured in Studio',()=>{
  const land=R.luau(run("land({size:[80,80],h:()=>1});box([4,4,4],[0,0],'stone')"),{version:'t',withTerrain:true}).files.join('\n');assert.match(land,/\(h - 2 - low\) \/ 4/);assert.match(land,/\(wet - low\) \/ 4/);assert.match(land,/if true then\n\tlocal plate/);assert.match(R.luau(run("land({size:[80,80],h:()=>1});box([4,4,4],[0,0],'stone')"),{version:'t',fixed:true}).files[0],/if false then\n\tlocal plate/)
  const pool=R.luau(run("cyl(14,1.5,[0,0,0],'water');box([4,3,4],[20,0,0],'stone')"),{version:'t',withTerrain:true}).files.join('\n');assert.doesNotMatch(pool,/FillCylinder/);assert.match(pool,/FillBlock\(CFrame\.new\(0 \+ ORIGIN\.X, -0\.5 \+ ORIGIN\.Y, row\)/)
})
test('the ground and the water are pieces of the model: exact under things, closed, and nothing of the Terrain of Roblox',()=>{
  const {ground}=require('./make/ground.cjs'),code="look({small:0});land({size:[160,120],h:(x,z)=>noise(x/30,z/30)*8});hill({at:[-40,-20],r:24,h:16});lake({at:[40,20],r:16});river({pts:[[-80,40],[0,30],[80,-30]],w:10});house({at:[0,-10]});path({pts:[[0,0],[10,20]]})",s=run(code),b=run(code,{coarse:true,spots:s.spots}),L=R.luau(s,{version:'t',solid:b}),all=L.files.join('\n')
  assert.doesNotMatch(all,/workspace\.Terrain|Material\.Water|WriteVoxel/);assert.ok(L.ground>300&&L.ground<6500,L.ground)
  const g=ground(s.land,{triangle:R.triangle,pools:s.pools,parts:b.parts,mats:s.mats}),top=(x,z)=>{let y=-Infinity;for(const p of g.parts){const N=[p.r[0],p.r[3],p.r[6]],U=[p.r[1],p.r[4],p.r[7]],W=[p.r[2],p.r[5],p.r[8]],o=N[1]>0?1:-1;if(Math.abs(N[1])<.05)continue
    const c=p.p.map((v,i)=>v+N[i]*o*p.size[0]/2),Y=c[1]-(N[0]*(x-c[0])+N[2]*(z-c[2]))/N[1],d=[x-c[0],Y-c[1],z-c[2]],u=d[0]*U[0]+d[1]*U[1]+d[2]*U[2],w=d[0]*W[0]+d[1]*W[1]+d[2]*W[2];if(Math.abs(w)<=p.size[2]/2+.01&&u>=-p.size[1]/2-.01&&u<=-p.size[1]/2+(w/p.size[2]+.5)*p.size[1]+.01)y=Math.max(y,Y)}return y}
  for(let i=0;i<14;i++)for(let j=0;j<14;j++)assert.ok(top(-78+i*12.03,-58+j*8.97)>-20,'a hole in the ground')
  const l=s.land,at=(x,z)=>{const u=(x-l.x0)/l.sx,w=(z-l.z0)/l.sz,i=Math.floor(u),j=Math.floor(w),a=u-i,c=w-j,q=(p,r)=>l.H[r*(l.nx+1)+p];return (q(i,j)*(1-a)+q(i+1,j)*a)*(1-c)+(q(i,j+1)*(1-a)+q(i+1,j+1)*a)*c}
  for(const p of b.parts.filter(p=>b.groups[p.g]==='path'&&p.size))assert.ok(Math.abs(top(p.p[0],p.p[2])-at(p.p[0],p.p[2]))<.45,'not the ground of the recipe under a path')
  const w=s.pools.find(w=>w.k==='line');for(const [x,z] of w.pts.filter(q=>Math.abs(q[0])<70))assert.ok(top(x,z)<w.y-.5,'ground over the river')
  assert.ok(R.luau(s,{version:'t',solid:b,phone:true}).ground<L.ground*.7)
  // The water moves and people swim in it: one script, once, with the depth of each water, and none with the Terrain of Roblox.
  assert.equal(all.split('living.Name = "Living water"').length,2);assert.doesNotMatch(all,/__SHEETS__/);assert.doesNotMatch(R.luau(s,{version:'t',solid:b,withTerrain:true}).files.join(''),/Living water/)
  assert.doesNotMatch(R.luau(run('land({size:[40,40]})'),{version:'t'}).files.join(''),/Living water/)
  assert.equal(g.sheets.length,s.pools.length);for(const q of g.sheets){assert.equal(q.deep.length,(q.nx+1)*(q.nz+1));assert.ok(q.deep.filter(Boolean).length<1700)}
  const q=g.sheets[s.pools.findIndex(w=>w.k==='disc')],deep=(x,z)=>q.deep[Math.round((z-q.z)/q.cell)*(q.nx+1)+Math.round((x-q.x)/q.cell)];assert.ok(deep(40,20)>25,'deep in the middle of the lake');assert.equal(q.deep[0],0,'no water in the corner of a round lake')
})
test('Roblox script: one model with the name of the recipe, parts only, terrain only when asked',()=>{
  const s=run("title('Torre')\nlook({small:0});land({size:[80,80],h:()=>1});tower({at:[0,0]})"),a=R.luau(s,{version:'t'}),b=R.luau(s,{version:'t',withTerrain:true});assert.equal(a.files.length,1);assert.equal(a.parts+a.hidden,s.parts.length)
  for(const f of a.files)assert.ok(f.length<200000);assert.match(a.files[0],/Torre/);assert.notEqual(a.files[0],b.files[0])
})
test('a drawing has sky, ground and the thing, and the hero view stands close to what was built',()=>{
  const s=run("land({size:[400,400]});for(let i=0;i<6;i++)house({at:[i*24-60,0]})"),P=render.prepare(s,{shadow:256}),cam=render.view(P,'hero',1.5),d=render.draw(P,cam,150,100,{ss:1,ids:true});assert.ok(Math.hypot(...cam.pos)<260,'close');const seen=new Set(d.id);assert.ok(seen.size>50)
})
test('the live page follows the recipe, keeps to its own files and shows no path',async t=>{
  const dir=folder(t),home=path.join(dir,'home'),live=require('./make/live.cjs'),f=path.join(dir,'casa.js');fs.writeFileSync(f,"house({at:[0,0]})")
  await cli(dir,'draw',f);const a=live.state(home);assert.equal(a.name,'casa');assert.equal(a.state,'done');assert.ok(!JSON.stringify(a).includes(dir));const n=JSON.parse(live.scene(home,a.id)).parts.length;assert.ok(n>50)
  assert.equal(String(live.scene(home,'../../x')),'null')
  fs.writeFileSync(f,"house({at:[0,0]});house({at:[30,0]})");fs.utimesSync(f,new Date(),new Date(Date.now()+4000));live.state(home)
  let m=n;for(let k=0;k<60&&m===n;k++){await new Promise(r=>setTimeout(r,100));m=JSON.parse(live.scene(home,a.id)).parts.length}assert.ok(m>n,'grew by itself')
})
test('plan and kit answer with a few words',async t=>{
  const dir=folder(t),{tokenCount}=require('./token-counter.cjs'),p=await cli(dir,'plan','uma espada lendaria');assert.match(p,/sword/);assert.ok(tokenCount(p)<=760,String(tokenCount(p)));assert.doesNotMatch(p,/crenel/,'a sword needs no walls');const v=await cli(dir,'plan','vila medieval na beira do rio');assert.match(v,/river\(\{pts/);assert.match(v,/house\(\{size/);assert.ok(tokenCount(v)<=1300,String(tokenCount(v)));assert.match(await cli(dir,'kit','house'),/roof gable/)
  await assert.rejects(cli(dir,'kit','nothing'),/Pieces:/);await assert.rejects(cli(dir,'explode','x'),/Unknown command/)
})
test('sending to Studio: only with one place open, only the built scripts, errors are told',async()=>{
  const {send}=require('./make/studio.cjs'),log=[],fake=(studios,bad)=>({listTools:async()=>({tools:[{name:'execute_luau',inputSchema:{properties:{code:{},studio_id:{},datamodel_type:{}},required:['code','studio_id']}}]}),callTool:async({name,arguments:a})=>{log.push([name,a]);return name==='list_roblox_studios'?{content:[{type:'text',text:JSON.stringify({studios})}]}:{isError:bad,content:[{type:'text',text:bad?'boom':'Torre: 3 parts'}]}}})
  assert.equal(await send(['a','b'],{client:fake([{id:'s1'}])}),'Torre: 3 parts');assert.deepEqual(log.slice(1).map(x=>[x[0],x[1].code,x[1].studio_id,x[1].datamodel_type]),[['execute_luau','a','s1','Edit'],['execute_luau','b','s1','Edit']])
  await assert.rejects(send(['a'],{client:fake([])}),/No Roblox Studio/);await assert.rejects(send(['a'],{client:fake([{id:1},{id:2}])}),/2 Studios/);await assert.rejects(send(['a'],{client:fake([{id:1}],true)}),/boom/)
})
test('ground words cut the land: a bowl with a rim, a lake inside, a river that keeps trees out',()=>{
  const s=run("land({size:[240,240],h:()=>0});crater({at:[0,0],r:40});lake({at:[0,0],r:16,y:-9});river({pts:[[-120,80],[0,90],[120,80]],w:14});scatter({n:80,area:[230,230],gap:5},(x,z)=>box([1,3,1],[x,z],'trunk'))"),l=s.land,h=(x,z)=>l.H[Math.round((z-l.z0)/l.sz)*(l.nx+1)+Math.round((x-l.x0)/l.sx)]
  assert.ok(h(0,0)<-12);let rim=-9;for(let r=36;r<46;r++)rim=Math.max(rim,h(r,0));assert.ok(rim>1.5,'rim '+rim);assert.ok(Math.abs(h(110,-100))<.2);assert.ok(h(0,90)<-2,'river bed');assert.equal(s.pools.length,2);assert.equal(s.pools[0].y,-9)
  const {over}=require('./make/geom.cjs');for(const p of s.parts)if(p.k==='box')assert.ok(!s.pools.some(w=>over(w,p.p[0],p.p[2])&&h(p.p[0],p.p[2])<w.y-.6),'a post in the water')
  assert.throws(()=>run('crater({at:[0,0]})'),/Call land/)
})
test('smooth models and plain parts stand on the same spots, and copies share one shape',()=>{
  const code="look({small:0});land({size:[200,200],h:(x,z)=>noise(x/20,z/20)*4});scatter({n:40,area:[180,180],gap:6},(x,z)=>pick([tree,rock,bush])({at:[x,z]}));for(let i=0;i<4;i++)house({at:[i*30-45,0]})",a=run(code),b=run(code,{coarse:true,spots:a.spots}),{library,cost}=require('./make/library.cjs')
  const where=s=>s.groups.filter(g=>g!=='Small things').join();assert.equal(where(a),where(b));const near=(s,g)=>{return s.parts.filter(p=>p.g===g&&p.m==='wall').map(p=>p.p.join()).join('|')},h=a.groups.indexOf('house');assert.ok(near(a,h)===near(b,h)&&near(a,h).length>50)
  const L=library(a),c=cost(a,L);assert.ok(L.items.length<60&&L.places.length>L.items.length*2);assert.ok(c.pieces<b.parts.length*.75,c.pieces+' of '+b.parts.length);for(const x of L.items){assert.ok(x.f.length/3<=20000);assert.ok(Math.max(...x.f)<x.v.length/3);assert.equal(x.c.length,x.f.length)}
  assert.ok(cost(run(code,{phone:true})).triangles<c.triangles*.85)
})
test('the script for Studio: parts, imported models that arrive turned, and models made there give the same map',{skip:!fs.existsSync(require('./scripts/roblox-try.cjs').LUAU)},()=>{
  const {attempt}=require('./scripts/roblox-try.cjs'),code="title('Vila');look({small:0});land({size:[120,120],h:(x,z)=>z<-40?-6:0});lake({at:[0,30],r:14});tree({at:[20,0]});tree({at:[-20,0],style:'pine'});house({at:[0,-10]});lamp({at:[10,4]});lamp({at:[-10,4]});inflate([[-1,0],[1,0],[0,4]],{mat:'gold',at:[30,2,0]})",s=run(code),b=run(code,{coarse:true,spots:s.spots}),box=x=>require('./make/geom.cjs').bounds(x.scene.parts.filter(p=>!/Glass/.test(p.m)))
  const parts=attempt(s,b),a=attempt(s,b,{mode:'import'}),m=attempt(s,b,{mode:'mesh'}),own={withTerrain:true},real=attempt(s,b,own),no=attempt(s,b,{...own,channels:false}),old=attempt(s,b,{old:true})
  assert.match(parts.say.join(),/Vila: \d+ parts/);assert.match(a.say.join(),/with smooth models/);assert.equal(a.scene.parts.length,m.scene.parts.length);assert.ok(a.scene.parts.length-a.L.ground<(parts.scene.parts.length-parts.L.ground)*.7)
  // Same place and size for each piece, however the import turned it.
  const list=x=>x.scene.parts.map(p=>{const q=require('./make/geom.cjs').bounds([p]);return [...q.lo,...q.hi].map(v=>Math.round(v*20)/20).join()}).sort();assert.deepEqual(list(a),list(m));const A=box(a),B=box(parts);for(let i=0;i<3;i++)assert.ok(Math.abs(A.lo[i]-B.lo[i])<4&&Math.abs(A.hi[i]-B.hi[i])<4)
  const water=x=>Number(/TERRAIN\t\d+\t\d+\t(\d+)/.exec(x.say.join('\n'))[1]);assert.equal(water(parts),0);assert.ok(water(real)>20);assert.equal(old.scene.parts.length,parts.scene.parts.length,'terrain that is there stays as it is');assert.ok(parts.scene.parts.length>real.scene.parts.length+300,'the ground is made of pieces');assert.match(no.say.join(),/Vila/)
})
test('with the smooth models in the place nothing is built twice and nothing is missing',{skip:!fs.existsSync(require('./scripts/roblox-try.cjs').LUAU)},()=>{
  const {attempt}=require('./scripts/roblox-try.cjs'),land="land({size:[90,90],mat:'ground',h:()=>0});"
  for(const code of ["band({gem:'crystal',side:2})","gem({set:'gold'})",land+"cracks({at:[0,0],r:20})","house({chimney:1})","house({roof:'hip',style:'timber',floors:2})","tower({top:'cone'})","meteor({gems:'crystal'});lamp({at:[20,0]});fountain({at:[-30,0]})"]){
    const s=run(code),b=run(code,{coarse:true}),smooth=attempt(s,b,{mode:'mesh'}),plain=attempt(s,b);assert.equal(smooth.scene.parts.length,smooth.L.cost.pieces+smooth.L.ground,code);assert.equal(plain.scene.parts.length,plain.L.parts+plain.L.ground,code)}
})
test('light in the ground goes around the rocks, so no piece of it comes out loose on the other side',()=>{
  const s=run("land({size:[120,120],h:()=>0});for(let i=0;i<9;i++)rock({at:[Math.sin(i*.7)*16,Math.cos(i*.7)*16],r:3.5});cracks({at:[0,0],r:34,w:.5,mat:'fire'})"),k=s.parts.find(p=>s.groups[p.g]==='cracks'),rocks=s.parts.filter(p=>s.groups[p.g]==='rock');assert.ok(k.v.length>600&&rocks.length>=9)
  for(let i=0;i<k.v.length;i+=9)for(const q of rocks)assert.ok(Math.hypot(k.v[i+3]+k.p[0]-q.p[0],k.v[i+5]+k.p[2]-q.p[2])>q.s[0]*.75,'under a rock')
})
test('a broken recipe gets one plain line back, never a trace, a hang or a way out',async t=>{
  const dir=folder(t),f=path.join(dir,'x.js'),say=async code=>{fs.writeFileSync(f,code);try{return 'OK '+await cli(dir,'build',f,'--out',dir)}catch(e){return e.message}}
  for(const [code,want] of [['',/nothing was built/],['uma espada bonita',/line 1: Unexpected/],['throw null',/^Recipe: null/],["throw {toString(){return 'x'.repeat(9e5)}}",/^Recipe: x{100}/],['box([1e9,1,1],[0,0,0])',/over 20000 studs/],['box([1,1,1],[1e12,0,0])',/studs away/],['box([0,0,0],[0,0,0])',/too small to see/],['tube([[0,0,0],[0,0,0]],{r:1})',/too small|points/],["land({size:[20000,9]})",/1 to 2048 studs/],["photo('no.png');box([1,1,1],[0,0,0])",/no\.png": file not found/],["tree('x')",/options go inside/],["require('fs')",/require is not defined/],["box.constructor.constructor('return process')()",/disallowed/]]){const o=await say(code);assert.match(o,want,code);assert.ok(o.length<460&&!/\n\s+at |node:/.test(o),o)}
  assert.match(await say('box([-3,1,1],[0,0,0]);house(null)'),/^OK/);const p=await say("for(let i=0;i<9e4;i++)print('x'.repeat(90));box([1,1,1],[0,0,0])");assert.match(p,/and \d+ more lines/);assert.ok(p.length<2600)
})
test('a picture that cannot be used says why in words for a person',async t=>{
  const dir=folder(t),say=async(name,b)=>{const f=path.join(dir,name);fs.writeFileSync(f,b);try{return 'OK '+await cli(dir,'photo',f,'--tall','4')}catch(e){return e.message}},good=picture(),big=Buffer.from(good);big.writeUInt32BE(100000,16);big.writeUInt32BE(100000,20)
  for(const [n,b,want] of [['a.png','',/file is empty/],['b.png',good.subarray(0,good.length>>1),/damaged or incomplete/],['c.jpg',Buffer.concat([Buffer.from([255,216,255]),Buffer.alloc(900,7)]),/damaged or incomplete/],['d.png',big,/100000 x 100000\. Send a smaller copy/],['e.jpg','RIFF....WEBPVP8 ',/a WebP picture/],['f.png',im.png(im.blank(9,9)),/only 9 x 9/],['g.png',im.png(im.blank(300,200,[255,255,255])),/one flat color/]]){const o=await say(n,b);assert.match(o,want,n)}
})
test('things put together with small mistakes come out in one piece, or a line says which part is loose',()=>{
  const {islands,thing,kinds}=require('./scripts/random-things.cjs');for(const k of kinds)for(let i=0;i<4;i++){const code=thing(k,i),s=run(code);assert.ok(!islands(s).air||s.check?.length,k+' '+i+' '+code)}
})
test('glTF: shared meshes, faces that exist, and textures that repeat without a seam',()=>{
  const s=run("tree({at:[0,0]});tree({at:[20,0]});tree({at:[40,0]});house({at:[0,20]})"),g=JSON.parse(R.gltf(s).text),data=Buffer.from(g.buffers[0].uri.split(',')[1],'base64');assert.equal(data.length,g.buffers[0].byteLength);assert.ok(g.nodes.length>g.meshes.length);assert.ok(g.images.length>=4)
  for(const m of g.meshes){const p=m.primitives[0],i=g.accessors[p.indices],v=g.accessors[p.attributes.POSITION],b=g.bufferViews[i.bufferView];let top=0;for(let k=0;k<i.count;k++)top=Math.max(top,data.readUInt32LE(b.byteOffset+k*4));assert.ok(top<v.count)}
  const S=require('./make/surface.cjs');for(const n of Object.keys(S.SURFACE)){const t=S.tile(n),q=t.levels[0],N=q.n;let edge=0,inner=0;for(let y=0;y<N;y++){edge+=Math.abs(q.L[y*N]-q.L[y*N+N-1])+Math.abs(q.L[y]-q.L[(N-1)*N+y]);inner+=Math.abs(q.L[y*N+100]-q.L[y*N+101])+Math.abs(q.L[100*N+y]-q.L[101*N+y])}assert.ok(q.L.every(Number.isFinite)&&edge/N<.75+inner/N*3,n+' '+edge/N+' '+inner/N)}
})
test('soft lines are rounded, corners and the point of a blade stay',()=>{
  const {extrude,inflate}=require('./make/shapes.cjs'),box=extrude([[0,0],[4,0],[4,4],[0,4],[0,3],[0,1]],{depth:1});assert.ok(box.v.every((x,i)=>i%3===2||x>=-1e-6&&x<=4+1e-6))
  const R=[[.2,0],[.24,2],[.2,4],[.1,5.4],[0,6]],o=[...R,...R.slice(0,-1).map(([x,y])=>[-x,y]).reverse()],b=inflate(o,{depth:.1,profile:'bevel'});let top=-9,at=0;for(let i=0;i<b.v.length;i+=3)if(b.v[i+1]>top){top=b.v[i+1];at=b.v[i]}assert.ok(top>5.99&&Math.abs(at)<.01)
})
test('the color of a piece is never lost to a shadow of the photo',()=>{
  const C=require('./make/compare.cjs'),s=run("photo('x.png',{horizon:.4,fov:50,eye:6});mat('jade','#3f8078 Wood');box([30,20,2],[0,0,-30],'jade')",{aspect:1.5}),p=im.blank(300,200,[22,22,22]),r=C.scene(s,p,{width:240}),c=r.colors.find(x=>x.m==='jade'),[red,green]=[1,3].map(i=>parseInt(c.fix.slice(i,i+2),16));assert.ok(green>red*1.15&&green>50,c.fix)
})
test('an option that a piece does not have is told, even when the word is one of its values',()=>{
  assert.throws(()=>run("tree({at:[0,0],leaf:'pine'})"),/unknown option "leaf"/);assert.throws(()=>run("house({timber:1})"),/unknown option "timber"/);run("wall({pts:[[0,0],[20,0]],h:5});wall({r:12});floor({r:9});floor({size:[9,9]})")
  assert.deepEqual(run("land({size:[60,60],h:()=>4});print(height(0,0),height(500,0),clamp(9),clamp(-3,-2,2))").lines,['4 0 1 -2'])
})
test('a photo of a place without ground is told',()=>{
  const {advise}=require('./make/advise.cjs'),code="photo('x.png',{horizon:.4,fov:50,eye:6});for(let i=0;i<5;i++)house({at:[i*30-60,-60]})",told=c=>advise(run(c,{aspect:1.5})).join('\n');assert.match(told(code),/no land/);assert.doesNotMatch(told("land({size:[200,200]});"+code),/no land/)
})
test('the sun of Roblox stands where the recipe has it, by the orbit measured in Studio',()=>{
  // x, y and z that Studio 2026 gave for an hour and a latitude.
  for(const [clock,lat,d] of [[16,69,[-.607,.3504,.7133]],[9,0,[.6485,.6485,-.3987]],[9,50,[.6328,.6328,.4462]]]){const s=R.sky([Math.atan2(d[0],d[2])*180/Math.PI,Math.asin(d[1])*180/Math.PI]);assert.ok(Math.abs(s.clock-clock)<.02&&Math.abs(s.latitude-lat)<.1,JSON.stringify(s))}
  const m=R.sky([90,41.38],true);assert.ok(m.clock>18||m.clock<6,'the moon lights at night')
  const code="look({time:'golden',sun:[-50,27],sky:['#231e10','#2b2412'],shade:'#4d4636'});box([4,4,4],[0,0],'wall')",dark=R.luau(run(code),{withLight:true}).files.at(-1),day=R.luau(run("look('day');box([4,4,4],[0,0],'wall')"),{withLight:true}).files.at(-1)
  assert.match(dark,/Density = 0\.02/);assert.match(dark,/EnvironmentDiffuseScale, lighting\.EnvironmentSpecularScale = 0, 0/);assert.doesNotMatch(day,/Density = 0\.02/);assert.match(day,/EnvironmentDiffuseScale, lighting\.EnvironmentSpecularScale = 0\.9, 1/)
})
test('a ray of light can be narrow at the top, and a tall crown is a pile of crowns',()=>{
  const s=run("beam({at:[0,0],r:2,h:30,top:.3})"),ray=s.parts.find(p=>p.ray);assert.equal(ray.top,.3)
  const T=render.triangles(s);let up=0,low=0;for(let i=0;i<T.V.length;i+=3){const r=Math.hypot(T.V[i],T.V[i+2]);if(T.V[i+1]>29)up=Math.max(up,r);else if(T.V[i+1]<.01)low=Math.max(low,r)}assert.ok(Math.abs(up/low-.3)<.02,up+' '+low)
  const crowns=o=>run('crown('+o+')').parts;assert.equal(crowns('{at:[0,0],r:6,h:8}').length,1);const pile=crowns('{at:[0,0],r:4,h:30}');assert.ok(pile.length>3);for(const p of pile)assert.ok(p.s[1]<p.s[0]*2.4,'leaves are not stretched');assert.equal(crowns('{at:[0,0],r:4,h:30,style:"flat"}').length,1)
})
test('a picture of the game is compared with the photo in words: light, place and areas',async t=>{
  const d=folder(t),W=300,H=200,view=(w,dx,k)=>{const p=im.blank(w,H,[30*k,30*k,34*k].map(Math.round));for(let y=60;y<150;y++)for(let x=0;x<70;x++){const X=Math.round((w-W)/2)+110+dx+x;p.rgb.set([190*k,140*k,70*k].map(v=>Math.min(255,Math.round(v))),(y*w+X)*3)}return im.png(p)}
  fs.writeFileSync(path.join(d,'place.png'),view(W,0,1));fs.writeFileSync(path.join(d,'same.png'),view(500,0,1));fs.writeFileSync(path.join(d,'moved.png'),view(500,12,.6));fs.writeFileSync(path.join(d,'a.js'),"photo('place.png',{horizon:.6,fov:40,eye:6});land({size:[200,200]});box([20,20,4],[0,-60],'stone')")
  const same=await cli(d,'compare',path.join(d,'a.js'),'--shot',path.join(d,'same.png')),moved=await cli(d,'compare',path.join(d,'a.js'),'--shot',path.join(d,'moved.png'))
  assert.match(same,/against the photo: colors by area (9[5-9]|100)% near/);assert.doesNotMatch(same,/light:|place:/);assert.match(moved,/only \d+% as bright/);assert.match(moved,/to the left/);assert.ok(fs.existsSync(path.join(d,'a.studio.png')))
  fs.writeFileSync(path.join(d,'b.js'),"box([4,4,4],[0,0],'wall')");await assert.rejects(cli(d,'compare',path.join(d,'b.js'),'--shot',path.join(d,'same.png')),/needs a photo of a place/)
})
test('Studio takes the picture from the camera of the photo and gives the camera back',async()=>{
  const {shoot}=require('./make/studio.cjs'),log=[],fake=(found,image=true)=>({listTools:async()=>({tools:[{name:'execute_luau',inputSchema:{properties:{code:{},datamodel_type:{}}}},{name:'screen_capture',inputSchema:{properties:{}}}]}),callTool:async({name,arguments:a})=>{log.push([name,a]);return name==='screen_capture'?{content:image?[{type:'image',mimeType:'image/jpeg',data:Buffer.from('x').toString('base64')}]:[{type:'text',text:'busy'}]}:{content:[{type:'text',text:!found?'none':/return "at/.test(a.code)?'at 0 3 -500 was 70 1 2 3 1 0 0 0 1 0 0 0 1':'ok'}]}}}),cam={name:'casa',pos:[0,6,0],dir:[0,0,-1],fov:35}
  const p=await shoot(cam,{client:fake(true)});assert.equal(p.type,'jpg');assert.deepEqual(log[1][1].camera_position,[0,9,-500]);assert.match(log[2][1].code,/FieldOfView = 70 c\.CFrame = CFrame\.new\(1, 2, 3/)
  await assert.rejects(shoot(cam,{client:fake(false)}),/not in the open place/);log.length=0;await assert.rejects(shoot(cam,{client:fake(true,false),play:true}),/no picture: busy/);assert.match(log.at(-1)[1].code,/FieldOfView = 70/);assert.equal(log[0][1].datamodel_type,'Client')
})

test('refine compares edges, highlights and regional contrast even at equal mean light',()=>{
  const {measure,regions}=require('./make/refine.cjs')
  const boxes=regions('// focus windows 0 0 .5 1')
  const a=[90,0,0,10,0,0,50,0,0,50,0,0],b=[50,0,0,50,0,0,50,0,0,50,0,0]
  assert.equal(measure(a,a,4,1,boxes).error,0)
  const r=measure(a,b,4,1,boxes)
  assert.ok(r.areas[1].error>r.areas[0].error)
  for(const k of ['edges','light','glow','texture'])assert.ok(r.areas[1][k]>0)
  assert.throws(()=>regions('// focus windows .6 0 .2 1'),/focus/)
})
test('refine keeps a perfect recipe and writes a separate local preview',async t=>{
  const d=folder(t),f=path.join(d,'test.js')
  const code="// zoom inset 10 10 220 320\nconst w=knob('w',4,2,6)\nphoto('ref.png',{aspect:1})\nbox([w,8,1],[0,0,-12],'wood')"
  const sc=require('./make/program.cjs').build(code,{aspect:1})
  const p=render.draw(render.prepare(sc),render.lensCam(sc.photo),560,560)
  fs.writeFileSync(path.join(d,'ref.png'),im.png({w:560,h:560,rgb:p.rgb}))
  fs.writeFileSync(f,code)
  await cli(d,'refine',f,'--seconds','1')
  assert.equal(fs.readFileSync(f,'utf8'),code)
  assert.equal(fs.readFileSync(path.join(d,'test.refined.js'),'utf8'),code)
  const report=JSON.parse(fs.readFileSync(path.join(d,'test.errors.json')))
  assert.equal(report.final.error,0)
  assert.equal(report.final.details[0].name,'inset')
  assert.equal(report.final.details[0].error,0)
  assert.ok(report.tries>0)
  await assert.rejects(cli(d,'refine',f),/output exists/)
})

test('perspective grid round trips through the same camera for roll, pitch and aspect',()=>{
  const {grid}=require('./make/perspective.cjs'),{lens}=require('./make/program.cjs')
  for(const roll of [-52,0,27,90])for(const horizon of [.21,.5,.8])for(const aspect of [9/16,1,16/9]){
    const p=lens({fov:57,eye:5,horizon,roll,aspect}),g=grid(p,900*aspect,900)
    for(const [u,v] of [[.18,.16],[.34,.88],[.67,.42],[.5,.5]]){
      const expected=[u*900*aspect,v*900],r=p.ray(u,v),point=r.map((x,i)=>x*30+(i===1?5:0))
      const screen=g.project(point),back=g.at(...expected,-point[2])
      expected.forEach((x,i)=>assert.ok(Math.abs(x-screen[i])<1e-8))
      point.forEach((x,i)=>assert.ok(Math.abs(x-back[i])<1e-8))
    }
  }
  const g=grid(lens({horizon:.5,aspect:1}),800,800)
  assert.deepEqual(g.vanishing([0,0,-1]),[400,400])
  assert.equal(g.vanishing([1,0,0]),null)
  assert.throws(()=>g.ground(400,400),/misses/)
  assert.throws(()=>g.at(400,400,-1),/misses/)
  const hit=g.plane(512,540,[0,0,-22],[1,0,1])
  assert.ok(Math.abs(hit[0]+hit[2]+22)<1e-9)
})
test('perspective contours keep curves, holes and material groups in a batched export',()=>{
  const {flatten}=require('./make/perspective.cjs'),{library,cost}=require('./make/library.cjs')
  const path=[[0,0],[50,-20,100,0],[130,10,150,80,180,0]]
  assert.ok(flatten(path,.2).length>flatten(path,2).length)
  assert.throws(()=>flatten([[0,1],[2,3,4]]),/quadratic/)
  const scene=run("photo({aspect:1});const g=grid(800,800);group('Pier',()=>{g.panel([[200,200],[400,200],[400,400],[200,400]],30,{mat:'stone',holes:[[[230,240],[290,240],[290,310],[230,310]]]});g.stroke([[205,350],[300,200,380,350]],29,{r:.1,mat:'stone'});g.stroke([[205,400],[380,400]],29,{mat:'gold'})})")
  const unbatched=cost(scene)
  scene.look.batch=true
  const L=library(scene),combined=cost(scene,L)
  assert.ok(combined.draws<unbatched.draws)
  assert.equal(combined.triangles,unbatched.triangles)
  assert.equal(L.items.length,2)
  assert.ok(L.items.every(m=>m.v.every(Number.isFinite)&&m.n.every(Number.isFinite)&&m.f.every(i=>i>=0&&i<m.v.length/3)))
})
test('perspective landmarks limit drift and reject moved targets',()=>{
  const {position}=require('./make/refine.cjs')
  const sc=(x,t=300)=>run("photo({aspect:1});const g=grid(800,800);g.pin('top',["+t+",100],g.at("+x+",100,20),2);box([2,2,2],[0,0,-12],'wood')")
  const a=sc(300)
  assert.ok(position(sc(301),a)<1)
  assert.equal(position(sc(304),a),Infinity)
  assert.equal(position(sc(301,301),a),Infinity)
  assert.equal(position({},a),Infinity)
})
test('perspective guide CLI and reconstruction sheet work without an external renderer',async t=>{
  const d=folder(t),ref=path.join(d,'ref.png'),recipe=path.join(d,'room.js')
  fs.writeFileSync(ref,picture(300,300))
  await cli(d,'grid',ref,'--vanish','150,140','--vanish','-110,140')
  assert.equal(im.read(path.join(d,'ref.guides.png')).w,300)
  await assert.rejects(cli(d,'grid',ref,'--vanish','34,x'),/vanish/)
  fs.writeFileSync(recipe,"// focus edge .2 .1 .8 .7\nphoto('ref.png',{horizon:.5});const g=grid(300,300);group('Wall',()=>g.panel([[30,60],[280,60],[280,200],[30,200]],18));g.pin('left',[30,60],g.at(30,60,18))")
  await cli(d,'grid',recipe)
  const data=JSON.parse(fs.readFileSync(path.join(d,'room.grid.json')))
  assert.equal(data.registration[0].name,'edge')
  assert.equal(im.read(path.join(d,'room.details.png')).w,920)
  assert.equal(data.groups[0].name,'Wall')
  assert.equal(data.cells.length,144)
  assert.equal(im.read(path.join(d,'room.tiles.png')).w,900)
  assert.ok(data.cells.every(c=>c.match&&c.contours&&c.rect.length===4))
  assert.ok(data.cells.every(c=>Number.isFinite(c.detail)&&Number.isFinite(c.bias)))
  assert.ok(data.pins[0].delta<1e-8)
})
test('perspective foliage has a cheaper phone mesh distinct from mineral sprays',()=>{
  const {form}=require('./make/nature.cjs')
  const small=form('leafSprig',0,54)[1],large=form('leafSprig',0,104)[1]
  assert.ok(small.f.length<large.f.length)
  assert.equal(small.c.length*3,small.f.length)
  assert.notDeepEqual(small.lo,form('spray',0,54)[1].lo)
  const code="photo({aspect:1});grid(640,640);crown({at:[0,-70],r:1,h:1.2})"
  assert.ok(require('./make/library.cjs').cost(run(code,{phone:true})).triangles<require('./make/library.cjs').cost(run(code)).triangles)
})

test('perspective grove can be exported in both mesh and solid modes without terrain',()=>{
  const P=require('./make/program.cjs')
  const code="photo({aspect:1});grid(640,640);look({batch:true,lockLayout:true});crown({at:[0,4,-50],r:1,h:1.5});box([50,1,60],[0,-1,-30],'ground')"
  const scene=P.build(code),solid=P.build(code,{coarse:true,spots:scene.spots})
  for(const p of solid.parts)assert.ok([...p.p,...p.size].every(Number.isFinite))
  const result=R.luau(scene,{solid,withTerrain:false})
  assert.ok(result.parts>1)
  assert.equal(scene.land,undefined)
  assert.ok(JSON.parse(R.gltf(scene,{only:'models'}).text).meshes.length>0)
})

test('detail registration finds the correcting translation and abstains in a blank patch',()=>{
  const D=require('./make/detail.cjs'),a=im.blank(128,128),b=im.blank(128,128),r=[15,15,112,112]
  for(let i=0;i<140;i++){
    const x=24+(i*27)%78,y=24+(i*11)%67
    a.rgb.fill(240,3*(y*128+x),3*(y*128+x+1))
    b.rgb.fill(220,3*((y-3)*128+x+6),3*((y-3)*128+x+7))
  }
  const t=D.register(D.gradient(a),D.gradient(b),128,128,r)
  assert.ok(t.reliable&&t.score<=1)
  assert.deepEqual([t.dx,t.dy],[-6,3])
  assert.equal(D.register(D.gradient(im.blank(128,128)),D.gradient(b),128,128,r).reliable,false)
  const q=D.details(a,b,[{name:'trim',rect:[.1,.1,.9,.9]}])
  assert.ok(q.paper.rgb.length>0&&q.rows[0].reliable)
})
test('detail objective protects local contrast even when the average color improves',()=>{
  const {structure,improves}=require('./make/refine.cjs')
  const a=Array.from({length:768},(_,i)=>i%6?0:50)
  assert.equal(structure(a,a,16,16),0)
  assert.ok(structure(a,a.map(x=>50-x),16,16)>1)
  const f={error:4,objective:6,structure:2,areas:[{error:5}]}
  assert.equal(improves({...f,error:3,objective:5,structure:4},f,f),false)
  assert.equal(improves({...f,error:3,objective:5},f,f),true)
})
test('detail fronds share forms, have a lighter phone variant and a solid fallback',()=>{
  const code="photo({aspect:1});grid(300,300);repeat(9,i=>frond({at:[i,8,-22],r:1,h:2}))"
  const a=run(code),b=run(code,{phone:true}),c=run(code,{coarse:true})
  assert.ok(Object.keys(a.forms).length<=3)
  assert.ok(a.forms[a.parts[0].form].f.length>b.forms[b.parts[0].form].f.length)
  assert.ok(c.parts.every(p=>p.k==='ball'&&p.size.every(Number.isFinite)))
  assert.throws(()=>run('frond({h:0})'),/positive/)
})
test('detail lamp order has no influence on a lit wall',()=>{
  const rgb=lights=>{
    const s=run("photo({aspect:1});box([14,14,1],[0,0,-12],'wall');"+lights.join(''))
    return render.draw(render.prepare(s,{shadow:256}),render.lensCam(s.photo),96,96).rgb
  }
  const a="ball(.1,[1,6,-9],'#ff8011 Neon',{a:1,light:[10,5]});"
  const b="ball(.1,[-1,6,-9],'#0044ff Neon',{a:1,light:[10,4]});"
  assert.deepEqual(rgb([a,b]),rgb([b,a]))
  assert.notDeepEqual(rgb([a]),rgb([a,b]))
})

test('detail contrast above the original tolerance rejects a lower aggregate error',()=>{
  const m=require('./make/refine.cjs')
  const f={objective:5,error:4,structure:1,areas:[{error:4},{error:2}]}
  assert.equal(m.improves({...f,objective:4,error:3,areas:[{error:3},{error:2.2}]},f,f),false)
  const a=Array.from({length:12},(_,i)=>i===0?80:0),b=Array(12).fill(0)
  for(let i=0;i<4;i++)b[3*i]=20
  const r=m.measure(a,b,2,2,[{name:'frame',rect:[0,0,1,1]}])
  assert.ok(r.areas[0].range>30)
})
test('detail inclined beam and opaque floor give finite camera colors and exportable geometry',()=>{
  const s=run("photo({aspect:1});box([50,1,50],[0,-1,-15],'ground');group('Sun',{at:[0,-2,-20],tilt:[0,36]},()=>beam({r:1.6,h:32,top:.6}))")
  const pic=render.draw(render.prepare(s,{shadow:256}),render.lensCam(s.photo),128,128)
  assert.ok(pic.rgb.some(x=>x>64))
  assert.equal(pic.rgb.length,128*128*3)
  assert.equal(s.land,undefined)
  assert.ok(s.parts.some(p=>p.ray&&Math.abs(p.r[1])>.4))
})

test('detail mouldings hold a constant reveal on corners and export rectangular solids',()=>{
  const {moulding}=require('./make/shapes.cjs')
  const p=[[0,0,0],[6,0,0],[6,0,0],[6,2,0]]
  const a=moulding(p,{width:2,depth:.6})
  assert.equal(a.solids.length,2)
  assert.deepEqual(a.v.slice(12,15),[7,-1,-.3])
  assert.throws(()=>moulding(p,{depth:0}),/Positive/)
  assert.throws(()=>moulding(p,{profile:'other'}),/profile/)
  assert.throws(()=>moulding([[1,1,0],[1,1,0]]),/few distinct/)
  assert.throws(()=>moulding([[1,1,0],[2,2,1]]),/planar/)
  assert.throws(()=>moulding([[1,1,0],[2,2,0],[1,1,0]]),/back/)
  const c=moulding([...p,[0,0,0]],{profile:'step',closed:true})
  assert.equal(c.f.length,3*8*2*3)
  assert.ok(c.v.every(Number.isFinite))
  const code="photo({aspect:1});const g=grid(240,240);g.moulding([[60,200],[60,40,125,12],[187,40,187,200]],24,{width:.22,depth:.38,profile:'step',ry:26})"
  const full=run(code),phone=run(code,{phone:true})
  assert.ok(phone.parts[0].f.length<full.parts[0].f.length)
  const plain=R.native(run(code,{coarse:true}))
  assert.ok(plain.length>2)
  for(const p of plain){
    assert.equal(p.k,'box')
    assert.ok(Math.abs(p.size[0]-.22)<1e-7&&Math.abs(p.size[2]-.38)<1e-7)
    assert.ok([...p.p,...p.r,...p.size].every(Number.isFinite))
  }
})
test('detail subfrustum matches the full image away from the optical axis',()=>{
  const {windowCamera}=require('./make/zoom.cjs')
  const scene=run("photo({aspect:1.5,roll:13,horizon:.59});const g=grid(192,128);g.panel([[8,20],[72,19],[45,78]],21)")
  const cam=render.lensCam(scene.photo),P=render.prepare(scene),opts={ss:1,ids:true,ao:false}
  const all=render.draw(P,cam,192,128,opts).id
  const tile=render.draw(P,windowCamera(cam,192,128,[3,14,83,90]),80,76,opts).id
  assert.ok(new Set(tile).size>1)
  let errors=0
  for(let i=0;i<tile.length;i++)if(tile[i]!==all[(14+Math.floor(i/80))*192+3+i%80])errors++
  assert.ok(errors<3,'shifted pixels '+errors)
})
test('detail zoom validates rectangles and compares three scales from the CLI',async t=>{
  const {windows}=require('./make/zoom.cjs')
  assert.throws(()=>windows('// zoom ../x 0 0 10 10',null,20,20),/Unique/)
  assert.throws(()=>windows('// zoom x 0 0 10 10\n// zoom X 5 5 15 15',null,20,20),/Unique/)
  for(const r of [[1,1,21,20],[1,2,2,11],[1,1.1,20,20]])assert.throws(()=>windows('',r,20,20),/box/)
  const dir=folder(t),file=path.join(dir,'piece.js')
  fs.writeFileSync(path.join(dir,'test.png'),picture(180,160))
  fs.writeFileSync(file,"// zoom rib 3 5 51 69\nphoto('test.png');box([2,8,1],[-3,1,-18],'wall')")
  await cli(dir,'zoom',file)
  const [q]=JSON.parse(fs.readFileSync(path.join(dir,'piece.zoom.json')))
  assert.equal(q.name,'rib')
  assert.deepEqual(q.levels.map(l=>l.width),[48,24,12])
  assert.equal(im.read(path.join(dir,'piece.zoom.rib.png')).w,516)
  await cli(dir,'zoom',file,'--box','10,10,43,50')
  assert.ok(fs.existsSync(path.join(dir,'piece.zoom.crop.png')))
})
test('detail refine limits local regressions inside named zoom boxes',()=>{
  const {improves}=require('./make/refine.cjs')
  const f={error:3,objective:4,structure:2,areas:[{error:3}],details:[{error:2}]}
  assert.equal(improves({...f,objective:3,details:[{error:2.2}]},f,f),false)
  assert.equal(improves({...f,objective:3,details:[{error:2.04}]},f,f),true)
})

test('detail tile matcher recovers fractional translation and scale under exposure drift',()=>{
  const im=require('./make/image.cjs'),T=require('./make/tiles.cjs')
  function sample(dx,dy,k,gain=1){
   const p=im.blank(180,160)
   for(let y=0;y<160;y++)for(let x=0;x<180;x++){
    const i=3*(y*180+x),a=(x-90)*k+dx,b=(y-80)*k+dy
    const light=25+140*Math.exp(-((a+19)**2+(b-21)**2)/58)+
     (Math.abs(a-20)<6&&Math.abs(b+7)<25?166:0)+(Math.abs(a+b+8)<4&&a<6&&a>-29?135:0)
    p.rgb.fill(Math.min(255,Math.round(light*gain)),i,i+3)
   }
   return p
  }
  const rect=[42,32,139,129],ref=sample(0,0,1)
  for(const [dx,dy,k] of [[0,0,1],[9,-5,1.1],[-13,8,.9],[18,10,1],[2.5,-4.5,1.04]]){
    const m=T.matcher(ref,sample(dx,dy,k,.78))(rect)
    assert.ok(m.reliable)
    assert.equal(m.dx,dx);assert.equal(m.dy,dy)
    assert.ok(Math.abs(m.scale-k)<.011)
  }
  const flat=im.blank(180,160)
  assert.ok(!T.matcher(flat,flat)(rect).reliable)
  const repeat=im.blank(180,160)
  for(let i=0;i<180*160;i++)repeat.rgb.fill(((i%180>>3)+(Math.floor(i/180)>>3))%2*200,i*3,i*3+3)
  assert.ok(!T.matcher(repeat,repeat)(rect).reliable)
})
test('detail contour distances span tiles and distinguish missing and extra edges',()=>{
  const {contours}=require('./make/tiles.cjs')
  const wall=x=>Float32Array.from({length:72*60*3},(_,i)=>i%3===0&&(i/3)%72>=x?80:0)
  const a=wall(35),b=wall(38),empty=wall(80)
  assert.equal(contours(a,a,72,60,2,2).mean,0)
  const d=contours(a,b,72,60,2,2)
  assert.equal(d.mean,2.5)
  assert.equal(d.cells[0].extra,null)
  assert.equal(d.cells[1].missing,null)
  const miss=contours(a,empty,72,60,2,2)
  assert.equal(miss.mean,miss.limit)
  assert.equal(miss.mean,contours(empty,a,72,60,2,2).mean)
})
test('detail automatic tiles protect a small region without focus directives',()=>{
  const {tiles}=require('./make/tiles.cjs'),{improves}=require('./make/refine.cjs')
  const a=new Float32Array(120*80*3),b=a.slice()
  b.fill(60,0,30)
  const before={error:4,objective:5,structure:1,areas:[],grid:tiles(a,a,120,80,8)}
  assert.ok(!improves({...before,error:3,objective:4,grid:tiles(a,b,120,80,8)},before,before))
})

test('detail bake isolates overlapping walls, backs and uncovered sky',()=>{
  const B=require('./make/bake.cjs')
  const p=im.blank(160,140,[43,70,135])
  const scene=run("photo({aspect:160/140,horizon:.5});look({bakeSky:true});const g=grid(160,140);group('Back',()=>g.panel([[15,10],[145,10],[145,130],[15,130]],24));group('Front',()=>g.panel([[44,30],[120,30],[120,110],[44,110]],17))")
  for(let y=30;y<110;y++)for(let x=44;x<120;x++)p.rgb.set([217,44,21],3*(160*y+x))
  const model=B.bake(scene,p),img=B.preview(model,scene.look.sky)
  const back=model.parts.find(a=>a.map&&a.name.startsWith('Back'))
  assert.ok(back.map.rgb.every((v,i)=>i%3!==0||v===43))
  assert.deepEqual([...img.rgb.slice(3*(70*160+61),3*(70*160+62))],[217,44,21])
  assert.equal(model.report.textures,2)
  assert.ok(model.parts.some(a=>a.name==='Atmosphere'))
  assert.ok(model.parts.some(a=>a.name.includes('/ base')))
  for(const part of model.parts)assert.ok(part.uv.every(Number.isFinite))
})
test('detail bake CLI emits a GLB with a camera, texture and valid buffer ranges',async t=>{
  const d=folder(t),f=path.join(d,'arch.js')
  fs.writeFileSync(path.join(d,'ref.png'),picture(240,200))
  fs.writeFileSync(f,"photo('ref.png',{roll:8});box([6,9,6],[0,0,-15],'wall',{ry:23})")
  await cli(d,'bake',f,'--viewer')
  const b=fs.readFileSync(path.join(d,'arch.baked.glb'))
  const html=fs.readFileSync(path.join(d,'arch.atelier.html'),'utf8')
  assert.ok(html.includes(b.toString('base64')))
  assert.ok(!html.includes('SETTINGS_JSON'))
  await assert.rejects(cli(d,'draw',f,'--viewer'),/requires bake/)
  assert.equal(b.readUInt32LE(0),0x46546c67)
  assert.equal(b.readUInt32LE(8),b.length)
  const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)))
  assert.equal(j.cameras[0].perspective.aspectRatio,1.2)
  assert.equal(j.images.length,1)
  for(const v of j.bufferViews)assert.ok(v.byteOffset+v.byteLength<=j.buffers[0].byteLength)
  assert.equal(im.read(path.join(d,'arch.baked.png')).h,200)
  fs.writeFileSync(f,"box([1,1,1],[0,0,-10],'wall')")
  await assert.rejects(cli(d,'bake',f),/requires photo/)
})

test('detail hidden walls use observed texture when enabled, preserving visible pixels',()=>{
  const B=require('./make/bake.cjs'),p=im.blank(120,120,[51,83,134])
  const s=run("photo({aspect:1,horizon:.5});look({extendTextures:true});box([9,8,4],[0,2,-20],'wall')")
  const model=B.bake(s,p),back=model.parts.find(a=>a.name.includes('/ base'))
  assert.ok(back.map.mirror)
  assert.ok(back.map.rgb.every((x,i)=>x===[51,83,134][i%3]))
  const b=B.encode(model),j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)))
  assert.equal(j.samplers[1].wrapS,33648)
  assert.deepEqual([...B.preview(model,s.look.sky).rgb.slice(21780,21783)],[51,83,134])
})

test('detail patch completion only uses observed donors and preserves measured pixels',()=>{
  const {complete}=require('./make/patches.cjs')
  function trial(){
    const p=im.blank(96,96),m=new Uint8Array(96*96),q=[]
    for(let i=0;i<m.length;i++){
      const x=i%96,y=Math.floor(i/96)
      if(x>=38&&x<58&&y>=38&&y<58){m[i]=2;q.push(i);continue}
      m[i]=1;p.rgb.set([x%8*30,y%8*30,93],i*3)
    }
    const original=p.rgb.slice()
    assert.equal(complete(p,m,q,0),400)
    assert.ok(q.every(i=>p.rgb[i*3]===i%8*30&&p.rgb[i*3+1]===Math.floor(i/96)%8*30))
    for(let i=0;i<m.length;i++){
      assert.equal(p.rgb[i*3+2],93)
      if(m[i]===1)for(let c=0;c<3;c++)assert.equal(p.rgb[i*3+c],original[i*3+c])
    }
    return p.rgb
  }
  assert.deepEqual(trial(),trial())
})

test('detail sky matte removes connected spill but keeps isolated highlights',()=>{
  const B=require('./make/bake.cjs'),p=im.blank(120,120,[51,83,134])
  for(let i=0;i<120*120;i++)if(i<120*60||i===120*65+60)p.rgb.fill(240,i*3,i*3+3)
  function render(keep){
    const s=run("photo({aspect:1,horizon:.5});look({skyMatte:180,skyKeep:"+JSON.stringify(keep)+"});group('stone',()=>box([9,8,4],[0,2,-20],'wall'))")
    return B.preview(B.bake(s,p),s.look.sky).rgb
  }
  const a=render([]),b=render(['stone'])
  assert.equal(a[(55*120+60)*3],51)
  assert.equal(a[(65*120+60)*3],240)
  assert.equal(b[(55*120+60)*3],240)
})

test('detail clipped sky preserves the reference and exports nearest samplers',()=>{
  const B=require('./make/bake.cjs'),p=im.blank(120,120)
  for(let i=0;i<120*120;i++){
    const x=i%120,y=Math.floor(i/120)
    p.rgb.set([x,y<60+x%4?220:60,y],3*i)
  }
  const s=run("photo({aspect:1,horizon:.5});look({skyMatte:180,cutSky:true,skyTexture:true,bakeSky:true,pixelSampling:true,extendTextures:true});box([9,8,4],[0,2,-20],'wall')")
  const model=B.bake(s,p),a=B.preview(model,s.look.sky)
  assert.deepEqual(a.rgb,p.rgb)
  const b=B.encode(model),j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)))
  assert.ok(j.textures.some(t=>j.samplers[t.sampler].magFilter===9728))
  const z=B.buffers(model.parts,model.cam,120,120,model.report.triangles)
  assert.equal(model.parts[z.id[z.I[55*120+60]]].name,'Atmosphere')
  assert.notEqual(model.parts[z.id[z.I[70*120+60]]].name,'Atmosphere')
})

test('detail vertical fill preserves visible pixels and carries column colours behind occluders',()=>{
 const B=require('./make/bake.cjs'),p=im.blank(160,120)
 for(let i=0;i<19200;i++)p.rgb.set([i%160,90,160],i*3)
 const s=run("photo({aspect:1.333333,horizon:.5});look({verticalFill:['cloth'],pixelSampling:true});group('cloth',()=>box([36,32,1],[0,-12,-20],'wall'));group('front',()=>box([5,3,1],[0,3,-14],'wall'))")
 const model=B.bake(s,p),a=model.parts.find(p=>p.name==='cloth / photo').map
 assert.ok(a.w>120&&a.h>90)
 assert.equal(a.rgb[((60-a.t)*a.w+80-a.l)*3],80)
 assert.deepEqual(B.preview(model,s.look.sky).rgb,p.rgb)
})

test('atelier embeds data without interpreting recipe titles as HTML or replacement patterns',()=>{
  const {viewer}=require('./make/atelier.cjs')
  const model={report:{w:200,h:160},cam:{pos:[0,0,0],dir:[0,0,-1]},parts:[{map:{},pos:[0,0,-19]}]}
  const title='</script><img src=x> $&'
  const html=viewer(model,Buffer.from('abc'),title).toString()
  assert.ok(!html.includes('<img src=x>'))
  const settings=JSON.parse(html.split('const settings=')[1].split('\n')[0])
  assert.equal(settings.title,title)
  assert.equal(settings.focus,19)
})

test('a beam is as bright in the drawing as in Roblox, straight or tilted',()=>{
  const R=require('./make/render.cjs')
  const light=(tilt,with_=true)=>{
    const s=run("photo({aspect:1,horizon:.5,eye:12,fov:40});look({sky:['#203040','#203040']});box([200,1,200],[0,-1,-60],'ground');group('Ray',{at:[0,0,-60],tilt:[0,"+tilt+"]},()=>{"+(with_?"beam({r:2,h:60,mat:'light'})":"box([.1,.1,.1],[0,0,0],'light')")+"})"),d=R.draw(R.prepare(s),R.lensCam(s.photo),160,160,{ss:1}).rgb
    let best=0;for(let y=70;y<85;y++)for(let x=0;x<160;x++){const i=(y*160+x)*3;best=Math.max(best,d[i]+d[i+1]+d[i+2])}return best
  }
  const dark=light(0,false);for(const tilt of [0,25])assert.ok(light(tilt)>dark+230,tilt+': '+light(tilt)+' over '+dark)
})
test('the tools for photos explain themselves in a few tokens and tell what a picture costs',async t=>{
  const count=require('./token-counter.cjs').tokenCount
  const {command}=require('./make.cjs');for(const topic of ['grid','detail','bake']){const said=[];await command(['kit',topic],{log:x=>said.push(x)});assert.ok(count(said.join('\n'))<330,topic);assert.match(said.join(''),/rtkx make/)}
  // Every call and option that the text shows is one that a recipe or the program accepts.
  const s=run("photo({eye:5,horizon:.6,fov:42,aspect:1.5});const g=grid(300,200);look({lockLayout:true,batch:true});const w=knob('width',4,3,6);g.panel([[20,150],[20,60],[60,20,100,60],[100,150]],40,{mat:'wall',depth:1,holes:[[[40,140],[40,90],[60,90],[60,140]]]});g.stroke([[20,60],[60,20,100,60]],39,{mat:'trim',r:.2});g.moulding([[120,150],[120,60],[160,60]],39,{width:.4,depth:.3,profile:'bevel',mat:'trim'});g.pin('corner',[100,60],g.at(100,60,40),2);box([w,1,1],g.ground(200,170,0),'stone')")
  assert.ok(s.parts.length>=4);assert.ok(s.pins[0].delta<.01)
  const guide=fs.readFileSync(path.join(__dirname,'skills','rtkx-make','SKILL.md'),'utf8');assert.doesNotMatch(guide,/GUIDE\.md/,'the guide is 20 thousand tokens');assert.match(guide,/live --open`, in the background/)
})

test('grid and bake records bind inputs and outputs without absolute paths',async t=>{
  const d=folder(t),f=path.join(d,'record.js'),ref=path.join(d,'ref.png')
  fs.writeFileSync(ref,picture(240,200))
  const code="photo('ref.png',{roll:8});box([6,9,6],[0,0,-15],'wall',{ry:23})"
  fs.writeFileSync(f,code)
  const hash=b=>require('crypto').createHash('sha256').update(b).digest('hex')
  for(const action of ['grid','bake']){
    await cli(d,action,f,...(action==='bake'?['--viewer']:[]))
    const record=JSON.parse(fs.readFileSync(path.join(d,'record.'+action+'.record.json')))
    assert.equal(record.schema,'rtkx-make-record-v1')
    assert.equal(record.action,action)
    assert.equal(record.recipeSha256,hash(code))
    assert.equal(record.reference.rgbSha256,hash(im.read(ref).rgb))
    assert.equal(record.reference.width,240)
    assert.ok(!JSON.stringify(record).includes(JSON.stringify(d).slice(1,-1)))
    assert.ok(record.scope.includes('no geometric fidelity'))
    assert.ok(record.artifacts.length>=2)
    for(const a of record.artifacts){const b=fs.readFileSync(path.join(d,a.name));assert.equal(a.bytes,b.length);assert.equal(a.sha256,hash(b))}
    if(action==='grid'){assert.ok(record.metrics.cells>0);assert.ok(Number.isFinite(record.metrics.meanCellError))}
    else {assert.ok(record.metrics.triangles>0);assert.equal(record.metrics.projection.comparable,true)}
  }
})
