// A sword from words only: "uma espada medieval com cristal azul"
look('studio')
mat('edge','#d7dde4 Metal'); mat('core','#7d8794 Metal'); mat('brass','#c79a45 Metal'); mat('wrap','#3d2620 Leather'); mat('gem','#49b8ff Neon')
group('Blade',()=>{
  const w=u=>u<.82?.30-.05*u:(.30-.05*.82)*(1-((u-.82)/.18)**1.6)
  const o=[];for(let i=0;i<=24;i++)o.push([w(i/24),1.35+i/24*5.2]);const l=o.slice(0,-1).map(([x,y])=>[-x,y]).reverse()
  inflate([...o,...l],{depth:.16,profile:'bevel',mat:'edge',detail:1.6})
  loft([{y:1.4,w:.13,d:.18},{y:4.6,w:.1,d:.17},{y:5.3,w:.02,d:.14}],{shape:'hex',mat:'core'})
})
group('Guard',()=>{
  mirror('x',()=>{tube([[.0,1.22,0],[.55,1.2,0],[1.05,1.34,0],[1.35,1.62,0]],{r:[.17,.13,.1,.03],mat:'brass',sides:12,flat:.8});ball(.12,[1.36,1.66,0],'brass')})
  inflate([[0,.95],[.3,1.1],[.42,1.3],[.2,1.5],[0,1.75],[-.2,1.5],[-.42,1.3],[-.3,1.1]],{depth:.42,profile:'round',mat:'brass'})
  for(const s of [-1,1])ball([.13,.17,.07],[0,1.3,s*.2],'gem')
})
group('Grip',()=>{
  lathe([[.13,0],[.155,.3],[.14,.95]],{mat:'wrap'})
  repeat(7,i=>tube([0,60,120,180,240,300,360].map(a=>[Math.sin(a*rad)*.158,.1+i*.12+a/360*.12,Math.cos(a*rad)*.158]),{r:.022,mat:'brass',sides:6,steps:2}))
})
group('Pommel',()=>{lathe([[.05,-.42],[.17,-.36],[.24,-.2],[.2,-.06],[.14,0]],{mat:'brass'});ball(.1,[0,-.2,.2],'gem')})
