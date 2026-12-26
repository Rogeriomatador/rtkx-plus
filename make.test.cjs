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
