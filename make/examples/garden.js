// zoom janelas 200 150 380 311
// zoom pinaculos 261 41 438 209
// zoom capela 365 170 452 355
// zoom rosacea 67 42 210 218
// zoom jardim 162 272 495 388
// zoom raio 230 292 421 454
// zoom folhagem 408 16 686 284
// zoom grades 424 300 676 461
title('The western cloister')
// focus facade .23 .10 .60 .73
// focus tracery .32 .32 .56 .64
// focus sunlight .37 .79 .56 .90
// focus canopy .61 0 1 .64
// focus lawn .18 .75 .8 1
const spine=knob('spine',1.45,1.28,3.2)
const canopyLight=knob('canopy',0.29,.15,2.6)
const upper=knob('upper',0.69,.45,2.1)
const vault=knob('vault',0.45,.35,2.8)
const pierLight=knob('buttress',1.12,.7,3)
const aperture=knob('sky',0.55,.32,1.6)
const border=knob("border",1.24,.4,3.1)
const crest=knob('crest',0.68,.4,2.6)
const flank=knob('flank',0.522,.44,1.3)
const sun=knob('sun',0.25,.23,.75)
const wash=knob('facade',.84,.62,1.45)
const halo=knob('halo',0.42,.3,1.7)
const glint=knob('glint',1.11,.4,4.4)
const pool=knob('pool',1.428,.76,2)
const mist=knob('mist',0.00243,.0014,.0025)
const radius=knob('shaft',1.39,1.04,1.7)
const yaw=knob('azimuth',-78.8,-80,-32)
const span=knob('width',1,.9,1.1)
const cornice=knob('cornice',0,-4,4)
const lean=knob('lean',0.85,-1,1)
photo('garden.png',{horizon:.64,eye:5,fov:42})
const g=grid(736,490)
look({lockLayout:true,batch:true,time:'golden',sun:[yaw,31],power:sun,shade:'#626258',light:'#ffd29a',fog:[mist,'#645741'],clouds:0})
mat('ashlar','#ac997a Limestone')
mat('rib','#efc998 Sandstone')
mat('edge','#f3d5ae Limestone')
mat('umber','#584528 Sandstone')
mat('recess','#231f12 SmoothPlastic')
mat('lawn','#303914 Grass')
mat('ivy','#1a1e0e LeafyGrass')
mat('laurel','#404420 LeafyGrass')
mat('oak','#19180d Wood')
mat('lit','#6e7238 Grass')
mat('iron','#1d1813 Metal')
mat('goldleaf','#80683c LeafyGrass')
mat('fern','#384025 LeafyGrass')
mat('sunbeam','#ffdf76 Neon')
mat('ray','#ffd089 Neon')
box([130,1,116],[0,-1,-52],'lawn')
function face(pts,d,mat,depth=.36){g.panel(pts,d,{mat,depth,tolerance:.35})}
function line(pts,d,r,mat='edge',profile='square'){
  g.moulding(pts,d,{mat,width:r*2,depth:r*2.45,profile,tolerance:.32})
}
function slab(a,b,c,e,d,m,t){face([[a,b],[c,b],[c,e],[a,e]],d,m,t)}
function post(x,top,foot,d,r,m='edge'){
  line([[x,top],[x,foot]],d,r,m,r>.13?'bevel':'square')
}
function medal(x,y,r,d,m='edge'){
  const n=r>10?48:16
  const pts=Array.from({length:n},(_,i)=>[x+Math.cos(i*2*Math.PI/n)*r,y+Math.sin(i*2*Math.PI/n)*r])
  g.moulding(pts,d,{closed:true,width:r>10?.32:.16,depth:r>10?.39:.21,profile:r>10?'step':'square',mat:m})
}
function bay(x,y,w,bottom,d,rich){
  const r=w*.5*span,h=y+r*(rich?1.58:1.55)
  const curve=(a,t)=>[[x-a,h],[x-a,t+a*.52,x,t],[x+a,t+a*.52,x+a,h]]
  const arch=curve(r,y),outline=[[x-r,bottom],...arch,[x+r,bottom]]
  face(outline,d,'recess',.44)
  if(rich){
    // Continuous stone reveal, inner fillet and projecting hood.
    const shell=[[x-r-3,bottom],...curve(r+3,y-4),[x+r+3,bottom],[x+r+3,bottom+3],[x-r-3,bottom+3]]
    g.panel(shell,d-.51,{holes:[outline],mat:'umber',depth:.62})
    line(outline,d-.55,.103,x===397?'umber':'edge','step')
    line(curve(r+2.4,y-3.5),d-.48,.069,'rib','bevel')
    line(curve(r-1.35,y+1.9),d-.32,.068,'umber')
  }else line(arch,d-.16,.17,'ashlar','bevel')
  for(const s of [-1,1]){
    const u=x+s*r
    if(!rich){post(u,h,bottom,d-.21,.16,'ashlar');continue}
    const a=x+s*r/2
    post(u+s*1.75,h,bottom,d-.44,.085,s===-1?'umber':'rib')
    slab(u-2.4,h-2,u+2.4,h+1.5,d-.86,'rib',.83)
    slab(u-3,h-2.4,u+3,h-.9,d-.96,'edge',.69)
    line([[a-r/2,h+3],[a-r/2,h-4,a,h-7],[a+r/2,h-4,a+r/2,h+3]],d-.51,.094,'edge','bevel')
    // Cusped inner lancet, with the rounded lobes cut back from its point.
    line([[a-r*.45,h+3],[a-r*.45,h-2,a-2,h-2],[a-2,h-4,a,h-6],[a+2,h-4,a+2,h-2],[a+r*.45,h-2,a+r*.45,h+3]],d-.32,.042,'rib')
    const cx=x+s*r*.5
    face([[cx-r*.42,bottom+32],[cx-r*.42,bottom+9,cx,bottom+5],[cx+r*.42,bottom+9,cx+r*.42,bottom+32]],d,x===313||x===346?'rib':'umber',.46)
    line([[cx-r*.5,bottom+32],[cx-r*.5,bottom+11],[cx-r*.5,bottom+6,cx,bottom+5],[cx+r*.5,bottom+6,cx+r*.5,bottom+11],[cx+r*.5,bottom+32]],d-.4,.139,'rib','bevel')
  }
  post(x,rich?h+1:y+3,bottom,d-.41,.068,rich?'rib':'recess')
  if(rich){
    const cy=y+r*.79,R=r*.37
    medal(x,cy,R,d-.56)
    for(let i=0;i<4;i++){
      const arc=(t,m)=>[x+Math.sin(t)*R*m,cy+Math.cos(t)*R*m],a=i*Math.PI/2
      line([arc(a-.785,.65),[...arc(a-.53,1.08),...arc(a+.53,1.08),...arc(a+.785,.65)]],d-.54,.059,'edge')
    }
    slab(x-1.9,h-.5,x+1.9,h+2,d-.68,'edge',.45)
    slab(x-r-2,bottom+2,x+r+2,bottom+5,d-.65,'umber',.85)
  }
  slab(x-r-2,bottom,x+r+2,bottom+2.6,d-.88,'edge',1.1)
}
group('Abbey',()=>{
  box([115,59,7],[0,0,-85],'umber')
  slab(38,-22,451,353,81,'ashlar',2)
  for(const x of [194,244,298,341,391,434]){
    slab(x-6,-16,x+6,338,79.9,'ashlar',1.8)
    slab(x-9,130,x+9,135,79.5,'edge',1.5)
  }
  for(const x of [218,267,316,363,414])bay(x,39,29,157,80.3,false)
  slab(199,159,300,338,79,'ashlar',2.3)
  face([[296,160],[425,211],[425,348],[296,348]],78.9,'ashlar',2.7)
  const openings=[[230,184,25,257,1,0],[263,184,28,257,1,0],[313,194,23,269,1,2],[346,215,29,287,0,1],[397,230,32,305,2,0]]
  for(const [x,y,target,b,dy,dw] of openings){
    const t=y+dy+cornice,w=target+dw
    bay(x,t,w,b,78.6,true)
    g.pin('arch'+x,[x,y],g.at(x,t,78.6),2)
    g.pin('jamb'+x,[x+target/2,b],g.at(x+w*span/2,b,78.05),1.5)
    const level=a=>158+Math.max(0,Math.min(87,a-296))*43/87
    for(const s of [-1,1]){
      const u=x+s*w*.47,cap=level(u)+2
      // Stone spandrel between the pitched coping and the arch.
      const end=t+w*.25
      face([[u-3.6,level(u-3.6)],[u+3.6,level(u+3.6)],[u+2,end-5],[u,end],[u-2,end-5]],78.08,'rib',.98)
      line([[u-4,level(u-4)+4],[u+4,level(u+4)+4]],77.77,.16,'edge','step')
      post(u,cap+2,end-1,77.79,.129)
      for(const j of [-1,1]){
        line([[u,end-3],[u+j*1.4,end-12,u+j*4,cap+6],[u+j*3,cap+4]],77.69,.086,'rib')
        line([[u,cap+10],[u+j*5,cap+6,u+j*4,cap+12],[u,cap+15]],77.66,.095)
      }
      slab(u-2.4,end-8,u+2.4,end-6,77.56,'edge',.65)
      line([[u,end],[u-s*w*.115,t+1],[x,t-3]],77.9,.088,'rib')
    }
    const cy=level(x)+5
    line([[x,cy],[x,t-4]],77.92,.115,'rib','step')
    if(t-cy>11){
      medal(x,t-9,4.9,77.76)
      for(const s of [-1,1])line([[x,t-5],[x+s*6,t-9,x+s*8,level(x+s*8)+3]],77.76,.088)
    }
  }
  for(const r of [0,4])line([[201,158+r],[296,158+r],[383,201+r],[426,201+r]],77.8,r?.14:.31)
  face([[378,194],[395,170],[419,170],[419,198],[378,198]],78.54,'umber',1.5)
  line([[375,197],[393,172],[419,172]],78.2,.24,'rib','step')
  for(const x of [397,404,411])post(x,173,199,78.25,.09,'umber')
  for(const y of [201,204,211])line([[378,y],[426,y]],77.28,.143,y===204?'umber':'rib')
  slab(373,64,401,130,79.56,'ashlar',2.4)
  for(const [x,y,w] of [[169,168,20],[285,154,12],[368,197,15],[420,199,11]]){
    const top=y-(x===169?133:x===368?114:87)
    const crestY=y+(x===285?50:x===368?49:21)
    const a=x-w/2,b=x+w/2
    slab(a,crestY,b,352,76,x===169?'ashlar':'rib',3.4)
    face([[a,crestY],[x,crestY-19],[b,crestY]],76,'rib',3.4)
    face([[a,crestY],[a,y-2],[b,y-2],[b,crestY],[x,crestY-20]],76.31,'umber',3.1)
    for(const s of [-1,1]){
      const u=x+s*w*.48
      post(u,y,crestY,75.84,.144)
      post(u,crestY,350,75.82,.109,'rib')
      post(x+s*2,y-1,crestY-15,75.86,.135)
      line([[x,crestY-21],[u+s,crestY+2]],75.58,.19,'edge','step')
    }
    slab(a-1,339,b+1,350,75.62,'ashlar',3.75)
    slab(a-2,337,b+2,340,75.42,'edge',3.94)
    slab(a-1,y-1,b+1,y+2,75.39,'edge',1.24)
    slab(a,y-5,b,y-1,75.53,'rib',1.18)
    face([[x-3.5,y-4],[x-2.4,top+27],[x,top],[x+2.4,top+27],[x+3.5,y-4]],75.6,'edge',1)
    post(x,top+5,y-3,75.39,.108,'rib')
    for(let j=1;j<=7;j++){
      const a=top+j*9
      slab(x-3.5,a,x+3.5,a+1.45,75.25,'edge',.53)
      for(const s of [-1,1])line([[x+2*s,a],[x+5*s,a-1,x+5*s,a-3],[x+3.6*s,a-2.3]],75.19,.092,'rib')
    }
  }
  face([[300,296],[361,325],[361,354],[300,354]],75.1,'edge',3.9)
  line([[300,296],[361,325]],75,.25)
  for(const r of [11,46,50,55])medal(96,83,r,79)
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6
    const axis=(r,s)=>[96+r*Math.cos(a)-s*Math.sin(a),83+r*Math.sin(a)+s*Math.cos(a)]
    line([axis(10,0),axis(30,-8),[...axis(41,-9),...axis(46,0)],[...axis(41,9),...axis(30,8)],axis(10,0)],78.68,.185,'rib','bevel')
    medal(...axis(34,0),5,78.5)
  }
  slab(97,149,200,176,78.7,'ashlar',3)
  line([[94,176],[202,176]],78.37,.39,'rib','step')
})
const foot=g.ground(341,421),tilt=36+lean
g.pin('pool',[341,421],foot)
const tail=radius*1.25
const start=[foot[0]+tail*Math.sin(tilt*rad),-tail*Math.cos(tilt*rad),foot[2]]
group('Shaft',{at:start,tilt:[0,tilt]},()=>beam({r:radius,h:32+tail,top:.58,range:1,mat:'sunbeam'}))
const lamp=(p,d,power,m='ray')=>ball(.07,p,m,{soft:1,a:1,light:[d,power]})
for(const x of [-1.45,-.73,0,.73,1.45])lamp([foot[0]+x,.36,foot[2]],4.1,pool,'sunbeam')
// Separate pools of light on the masonry, in the leaf canopy and across the lawn.
for(const [x,y,d,r,k] of [[284,226,73,8,1.35],[324,278,74,9,1.12],[345,301,73,8,1.04],[366,236,73,8,1.45],[383,99,75,8,1],[403,171,73,8,.49],[268,181,75,5,.7],[168,103,74,5,.75],[318,327,72,8,.54],[422,279,74,10,1.22]])lamp(g.at(x,y,d),r,k*wash)
for(const [x,y,d,r] of [[178,432,20,7],[516,145,34,10],[218,330,53,11],[635,170,30,7],[163,295,45,10],[366,62,56,11]])lamp(g.at(x,y,d),r,halo)
for(const x of [-4,1,6])lamp([x,2.5,-68],6.5,glint)
for(const [x,y,d,r] of [[371,325,73,8],[391,141,74,10],[426,147,74,6],[345,197,75,6],[332,236,76,6]])lamp(g.at(x,y,d),r,upper)
for(const [x,y,d,r] of [[310,180,75,6],[268,180,75,6],[353,182,74,7],[426,167,74,7]])lamp(g.at(x,y,d),r,crest)
for(const [x,y,d,r] of [[174,233,71,12],[224,315,74,10],[170,137,72,7],[300,52,73,15],[124,106,72,11]])lamp(g.at(x,y,d),r,flank*.6)
for(const [x,y,d,r] of [[318,200,76,6],[329,230,76,7],[346,282,76,6],[333,172,75,7]])lamp(g.at(x,y,d),r,vault)
for(const [x,y,d,r] of [[369,295,73,8],[424,312,72,8],[284,127,74,6]])lamp(g.at(x,y,d),r,pierLight)
for(const [x,y,d,r] of [[385,68,76,8],[247,74,72,14],[426,112,74,9],[172,32,75,9]])lamp(g.at(x,y,d),r,aperture)
for(const [x,y,d,r] of [[285,279,73,8],[421,248,73,8],[389,105,77,7]])lamp(g.at(x,y,d),r,spine*.58)
for(const [x,y,d,r] of [[336,337,72,8],[396,346,66,9],[223,325,57,8]])lamp(g.at(x,y,d),r,border)
for(const [x,y,d,r] of [[483,42,44,9],[525,147,35,8],[163,421,26,7],[677,146,31,8]])lamp(g.at(x,y,d),r,canopyLight)
function rail(x,y,to,end){
  const a=g.ground(x,y),b=g.ground(to,end)
  const at=(k,h)=>[a[0]+k*(b[0]-a[0]),h,a[2]+k*(b[2]-a[2])]
  for(const h of [.44,1.88,2.16])bar(at(0,h),at(1,h),.092,'iron')
  for(let j=0;j<=18;j++){
    const big=j%6===0
    bar(at(j/18,0),at(j/18,big?2.36:2.14),big?.16:.049,'iron')
    if(big)ball(.126,at(j/18,2.38),'iron')
    if(j%2===1){
      const u=j/18
      for(const s of [-1,1])tube([at(u,1.04),at(u+s*.042,1.57),at(u,1.88)],{r:.022,sides:4,mat:'iron',smooth:false})
    }
  }
}
group('Rail west',()=>rail(109,393,263,378))
group('Rail east',()=>{rail(518,443,670,443);rail(448,384,534,384)})
for(const s of [-1,1]){
  group(s<0?'West grove':'East grove',()=>{
    for(const [x,y,d,r,h] of s<0?[[10,415,32,1.1,31],[94,376,52,.77,29],[129,359,72,.6,24]]:[[517,384,46,1.06,30],[671,402,37,1.6,33],[456,355,76,.9,35]]){
      const base=g.ground(x,y)
      const point=(u,v)=>[base[0]+u,h*v,base[2]]
      tube([base,point(.2,.22),point(-s*1.4,.57),point(2,1)],{r:[r,r*.68,r*.34,.08],mat:'oak',sides:8,steps:3})
      for(let j=0;j<6;j++){
        const u=rand(-7,7),t=rand(.38,.66)
        tube([point(.2+(-s*1.4-.2)*(t-.22)/.35,t),point(u*.7,t+.09),point(u,t+.23)],{r:[r*.41,r*.14,.03],mat:'oak',steps:2,sides:5})
      }
    }
    const clusters=s<0?[[24,18,27,91],[134,-3,54,57],[240,-12,67,60],[93,233,51,78],[115,293,58,63],[30,329,42,97]]:[[600,115,42,139],[702,197,40,133],[484,33,51,80],[403,12,60,52],[330,53,68,37],[531,227,56,78],[510,273,66,56],[699,342,35,90]]
    for(const [x,y,d,r] of clusters){
      const a=g.at(x,y+r,d),size=r*d/638
      crown({at:a,h:size*2,r:size,mat:'ivy',detail:.22})
      for(let j=0;j<4;j++){
        const t=j*Math.PI*.5
        crown({at:g.at(x+Math.cos(t)*r*.83,y+Math.sin(t)*r*.82+r*.29,d*.95),h:size*.65,r:size*.34,mat:j%2?'laurel':'ivy',detail:.28})
      }
    }
    for(let j=0;j<17;j++){
      const z=rand(19,67),x=s*(z*.37+rand(-.8,5))
      bush({at:[x,-z],r:rand(.68,2.25),mat:j%4?'ivy':'laurel'})
    }
    for(let j=0;j<32;j++){
      const z=rand(19,62),x=s*(z*.23+rand(-1.2,4))
      grass({at:[x,-z],mat:j%5?'ivy':'laurel',r:rand(.33,1.1),h:rand(.26,.85),n:3})
    }
  })
}
group('Glade',()=>{
  seed(29)
  for(let j=0;j<35;j++)grass({at:[foot[0]+rand(-2,2),foot[2]+rand(-.53,.53)],r:.62,h:rand(.13,.2),mat:'lit',n:3})
  for(let j=0;j<26;j++)grass({at:[rand(-10,-4),-rand(18,30)],r:.52,h:rand(.2,.59),mat:'laurel',n:3})
  for(const [x,y,d] of [[105,194,50],[501,330,64],[164,208,53],[202,55,57],[490,205,47],[688,337,40],[204,323,63],[169,302,62],[470,299,55],[517,165,40],[540,95,43],[649,266,38],[61,170,40],[300,52,62],[186,20,57]]){
    const a=g.at(x,y,d)
    const trunk=x<368?g.ground(94,376):g.ground(517,384)
    rod([trunk[0],a[1]*.78,trunk[2]],a,.071,'oak')
    for(let i=0;i<4;i++){
      const b=[a[0]+rand(-3,3),a[1]+rand(-2,2),a[2]+rand(-2,2)]
      rod(a,b,.035,'oak')
      crown({at:b,r:rand(.51,1.08),h:rand(.69,1.2),mat:i%2?'ivy':'laurel',detail:.32})
    }
  }
})
group('Hanging branches',()=>{
  seed(124)
  for(const [x,y,d,r,n] of [[196,18,53,53,6],[323,19,58,50,8],[424,7,48,55,7],[510,72,36,59,11],[682,136,32,78,10],[470,190,42,39,7],[134,198,42,46,10],[606,329,30,45,6],[194,304,52,45,8]]){
    const root=g.at(x,y-8,d+1)
    for(let i=0;i<n;i++){
      const u=(i+.5)/n,px=x+r*(2*u-1),py=y+rand(-.65,.52)*r
      const p=g.at(px,py,d+rand(-1.2,1.2))
      tube([root,[(root[0]+p[0])/2,root[1]+.3,d*-1],p],{steps:2,r:[.021,.01],sides:3,mat:'oak',soft:1})
      frond({at:p,h:rand(1.35,3.1),r:rand(.92,1.9),mat:i%6===0?'goldleaf':'fern',detail:.4})
    }
  }
})
group('Border',()=>{
  seed(100)
  for(const [x,d,n,r,m] of [[395,69,17,55,'goldleaf'],[217,60,16,53,'laurel'],[586,25,14,66,'ivy'],[167,27,14,52,'laurel']]){
    for(let i=0;i<n;i++){
      const u=x+rand(-r,r),z=d+rand(-2,2),s=rand(.42,1.1)*d/62
      crown({at:[g.at(u,350,z)[0],0,-z],r:s*1.6,h:s*rand(1.3,2.5),mat:i%4?m:'fern'})
    }
  }
  seed(231)
  for(let j=0;j<14;j++)grass({at:[rand(-7,8),-rand(67,70)],r:1.66,h:.52,n:3,mat:'goldleaf'})
  for(let j=0;j<27;j++)bush({at:[rand(-26,17),-rand(68,73)],r:rand(.55,1.35),mat:'laurel'})
})
