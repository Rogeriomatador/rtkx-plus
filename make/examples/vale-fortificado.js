// Original synthetic reference, manually aligned. Depth is a design assumption.
title('Fortaleza do Vale')
photo('vale-reference.png',{eye:7,horizon:.46,fov:50})
const g=grid(640,400)
look({time:'day',bakeSky:true,extendTextures:true,pixelSampling:true,sky:['#c6dce9','#6f9bbb'],sun:[-35,44]})
mat('pine','#354f4c Limestone')
mat('stone','#9ba7aa Limestone')
mat('darkstone','#667b82 Brick')
mat('roofblue','#36536a Slate')
mat('pathstone','#b6a493 Sandstone')
mat('meadow','#5e8567 Grass')
mat('stream','#488c9b Water')
mat('archdark','#243947 SmoothPlastic')
function panel(name,pts,d,m,depth){group(name,{},()=>g.panel(pts,d,{mat:m,depth,tolerance:.4}))}
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
// Terrain and water are modelled as surfaces; the camera-facing facades are deep volumes.
land({size:[96,94],at:[0,-38],step:4,mat:'meadow',h:(x,z)=>-.5+noise(x/20,z/20)*.25})
water({size:[14,88],at:[0,-.15,-38],mat:'stream'})
panel('West tower',rect(122,146,89,135),30,'stone',8)
panel('East tower',rect(433,146,89,135),30,'stone',8)
panel('Great hall',rect(212,175,220,105),31,'darkstone',9)
panel('West roof',[[112,146],[166,84],[221,146]],29.7,'roofblue',7)
panel('East roof',[[423,146],[478,84],[532,146]],29.7,'roofblue',7)
panel('Hall roof',[[201,175],[244,126],[397,126],[443,175]],30.7,'roofblue',10)
panel('Gate',[[293,280],[293,220],[302,205],[320,198],[338,205],[347,220],[347,280]],30.8,'archdark',.3)
for(const x of [148,174,460,486])panel('Tower window',rect(x,179,13,34),29.8,'archdark',.25)
// A real raised walkway avoids the water occluding a camera-facing approximation.
const roadA=g.ground(320,282,.45),roadB=g.ground(320,348,.45)
const len=Math.abs(roadA[2]-roadB[2]),z=(roadA[2]+roadB[2])/2
box([5.5,.4,len],[0,.05,z],'pathstone')
for(const x of [-2.6,2.6])box([.32,.85,len],[x,.45,z],'darkstone')
for(const [x,y] of [[51,250],[80,265],[570,250],[594,270]]){
 const q=g.ground(x,y,0)
 tree({at:[q[0],q[2]],style:'pine',h:4.6,wide:.55,mat:'pine',detail:.45})
}
