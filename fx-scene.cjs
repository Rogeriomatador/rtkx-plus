'use strict'
// What makes a scene of an effect: models, light that runs over a piece, the trail of a hand or a blade, the camera
// and what happens on the screen. fx.cjs checks the rest of the recipe and calls this file.
const D=Math.PI/180
const SHAPES=['sky','ground','gear','dial','lotus','wing','galaxy','hole','curtain','dome','blade','hourglass','gate','planet','eclipse','star','roots','ruin','lathe','plate','sweep','trail']
const SOLID=['sky','ground','gear','lotus','blade','hourglass','gate','planet','roots','ruin','lathe','plate','sweep']
const BACK=new Set(['sky','ground']) // Scenery: behind everything.
const LIGHTS=['streaks','wisps','veins','cells','sparkle','bands'],KINDS=['dim','grade','impact','lines','flash','bars','title']
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x),num=x=>typeof x==='number'&&Number.isFinite(x),round=x=>Math.round(x*1e5)/1e5

function flow(f,w,{fail,known,color}){
  if(typeof f==='string')f={texture:f}
  if(!plain(f))fail(w,'expected {"texture": "streaks", "speed": [1, 0]}')
  known(f,['texture','tile','speed','strength','color','cut'],w)
  if(!LIGHTS.includes(f.texture))fail(w+'.texture','must be '+LIGHTS.join(', '))
  const two=(v,d,k)=>{if(v===undefined)return d;if(num(v))return [v,k==='tile'?1:0];if(!Array.isArray(v)||v.length!==2||!v.every(x=>num(x)&&Math.abs(x)<=40))fail(w+'.'+k,'expected [along, across], up to 40');return v}
  const tile=two(f.tile,[1,1],'tile'),speed=two(f.speed,[1,0],'speed'),strength=f.strength??1
  if(tile.some(x=>x<=0))fail(w+'.tile','above 0')
  if(!num(strength)||strength<=0||strength>4)fail(w+'.strength','above 0 and up to 4')
  if(f.cut!==undefined&&typeof f.cut!=='boolean')fail(w+'.cut','expected true or false')
  if(f.cut&&(tile[1]!==1||speed[1]!==0))fail(w+'.cut','a piece made only of light keeps its soft sides: tile [n, 1] and speed [n, 0]')
  return {texture:f.texture+(f.cut?'_cut':''),tile,speed,strength,color:color(f.color??'white',w+'.color'),cut:!!f.cut}
}

// The surface that a hand or a blade leaves in the air, taken from the movement of the body.
function trail(p,w,{fail,body,duration}){
  const {of='handR',time,from,to,width=.16,...rest}=p
  if(p.points!==undefined||!body&&time===undefined&&p.of===undefined)return p
  if(!body)fail(w,'a trail follows the body: write body, or give points')
  if(!body.data.points[of])fail(w+'.of','a part of the body: '+Object.keys(body.data.points).join(', '))
  if(!Array.isArray(time)||time.length!==2||!time.every(num)||time[0]<0||time[1]>duration||time[1]-time[0]<.03)fail(w+'.time','[start, end] of the blow in seconds, inside 0 to '+duration)
  if(!num(width)||width<=0||width>3)fail(w+'.width','above 0 and up to 3')
  const own=(v,k)=>{if(!Array.isArray(v)||v.length!==3||!v.every(num))fail(w+'.'+k,'expected [x, y, z] from the hand: x goes out of the fist, y up the forearm');return v}
  if((from===undefined)!==(to===undefined))fail(w,'from and to go together: the two ends of the blade')
  const n=Math.max(8,Math.min(48,Math.round((time[1]-time[0])*140))),points=[]
  for(let i=0;i<=n;i++){
    const {points:q,turns}=body.at(time[0]+(time[1]-time[0])*i/n),at=q[of]
    let a=at,b
    if(from){const g=turns[body.held[of]];a=add(at,turn(g,own(from,'from')));b=add(at,turn(g,own(to,'to')))}
    else{const out=add(at,q.chest.map(x=>-x)),far=Math.hypot(...out)||1;a=add(at,out.map(x=>-x/far*width/2));b=add(at,out.map(x=>x/far*width/2))}
    points.push([...a,...b].map(round))
  }
  if(Math.max(...points.map(x=>Math.hypot(x[3]-points[0][3],x[4]-points[0][4],x[5]-points[0][5])))<.05)fail(w+'.time',of+' does not move in this time')
  const out={...rest,points};times.set(out,time)
  return out
}
const times=new WeakMap()
// A trail stands where the body made it, is drawn by the blow and leaves from its start.
function trailActor(a,piece,duration){
  const time=piece.params&&times.get(piece.params)
  if(!time||!plain(a))return a
  const [t0,t1]=time,at=a.at??[t0,round(Math.min(duration,t1+.22))],move=!a.wipe&&Array.isArray(at)&&at.every(num)&&at[0]<=t0&&at[1]>=t1
  return {...a,at,anchor:a.anchor??'feet',...(move&&{wipe:[[t0,0],[t1,1]]}),...(move&&!a.erase&&at[1]>t1&&{erase:[[round(t0+(t1-t0)*.6),0],[at[1],1,'out']]})}
}
const add=(a,b)=>a.map((x,i)=>x+b[i])
const turn=(q,v)=>{const [x,y,z,s]=q,c=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],u=[x,y,z],t=c(u,v).map(k=>2*k);return add(add(v,t.map(k=>k*s)),c(u,t))}

// Straight up, straight down: never inside a very short time.
const ramp=(a,b,v,t)=>{const k=Math.min(t,(b-a)/3);return [[a,0,'linear'],[round(a+k),v,'inout'],[round(b-k),v,'linear'],[b,0,'inout']]}
const span=(v,w,{fail,duration})=>Array.isArray(v)&&v.length===2&&v.every(num)&&v[0]>=0&&v[1]>v[0]&&v[1]<=duration+1e-6?v:fail(w,'expected [start, end] inside 0 to '+duration)
function placed(on,w,t,{fail,anchors,route,ANCHORS}){
  if(!anchors.includes(on)||on==='path')fail(w,'must be '+anchors.filter(x=>x!=='path').join(', '))
  if(route.from&&ANCHORS.includes(on)&&on!=='hit'&&t<route.time[0]-1e-6)fail(w,'the shot leaves at '+route.time[0]+'s, and before that '+on+' has no place. Use '+route.from+', another part of the body, or feet')
  return on
}
function camera(list,scene){
  const {fail,known,keys,body}=scene
  if(!Array.isArray(list)||!list.length||list.length>24)fail('camera','expected a list of 1 to 24 shots')
  let last=0
  const shots=list.map((s,i)=>{
    const w='camera['+i+']'
    if(!plain(s))fail(w,'expected an object')
    known(s,['at','note','on','follow','aim','yaw','pitch','away','fov','roll','shake'],w)
    const at=span(s.at,w+'.at',scene)
    if(at[0]<last-1e-6)fail(w+'.at','starts before the last shot ends. The shots of the camera go one after the other')
    last=at[1]
    if(s.follow!==undefined&&typeof s.follow!=='boolean')fail(w+'.follow','expected true or false')
    const value=(k,d,low,high)=>{const v=keys(s[k],w+'.'+k,1,d,...at);if(v.some(q=>q[1]<low||q[1]>high))fail(w+'.'+k,'from '+low+' to '+high);return v}
    const shake=s.shake??.15
    if(!num(shake)||shake<0||shake>5)fail(w+'.shake','from 0 to 5')
    return {at,on:placed(s.on??(body?'chest':'hit'),w+'.on',at[0],scene),follow:s.follow??true,aim:keys(s.aim,w+'.aim',3,[0,0,0],...at),yaw:value('yaw',0,-1080,1080),pitch:value('pitch',6,-85,85),
      away:value('away',2.5,.25,80),fov:value('fov',40,5,120),roll:value('roll',0,-360,360),shake}
  })
  return {release:.4,shots}
}
function screen(list,scene){
  const {fail,known,keys,color}=scene
  if(!Array.isArray(list)||list.length>40)fail('screen','expected a list of up to 40 effects')
  const extra={dim:['color','rim'],grade:['saturation','contrast','brightness','color'],impact:['looks','every','level'],lines:['color','inner','count','seed','every','on'],flash:['color'],bars:['color'],title:['text','size','pos','color','spacing']}
  const number=(s,k,d,low,high,w)=>{const v=s[k]??d;if(!num(v)||v<low||v>high)fail(w+'.'+k,'from '+low+' to '+high);return v}
  const out=list.map((s,i)=>{
    let w='screen['+i+']'
    if(!plain(s)||!KINDS.includes(s.kind))fail(w,'kind must be '+KINDS.join(', '))
    w+=' '+s.kind;known(s,['kind','note','at','power',...extra[s.kind]],w)
    const at=span(s.at,w+'.at',scene),[a,b]=at,k=s.kind,top=k==='bars'?.4:1
    let power
    if(Array.isArray(s.power)){power=keys(s.power,w+'.power',1,1,...at);if(power.some(q=>q[1]<0||q[1]>top))fail(w+'.power','from 0 to '+top)}
    else{
      const v=number(s,'power',k==='bars'?.11:1,0,top,w)
      power=k==='flash'?[[a,v,'linear'],[b,0,'out']]:k==='bars'?ramp(a,b,v,.28):k==='dim'||k==='title'?ramp(a,b,v,.2):k==='grade'?ramp(a,b,v,.12):[[a,v,'linear']]
    }
    const c=(q,d)=>color(s[q]??d,w+'.'+q)
    const more={dim:()=>({color:c('color','#ffffff'),...(s.rim!==undefined&&{rim:c('rim')})}),grade:()=>({saturation:number(s,'saturation',0,-1,1,w),contrast:number(s,'contrast',0,-1,2,w),brightness:number(s,'brightness',0,-1,1,w),color:c('color','#ffffff')}),
      impact:()=>{
        const looks=s.looks??[['#050508','#ffffff'],['#ffffff','#050508'],['#050508','#ffffff']]
        if(!Array.isArray(looks)||!looks.length||looks.length>12||!looks.every(q=>Array.isArray(q)&&q.length===2))fail(w+'.looks','1 to 12 pairs [color of the dark parts, color of the light parts]. A light color first gives a negative')
        return {looks:looks.map((q,j)=>q.map(x=>color(x,w+'.looks['+j+']'))),every:number(s,'every',.034,.016,1,w),level:number(s,'level',.45,.05,.95,w)}
      },
      lines:()=>({color:c('color','#ffffff'),inner:number(s,'inner',.55,.1,2,w),count:Math.round(number(s,'count',60,6,160,w)),seed:Math.round(number(s,'seed',1,0,9999,w)),every:number(s,'every',.05,.02,1,w),on:placed(s.on??(scene.body?'chest':'hit'),w+'.on',a,scene)}),
      flash:()=>({color:c('color','#ffffff')}),bars:()=>({color:c('color','#000000')}),
      title:()=>{const pos=s.pos??[.5,.5];if(typeof s.text!=='string'||!s.text.trim()||s.text.length>60)fail(w+'.text','1 to 60 letters');if(!Array.isArray(pos)||pos.length!==2||!pos.every(x=>num(x)&&x>=0&&x<=1))fail(w+'.pos','[x, y] from 0 to 1, from the top left');return {text:s.text,size:number(s,'size',.09,.02,.5,w),pos,color:c('color','#ffffff'),spacing:number(s,'spacing',0,-.2,2,w)}}}[k]()
    return {kind:k,at,power,...more}
  })
  // Always drawn in the same order, whatever the order in the recipe.
  return out.map((s,i)=>[s,i]).sort((a,b)=>KINDS.indexOf(a[0].kind)-KINDS.indexOf(b[0].kind)||a[1]-b[1]).map(x=>x[0])
}

const wave=(t,k)=>Math.sin(97*t+1.7*k)*.5+Math.sin(151*t+4.1*k)*.3+Math.sin(61*t+2.3*k)*.35
// The camera at a moment, or null when the game keeps its own. place(anchor, time) gives a point of the effect.
function look(fx,t,place,sample){
  const s=fx.camera?.shots.find(s=>t>=s.at[0]&&t<s.at[1])
  if(!s)return null
  const P=add(place(s.on,s.follow?t:s.at[0]),sample(s.aim,t)),jolt=s.shake+fx.cues.reduce((n,c)=>c.at<=t?n+c.shake*1.2*Math.exp(-(t-c.at)*9):n,0)
  const y=(sample(s.yaw,t)+jolt*wave(t,1))*D,p=(sample(s.pitch,t)+jolt*wave(t,2))*D,r=sample(s.roll,t)+jolt*wave(t,3)*.6,dir=[Math.sin(y)*Math.cos(p),Math.sin(p),Math.cos(y)*Math.cos(p)]
  return {target:P,dir,away:sample(s.away,t),eye:add(P,dir.map(x=>x*sample(s.away,t))),fov:sample(s.fov,t),roll:r}
}
// The same as the columns of a picture. Outside the shots of the scene: a camera like the one of a game, behind the caster.
function lens(fx,t,place,sample){
  let v=look(fx,t,place,sample)
  if(!v){
    const P=add(place(fx.body?'chest':'hit',t),[.9,.15,0]),y=-62*D,p=16*D,dir=[Math.sin(y)*Math.cos(p),Math.sin(p),Math.cos(y)*Math.cos(p)]
    v={eye:add(P,dir.map(x=>x*3.1)),dir,fov:55,roll:0,game:true}
  }
  const z=v.dir,n=Math.hypot(z[2],z[0]),x=[z[2]/n,0,-z[0]/n],y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]],c=Math.cos(v.roll*D),s=Math.sin(v.roll*D)
  return {eye:v.eye,turn:[x.map((q,i)=>q*c+y[i]*s),y.map((q,i)=>q*c-x[i]*s),z],fov:v.fov,...(v.game&&{game:true})}
}
// What a person would notice in the film: a camera below the floor or inside the character, cuts too fast to read, flashes that hurt.
function advise(fx,place,sample,live){
  const out=[],shots=fx.camera?.shots??[]
  shots.forEach((s,i)=>{
    const long=s.at[1]-s.at[0];let low=0,near=0
    for(let k=0;k<=20;k++){
      const t=s.at[0]+long*Math.min(k/20,.999),v=look(fx,t,place,sample)
      if(v.eye[1]<.02)low=t
      if(live)for(const name of ['head','chest','hips'])if(Math.hypot(...add(live.at(t).points[name],v.eye.map(x=>-x)))<.2)near=t
    }
    if(low)out.push('camera['+i+'] goes below the floor near '+low.toFixed(2)+'s: less pitch, or aim higher')
    if(near)out.push('camera['+i+'] enters the character near '+near.toFixed(2)+'s: more away')
    if(long<.1)out.push('camera['+i+'] lasts '+long.toFixed(2)+'s: nobody sees less than 0.1s')
  })
  const total=shots.reduce((n,s)=>n+s.at[1]-s.at[0],0)
  if(total>6)out.push('the camera leaves the player for '+total.toFixed(1)+'s. In a fight keep it below 3s; longer only for a final move')
  const hard=(fx.screen??[]).filter(s=>s.kind==='flash'&&s.power.some(k=>k[1]>.4)||s.kind==='impact').flatMap(s=>s.kind==='flash'?[s.at[0]]:Array.from({length:Math.ceil(Math.min(s.looks.length,Math.ceil((s.at[1]-s.at[0])/s.every))/2)},(_,i)=>s.at[0]+i*2*s.every)).sort((a,b)=>a-b)
  for(let i=3;i<hard.length;i++)if(hard[i]-hard[i-3]<1){out.push('more than three flashes in one second near '+hard[i-3].toFixed(2)+'s: it can hurt people with photosensitive epilepsy');break}
  return out
}
module.exports={SHAPES,SOLID,BACK,LIGHTS,KINDS,flow,trail,trailActor,camera,screen,look,lens,advise}
