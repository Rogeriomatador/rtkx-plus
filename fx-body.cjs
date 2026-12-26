'use strict'
// The movement of the whole body. The recipe says where hips, hands and feet are at a few moments; this file solves
// the joints, moves the hips first and the hands last, keeps the feet planted, adds the shock of the blows, and
// writes few keys. Unit = height of the character. x = forward, y = up, z = right side of the character.
const D=Math.PI/180
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,k)=>a.map(x=>x*k),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),len=a=>Math.hypot(...a)
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=(a,or=[1,0,0])=>{const n=len(a);return n>1e-6?mul(a,1/n):or}
// Quaternions are [x, y, z, w].
const qmul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]]
const conj=q=>[-q[0],-q[1],-q[2],q[3]],axis=(v,deg)=>[...mul(v,Math.sin(deg*D/2)),Math.cos(deg*D/2)]
const turn=(q,v)=>{const u=q.slice(0,3),t=mul(cross(u,v),2);return add(add(v,mul(t,q[3])),cross(u,t))}
const blend=(a,b,k)=>{const s=dot(a,b)<0?-1:1;return unit(a.map((x,i)=>x+(b[i]*s-x)*k),[0,0,0,1])}
function frame(x,y,z){ // Columns to quaternion.
  const t=x[0]+y[1]+z[2]
  if(t>0){const s=Math.sqrt(t+1)*2;return [(y[2]-z[1])/s,(z[0]-x[2])/s,(x[1]-y[0])/s,s/4]}
  if(x[0]>y[1]&&x[0]>z[2]){const s=Math.sqrt(1+x[0]-y[1]-z[2])*2;return [s/4,(y[0]+x[1])/s,(z[0]+x[2])/s,(y[2]-z[1])/s]}
  if(y[1]>z[2]){const s=Math.sqrt(1+y[1]-x[0]-z[2])*2;return [(y[0]+x[1])/s,s/4,(z[1]+y[2])/s,(z[0]-x[2])/s]}
  const s=Math.sqrt(1+z[2]-x[0]-y[1])*2;return [(z[0]+x[2])/s,(z[1]+y[2])/s,s/4,(x[1]-y[0])/s]
}
// [forward, to the right, to the left around] in degrees.
const bend=v=>qmul(axis([0,1,0],v[2]),qmul(axis([0,0,1],-v[0]),axis([1,0,0],v[1])))

const SIZE={hips:.53,waist:.07,shoulder:[0,.19,.125],neck:.215,upper:.165,lower:.185,hip:[0,-.02,.055],thigh:.237,shin:.237,ankle:.045,toe:.1}
const REST={hips:[0,0,0],hipsTurn:[0,0,0],chest:[0,0,0],head:[0,0,0],handR:[.03,.45,.19],handL:[.03,.45,-.19],elbowR:[-.45,-.6,.7],elbowL:[-.45,-.6,-.7],footR:[-.02,0,.085,-12],footL:[.03,0,-.085,12],heelR:0,heelL:0,wristR:0,wristL:0,tremble:0}
const LIMIT={hips:3,hipsTurn:400,chest:80,head:80,handR:2.5,handL:2.5,elbowR:2,elbowL:2,footR:400,footL:400,heelR:80,heelL:80,wristR:90,wristL:90,tremble:3}
const LEAD={hips:.055,hipsTurn:.055,chest:.03,footR:.03,footL:.03,heelR:.03,heelL:.03} // The force comes from the floor.
const JOINTS=['hips','waist','neck','shoulderR','elbowR','wristR','shoulderL','elbowL','wristL','hipR','kneeR','ankleR','hipL','kneeL','ankleL']
const POINTS=['hips','chest','head','shoulderR','elbowR','handR','shoulderL','elbowL','handL','kneeR','footR','kneeL','footL']
const FIELDS=['at','note','ease',...Object.keys(REST)],EASES=['smooth','in','out']

function read(body,duration,fail){
  const num=x=>typeof x==='number'&&Number.isFinite(x),plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
  const known=(o,keys,w)=>{for(const k of Object.keys(o))if(!keys.includes(k))fail(w,'unknown field "'+k+'". Use '+keys.join(', '))}
  if(!plain(body))fail('body','expected an object')
  known(body,['note','poses','jolts','flow','settle'],'body')
  if(!Array.isArray(body.poses)||body.poses.length<3||body.poses.length>40)fail('body.poses','from 3 to 40 poses: prepare, act, recover')
  const flow=body.flow??1
  if(!num(flow)||flow<0||flow>2)fail('body.flow','from 0 (all at once) to 2')
  const settle=body.settle??1
  if(!num(settle)||settle<0||settle>2)fail('body.settle','from 0 (stops dead) to 2')
  const tracks=Object.fromEntries(Object.entries(REST).map(([k,v])=>[k,[[0,v,'smooth']]]))
  let last=-1,before=0
  body.poses.forEach((p,i)=>{
    const w='body.poses['+i+']'
    if(!plain(p))fail(w,'expected an object')
    known(p,FIELDS,w)
    if(!num(p.at)||p.at<=last&&i>0||p.at<0||p.at>duration)fail(w+'.at','seconds, growing, inside 0 to '+duration)
    last=p.at
    if(p.ease!==undefined&&!EASES.includes(p.ease))fail(w+'.ease','must be '+EASES.join(', ')+'. in: speeds up until it arrives, for a blow. out: starts fast and settles')
    for(const k of Object.keys(REST))if(p[k]!==undefined){
      const d=REST[k],v=p[k],n=Array.isArray(d)?d.length:0
      if(n?!(Array.isArray(v)&&(v.length===n||n===4&&v.length===3)&&v.every(num)):!num(v))fail(w+'.'+k,n?'expected '+(n===4?'[x, y, z] or [x, y, z, turn]':/Turn|chest|head/.test(k)?'[forward, right, turn left] in degrees':'[x, y, z]'):'expected a number')
      if(Math.max(...[v].flat().map(Math.abs))>LIMIT[k])fail(w+'.'+k,'too far. Positions are in heights of the character, turns in degrees')
      const value=n===4&&v.length===3?[...v,tracks[k].at(-1)[1][3]]:v
      // A foot stays planted until the pose before the one that moves it.
      if(k.startsWith('foot')&&before>tracks[k].at(-1)[0])tracks[k].push([before,tracks[k].at(-1)[1],'smooth'])
      if(p.at===0)tracks[k]=[[0,value,'smooth']];else tracks[k].push([p.at,value,p.ease??'smooth'])
    }
    before=p.at
  })
  const jolts=(body.jolts??[]).map((j,i)=>{
    const w='body.jolts['+i+']'
    if(!plain(j))fail(w,'expected {"at": seconds, "push": [x, y, z], "power": 1}')
    known(j,['at','push','power','note'],w)
    if(!num(j.at)||j.at<0||j.at>duration||!Array.isArray(j.push)||j.push.length!==3||!j.push.every(num)||len(j.push)<1e-6)fail(w,'expected {"at": seconds, "push": [x, y, z], "power": 1}')
    if(j.power!==undefined&&!(num(j.power)&&j.power>0&&j.power<=3))fail(w+'.power','above 0 and up to 3')
    return {at:j.at,push:mul(unit(j.push),j.power??1)}
  })
  return {tracks,jolts,flow,settle,end:last}
}

// A smooth curve through all keys that never passes beyond them. The speed goes on through a pose.
function curve(keys,t){
  if(t<=keys[0][0])return keys[0][1]
  if(t>=keys.at(-1)[0])return keys.at(-1)[1]
  const i=keys.findIndex(k=>k[0]>t),a=keys[i-1],b=keys[i],h=b[0]-a[0],x=(t-a[0])/h
  const slope=(p,q,c)=>(q[1][c]-p[1][c])/(q[0]-p[0])
  const through=(j,c)=>{ // Speed at key j.
    const p=keys[j-1],k=keys[j],n=keys[j+1]
    if(!p||!n)return 0
    if(k[2]==='in')return 0 // A blow stops there.
    const u=slope(p,k,c),v=slope(k,n,c)
    if(u*v<=0)return 0
    return 3*(n[0]-p[0])/((2*(n[0]-k[0])+k[0]-p[0])/u+(n[0]-k[0]+2*(k[0]-p[0]))/v)
  }
  const one=c=>{
    const s=slope(a,b,c)
    let m0=through(i-1,c),m1=through(i,c)
    if(b[2]==='in'){m0=Math.abs(m0)>Math.abs(s)?s:m0*.5;m1=2.4*s}
    if(b[2]==='out'){m0=2.6*s;m1=0}
    const x2=x*x,x3=x2*x
    return (2*x3-3*x2+1)*a[1][c]+(x3-2*x2+x)*h*m0+(3*x2-2*x3)*b[1][c]+(x3-x2)*h*m1
  }
  return a[1].map((_,c)=>one(c))
}
// The body as a spring: pushed at once, it swings back and settles.
const swing=(t,hz,soft)=>t<=0?0:Math.exp(-soft*hz*2*Math.PI*t)*Math.sin(hz*2*Math.PI*Math.sqrt(1-soft*soft)*t)
const noise=(t,seed)=>Math.sin(t*97+seed*1.7)*.5+Math.sin(t*151+seed*4.1)*.3+Math.sin(t*61+seed*2.3)*.35

function limb(from,to,a,b,pole,leg){
  const span=sub(to,from),far=Math.min(Math.max(len(span),Math.abs(a-b)+.02),(a+b)*.998),d=unit(span,[0,-1,0])
  let p=sub(pole,mul(d,dot(pole,d)))
  p=unit(p,unit(cross(d,[0,0,1]),[0,0,1]))
  const c=(a*a+far*far-b*b)/(2*a*far),s=Math.sqrt(Math.max(0,1-c*c))
  const joint=add(from,add(mul(d,a*c),mul(p,a*s))),end=add(from,mul(d,far))
  const z=leg?cross(d,p):cross(p,d),basis=v=>{const y=mul(unit(v),-1);return frame(cross(y,z),y,z)}
  return {joint,end,upper:basis(sub(joint,from)),lower:basis(sub(end,joint))}
}

// Nothing with weight stops dead. After a blow the hand, the trunk and the hips go on a little, come back and rest.
const LOOSE={handR:[3.2,.36,.075],handL:[2.9,.36,.06],chest:[2.7,.36,9],hipsTurn:[2.3,.4,7],hips:[2.2,.45,.035]} // Swings per second, how fast it dies, the most.
function loose(b){
  const out={}
  if(b.settle)for(const [k,[hz,soft,most]] of Object.entries(LOOSE)){
    const l=b.lists[k];out[k]=[]
    for(let i=1;i<l.length;i++)if(l[i][2]==='in'){
      const v=mul(sub(l[i][1],l[i-1][1]),2.4/(l[i][0]-l[i-1][0])/(2*Math.PI*hz)),n=len(v)
      if(n>1e-6)out[k].push([l[i][0],mul(v,most*(1-Math.exp(-n/most))/n*b.settle)])
    }
  }
  return out
}

// Everything at one moment: where the points are and how each part is turned.
function pose(b,t){
  const at=k=>{
    const keys=b.lists[k]
    const now=t+(LEAD[k]??0)*b.flow,v=curve(keys,now)
    return (b.after[k]??[]).reduce((v,[when,far])=>add(v,mul(far,swing(now-when,LOOSE[k][0],LOOSE[k][1]))),v)
  }
  const T=at('tremble')[0],shake=(s,k)=>mul([noise(t,s),noise(t,s+9),noise(t,s+17)],T*k)
  const shock=(hz,soft,late)=>b.jolts.reduce((v,j)=>add(v,mul(j.push,swing(t-j.at-late,hz,soft))),[0,0,0])
  const h=shock(2.3,.42,0),c=shock(2.8,.34,.015),n=shock(3.4,.32,.04),w=shock(3,.3,.03)
  const breath=Math.sin(t*2.6)
  const hips=add([0,SIZE.hips,0],add(at('hips'),[h[0]*.05,h[1]*.06-Math.abs(h[0])*.018,h[2]*.05]))
  const HQ=bend(add(at('hipsTurn'),[c[0]*5,c[2]*5,0]))
  const CQ=qmul(HQ,bend(add(at('chest'),add([c[0]*15+c[1]*-8+breath*.7,c[2]*15,0],shake(1,1.6)))))
  const waist=add(hips,turn(HQ,[0,SIZE.waist,0])),neck=add(waist,turn(CQ,[0,SIZE.neck,0]))
  // The eyes stay on the target while the body turns below.
  const look=bend(add(at('head'),add([n[0]*16,n[2]*14,0],shake(2,1.8))))
  const flat=turn(CQ,[1,0,0]),yaw=Math.atan2(-flat[2],flat[0])/D,ahead=Math.abs(yaw)>100?qmul(axis([0,1,0],yaw-Math.sign(yaw)*75),look):look
  const NQ=blend(CQ,ahead,.78)
  const out={hips:HQ,chest:CQ,head:NQ},p={hips,chest:add(waist,turn(CQ,[0,.12,0])),head:add(neck,turn(NQ,[.01,.1,0])),neck,waist}
  for(const [S,z] of [['R',1],['L',-1]]){
    const flip=v=>[v[0],v[1],v[2]*z]
    const shoulder=add(waist,turn(CQ,flip(SIZE.shoulder)))
    const hand=add(at('hand'+S),add(shake(z+4,.012),[w[0]*.05,w[1]*.04,w[2]*.05]))
    const arm=limb(shoulder,hand,SIZE.upper,SIZE.lower,turn(CQ,at('elbow'+S)),false)
    out['upper'+S]=arm.upper;out['lower'+S]=arm.lower;out['hand'+S]=qmul(arm.lower,axis([0,0,1],at('wrist'+S)[0]))
    p['shoulder'+S]=shoulder;p['elbow'+S]=arm.joint;p['hand'+S]=arm.end
    const f=at('foot'+S),yawF=axis([0,1,0],f[3]),hip=add(hips,turn(HQ,flip(SIZE.hip)))
    // The heel rises by itself when the leg does not reach the floor.
    let heel=at('heel'+S)[0],ankle,FQ
    for(let i=0;;i++){
      FQ=qmul(yawF,axis([0,0,1],-heel))
      ankle=add(f.slice(0,3),add(turn(yawF,[SIZE.toe,0,0]),turn(FQ,[-SIZE.toe,SIZE.ankle,0])))
      if(len(sub(ankle,hip))<=(SIZE.thigh+SIZE.shin)*.998||heel>=65||i>70)break
      heel+=1
    }
    const leg=limb(hip,ankle,SIZE.thigh,SIZE.shin,add(turn(yawF,[1,0,0]),mul(turn(HQ,[1,0,0]),.6)),true)
    out['thigh'+S]=leg.upper;out['shin'+S]=leg.lower;out['foot'+S]=FQ
    p['hip'+S]=hip;p['knee'+S]=leg.joint;p['ankle'+S]=leg.end;p['foot'+S]=sub(leg.end,[0,SIZE.ankle,0])
  }
  return {points:p,turns:out}
}
const HELD={hips:'hips',chest:'chest',head:'head',...Object.fromEntries(['R','L'].flatMap(S=>[['shoulder','upper'],['elbow','lower'],['hand','hand'],['knee','shin'],['foot','foot']].map(([a,b])=>[a+S,b+S])))}
const PARENT={waist:['hips','chest'],neck:['chest','head'],shoulderR:['chest','upperR'],elbowR:['upperR','lowerR'],wristR:['lowerR','handR'],shoulderL:['chest','upperL'],elbowL:['upperL','lowerL'],wristL:['lowerL','handL'],hipR:['hips','thighR'],kneeR:['thighR','shinR'],ankleR:['shinR','footR'],hipL:['hips','thighL'],kneeL:['thighL','shinL'],ankleL:['shinL','footL']}

// Few keys: only the moments that a straight line between the others would miss.
function thin(rows,limit,miss,mix){
  const keep=new Set([0,rows.length-1]),stack=[[0,rows.length-1]]
  while(stack.length){
    const [a,b]=stack.pop();let worst=limit,at=-1
    for(let i=a+1;i<b;i++){const e=miss(rows[i][1],mix(rows[a][1],rows[b][1],(rows[i][0]-rows[a][0])/(rows[b][0]-rows[a][0])));if(e>worst){worst=e;at=i}}
    if(at>=0){keep.add(at);stack.push([a,at],[at,b])}
  }
  return [...keep].sort((a,b)=>a-b).map(i=>rows[i])
}
const angle=(a,b)=>2*Math.acos(Math.min(1,Math.abs(dot(a,b))))/D,line=(a,b,k)=>a.map((x,i)=>x+(b[i]-x)*k)

function bake(body,duration,fail){
  const b=read(body,duration,fail)
  b.lists=Object.fromEntries(Object.entries(b.tracks).map(([k,l])=>[k,l.map(([t,v,e])=>[t,[v].flat(),e])]))
  b.after=loose(b)
  const end=Math.min(duration,b.end),count=Math.max(2,Math.round(end*60)),times=Array.from({length:count+1},(_,i)=>end*i/count)
  const all=times.map(t=>pose(b,t)),r=(n,k)=>Math.round(n*k)/k
  const spin=list=>{for(let i=1;i<list.length;i++)if(dot(list[i][1],list[i-1][1])<0)list[i][1]=mul(list[i][1],-1);return thin(list,1,angle,blend).map(([t,q])=>[r(t,1e3),q.map(x=>r(x,1e3))])}
  const joints={},points={}
  joints.hips=spin(all.map((p,i)=>[times[i],p.turns.hips]))
  for(const [j,[from,to]] of Object.entries(PARENT))joints[j]=spin(all.map((p,i)=>[times[i],qmul(conj(p.turns[from]),p.turns[to])]))
  for(const j of ['wristR','wristL'])if(joints[j].every(k=>angle(k[1],[0,0,0,1])<1))delete joints[j]
  // Six parts for the older Roblox body: one torso, straight arms and legs.
  const torso=p=>blend(p.turns.hips,p.turns.chest,.75),six={torso:spin(all.map((p,i)=>[times[i],torso(p)])),neck:spin(all.map((p,i)=>[times[i],qmul(conj(torso(p)),p.turns.head)]))}
  for(const S of ['R','L'])for(const [name,a,c,half] of [['arm','shoulder','hand','upper'],['leg','hip','ankle','thigh']])six[name+S]=spin(all.map((p,i)=>{
    const y=mul(unit(sub(p.points[c+S],p.points[a+S])),-1),side=turn(p.turns[half+S],[0,0,1]),z=unit(sub(side,mul(y,dot(side,y))),[0,0,1])
    return [times[i],qmul(conj(torso(p)),frame(cross(y,z),y,z))]}))
  const low=p=>Math.min(...['R','L'].flatMap(S=>[0,SIZE.toe].map(x=>add(p.points['ankle'+S],turn(p.turns['foot'+S],[x,-SIZE.ankle,0]))[1])))
  const path=(f,limit)=>thin(all.map((p,i)=>[times[i],f(p)]),limit,(a,c)=>len(sub(a,c)),line).map(([t,v])=>[r(t,1e3),v.map(x=>r(x,1e4))])
  const move=path(p=>sub(p.points.hips,[0,SIZE.hips,0]),.0015)
  const lift=thin(all.map((p,i)=>[times[i],[low(p)]]),.004,(a,c)=>Math.abs(a[0]-c[0]),line).map(([t,v])=>[r(t,1e3),r(v[0],1e4)])
  for(const k of POINTS)points[k]=path(p=>p.points[k],.005)
  // How a part of the body is turned, for what it holds.
  const turns=k=>spin(all.map((p,i)=>[times[i],p.turns[HELD[k]]]))
  return {turns,held:HELD,data:{end:r(end,1e4),move,...(lift.some(k=>k[1]>.004)&&{lift}),joints,six,points},at:t=>pose(b,Math.min(Math.max(t,0),end)),warn:check(b,all,times)}
}
// What the eye would notice: a hand that cannot get there, a foot that slides, a body that stands still.
function check(b,all,times){
  const out=[]
  for(const S of ['R','L']){
    for(const [t,v] of b.lists['hand'+S].slice(1)){const p=pose(b,t).points,miss=len(sub(v,p['hand'+S]));if(miss>.05)out.push('hand'+S+' at '+t+'s is '+miss.toFixed(2)+' out of reach: move the hips or the chest too')}
    const f=b.lists['foot'+S];for(let i=1;i<all.length;i++){const a=curve(f,times[i]),z=curve(f,times[i-1]);if(a[1]<.004&&z[1]<.004&&len(sub(a.slice(0,3),z.slice(0,3)))*60>.9){out.push('foot'+S+' slides on the floor near '+times[i].toFixed(2)+'s: lift it in a pose between');break}}
  }
  const size=k=>Math.max(...b.lists[k].map(x=>len(sub(x[1],b.lists[k][0][1]))))
  if(size('hips')<.03)out.push('the hips stay still: the force of a blow comes from them')
  if(size('hipsTurn')<5&&size('chest')<8)out.push('the trunk stays still: turn it back before the blow and forward with it')
  const lazy=['handL','handR'].filter(k=>size(k)<.05);if(lazy.length)out.push(lazy.join(' and ')+' stays still: the other arm balances the body')
  if(size('footR')<.03&&size('footL')<.03)out.push('no step: a foot that moves gives weight, when the ability allows it')
  return out
}
// The parts of the preview doll: name, place and turn of each.
function doll(p){
  const {points:q,turns:r}=p,out=[['hips',q.hips,r.hips],['chest',q.waist,r.chest],['head',q.neck,r.head]]
  for(const S of ['R','L']){
    out.push(['upper'+S,q['shoulder'+S],r['upper'+S]],['lower'+S,q['elbow'+S],r['lower'+S]],['hand'+S,add(q['elbow'+S],turn(r['lower'+S],[0,-.14,0])),r['hand'+S]])
    out.push(['thigh'+S,q['hip'+S],r['thigh'+S]],['shin'+S,q['knee'+S],r['shin'+S]],['foot'+S,q['ankle'+S],r['foot'+S]])
  }
  return out
}
module.exports={doll,bake,JOINTS,POINTS,SIZE,FIELDS,qmul,conj,turn,blend,curve}
