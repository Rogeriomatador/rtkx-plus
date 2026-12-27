title('Sol de Marfim')
photo({aspect:.5625,eye:27.94,horizon:.5,fov:32})
const g=grid(720,1280),D=110,u=.049285
look({extendTextures:true,continueCharts:true,patchFill:true,pixelSampling:true,lockLayout:true,time:'day',sun:[124,35],light:'#fff0dd',shade:'#b4a69e',sky:['#e8ddd3','#b5a595']})
mat('ouro','#cca05a Metal')
mat('luz','#ffe5a9 Metal')
mat('aco','#c8cbd1 Metal')
mat('fio','#f3f2e9 Metal')
mat('sulco','#686575 Metal')
mat('osso','#f3e8d5 Marble')
mat('safira','#152449 Metal')
mat('parede','#dfd2c5 Limestone')
const P=(x,y,z=0)=>g.at(x,y,D-z*u)
function line(pts,r,m='ouro',closed=false){tube(pts.map(p=>P(...p)),{r:Array.isArray(r)?r.map(a=>u*a):r*u,mat:m,closed,sides:8,steps:2})}
function jewel(x,y,z,a,b,c,m){ball([a*u,b*u,c*u],P(x,y,z),m)}
function band(x,y,z,a,b,r,m='ouro'){
 const q=[]
 for(let i=0;i<48;i++){const t=i*Math.PI/24;q.push([x+a*Math.cos(t),y+b*Math.sin(t),z])}
 line(q,r,m,true)
}
function spindle(profile,mat,shape){
 loft(profile.map(([y,w,d=w,z=0])=>({at:P(359,y,z),w:w*u,d:d*u})),{sides:32,shape,mat})
}
group('Lamina',()=>{
 spindle([[1207,.35,.3],[1160,14,5],[1115,30,9],[1076,39,11],[790,42,12],[548,46,14],[490,49,15],[470,56,16],[448,51,17],[419,60,18],[399,70,19],[354,63,20]],'aco',
 [[-.5,0],[-.37,-.23],[-.15,-.29],[0,-.5],[.15,-.29],[.37,-.23],[.5,0],[.37,.23],[.15,.29],[0,.5],[-.15,.29],[-.37,.23]])
 for(const s of [-1,1]){
  const X=a=>359+s*a
  line([[X(3),1173,2],[X(14),1090,3],[X(15),790,3],[X(17),500,4],[X(21),473,4]],[.14,.54,.66,.42],'fio')
  line([[X(2),1105,4.9],[X(4),944,5.4],[X(5),512,6],[X(8),471,6]],[.18,.72,.53],'luz')
  const pts=[[X(34),401],[X(19),430,X(28),472],[X(17),469,X(7),501],[X(9),433,X(0),401]]
  g.panel(pts,D-8*u,{depth:5*u,mat:'fio',tolerance:.3})
  line([[X(6),498,10],[X(11),481,11],[X(27),471,10]],[.2,.86,.25])
 }
 line([[359,386,-13],[359,469,-10],[359,529,-8],[359,1065,-6],[359,1192,-1]],[2,1,.6,.45,.1],'fio')
 line([[359,386,13],[359,469,10],[359,529,8],[359,1065,6],[359,1192,1]],[2,1,.6,.45,.1],'fio')
})
group('Guarda',()=>{
 for(const s of [-1,1]){
  const X=a=>359+s*a
  const pts=[[359,328],[X(28),339,X(48),340],[X(100),352,X(114),349],[X(129),366],[X(106),371],[X(88),354,X(49),364],[X(14),380,X(39),407],[X(18),402,X(4),464],[359,472]]
  g.panel(pts,D-10*u,{depth:21*u,mat:'ouro',tolerance:.25})
  for(const z of [-11,11]){
   function curl(a,r,m){line(a.map(([x,y])=>[X(x),y,z]),r,m)}
   curl([[1,331],[32,339],[73,346],[103,353],[115,350],[127,365]],[2,3.4,1],'aco')
   curl([[8,397],[25,370],[53,358],[88,357],[106,367]],[2,4,1.7],'luz')
   curl([[36,407],[27,397],[30,374],[53,359]],[.4,2.5,1],'fio')
   curl([[1,461],[8,416],[23,384],[42,363]],[.4,2,3],'luz')
   curl([[8,337],[43,355],[81,352],[108,357]],[1,1.8,1],'luz')
   curl([[96,353],[114,350],[126,365],[106,369],[96,353]],1.45,'ouro')
   curl([[102,356],[113,355],[122,363],[108,364],[102,356]],1,'fio')
   curl([[20,348],[35,355],[22,364]],1.4,'luz')
   curl([[25,346],[40,350],[60,349],[76,351]],[.35,1.4,.18],'ouro')
   curl([[27,368],[37,359],[47,355],[54,356]],[.25,1,.18],'ouro')
   curl([[5,386],[13,382],[19,377],[25,366]],[.4,1.3,.25],'fio')
   curl([[2,397],[5,400],[10,394],[16,385]],[.25,1,.12],'luz')
   const leaf=[[X(1),384],[X(16),382,X(23),371],[X(6),407,X(1),442]]
   g.panel(leaf,D-(z>0?12:-10.5)*u,{depth:2.1*u,mat:'fio',tolerance:.22})
   jewel(X(111),360,z,4,2.2,2.4,'aco')
  }
 }
})
group('Sol',()=>{
 for(const s of [-1,1]){
  jewel(359,359,s*13,25,25,7,'osso')
  band(359,359,s*15,24,24,2)
  band(359,359,s*14,26,26,.9,'luz')
  for(let j=0;j<36;j++){
   const a=j*Math.PI/18
   jewel(359+23.5*Math.cos(a),359+23.5*Math.sin(a),s*16.7,.71,.71,.7,'luz')
  }
  band(359,359,s*16,21.5,21.5,.74,'luz')
  for(let i=0;i<16;i++){
   const a=i*Math.PI/8,h=i%4===0?21:i%2?9:14
   line([3,h*.6,h].map(r=>[359+r*Math.sin(a),359-r*Math.cos(a),s*(21-r*.12)]),[1.35,.7,.08],i%2?'luz':'ouro')
  }
  jewel(359,359,s*21,3,3,2.6,'ouro')
 }
})
group('Punho',()=>{
 spindle([[333,29,24],[324,34],[301,32],[236,29],[161,25],[123,23]],'osso')
 for(let j=0;j<13;j++){
  const pts=[]
  for(let i=0;i<=30;i++){
   const a=i*Math.PI/15,y=313-14*j-i*14/30,r=11.9+(y-130)*.026
   pts.push([359+r*Math.sin(a),y,r*Math.cos(a)])
  }
  line(pts,.7,'osso')
 }
 for(const y of [131,124,314,309,326]){
  const a=y<200?13:19
  spindle([[y+2,2*a],[y,2*a+2],[y-2,2*a]],'ouro')
 }
 spindle([[247,29],[243,31],[240,35],[236,31],[232,29]],'ouro')
 for(const s of [-1,1]){
  jewel(359,239,s*14,10,12,4,'ouro')
  for(const k of [-1,1]){
   line([[359,217,s*15],[359+k*8,230,s*16],[359+k*16,240,s*6],[359+k*8,246,s*16],[359,261,s*15]],[.3,2,.6])
   line([[359,309,s*18],[359+k*6,323,s*18],[359+k*23,339,s*15]],[.6,2,1])
  }
  band(359,239,s*17,7,10,1.6,'luz')
  loft([[5,.47],[3,.87],[.5,1],[-2,.85],[-5,.18]].map(([v,r])=>({at:[g.at(359,239,D)[0],-D+s*(18+v)*u,-g.at(359,239,D)[1]],w:r*12*u,d:r*18*u})),{rx:90,sides:12,mat:'safira'})
  for(let i=0;i<4;i++){
   const a=.7854+i*Math.PI/2
   jewel(359+6*Math.cos(a),239+8*Math.sin(a),s*20,1.2,1.2,1.1,'luz')
  }
 }
})
group('Coroa',()=>{
 spindle([[126,21],[111,27],[94,39],[78,21],[64,9],[48,.4]],'ouro')
 jewel(359,92,0,15,18,16,'aco')
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4
  line([[11,124],[14,111],[22,95],[21,85],[18,77]].map(([r,y])=>[359+r*Math.sin(a),y,r*Math.cos(a)]),[1,3,2.4,.14],i%2?'luz':'ouro')
 }
 for(const s of [-1,1]){
  band(359,93,s*14,10,12,1.5)
  jewel(359,93,s*15,7,9,4,'fio')
 }
})
