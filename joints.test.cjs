'use strict'
// Pieces that belong together touch, and nothing floats, hides or flickers, whatever the recipe forgot.
const test=require('node:test'),assert=require('node:assert/strict')
const {run,build,weight}=require('./make/program.cjs'),{join,gap,Body}=require('./make/joints.cjs')
const loose=(s,o={fix:false})=>{for(const p of s.parts)delete p.kit;return join(s,s.parts,o).loose}
test('a ring made of blocks closes, with ring() and with a loop of its own',()=>{
  for(const code of ['ring(16,4,()=>box([1.35,.5,.6],[0,2,0],"gold"))','for(let i=0;i<16;i++){const a=i*22.5;box([1.3,.5,.6],[Math.sin(rad*a)*4,2,Math.cos(rad*a)*4],"gold",{ry:a})}']){const s=run(code);assert.equal(s.parts.length,16);assert.equal(loose(s).length,0,code);const w=s.parts[0].size[0];assert.ok(w>1.3&&w<2,'only as wide as the gap asks: '+w)}
  const open=run('ring(8,20,()=>box([1,5,1],[0,0,0],"stone"))');assert.ok(open.parts.every(p=>p.size[0]===1),'columns set apart stay apart')
})
test('the band of a ring is one closed piece, and gem and claws touch it',()=>{
  for(const o of ['gem:"crystal"','style:"twist"','style:"vine",gem:"crystal",side:3,cut:"oval"','style:"groove",gem:"crystal"'])for(const coarse of [false,true]){const s=run('band({r:3,'+o+'})',{coarse});assert.equal(loose(s).length,0,o)}
})
test('ready pieces have no loose part, smooth or in plain Roblox parts',()=>{
  const list=['house({style:"timber",floors:2,chimney:1,shutter:"accent"})','house({roof:"pagoda",style:"panel"})','tower({top:"cone"})','bridge({})','fountain({})','stall({})','cart({})','boat({sail:"cloth"})','lamp({style:"lantern"})','bench({})','tree({style:"palm"})','fence({pts:[[-14,0],[14,0]],style:"rope"})','meteor({gems:"crystal"})','gem({cut:"drop",set:"gold",claws:3})']
  for(const c of list)for(const coarse of [false,true]){const l=loose(run(c,{coarse}));assert.equal(l.length,0,(coarse?'parts ':'')+c+': '+l.join())}
})
test('a small gap is shut, a large one is told by name, and what was meant to float is not',()=>{
  const s=run('box([4,1,4],[0,0,0],"wood");box([1,3,1],[0,1.05,0],"stone");ball(.6,[0,4.75,0],"gold")');assert.equal(loose(s).length,0);assert.ok(!s.check?.length)
  const far=run('group("Poste",()=>{cyl(.4,8,[0,0,0],"metal");box([1,1,1],[5,6,0],"wood")})');assert.match(far.check.join(),/Poste/);assert.ok(far.check.length<=6)
  assert.ok(!run('land({size:[200,200]});cloud({at:[0,60,0]})').check?.length)
})
test('things set inside a house go out of it, and stay on the ground',()=>{
  const s=run('land({size:[160,160]});house({at:[0,0]});tree({at:[4,3]})'),of=n=>s.parts.filter(p=>s.groups[p.g].split('/')[0]===n),mid=l=>[0,2].map(i=>l.reduce((a,p)=>a+p.p[i],0)/l.length),d=mid(of('tree'));assert.ok(Math.hypot(...d)>7,'tree at '+d)
})
test('two faces on one plane are parted, copies stay equal, and a part nobody can see is left out',()=>{
  const s=run('box([20,10,1],[0,0],"wall");box([6,6,1],[0,2,0],"wood")'),z=s.parts.map(p=>p.p[2]+p.size[2]/2);assert.ok(Math.abs(z[0]-z[1])>.005&&Math.abs(z[0]-z[1])<.1)
  assert.equal(run('box([6,6,6],[0,0,0],"stone");box([1,1,1],[0,2,0],"wood")').parts.length,1);assert.equal(run('box([6,6,6],[0,0,0],"glass");box([1,1,1],[0,2,0],"wood")').parts.length,2,'glass shows what it holds')
  const twins=run('fountain({at:[0,0]});fountain({at:[40,0]})'),a=twins.parts.filter(p=>p.k==='box'&&p.p[0]<20),b=twins.parts.filter(p=>p.k==='box'&&p.p[0]>20);assert.equal(a.length,b.length)
})
test('distance between turned solids',()=>{
  const at=c=>run(c).parts.map(p=>new Body(p)),[a,b]=at('box([2,2,2],[0,0,0],"wood");box([2,2,2],[5,0,0],"wood",{ry:45})');assert.ok(Math.abs(gap(a,b)[0]-(5-1-Math.SQRT2))<.01,String(gap(a,b)[0]))
})
test('a map too heavy loses leaves before it loses anything else, and a phone gets less',()=>{
  const code='land({size:[300,300]});scatter({n:160,area:[280,280],gap:9},(x,z)=>tree({at:[x,z],style:pick(["round","pine"])}))',free=run(code),s=build(code),p=build(code,{phone:true});assert.ok(weight(free).all>4.5e5);assert.ok(weight(s).all<4.6e5,String(weight(s).all));assert.ok(weight(p).all<2.2e5,String(weight(p).all))
  const where=x=>x.parts.filter(q=>q.m==='trunk').map(q=>q.p.map(v=>v.toFixed(2)).join()).sort().join('|');assert.equal(where(free),where(s),'every tree stands where it stood')
})
test('one recipe, three styles; blocks only when asked',()=>{
  const code=x=>'look({style:"'+x+'"});land({size:[90,90]});tree({at:[0,0]});rock({at:[12,0],r:4})',t=x=>weight(build(code(x))).all,real=t('real'),low=t('lowpoly');assert.ok(low<real*.75,low+' '+real);const b=build(code('blocks'));assert.ok(b.parts.every(p=>!p.form));assert.throws(()=>run('look({style:"cartoon"})'),/real, lowpoly, blocks/)
})
