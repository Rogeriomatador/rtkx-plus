// zoom pinaculos 454 100 788 391
// zoom arcos 276 334 586 610
// zoom baluarte 12 470 332 784
// zoom musgo 70 842 434 1134
// zoom torre 756 588 941 887
// zoom penhasco 432 754 870 1195
// focus keep .23 .12 .8 .52
// focus cliffs .33 .53 .92 .94
title('Highland - North curtain')
photo('highland.jpg',{eye:28,horizon:.67,fov:48})
const g=grid(964,1280)
const fog=knob('fog',.00115,.0001,.012)
const roof=knob('roof',1,.92,1.08)
look({bakeSky:true,skyFloor:182,skyMatte:168,cutSky:true,pixelSampling:true,skyTexture:true,skyKeep:["West ridge"],extendTextures:true,patchFill:true,continueCharts:true,minFacing:0,lockLayout:true,batch:true,time:'day',light:'#e2e5f3',shade:'#b3bcd1',power:.75,sun:[117,44],sky:['#f2f5ff','#abb6cf'],clouds:.85,fog:[fog,'#9ca4b9']})
mat('grey','#606069 Limestone')
mat('mortar','#797a81 Brick')
mat('band','#777782 Limestone')
mat('vault','#22242a Slate')
mat('roofing','#444452 Slate')
mat('crag','#414140 Rock')
mat('shadow','#2a2a2c Basalt')
mat('fogstone','#818899 Rock')
mat('moor','#4b552c Grass')
mat('heather','#23361a LeafyGrass')
mat('straw','#85774b Grass')
mat('lichen','#414b20 LeafyGrass')
function face(p,d,mat='grey',depth=6){g.panel(p,d,{mat,depth,tolerance:.5})}
function quad(x,y,w,h,d,m='grey',deep=4){face([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],d,m,deep)}
function lip(p,d,w=.21,mat='band'){g.moulding(p,d,{width:w,depth:w*1.34,mat,profile:'step'})}
function size(x,y,d,w){return g.at(x+w,y,d)[0]-g.at(x,y,d)[0]}
function mark(name,x,y,d,pos=g.at(x,y,d)){g.pin(name,[x,y],pos,2)}
function lancet(x,y,w,h,d){
 const r=w/2,t=y+w*.9
 const pts=[[x-r,y+h],[x-r,t],[x-r,y+r*.52,x,y],[x+r,y+r*.52,x+r,t],[x+r,y+h]]
 face(pts,d,'vault',.65)
 lip(pts,d-.16,w*.011)
 lip([[x-r-2,t],[x-r-2,y+r*.33,x,y-4],[x+r+2,y+r*.33,x+r+2,t]],d-.16,.11)
 lip([[x-r-3,y+h],[x+r+3,y+h]],d-.28,.28)
 if(w>=15){
  for(const sign of [-1,1]){
    const u=x+sign*r
    quad(u-2,t-3,4,3,d-.37,'band',.44)
    lip([[u+sign*2,t],[u+sign*2,y+h]],d-.23,.12)
  }
  quad(x-r-3,y+h+1,w+6,3,d-.38,'band',.59)
  for(let i=0;i<7;i++){
    const u=i/7,v=(i+.85)/7
    const arc=(a,s)=>[x+Math.cos(Math.PI*a)*s,t-Math.sin(Math.PI*a)*s*1.65]
    face([arc(u,r+1),arc(v,r+1),arc(v,r+3),arc(u,r+3)],d-.26,'mortar',.38)
  }
  lip([[x,y+6],[x,y+h]],d-.16,.12)
  for(const s of [-1,1])lip([[x+s*r,t+1],[x+s*r*.7,t-r,x,t+1]],d-.21,.11)
 }
}
function turret(x,top,w,foot,d,tip,n=0,bottomX=x){
 const r=w/2,unit=size(x,top,d,1),center=y=>x+(bottomX-x)*(y-top)/(foot-top)
 const ring=(y,f)=>({at:g.at(center(y),y,d),w:size(x,y,d,w)*f})
 const body=[[foot,1.07],[foot-9,1.07],[foot-14,1],[top+24,1],[top+19,1.09],[top+15,1.09],[top+12,1.015],[top,1.015]]
 loft(body.map(a=>ring(...a)),{sides:24,mat:'grey'})
 for(const y of [top+9,top+20,top+(foot-top)*.53,foot-17]){
   loft([[y+4,1.01],[y+2,1.075],[y-1,1.075],[y-3,1.01]].map(a=>ring(...a)),{sides:24,mat:'band'})
 }
 if(w>40){
   const count=Math.max(12,Math.floor(w*.36))
   for(let j=0;j<count;j++){
     const a=j*2*Math.PI/count,p=g.at(center(top+25),top+25,d)
     const rad=size(x,top+25,d,r)
     box([unit*4,unit*7,unit*5],[p[0]+rad*Math.sin(a),p[1],p[2]+rad*Math.cos(a)],'band',{ry:a*180/Math.PI})
   }
 }
 if(tip){
   const apex=top-(top-tip)*roof
   loft([[top+3,1.16],[top,1.17],[top-6,1.09],[apex+7,.09],[apex,.02]].map(a=>ring(...a)),{sides:20,mat:'roofing'})
   for(let i=1;i<=6;i++){
     const t=i/7,y=apex+(top-apex)*t
     loft([ring(y+1,t*1.17+.05),ring(y,t*1.17+.05),ring(y-2,t*1.10)],{sides:16,mat:'roofing'})
   }
   ball(unit*2.2,g.at(center(apex),apex,d),'roofing')
   mark('roof'+x,center(tip),tip,d,g.at(center(apex),apex,d))
 }else if(n){
   for(let j=0;j<n;j++){
     const t=2*Math.PI*j/n,a=g.at(x,top+1,d),rad=r*unit*.91
     box([rad*3.7/n,unit*13,unit*7],[a[0]+Math.sin(t)*rad,a[1]-unit,a[2]+Math.cos(t)*rad],'grey',{ry:t*180/Math.PI})
   }
   mark('tower'+x,x,top,d)
 }
 for(let j=0;j<(w>95?0:3);j++){
   const y=top+36+j*63
   if(y>foot-23)break
   const z=d-size(x,y,d,r)*1.02
   lancet(center(y),y,Math.min(8,w*.14),21,z)
 }
}
function rampart(x,y,X,Y,d,h,n){
 const stride=(X-x)/n,at=u=>[x+u*(X-x),y+u*(Y-y)]
 face([[x,y],[X,Y],[X,Y+h],[x,y+h]],d,'grey',6)
 for(let j=0;j<n;j++){
   const a=at(j/n),b=at((j+.62)/n)
   face([a,[a[0],a[1]-13],[b[0],b[1]-13],b],d,'grey',1.6)
   lip([[a[0]-1,a[1]-13],[b[0]+1,b[1]-13]],d-.11,.19)
   if(j%2===0)quad(a[0]+stride*.21,a[1]+3,3,12,d-.11,'vault',.22)
 }
 for(const offset of [18,23])lip([[x,y+offset],[X,Y+offset]],d-.24,.26)
}
group('West ridge',()=>{
 face([[-340,-75],[15,-52],[111,49],[208,109],[320,148],[461,200],[478,316],[552,468],[504,1300],[-340,1300]],184,'fogstone',19)
})
group('Great hall',()=>{
 face([[240,302],[441,254],[591,311],[591,621],[243,532]],110,'grey',18)
 face([[417,226],[451,222],[457,326],[412,328]],109,'grey',5)
 turret(249,293,36,397,107,229)
 quad(293,254,25,72,97,'grey',6)
 quad(291,251,28,7,96.8,'band')
 quad(298,243,13,10,97)
 rampart(334,315,459,269,103,162,9)
 face([[228,412],[313,301],[394,397],[443,381],[443,563],[230,563]],96,'grey',15)
 lip([[226,413],[313,298],[397,401]],95.5,.52)
 lancet(313,353,14,39,95.8)
 lancet(313,468,55,86,95.8)
 for(let x=250;x<390;x+=22)quad(x,442-(x-250)*.14,3,13,95.8,'vault',.4)
 lip([[232,461],[409,436]],95.5,.28)
})
group('Inner keep',()=>{
 face([[494,267],[662,221],[744,280],[755,630],[494,647]],104,'mortar',12)
 rampart(505,260,657,226,102,340,8)
 rampart(658,235,747,292,102,329,7)
 turret(506,152,66,416,99,0,10,504)
 turret(662,218,57,440,100,123,0,664)
 turret(738,279,48,436,102,184,0,741)
 face([[575,410],[672,399],[758,447],[771,679],[571,637]],98,'grey',13)
 for(const [x,y,w,h] of [[582,304,10,44],[612,343,14,46],[710,327,18,87],[731,361,8,48]])lancet(x,y,w,h,101.7)
 for(const [x,y,w,h] of [[603,442,13,58],[715,488,10,53],[745,512,7,45],[601,555,10,56],[700,564,13,51]])lancet(x,y,w,h,97.8)
 lip([[581,433],[671,416],[757,464]],97.5,.42)
 lip([[677,403],[755,450]],97.5,.24)
 turret(665,291,44,763,94,0,0,647)
 turret(749,414,31,662,97,0,0,764)
})
group('Chapel',()=>{
 rampart(417,375,576,465,92,172,10)
 for(const [x,y,w,h] of [[482,473,26,101],[531,498,21,96]]){
   lancet(x,y,w,h,91.55)
   mark('arch'+x,x,y,91.55)
 }
 lip([[456,564],[572,612]],91.6,.36)
 turret(425,292,69,568,88,0,12,421)
 rampart(180,435,235,418,95,106,4)
})
group('Curtain',()=>{
 turret(859,639,97,907,103,0,14,865)
 rampart(644,608,866,716,91,155,13)
 face([[689,663],[867,745],[890,902],[696,934]],99,"grey",12)
 rampart(312,538,653,651,81,105,15)
 rampart(-30,491,238,503,78,128,12)
 turret(172,500,255,851,72,0,22,161)
 turret(6,485,75,780,71,0,9)
 quad(-202,494,214,348,74,"grey",10)
})
group('Escarpment',()=>{
 seed(417)
 // Connect the outer bastion to the ridge across the full parapet depth.
 loft([[1370,868,218,26],[1040,863,183,24],[912,854,140,19],[843,852,104,14],[805,847,88,11]].map(([y,x,w,d])=>({at:g.at(x,y,102),w:size(x,y,102,w),d})),{shape:'hex',mat:'crag'})
 face([[774,792],[895,799],[910,852],[1000,950],[998,1299],[775,1304]],99,"crag",18)
 box([210,4,164],[0,-4,-123],'shadow')
 face([[-160,548],[426,536],[762,622],[821,751],[860,1184],[-160,1320]],111,'shadow',32)
 face([[-270,595],[260,563],[592,681],[838,755],[899,839],[1015,936],[985,1345],[-270,1345]],85,'crag',19)
 for(let i=0;i<30;i++){
   const x=228+i*22,y=534+x*.372+rand(-30,32),d=rand(71,83),w=rand(32,83)
   const profile=[]
   for(let j=7;j>=0;j--){
     const v=y+j*(1350-y)/7
     profile.push({at:g.at(x+rand(-13,13),v,d+rand(-1.5,1.5)),w:size(x,v,d,w)*rand(.68,1.29),d:rand(4,10),turn:rand(-12,15)})
   }
   loft(profile,{shape:'hex',mat:i%4?'crag':'shadow',smooth:8})
 }
})
group('Heather',()=>{
 seed(36)
 const bank=x=>730+x*.53+27*Math.sin(x*.011)+.00024*x*x
 const ridge=[]
 for(let i=-9;i<27;i++){const x=i*37;ridge.push([x,bank(x)+rand(-15,15)])}
 // Continuous bank. Each cross-section follows the traced skyline down
 // to the common rock foundation and slopes away from the viewer.
 const sections=ridge.map(([x,y])=>{
   const [u,v]=g.at(x,Math.min(y,1490),53)
   return {at:[-v/2,u,-64],w:v,d:22}
 })
 loft(sections,{rz:-90,shape:[[-.5,.5],[-.38,.36],[-.31,.18],[-.26,-.15],[-.21,-.5],[.5,-.5],[.5,.5]],mat:'moor',smooth:27})
 for(let i=0;i<15;i++){
   const x=rand(5,642),y=bank(x)+rand(50,238),w=rand(20,82)
   loft([[y+291,w],[y+143,w*1.25],[y+18,w],[y,w*.74]].map(([v,k])=>({at:g.at(x+rand(-6,6),v,53),w:size(x,v,53,k),d:rand(2,6)})),{shape:'hex',mat:'crag'})
 }
 for(let i=0;i<218;i++){
   const x=rand(-8,715),y=rand(bank(x)+10,1330),s=rand(.28,1.3)
   crown({at:g.at(x,y,52.75),r:s,h:s*.9,mat:i%3?'heather':'lichen',detail:.12})
   if(i%2===0)grass({at:g.at(x,y-10,52.48),r:s,h:s*.6,mat:'straw',n:3})
 }
 for(let j=0;j<78;j++){
   const x=rand(74,825),y=x<281?rand(680,810):590+x*.32+rand(9,80)
   crown({at:g.at(x,y,x<281?65:69),r:rand(.53,1.18),h:rand(.45,1.35),mat:j%3?'heather':'lichen',detail:.13})
 }
})


group('Ridge scrub',()=>{
 seed(2319)
 for(let i=0;i<55;i++){
   const x=-115+i*15.6,y=730+x*.53+27*Math.sin(x*.011)+.00024*x*x
   const r=rand(.37,1.1)
   crown({at:g.at(x,y+rand(4,22),52.7),r,h:r*rand(.7,1.5),mat:i%4?'lichen':'heather',detail:.1})
 }
})
