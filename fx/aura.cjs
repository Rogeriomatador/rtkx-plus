'use strict'
// Original cosmetic aura presets. No damage cues, body override or camera shake.
const THEMES={
 solar:{palette:{white:'#fff5ba',pale:'#ffd989',cyan:'#ffac45',sky:'#ff8b2b',blue:'#df6624',deep:'#9b2920',glow:'#ed7527',background:'#161821',floor:'#30323b'},shape:'flame',detail:{tongues:6,spread:.46,width:.24,sway:.15,lean:.08,glow:.25,seed:18}},
 tempest:{palette:{white:'#ecffff',pale:'#b7eaff',cyan:'#58dfff',sky:'#4fb6ff',blue:'#5473df',deep:'#273f91',glow:'#3286ec',background:'#131b29',floor:'#263545'},shape:'bolt',detail:{forks:2,bends:7,width:.035,jag:.1,glow:.25,seed:27}},
 void:{palette:{white:'#e8d8ff',pale:'#c5a4ff',cyan:'#a07aff',sky:'#835bda',blue:'#6145b2',deep:'#241b52',glow:'#7845c2',background:'#181523',floor:'#2d263e'},shape:'thread',detail:{bend:.32,wave:.23,sway:.09,width:.065,peak:.48,glow:.3}}
}
const q=x=>Math.round(x*1e5)/1e5
function generate(name,theme='solar',quality='standard'){
 if(!Object.hasOwn(THEMES,theme))throw Error('Aura theme: solar, tempest or void')
 if(!['mobile','standard'].includes(quality))throw Error('Aura quality: mobile or standard')
 const t=THEMES[theme],mobile=quality==='mobile',duration=4,n=mobile?4:7
 const pieces={foot:{shape:'ring',width:.055,glow:.16,broken:mobile?4:6,seed:8},halo:{shape:'halo',inner:.56,strength:.25,power:2.1},crown:{shape:'arc',sweep:120,width:.075,color:'cyan',core:'pale',steps:mobile?22:36,flat:false},energy:{shape:t.shape,...t.detail},mote:{shape:'kite'}}
 const actors=[
 {piece:'foot',at:[0,duration],pos:[0,.025,0],face:'y',scale:.64,spin:[0,0,36],alpha:[[0,0],[.3,.8],[3.6,.8],[4,0]]},
 {piece:'halo',at:[0,duration],pos:[0,.08,0],face:'y',scale:.65,alpha:[[0,0],[.45,.38],[3.5,.38],[4,0]]}
 ]
 for(let i=0;i<n;i++){
   const phase=2*Math.PI*i/n,x=q(Math.cos(phase)*.37),z=q(Math.sin(phase)*.37),start=q(i*(theme==='tempest'?.09:theme==='void'?.12:.055))
   actors.push({piece:'energy',at:[start,4],pos:[x,theme==='void'?.24:theme==='tempest'?.18:.10,z],rot:theme==='solar'?[0,q(i*360/n),0]:[0,q(i*360/n),90],scale:[[start,[.18,.32,.22]],[q(start+.35),[.38,.72,.40],'out'],[2,[.43,.82,.44],'inout'],[3.65,[.34,.65,.36],'inout'],[4,[.12,.25,.15]]],alpha:[[start,0],[q(start+.28),.8],[3.65,.8],[4,0]]})
 }
 for(let i=0;i<(mobile?2:3);i++){
 const angle=i*360/(mobile?2:3)
 actors.push({piece:'crown',at:[0,4],pos:[0,q((theme==='solar'?.28:theme==='tempest'?.48:.40)+i*(theme==='void'?.19:.26)),0],rot:[q(55+i*19),angle,0],spin:[0,q((i%2?1:-1)*(theme==='void'?24:theme==='tempest'?88:50)),0],scale:q(.48+i*.12),alpha:[[0,0],[.5,.85],[3.7,.85],[4,0]]})
 }
 for(let i=0;i<(mobile?8:18);i++){
 const a=i*2.39996323,rad=(theme==='void'?.42:theme==='tempest'?.48:.35)+(i%3)*.08,start=q(.12+(i%8)*.18),end=q(Math.min(4,start+2.1))
 actors.push({piece:'mote',at:[start,end],face:'camera',pos:[q(Math.cos(a)*rad),q(.12+(i%5)*.11),q(Math.sin(a)*rad)],vel:[0,q((theme==='void'?.10:theme==='tempest'?.28:.18)+(i%4)*.04),0],scale:q(.023+(i%3)*.012),alpha:[[start,0],[q(start+.2),.9],[q(end-.25),.7],[end,0]]})
 }
 return {name,kind:'aura',note:theme+' layered cosmetic aura; '+quality+' profile; 4-second cycle. Customize the palette and silhouette for the character.',duration,path:{cast:[0,0,0],hit:[0,0,0],time:[0,0]},palette:t.palette,pieces,actors,shots:[{name:'rise',time:.65,look:[0,theme==='tempest'?.75:.6,0],height:theme==='tempest'?2.35:1.85,pitch:5,yaw:0,size:[500,600],floor:true},{name:'main',time:2,look:[0,theme==='tempest'?.75:.6,0],height:theme==='tempest'?2.35:1.85,pitch:5,yaw:30,size:[500,600],floor:true},{name:'side',time:2,look:[0,theme==='tempest'?.75:.6,0],height:theme==='tempest'?2.35:1.85,pitch:5,yaw:90,size:[500,600],floor:true}]}
}
module.exports={generate,THEMES}
