'use strict'
// Effects from a reference image. One recipe describes the pieces and the timeline; Blender builds the
// pieces and the preview, and the same compiled timeline drives Roblox and Godot.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process')
const bodies=require('./fx-body.cjs'),models=require('./fx-scene.cjs')
const HERE=path.join(__dirname,'fx'),SHAPES=[...models.SHAPES,'core','shell','halo','ribbon','orbit','arc','slash','hoop','ring','flare','burst','tail','bow','rock','crystal','kite','cracks','crescent','disc','bolt','flame','puff','beam','seal','cluster','swirl','thread','blaze','prism','shard','dust']
const SOLID=new Set([...models.SOLID,'core','rock','crystal','cluster','prism','shard']),EASES=['linear','in','out','inout','back','step'],ANCHORS=['cast','ball','hit','path','ground'],FACES=['none','camera','x','y']
const PALETTE={white:'#f4fdfe',pale:'#b5f5fd',cyan:'#68dffc',sky:'#42c6fc',blue:'#2ca8fa',deep:'#1d70e5',glow:'#1869b7',gap:'#1d62ab',band:'#528edc',bandLight:'#66abee',bandDark:'#4172ba',bandPale:'#8ec8f3',rockLit:'#5d6b94',rockDark:'#273452',crack:'#0b1020',background:'#151c29',floor:'#28364f'}
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const num=x=>typeof x==='number'&&Number.isFinite(x)
const round=x=>Math.round(x*1e5)/1e5
const hex=s=>[1,3,5].map(i=>round(parseInt(s.slice(i,i+2),16)/255))
function random(seed){let a=(seed*2654435761)>>>0;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}}

// The options of each shape come from its Python signature, so there is one list to keep.
let signatures
function options(shape){
  if(!signatures){
    const text=['fx_shapes.py','fx_models.py'].map(f=>fs.readFileSync(path.join(__dirname,'blender',f),'utf8').replace(/\r/g,'')).join('\n\n')
    signatures=Object.fromEntries(SHAPES.map(s=>{
      const m=text.match(new RegExp('^def '+s+'\\(pal(?:, )?([\\s\\S]*?)\\):\\n(?:    \"\"\"([\\s\\S]*?)\"\"\")?','m')),line=m[1].replace(/\s+/g,' ')
      const kinds=Object.fromEntries([...line.matchAll(/(\w+)=(\(\(|'|True|False|-?[\d.]+)/g)].map(([,k,v])=>[k,v==='(('?'rows':v==="'"?'color':/^[TF]/.test(v)?'flag':v.includes('.')?'number':'count']))
      const body=name=>text.slice(text.indexOf('\ndef '+name+'(')).split(/\n(?=\n\n)/)[0]
      const code=body(s)+['ramped','gem'].filter(f=>body(s).includes(f+'(')).map(body).join(''),colors=Object.keys(PALETTE).filter(c=>code.includes("'"+c+"'"))
      return [s,{line,kinds,colors,note:(m[2]??'').replace(/\s+/g,' ')}]
    }))
  }
  return signatures[shape]
}

function compile(r,{empty=false}={}){
  const fail=(where,why)=>{throw Error('Recipe '+where+': '+why)}
  const known=(o,keys,where)=>{for(const k of Object.keys(o))if(!keys.includes(k))fail(where,'unknown field "'+k+'". Use '+keys.join(', '))}
  if(!plain(r))fail('file','expected a JSON object')
  known(r,['name','note','duration','path','palette','pieces','actors','cues','shots','cuts','body','camera','screen','kind'],'top level')
  if(r.kind!==undefined&&r.kind!=='aura')fail('kind','expected aura')
  if(r.kind==='aura'&&(r.body||r.camera||r.screen||r.cues?.length||JSON.stringify(r.path?.cast)!=='[0,0,0]'||JSON.stringify(r.path?.hit)!=='[0,0,0]'||r.path?.arc||r.path?.from))fail('aura','cosmetic only: no body, camera, screen, cues or travel')
  for(const k of ['actors','cues','shots'])if(r[k]!==undefined&&!Array.isArray(r[k]))fail(k,'expected a list')
  const colors=(o,where)=>{if(o===undefined)return;if(!plain(o))fail(where,'expected colors by name');known(o,Object.keys(PALETTE),where)}
  let body
  // Every mistake is told at once, so a long recipe does not need one run for each.
  const wrong=[],each=fn=>{try{fn()}catch(e){wrong.push(e.message)}}
  each(()=>colors(r.palette,'palette'))
  if(typeof r.name!=='string'||!/^[A-Z][A-Za-z0-9]{0,39}$/.test(r.name))fail('name','use letters and digits, starting with a capital, such as AzureOrb')
  if(['fxplayer','fxaura','fxbody','fxcinema'].includes(r.name.toLowerCase()))fail('name','reserved runtime script name (FxPlayer, FxAura, FxBody, FxCinema)')
  if(!num(r.duration)||r.duration<=0||r.duration>30)fail('duration','seconds from 0 to 30')
  const vec=(v,where,d)=>v===undefined?d:Array.isArray(v)&&v.length===3&&v.every(num)?v:fail(where,Array.isArray(v)&&Array.isArray(v[0])&&/^actors/.test(where)?'this field does not take keys. Keys go in pos, rot, scale, alpha, tint, wipe and erase':'expected [x, y, z]')
  const palette={...PALETTE,...r.palette}
  const code=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)
  for(const [k,v] of Object.entries(palette))if(!code(v))each(()=>{palette[k]=PALETTE[k]??'#ffffff';fail('palette.'+k,'expected "#rrggbb"')})
  const color=(v,where)=>(typeof v==='string'&&Object.hasOwn(palette,v)?palette[v]:null)??(code(v)?v:fail(where,'unknown color '+JSON.stringify(v)))
  each(()=>{if(r.body!==undefined)body=bodies.bake(r.body,r.duration,fail)})
  const anchors=body?[...ANCHORS,'feet',...bodies.POINTS]:ANCHORS
  const route={cast:[0,.6,0],hit:[3,0,0],time:[0,0],arc:0}
  each(()=>{
    const travel=r.path??{}
    if(!plain(travel))fail('path','expected an object')
    known(travel,['cast','hit','time','arc','from'],'path')
    if(travel.from!==undefined&&!(body&&bodies.POINTS.includes(travel.from)&&travel.cast===undefined))fail('path.from','a part of the body ('+bodies.POINTS.join(', ')+'), with body and without cast')
    // With a body, the shot leaves the real hand at the moment it opens.
    const hand=body&&travel.cast===undefined?body.at(num(travel.time?.[0])?travel.time[0]:0).points[travel.from??'handR'].map(round):route.cast
    const cast=vec(travel.cast,'path.cast',hand),hit=vec(travel.hit,'path.hit',body?[4,0,cast[2]]:route.hit),time=travel.time??route.time,arc=travel.arc??0
    if(!Array.isArray(time)||time.length!==2||!time.every(num)||time[1]<time[0])fail('path.time','expected [start, end] in seconds')
    if(!num(arc))fail('path.arc','expected a number')
    // The game turns the effect so that x points to the target. A recipe that shoots elsewhere would look right only here.
    if(!body&&(hit[0]<cast[0]||hit[2]!==cast[2])||body&&hit[0]<=0)fail('path.hit','the shot goes along +x: hit x not below cast x, and the same z. To see it from another side, use the yaw of the shot')
    Object.assign(route,{cast,hit,time,arc},body&&travel.cast===undefined&&{from:travel.from??'handR'})
  })

  const pieces={}
  if(!plain(r.pieces)||!Object.keys(r.pieces).length)fail('pieces','add at least one piece')
  for(const [name,p] of Object.entries(r.pieces))each(()=>{
    if(!/^[A-Za-z][A-Za-z0-9]{0,30}$/.test(name))fail('pieces.'+name,'names use letters and digits only')
    if(!plain(p)||!SHAPES.includes(p.shape))fail('pieces.'+name,'shape must be one of '+SHAPES.join(', '))
    let {shape,palette:own,versions=1,flow,...params}=p
    const light=flow===undefined?null:models.flow(flow,'pieces.'+name+'.flow',{fail,known,color:(v,w)=>hex(color(v,w))})
    if(shape==='trail')params=models.trail(params,'pieces.'+name,{fail,body,duration:r.duration})
    if(!Number.isInteger(versions)||versions<1||versions>8||versions>1&&!('seed' in options(shape).kinds))fail('pieces.'+name+'.versions','2 to 8 drawings of a shape that has a seed')
    const {kinds}=options(shape)
    known(params,Object.keys(kinds),'pieces.'+name)
    for(const [k,v] of Object.entries(params)){
      const w='pieces.'+name+'.'+k
      if(kinds[k]==='color')color(v,w)
      else if(kinds[k]==='flag'){if(typeof v!=='boolean')fail(w,'expected true or false')}
      else if(kinds[k]==='rows'){if(!Array.isArray(v)||v.length>64||!v.every(q=>Array.isArray(q)&&q.length===options(shape).line.split(k+'=((')[1].split(')')[0].split(',').length&&q.every(num)))fail(w,'expected a list of number rows, as in rtkx fx shapes '+shape)}
      else if(!num(v)||Math.abs(v)>1000)fail(w,'expected a number up to 1000')
      else if(kinds[k]==='count'&&(!Number.isInteger(v)||v<0||k!=='seed'&&v>400))fail(w,'expected a whole number from 0 to 400')
      else if(k==='detail'&&(v<.2||v>2))fail(w,'expected a number from 0.2 to 2')
    }
    colors(own,'pieces.'+name+'.palette')
    for(const [k,v] of Object.entries(own??{}))color(v,'pieces.'+name+'.palette.'+k)
    for(let k=0;k<versions;k++)pieces[name+(k?'V'+k:'')]={shape,params:k?{...params,seed:(params.seed??1)+k}:params,solid:SOLID.has(shape)&&!light?.cut,add:shape==='halo',...(models.BACK.has(shape)&&{back:true}),...(light&&{flow:light}),...(own&&{palette:Object.fromEntries(Object.entries(own).map(([k,v])=>[k,color(v)]))})}
  })

  const keys=(v,where,size,d,t0,t1)=>{
    if(v===undefined)return [[t0,d,'linear']]
    const one=(x,w)=>size===3?(num(x)?[x,x,x]:vec(x,w)):size==='color'?hex(color(x,w)):num(x)?x:fail(w,'expected a number')
    if(!Array.isArray(v)||!Array.isArray(v[0]))return [[t0,one(v,where),'linear']]
    let last=-Infinity
    return v.map((k,i)=>{
      const w=where+'['+i+']'
      if(!Array.isArray(k)||k.length<2||k.length>3||!num(k[0]))fail(w,'expected [time, value, ease]')
      if(k[0]<last)fail(w,'times must not go back')
      if(k[0]<t0-1e-6||k[0]>t1+1e-6)fail(w,'time '+k[0]+' is outside this actor ('+t0+' to '+t1+')')
      if(k[2]!==undefined&&!EASES.includes(k[2]))fail(w,'ease must be '+EASES.join(', '))
      last=k[0]
      return [k[0],one(k[1],w),k[2]??'linear']
    })
  }
  const actors=[],wiped=new Set()
  if(!Array.isArray(r.actors)||!r.actors.length)fail('actors','add at least one actor')
  r.actors.forEach((a,n)=>each(()=>{
    const w='actors['+n+']'+(typeof a?.piece==='string'?' '+a.piece:'')
    if(!plain(a))fail(w,'expected an object')
    known(a,['piece','note','at','anchor','along','face','pos','shift','rot','spin','scale','alpha','wipe','erase','tint','vel','drag','gravity','bias','stretch','scatter','to','every','hold'],w)
    if(typeof a.piece!=='string'||!Object.hasOwn(r.pieces,a.piece))fail(w,'unknown piece '+JSON.stringify(a.piece)+'. Pieces: '+Object.keys(r.pieces).join(', '))
    a=models.trailActor(a,pieces[a.piece]??{},r.duration)
    const at=a.at??[0,r.duration]
    if(!Array.isArray(at)||at.length!==2||!at.every(num)||at[0]<0||at[1]<=at[0]||at[1]>r.duration+1e-6)fail(w+'.at','expected [start, end] inside 0 to '+r.duration)
    if(a.anchor!==undefined&&!anchors.includes(a.anchor))fail(w+'.anchor','must be '+anchors.join(', ')+(body?'':'. Parts such as handR need a body'))
    if(a.to!==undefined&&(!anchors.includes(a.to)||a.to==='path'||a.to===(a.anchor??'cast')&&!a.pos||a.stretch||a.face||a.scatter))fail(w+'.to','another anchor: the piece stretches from one to the other. Goes without face, stretch and scatter')
    const drawings=[a.piece,...Array.from({length:7},(_,k)=>a.piece+'V'+(k+1)).filter(p=>Object.hasOwn(pieces,p))]
    if(a.every!==undefined&&!(num(a.every)&&a.every>=.02&&drawings.length>1&&!a.vel&&!a.gravity&&!a.spin))fail(w+'.every','seconds (0.02 or more) for each drawing of a piece with versions, without vel, gravity or spin')
    if(a.face!==undefined&&!FACES.includes(a.face))fail(w+'.face','must be '+FACES.join(', '))
    if(a.anchor==='path'&&a.along===undefined||a.along!==undefined&&!(['path','ground'].includes(a.anchor)&&num(a.along)&&a.along>=0&&a.along<=1))fail(w+'.along','anchor "path" needs along from 0 (cast) to 1 (hit). "ground" may have it, to stay on the floor there')
    // In the game the shot has no fixed place before it leaves the hand.
    if(route.from)for(const k of ['anchor','to'])if(ANCHORS.includes(a[k]??(k==='anchor'?'cast':'hit'))&&a[k]!=='hit'&&!(k==='to'&&a.to===undefined)&&a.at?.[0]<route.time[0]-1e-6)fail(w+'.'+k,'the shot leaves at '+route.time[0]+'s, and before that '+(a[k]??'cast')+' has no place. Use '+route.from+', another part of the body, or feet (where the character stands)')
    if(a.hold!==undefined&&!(a.hold===true&&body&&bodies.POINTS.includes(a.anchor)&&!a.face&&!a.to&&!a.stretch))fail(w+'.hold','true for a piece held by a part of the body: anchor '+bodies.POINTS.join(', ')+', without face, to and stretch')
    if(a.stretch!==undefined&&typeof a.stretch!=='boolean')fail(w+'.stretch','expected true or false')
    if(a.stretch&&a.face==='camera')fail(w+'.stretch','use face x or none')
    if(a.drag<0)fail(w+'.drag','must not be negative')
    const moves=v=>Array.isArray(v)&&Array.isArray(v[0])
    if(a.gravity<0)fail(w+'.gravity','must not be negative')
    if(a.gravity&&moves(a.pos))fail(w+'.pos','gravity goes with a fixed pos and vel')
    if(a.spin&&moves(a.rot))fail(w+'.rot','use spin or keys in rot, not both')
    const slide=moves(a.pos)?keys(a.pos,w+'.pos',3,null,...at):null,roll=moves(a.rot)?keys(a.rot,w+'.rot',3,null,...at):null
    for(const k of ['gravity','bias','drag'])if(a[k]!==undefined&&!num(a[k]))fail(w+'.'+k,'expected a number')
    const emit=x=>{
      if(!a.every){actors.push(x);return}
      const long=x.at[1]-x.at[0],n=Math.max(1,Math.round(long/a.every)),tail=x.piece.slice(a.piece.length)
      for(let k=0;k<n;k++){
        const piece=drawings[k%drawings.length]+tail
        pieces[piece]??={...pieces[drawings[k%drawings.length]],...(tail&&{mirror:tail.slice(1)})}
        for(const q of ['wipe','erase'])if(x[q])wiped.add(piece)
        actors.push({...x,piece,at:[round(x.at[0]+long*k/n),round(x.at[0]+long*(k+1)/n)]})
      }
    }
    const base={piece:a.piece,at,anchor:a.anchor??'cast',...(a.to&&{to:a.to}),...(a.along!==undefined&&{along:a.along}),face:a.face??'none',pos:slide?slide[0][1]:vec(a.pos,w+'.pos',[0,0,0]),shift:vec(a.shift,w+'.shift',[0,0,0]),
      rot:roll?roll[0][1]:vec(a.rot,w+'.rot',[0,0,0]),spin:vec(a.spin,w+'.spin',[0,0,0]),vel:vec(a.vel,w+'.vel',[0,0,0]),gravity:a.gravity??0,bias:a.bias??0,...(a.drag&&{drag:a.drag}),...(a.stretch&&{stretch:true}),...(a.hold&&{hold:true}),...(slide&&{slide}),...(roll&&{roll}),
      scale:keys(a.scale,w+'.scale',3,[1,1,1],...at),alpha:keys(a.alpha,w+'.alpha',1,1,...at),tint:keys(a.tint,w+'.tint','color',[1,1,1],...at)}
    let mirror=''
    for(const [i,q] of ['x','y','z'].entries()){
      const side=new Set(base.scale.map(k=>Math.sign(k[1][i])).filter(Boolean))
      if(side.size>1)fail(w+'.scale',q+' changes sign. A mirrored piece stays mirrored')
      if(side.has(-1))mirror+=q
    }
    if(mirror){
      base.piece=a.piece+'_'+mirror
      pieces[base.piece]??={...pieces[a.piece],mirror}
      base.scale=base.scale.map(([t,v,e])=>[t,v.map(Math.abs),e])
    }
    for(const k of ['wipe','erase'])if(a[k]!==undefined){base[k]=keys(a[k],w+'.'+k,1,0,...at);wiped.add(base.piece)}
    const s=a.scatter
    if(s===undefined){emit(base);return}
    if(!plain(s))fail(w+'.scatter','expected an object')
    known(s,['count','seed','angle','radius','speed','size','delay','depth','spin','life','area','turn'],w+'.scatter')
    if(s.turn!==undefined&&typeof s.turn!=='boolean')fail(w+'.scatter.turn','expected true or false')
    const area=vec(s.area,w+'.scatter.area',[0,0,0])
    if(!Number.isInteger(s.count)||s.count<1||s.count>60)fail(w+'.scatter.count','from 1 to 60')
    const next=random(s.seed??n+1),range=(v,d,k)=>{const q=v===undefined?d:num(v)?[v,v]:v;if(!Array.isArray(q)||q.length!==2||!q.every(num))fail(w+'.scatter.'+k,'expected a number or [min, max]');return q}
    const pick=q=>q[0]+(q[1]-q[0])*next()
    const angle=range(s.angle,[0,360],'angle'),radius=range(s.radius,[0,0],'radius'),speed=range(s.speed,[0,0],'speed'),size=range(s.size,[1,1],'size'),
      delay=range(s.delay,[0,0],'delay'),depth=range(s.depth,[0,0],'depth'),spin=range(s.spin,[0,0],'spin'),life=range(s.life,[1,1],'life')
    if(Math.min(...size)<0)fail(w+'.scatter.size','must not be negative. A negative scale mirrors')
    if(Math.min(...delay)<0)fail(w+'.scatter.delay','must not be negative')
    if(Math.min(...life)<=0||Math.max(...life)>1)fail(w+'.scatter.life','a part of the actor time, above 0 and up to 1')
    for(let i=0;i<s.count;i++){
      // Spread evenly, then jitter: random angles alone leave holes and clumps.
      const deg=angle[0]+(angle[1]-angle[0])*(i+.15+.7*next())/s.count,rad=deg*Math.PI/180,dir=[Math.cos(rad),Math.sin(rad),pick(depth)]
      const q=pick(radius),v=pick(speed),k=pick(size),late=pick(delay),t0=at[0]+late,long=(at[1]-at[0]-late)*pick(life)
      if(t0>=at[1]-.02)fail(w+'.scatter.delay','longer than the actor')
      const move=list=>list.map(([t,x,e])=>[round(t0+(t-at[0])/(at[1]-at[0])*long),x,e])
      const turn=pick(spin),lost=s.area?area.map(x=>x*(next()-.5)):area,from=x=>x.map((y,j)=>round(y+dir[j]*q+lost[j])),aim=s.turn===false?0:deg
      emit({...base,at:[round(t0),round(t0+long)],pos:from(base.pos),vel:base.vel.map((x,j)=>round(x+dir[j]*v)),
        rot:[base.rot[0],base.rot[1],round(base.rot[2]+aim)],spin:spin[0]||spin[1]?[round(turn),round(turn*.7),round(turn*.4)]:base.spin,
        scale:move(base.scale).map(([t,x,e])=>[t,x.map(y=>round(y*k)),e]),alpha:move(base.alpha),tint:move(base.tint),
        ...(slide&&{slide:move(slide).map(([t,x,e])=>[t,from(x),e])}),...(roll&&{roll:move(roll).map(([t,x,e])=>[t,[x[0],x[1],round(x[2]+aim)],e])}),
        ...(base.wipe&&{wipe:move(base.wipe)}),...(base.erase&&{erase:move(base.erase)})})
    }
  }))
  const cues=[],shots=[]
  ;(r.cues??[]).forEach((c,i)=>each(()=>{
    if(!plain(c)||!num(c.at)||typeof c.name!=='string'||!/^[A-Za-z]\w{0,30}$/.test(c.name))fail('cues['+i+']','expected {"at": seconds, "name": "Impact"}')
    known(c,['at','name','shake'],'cues['+i+']')
    if(c.at<0||c.at>r.duration)fail('cues['+i+'].at','outside the effect (0 to '+r.duration+')')
    if(c.shake!==undefined&&!num(c.shake))fail('cues['+i+'].shake','expected a number')
    cues.push({at:c.at,name:c.name,shake:c.shake??0})
  }))
  cues.sort((a,b)=>a.at-b.at)
  const base=p=>p.split('_')[0].replace(/V[1-7]$/,m=>Object.hasOwn(r.pieces,p.split('_')[0])?m:''),broken=wrong.length>0
  ;(r.shots??[]).forEach((s,i)=>each(()=>{
    let w='shots['+i+']'
    if(!plain(s))fail(w,'expected an object')
    if(typeof s.name==='string')w+=' '+s.name
    known(s,['name','time','look','height','pitch','yaw','size','floor','ref','ignore','only','camera'],w)
    if(typeof s.name!=='string'||!/^[a-z][a-z0-9-]{0,30}$/.test(s.name))fail(w+'.name','start with a small letter, then small letters, digits and -')
    if(s.camera!==undefined&&typeof s.camera!=='boolean')fail(w+'.camera','true: seen through the camera of the scene, with the effects of the screen')
    if(s.camera&&!num(s.height))s={height:2.6,...s}
    if(!num(s.time)||!num(s.height)||s.height<=0)fail(w,'time and height are required')
    if(s.time<0||s.time>=r.duration)fail(w+'.time',s.time+' is outside the effect (0 to '+r.duration+')')
    if(s.floor!==undefined&&typeof s.floor!=='boolean')fail(w+'.floor','expected true or false. The color is palette.floor')
    for(const k of ['pitch','yaw'])if(s[k]!==undefined&&!num(s[k]))fail(w+'.'+k,'expected degrees')
    if(s.ref!==undefined&&!(Array.isArray(s.ref)&&s.ref.length===4&&s.ref.every(num)&&s.ref[2]>s.ref[0]&&s.ref[3]>s.ref[1]))fail(w+'.ref','expected [x0, y0, x1, y1] in reference pixels')
    if(s.ignore!==undefined&&!(s.ref&&Array.isArray(s.ignore)&&s.ignore.every(b=>Array.isArray(b)&&b.length===4&&b.every(num))))fail(w+'.ignore','expected a list of [x0, y0, x1, y1] and a ref')
    if(s.only!==undefined&&!(Array.isArray(s.only)&&s.only.every(p=>typeof p==='string'&&Object.hasOwn(r.pieces,p))))fail(w+'.only','expected a list of pieces')
    const size=s.size??(s.ref?[s.ref[2]-s.ref[0],s.ref[3]-s.ref[1]]:[640,480])
    if(!Array.isArray(size)||size.length!==2)fail(w+'.size','expected [width, height]')
    if(!size.every(x=>Number.isInteger(x)&&x>=32&&x<=2048))fail(w+(s.size?'.size':'.ref'),'the picture is '+size.join(' by ')+'. Each side must be a whole number from 32 to 2048 pixels')
    if(!broken&&!empty&&!body&&!actors.some(a=>a.at[0]<=s.time&&a.at[1]>s.time&&(!s.only||s.only.includes(base(a.piece)))))fail(w,'nothing is visible at '+s.time+'s')
    shots.push({name:s.name,time:s.time,look:vec(s.look,w+'.look',[0,.5,0]),height:s.height,pitch:s.pitch??5,yaw:s.yaw??0,size,floor:s.floor??!!s.camera,...(s.camera&&{camera:true}),...(s.ref&&{ref:s.ref}),...(s.ignore&&{ignore:s.ignore}),...(s.only&&{only:s.only})})
  }))
  each(()=>{if(new Set(shots.map(s=>s.name)).size!==shots.length)fail('shots','names repeat')})
  const scene={fail,known,num,keys,vec,color:(v,w)=>hex(color(v,w)),anchors,body,route,duration:r.duration,cues,ANCHORS}
  let camera,screen
  each(()=>{if(r.camera!==undefined)camera=models.camera(r.camera,scene)})
  each(()=>{if(r.screen!==undefined)screen=models.screen(r.screen,scene)})
  const cuts=r.cuts??6
  each(()=>{if(!Number.isInteger(cuts)||cuts<2||cuts>12)fail('cuts','from 2 to 12')})
  if(wrong.length)throw Error(wrong.slice(0,12).join('\n')+(wrong.length>12?'\n'+(wrong.length-12)+' more':''))

  // The moment a thrown piece reaches the floor: on the way down, at the height of its real anchor.
  const {cast,hit,time:[t0,t1],arc}=route
  const anchorY=(a,t)=>{
    if(a.anchor==='cast')return cast[1]
    if(a.anchor==='feet')return 0
    if(a.anchor==='hit'||a.anchor==='ground')return hit[1]
    if(body&&bodies.POINTS.includes(a.anchor))return body.at(t).points[a.anchor][1]
    const k=a.along!==undefined?a.along:t<=t0?0:t>=t1?1:(t-t0)/(t1-t0)
    return cast[1]+(hit[1]-cast[1])*k+arc*4*k*(1-k)
  }
  for(const a of actors)if(a.gravity){
    const v=a.vel[1],g=a.gravity,far=t=>a.drag?(1-Math.exp(-a.drag*t))/a.drag:t
    const y=t=>anchorY(a,a.at[0]+t)+a.pos[1]-.03+v*far(t)-g*t*t/2,up=t=>y(t)>0||y(t+1e-4)>y(t)
    let low=0,high=0
    while(high<60&&up(high)){low=high;high+=1/120}
    if(high)for(let i=0;i<30;i++){const t=(low+high)/2;if(up(t))low=t;else high=t}
    a.land=round(high)
  }
  if(actors.length>400)fail('actors',actors.length+' after scatter. The limit is 400')
  const used=new Set(actors.map(a=>a.piece)),unused=Object.keys(pieces).filter(name=>!used.has(name)&&![...used].some(p=>p.startsWith(name+'_')||base(p)===base(name)))
  for(const name of Object.keys(pieces))if(!used.has(name))delete pieces[name]
  for(const name of wiped)pieces[name].cuts=cuts
  for(const s of shots)if(s.only)s.only=Object.keys(pieces).filter(p=>s.only.includes(base(p)))
  const made={format:1,...(r.kind&&{kind:r.kind}),name:r.name,duration:r.duration,path:route,palette,pieces,actors,cues,shots,...(body&&{body:body.data}),...(camera&&{camera}),...(screen&&{screen}),...(unused.length&&{unused})}
  if(body){ // Only the parts that some piece holds on to.
    const held=new Set(actors.flatMap(a=>[a.anchor,a.to]).concat(route.from,(camera?.shots??[]).map(s=>s.on),(screen??[]).map(s=>s.on))),grip=new Set(actors.filter(a=>a.hold).map(a=>a.anchor))
    made.body={...body.data,...(grip.size&&{turns:Object.fromEntries([...grip].map(k=>[k,body.turns(k)]))}),points:Object.fromEntries(Object.entries(body.data.points).filter(([k])=>held.has(k)))}
  }
  if(body)Object.defineProperty(made,'live',{value:body})
  Object.defineProperty(made,'place',{value:(name,t)=>placeOf(made,name,t,body)})
  return made
}

// Where an anchor is, in the space of the effect.
function placeOf({path:{cast,hit,time:[t0,t1],arc}},name,t,body){
  if(name==='cast')return cast
  if(name==='hit')return hit
  if(name==='feet')return [0,0,0]
  if(body&&bodies.POINTS.includes(name))return body.at(t).points[name]
  const k=t<=t0?0:t>=t1?1:(t-t0)/(t1-t0),p=cast.map((x,i)=>x+(hit[i]-x)*k)
  return [p[0],name==='ground'?hit[1]:p[1]+arc*4*k*(1-k),p[2]]
}

// Windows can hold a folder for a moment after a program ends. That must not hide the result or the real error.
function clean(dir){
  try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:200})}
  catch(e){process.stderr.write('Could not remove the temporary folder '+dir+' ('+e.code+'). Delete it by hand\n')}
}

// The timeline in one place. player.luau, player.gd and fx_build.py follow the same steps; the tests compare them.
const ease={linear:x=>x,in:x=>x*x*x,out:x=>1-(1-x)**3,inout:x=>x*x*(3-2*x),back:x=>1+2.70158*(x-1)**3+1.70158*(x-1)**2,step:()=>0}
function sample(keys,t){
  if(t<=keys[0][0])return keys[0][1]
  for(let i=1;i<keys.length;i++)if(t<keys[i][0]){
    const a=keys[i-1],b=keys[i],x=ease[b[2]]((t-a[0])/(b[0]-a[0]))
    return Array.isArray(a[1])?a[1].map((v,k)=>v+(b[1][k]-v)*x):a[1]+(b[1]-a[1])*x
  }
  return keys.at(-1)[1]
}

// --- output -----------------------------------------------------------------
const lua=x=>{
  if(typeof x==='number')return String(round(x))
  if(typeof x==='string')return JSON.stringify(x)
  if(typeof x==='boolean')return String(x)
  return '{'+(Array.isArray(x)?x.map(lua).join(','):Object.entries(x).map(([k,v])=>(/^[A-Za-z_]\w*$/.test(k)?k:'['+JSON.stringify(k)+']')+'='+lua(v)).join(','))+'}'
}
const v3=v=>v.every(x=>x===0)?'Z':v[0]===v[1]&&v[1]===v[2]?(v[0]===1?'O':'O*'+round(v[0])):'V('+v.map(round).join(',')+')'
// A Roblox script holds 200,000 letters. The movement of a body is most of them, so its keys are packed:
// time in 1/1000 s (3 letters), parts of a turn (2 letters each) or of a place (3 letters each).
const CODE='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const digits=(x,n)=>{let s='';for(let i=0;i<n;i++){s=CODE[x%64]+s;x=Math.floor(x/64)}return s}
const pack=(keys,size,range)=>{const top=64**size-1;return '"'+keys.map(([t,v])=>digits(Math.round(t*1000),3)+v.map(x=>digits(Math.round((Math.min(Math.max(x/range,-1),1)+1)/2*(top-1)),size)).join('')).join('')+'"'}
const TURN=k=>'Q'+pack(k,2,1),PLACE=k=>'P'+pack(k,3,32)
const UNPACK=`
local CODE = {}
for i, code in { string.byte("${CODE}", 1, 64) } do
	CODE[code] = i - 1
end
local function read(text: string, count: number, size: number, range: number): { { number } }
	local keys, step, top = {}, 3 + count * size, 64 ^ size - 2
	local function number(from: number, long: number): number
		local n = 0
		for i = from, from + long - 1 do
			n = n * 64 + CODE[text:byte(i)]
		end
		return n
	end
	for from = 1, #text, step do
		local key = { number(from, 3) / 1000 }
		for i = 1, count do
			key[i + 1] = (number(from + 3 + (i - 1) * size, size) / top * 2 - 1) * range
		end
		table.insert(keys, key)
	end
	return keys
end
local function Q(text: string) -- Turns: time, x, y, z, w.
	return read(text, 4, 2, 1)
end
local function P(text: string) -- Places: time, Vector3.
	local keys: { any } = read(text, 3, 3, 32)
	for i, k in keys do
		keys[i] = { k[1], V(k[2], k[3], k[4]) }
	end
	return keys
end
`
function bodyLuau(b){
  const set=(o,f)=>'{\n'+Object.entries(o).map(([k,v])=>'\t\t\t'+k+'='+f(v)+',\n').join('')+'\t\t}'
  return '\tbody={ends='+b.end+',move='+PLACE(b.move)+(b.turns?',turns='+set(b.turns,TURN):'')+(b.lift?',lift={'+b.lift.map(k=>'{'+k.join(',')+'}').join(',')+'}':'')+',\n\t\tjoints='+set(b.joints,TURN)+',\n\t\tsix='+set(b.six,TURN)+',\n\t\tpoints='+set(b.points,PLACE)+'},\n'
}
function luau(fx,parts,textures={}){
  const ease=e=>e==='linear'||e===undefined?'L':JSON.stringify(e),still=(k,v)=>v3(v)==='Z'?'':','+k+'='+v3(v),steady=(k,v)=>v?','+k+'='+v:''
  const keys=(list,f)=>'{'+list.map(k=>'{'+round(k[0])+','+f(k[1])+','+ease(k[2])+'}').join(',')+'}'
  const one=a=>'A{piece='+JSON.stringify(a.piece)+',at={'+a.at.join(',')+'},anchor='+JSON.stringify(a.anchor)+(a.to?',to='+JSON.stringify(a.to):'')+(a.along!==undefined?',along='+a.along:'')+(a.face==='none'?'':',face='+JSON.stringify(a.face))+
    still('pos',a.pos)+still('shift',a.shift)+still('rot',a.rot)+still('spin',a.spin)+still('vel',a.vel)+steady('gravity',a.gravity)+(a.land!==undefined?',land='+a.land:'')+steady('bias',a.bias)+(a.drag?',drag='+a.drag:'')+(a.stretch?',stretch=true':'')+(a.slide?',slide='+keys(a.slide,v3):'')+(a.roll?',roll='+keys(a.roll,v3):'')+
    ',scale='+keys(a.scale,v3)+',alpha='+keys(a.alpha,round)+(a.tint.length===1&&v3(a.tint[0][1])==='O'?'':',tint='+keys(a.tint,v3))+(a.wipe?',wipe='+keys(a.wipe,round):'')+(a.erase?',erase='+keys(a.erase,round):'')+(a.hold?',hold=true':'')+'}'
  const v=q=>v3(q),shot=s=>'\t\t{at={'+s.at.join(',')+'},on='+JSON.stringify(s.on)+',follow='+!!s.follow+',shake='+s.shake+',aim='+keys(s.aim,v3)+['yaw','pitch','away','fov','roll'].map(k=>','+k+'='+keys(s[k],round)).join('')+'}'
  const paint=e=>'\t\t{'+Object.entries(e).map(([k,x])=>k+'='+(k==='power'?keys(x,round):k==='color'||k==='rim'?v(x):k==='looks'?'{'+x.map(p=>'{'+p.map(v).join(',')+'}').join(',')+'}':lua(x))).join(',')+'}'
  const back=p=>p.back||!1,used=[...new Set(Object.values(fx.pieces).flatMap(p=>p.flow?.texture??[]))]
  const text='--!nonstrict\n-- Generated by RTKX Plus from a recipe. Edit the recipe and build again.\n-- Import '+fx.name+'-pieces.fbx and keep the result inside this ModuleScript, named Pieces.\n'+
    'local V, Z, O, L = Vector3.new, Vector3.zero, Vector3.one, "linear"\nlocal function A(actor: any)\n\tfor name, value in { face = "none", pos = Z, shift = Z, rot = Z, spin = Z, vel = Z, gravity = 0, bias = 0, tint = { { 0, O, L } } } do\n\t\tif actor[name] == nil then\n\t\t\tactor[name] = value\n\t\tend\n\tend\n\treturn actor\nend\n'+(fx.body?UNPACK.trimStart():'')+'return {\n\tname='+JSON.stringify(fx.name)+',duration='+fx.duration+',model=script:FindFirstChild("Pieces"),exact=true,\n\tpath={cast='+v3(fx.path.cast)+',hit='+v3(fx.path.hit)+',time='+lua(fx.path.time)+',arc='+fx.path.arc+(fx.path.from?',from='+JSON.stringify(fx.path.from):'')+'},\n\tglow='+v3(hex(fx.palette.glow))+',\n\tpieces={\n'+
    Object.entries(fx.pieces).map(([name,p])=>'\t\t["'+name+'"]={solid='+p.solid+',add='+p.add+(p.shape==='puff'?',matte=true':'')+(back(p)?',back=true':'')+(p.flow?',flow={texture='+JSON.stringify(p.flow.texture)+',tile={'+p.flow.tile+'},speed={'+p.flow.speed+'},strength='+p.flow.strength+',color='+v3(p.flow.color)+',cut='+!!p.flow.cut+'}':'')+',parts={'+parts[name].map(q=>'{name='+JSON.stringify(q.name)+',u0='+q.u0+',u1='+q.u1+(q.soft?',soft=true':'')+(q.layer?',layer='+q.layer:'')+',center='+v3(q.center)+',size='+v3(q.size)+'}').join(',')+'}},').join('\n')+
    '\n\t},\n\tactors={\n'+fx.actors.map(a=>'\t\t'+one(a)+',').join('\n')+'\n\t},\n\tcues='+lua(fx.cues)+',\n'+(fx.body?bodyLuau(fx.body):'')+(fx.camera?'\tcamera={release='+fx.camera.release+',shots={\n'+fx.camera.shots.map(shot).join(',\n')+'\n\t}},\n':'')+(fx.screen?'\tscreen={\n'+fx.screen.map(paint).join(',\n')+'\n\t},\n':'')+(used.length?'\ttextures={\n'+used.map(t=>'\t\t'+t+'='+JSON.stringify(textures[t])).join(',\n')+'\n\t},\n':'')+'}\n'
  if(text.length>199000)throw Error('The Roblox script has '+text.length+' letters and Studio accepts 199,999. Make the ability shorter, or use fewer actors and less scatter')
  return text
}

const snake=s=>s.replace(/([a-z0-9])([A-Z])/g,'$1_$2').toLowerCase()
function find(kind,given,env=process.env){
  const names=process.platform==='win32'?[kind+'.exe',kind+'.cmd']:[kind],asked=given??env['RTKX_'+kind.toUpperCase()]
  if(asked){if(!path.isAbsolute(asked)||!fs.statSync(asked,{throwIfNoEntry:false})?.isFile())throw Error('--'+kind+' needs the absolute path of the program file');return asked}
  const dirs=(env.PATH??env.Path??'').split(path.delimiter).filter(d=>path.isAbsolute(d))
  if(kind==='blender'){
    const base=process.platform==='win32'?path.join(env.ProgramFiles??'C:\\Program Files','Blender Foundation'):null
    if(base)try{dirs.push(...fs.readdirSync(base).sort((a,b)=>b.localeCompare(a,undefined,{numeric:true})).map(d=>path.join(base,d)))}catch{}
    if(process.platform==='darwin'){dirs.push('/Applications/Blender.app/Contents/MacOS');names.push('Blender')}
  }
  for(const d of dirs)for(const n of names)if(fs.statSync(path.join(d,n),{throwIfNoEntry:false})?.isFile())return path.join(d,n)
  throw Error((kind==='blender'?'Blender 5 or newer':'Godot 4')+' not found. Pass --'+kind+' FILE or set RTKX_'+kind.toUpperCase())
}
function blender(exe,script,args){
  const r=spawnSync(exe,['--background','--factory-startup','--python-exit-code','1','--python',path.join(__dirname,'blender',script),'--',...args],{encoding:'utf8',timeout:600000,maxBuffer:64*1024*1024,windowsHide:true})
  if(r.error)throw Error('Blender did not run: '+r.error.message)
  if(r.status!==0){
    const text=(r.stdout+r.stderr).split(/\r?\n/),last=text.findLastIndex(l=>/^\w*(?:Error|Exception)\b/.test(l)&&!/^Error: script failed/.test(l))
    throw Error(last>=0?text[last].replace(/^ValueError: /,''):'Blender failed with code '+r.status+'\n'+text.slice(-12).join('\n'))
  }
}
// An ability is made for one idea. Parts left as they are in an example are named.
function same(recipe){
  const text=x=>JSON.stringify(x,(k,v)=>k==='note'?undefined:v),dir=path.join(HERE,'examples')
  for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.json'))){
    const e=readJson(path.join(dir,f),'Example')
    if(e.name===recipe.name)continue
    const left=[['body','the movement of the body'],['actors','the timing and places of the pieces'],['pieces','the drawings']].filter(([k])=>recipe[k]!==undefined&&text(recipe[k])===text(e[k])).map(x=>x[1])
    if(left.length)return '\nStill equal to the example '+f.slice(0,-5)+': '+left.join(', ')+'. Make your own, unless the person asked for that one'
  }
  return ''
}
const readJson=(file,what)=>{let s;try{s=fs.readFileSync(file,'utf8')}catch{throw Error(what+' not found: '+file)}try{return JSON.parse(s.replace(/^\uFEFF/,''))}catch(e){throw Error(what+' is not valid JSON: '+e.message)}}

function readme(fx,engines){
  const s=snake(fx.name),where=inPlace(fx)?'O efeito aparece no chão, no alvo.':'O efeito sai da mão e vai até o alvo.',out=['# '+fx.name,'','Gerado pelo RTKX Plus. Para mudar o visual, edite a receita e gere de novo. Os arquivos `Ability` são seus: mude dano, alcance e tecla neles. Gerar de novo não os substitui.','','Avisos no tempo: '+(fx.cues.map(c=>c.name+' '+c.at+'s').join(', ')||'nenhum')+'. Duração '+fx.duration+'s.']
  if(engines.includes('roblox'))out.push('','## Roblox','','1. Em `ReplicatedStorage`, crie a pasta `Fx`. Coloque os ModuleScripts `FxPlayer`'+(fx.body?', `FxBody`':'')+(fx.camera||fx.screen?', `FxCinema`':'')+' e `'+fx.name+'` com o conteúdo dos arquivos `.luau`.','2. No Studio, abra o importador 3D e escolha `'+fx.name+'-pieces.fbx`. Deixe **Ignore Vertex Colors** desligado. Renomeie o modelo importado para `Pieces` e coloque dentro de `'+fx.name+'`. Não junte nem renomeie as peças: as que terminam em `_glow` ou `_tone` são camadas da mesma peça.','3. Coloque `'+fx.name+'Ability.server.luau` em `ServerScriptService` (Script) e `'+fx.name+'Ability.client.luau` em `StarterPlayerScripts` (LocalScript). O servidor confere posição, alcance, parede e espera, e só ele causa dano. '+where+' No topo dos arquivos ficam dano, alcance, tecla (Q) e tempo.'+(fx.body?' O corpo inteiro se move, em R15 e em R6, sem subir animação para a sua conta. Para andar durante a habilidade, mude `HOLD` para `false`.':''),...(Object.values(fx.pieces).some(p=>p.flow)?['4. Para o brilho correr pelas peças, ligue **Allow Mesh / Image APIs** em **Experience Settings > Security** no Studio. As malhas importadas precisam ser do dono do jogo. Sem isso, as peças aparecem com o brilho parado e o jogo mostra um aviso. `FxPlayer.preload(effect)` prepara as peças antes do uso: os arquivos `Ability` já chamam.']:[]),...(fx.camera||fx.screen?['','A cena (câmera e tela) aparece só para quem usa a habilidade. A mesma tecla pula. Quem pede menos movimento no aparelho, ou com `FxCinema.reduced = true`, fica com a câmera do jogo e sem clarões fortes. A luz do lugar, a câmera e a interface voltam sozinhas no fim, também se o personagem morrer.','']:[]),'Teste em um lugar separado antes de levar ao seu jogo.','','Para usar só o efeito em um sistema que você já tem:','',
    '```lua','-- Cliente. startedAt vem do servidor: workspace:GetServerTimeNow()','local FxPlayer = require(Fx.FxPlayer)',...(fx.body?['local FxBody = require(Fx.FxBody)']:[]),'local effect = require(Fx.'+fx.name+')','FxPlayer.preload(effect)',...(fx.body?['local body = FxBody.play(effect, character, { to = to, startedAt = startedAt, hold = true })','FxPlayer.play(effect, { from = body.feet, to = to, point = body.point, startedAt = startedAt, onCue = function(name, shake, place) end })']:['FxPlayer.play(effect, { from = from, to = to, height = 5, startedAt = startedAt, onCue = function(name, shake) end })']),'```','','O tamanho importado não importa: o player define o tamanho de cada peça. Um Bloom suave (Threshold perto de 1) completa o brilho.')
  if(engines.includes('godot'))out.push('','## Godot 4','','Copie a pasta `godot/'+s+'` para `res://fx/'+s+'`.','','Habilidade pronta: coloque um `Node3D` '+(fx.body?'dentro':'na mão')+' do personagem com o script `'+s+'_ability.gd`, escolha o próprio personagem em `caster`'+(fx.body?', o `Skeleton3D` em `skeleton`, o nó que gira em `model`':'')+' e chame `cast(alvo_no_chão)`. '+(fx.camera||fx.screen?'A cena usa a câmera e a tela de quem joga: em rede, deixe `cutscene` ligado só no computador de quem usa a habilidade. `skip()` do efeito pula a cena e `reduced = true` diminui movimento e clarões. ':'')+(fx.body?'O corpo inteiro se move. Os ossos precisam dos nomes da Godot (perfil Humanoid) ou do Mixamo, ou terminar em `.L` e `.R`. ':'')+where+' Quem tiver o método `take_damage(valor)` recebe o dano. Paredes protegem: deixe-as na camada de `wall_mask`. Só o efeito:','','```gdscript','var fx := FxPlayer.create("res://fx/'+s+'")','add_child(fx)','fx.cue.connect(func(cue_name, shake): pass)  # sons, dano, câmera',...(fx.body?['fx.attach(skeleton)','fx.play(character.global_position, floor_position, 1.8)  # dos pés até o alvo. 1.8 = altura do personagem']:['fx.play(hand.global_position, floor_position, 1.8)  # 1.8 = altura do personagem']),'```','','Para o brilho, ligue Glow no Environment: blend Additive, intensity 0.35, HDR threshold 1.0. Com mais de um efeito no projeto, mantenha um só `fx_player.gd` e um `fx_piece.gdshader`. No renderer Compatibility o Glow muda a cor do fundo: teste antes de ligar.')
  return out.join('\n')+'\n'
}

const usage=`rtkx fx plan [WORDS]                                   what to decide first, with pieces, colors and timing of an element
rtkx fx shapes [NAME] [--out DIR]                       pieces and their options. With --out, a picture of all, or of one NAME with its options changed
rtkx fx look IMAGE --out DIR [--box x0,y0,x1,y1]...   palette, bright boxes and enlarged crops
rtkx fx new [NAME FILE.json [EXAMPLE]]                 list the examples, or start from one (slash if not named)
rtkx fx aura NAME FILE.json [solar|tempest|void] [mobile|standard]  cosmetic aura recipe
rtkx fx check FILE.json                                validate a recipe, no Blender
rtkx fx shots FILE.json --out DIR [--ref IMAGE]        preview in Blender, compared with the reference
rtkx fx shots FILE.json --out DIR --frames 12 [--span 0.5,1]   film.png: the whole movement, or a part of it, with the time on each frame
rtkx fx shots FILE.json --out DIR --video [--close]    film.mp4. --close follows only the character, also with --frames: judge the body with it
rtkx fx build FILE.json --out DIR [--engine roblox|godot|all]   models and scripts
rtkx fx godot FILE.json --out DIR --godot EXE [--ref IMAGE]     run in Godot and take the same shots
Options: --blender EXE (or RTKX_BLENDER), --godot EXE (or RTKX_GODOT)
Palette: ${Object.keys(PALETTE).join(', ')}
Recipe: unit = height of the character, x = direction of the shot, y = up, z = to the viewer, seconds, degrees
  top:   name, note, duration (up to 30), palette, path, pieces, actors, cues, shots, cuts (2 to 12 parts of a wiped piece in Roblox), body, camera, screen
  path:  cast and hit [x, y, z], time [start, end] of the ball, arc. In the game cast is the hand and hit is the target.
         An effect in one place: cast and hit both [0, 0, 0]. The whole effect then stands at the target
         With body leave cast out and say from: the part the shot leaves, handR if not said, at time start
  body:  the movement of the whole character: poses [{at, ...}] (3 to 40), jolts, flow. A pose says only what changes. What it leaves out
         goes on toward its next value, but a foot stays planted until the pose before the one that moves it
    pose: hips [x, y, z] away from standing. footR, footL [x, y, z, turn] on the floor, y 0. handR, handL [x, y, z]: standing they are at
         [0.03, 0.45, 0.19] and [0.03, 0.45, -0.19], the shoulders at y 0.79. z above 0 is the right side of the character
         hipsTurn, chest, head [forward, to the right, turn left] in degrees. chest adds to the hips. head looks at the target by itself
         elbowR, elbowL (where it points), heelR, heelL, wristR, wristL, tremble 0 to 3, ease smooth|in|out (in: a blow, fastest on arrival)
    jolts: [{"at": 0.7, "push": [x, y, z], "power": 1}] a blow felt by the whole body, which swings and settles
    flow: 1. How much hips and feet go before the hands. Knees, elbows, heels, balance of the curve and planted feet are solved for you
  cues:  [{"at": 0.5, "name": "Impact", "shake": 1}] for sounds and camera. The damage of the ability comes at the cue named Damage,
         else Impact, else Hit or Strike, else Burst or Explosion, else at the strongest shake, else in the middle
  piece: shape, its options (rtkx fx shapes), versions (2 to 8 drawings of a shape with seed), palette (colors for this piece only). One color for every tone makes a flat silhouette:
         several such pieces, one tone behind the other, melt into one drawing
    flow: light that runs over the piece: {"texture": "${models.LIGHTS.join('|')}", "speed": [1, 0], "tile": [1, 1], "strength": 1, "color", "cut": true}
         speed and tile are [along the piece, across]. cut: the piece exists only where the light is. It never stands still, so it needs no new drawing
    trail: what a hand or a blade leaves. {"shape": "trail", "of": "handR", "time": [0.5, 0.62], "width": 0.16} is made from the real movement of the body,
         drawn by the blow and erased behind it. With a blade: "from" and "to", its two ends from the hand [x out of the fist, y up the forearm, z]
  actor: piece, at [start, end], and where: anchor cast (the default)|ball|hit|path+along 0 to 1|ground (on the floor, may have along), plus pos from that anchor
         with body also ${bodies.POINTS.join('|')}: it stays on the moving body.
         feet is the floor where the character stands. Before path time starts use these; cast is the place the shot left
    to: a second anchor. x goes from one to the other, as long as they are apart: lightning along an arm, a chain, a beam
    hold: true with a hand as anchor and no face: the piece turns with the hand, as a sword does. rot turns it inside the hand
    every: seconds for each drawing of a piece with versions, 0.03 to 0.06 for lightning. It never looks frozen
    fixed: face none|camera|x|y, shift (moves in the plane of the face), vel (units per second), drag (vel slows down: 2 soft, 8 stops fast),
         gravity, spin (degrees per second), scatter, bias, stretch (true: x follows the real distance to the target, for beams)
    value or keys [[time, value, ease], ...]: pos, rot, scale, alpha, tint, wipe (draws from the start, 0 to 1), erase (removes from the start)
         ease linear|in|out|inout|back|step says how it reaches that key. Shoot out and settle: pos with ease out, or vel with drag
    rot: turns x, then y, then z of the piece itself. z grows to the left as seen by the viewer. A negative scale mirrors (it becomes a model of its own)
    bias: real steps of 0.004 toward the camera. Pieces with depth need more: a puff about 100, core flattened by scale [r, r, 0.02]
    scatter: count, seed, and a number or [min, max] of angle, radius, speed, size, delay, depth, spin, life (part of the time);
         area [x, y, z] (starts anywhere in that box), turn false (does not point along its ray)
         Solid pieces have depth and hide what is inside: core, rock, crystal, cluster, prism, shard.
  camera: the cutscene, one shot after the other: [{at [start, end], on (an anchor), follow (true: goes with it), aim [x, y, z] from it, yaw, pitch, away, fov, roll, shake}]
         yaw 0 looks from the viewer (z), 90 from the target back at the character, -90 from behind the character. Values or keys. The camera of the game returns after the last shot
         Only the person who casts sees it. The same key skips it. The person who asked for less motion keeps the camera of the game
  screen: [{kind, at [start, end], power, ...}] dim (darkens the place: color, rim) | grade (saturation, contrast, brightness, color) | impact (single frames in two tones:
         looks [[dark, light], ...], every, level) | lines (speed lines to on: color, inner, count, every) | flash (color) | bars (black bands) | title (text, size, pos, color, spacing)
         More than three flashes in one second can hurt people: check warns
  place of its own: sky and ground, anchor feet, scale 60, ground pos y 0.02. Both open with wipe and leave with erase
  shot:  name, time, look, height (units seen from top to bottom), yaw, pitch (above 0 looks down), size, floor, only, ref [x0, y0, x1, y1] in the image, ignore [boxes]
         The camera has perspective: 24 degrees from top to bottom. The floor shows even with pitch 0`

function shapes(name){
  if(name!==undefined&&!SHAPES.includes(name))throw Error('Unknown shape '+name+'. Use '+SHAPES.join(', '))
  return SHAPES.filter(s=>!name||s===name).map(s=>{const o=options(s);return s+'('+o.line+')'+(o.note&&'  '+o.note)+'  Colors: '+o.colors.join(', ')+'.'}).join('\n')+'\n'
}

// One picture with every shape, so nobody has to guess what a name looks like.
// With one name, twelve versions of that shape.
// Some options show only together with another, and some have no effect past a limit.
const NEEDS={crescent:{tooth:{teeth:12},lean:{teeth:12},seed:{teeth:12}},thread:{sway:{wave:2}},ring:{seed:{broken:4}}},SAME=['swirl seed','swirl soft 1.5','bolt start 1.5','tail hooks 4']
function gallery(flags,name){
  let pieces=Object.fromEntries(SHAPES.map(s=>[s,{shape:s,...(s==='cracks'&&{palette:{crack:'#7f9cc4'}})}])),labels
  if(name){
    const {line,kinds}=options(name),with_=NEEDS[name]??{},first=k=>Number(line.match(new RegExp('\\b'+k+'=(-?[\\d.]+)'))[1]),tries=[['',{}]]
    for(const k of Object.keys(kinds).filter(k=>['number','count'].includes(kinds[k])&&k!=='seed'&&k!=='detail')){
      const d=first(k),whole=kinds[k]==='count'
      for(const v of d?[whole?Math.ceil(d/2):round(d/2),whole?Math.ceil(d*1.6):round(d*1.5)]:[whole?k==='teeth'?12:3:.4])if(v!==d)if(!SAME.includes(name+' '+k+' '+v))tries.push([k+' '+v,{...with_[k],[k]:v}])
    }
    for(const k of Object.keys(kinds).filter(k=>kinds[k]==='flag'))tries.push([k+' '+!new RegExp('\\b'+k+'=True').test(line),{[k]:!new RegExp('\\b'+k+'=True').test(line)}])
    if(kinds.seed&&!SAME.includes(name+' seed'))for(const v of [1,2])tries.push(['seed '+(first('seed')+v),{...with_.seed,seed:first('seed')+v}])
    const list=tries.slice(0,24)
    pieces=Object.fromEntries(list.map(([,o],i)=>['v'+i,{shape:name,...o}]));labels=Object.fromEntries(list.map(([t],i)=>['v'+i,t||name]))
  }
  const names=Object.keys(pieces)
  const lying=new Set(['ground','ribbon','orbit','hoop','ring','cracks','seal']),out=path.resolve(flags.out),exe=find('blender',flags.blender)
  const fx=compile({name:'Shapes',duration:1,path:{cast:[0,0,0],hit:[1,0,0]},pieces,actors:names.map(s=>({piece:s,at:[0,1]})),
    shots:names.map(s=>({name:s,time:.5,height:2.5,size:[300,300],look:[0,0,0],pitch:lying.has(name??s)?25:0,only:[s]}))})
  for(const s of fx.shots){s.fit='own';s.label=labels?.[s.name]??s.name}
  fs.mkdirSync(out,{recursive:true})
  const work=fs.mkdtempSync(path.join(out,'.fx-'))
  try{
    fs.writeFileSync(path.join(work,'fx.json'),JSON.stringify(fx))
    blender(exe,'fx_build.py',[path.join(work,'fx.json'),work,'shots'])
    blender(exe,'fx_look.py',['sheet',work,work,'6'])
    fs.copyFileSync(path.join(work,'sheet.png'),path.join(out,'shapes.png'))
  }finally{clean(work)}
  return 'shapes.png, six in a row, each with its name'+(name?' and the option that changed':'')+'\n'
}

// What to decide before drawing. Works from an image or from words alone.
const CHECKLIST=`Decide before writing the recipe. With an image, answer from the image. With words only, choose, tell the person in one line and go on.
1 Purpose: attack, defence, healing, movement? Who has to notice it, and from how far?
2 Silhouette: the one shape seen first, in one word (cone, ball, wall, spikes, spiral). It must read in black.
3 Layers, back to front: glow, dark edge, middle tone, light, white heart, loose details. Two or three sizes: one big, a few medium, many small.
4 Colors: 3 to 5 tones of one family, dark to white, plus at most one accent. White covers little.
5 Phases in seconds: warning 0.15 to 0.6, action 0.05 to 0.3 (the fastest), impact 0.05 to 0.15 (the biggest and brightest), end 0.3 to 1.2. A quick hit lasts 0.4 to 0.8 in all, a special 1.5 to 3.
6 Motion: start fast and slow down (pos with ease out, or vel with drag), overshoot (back) on impact, never linear for all. Neighbours differ in size, angle, delay and seed.
7 End: pieces leave at different times and in different ways (erase, shrink, fly, fall, fade). Nothing vanishes at once.
8 Game: which cue deals damage, where, and what stays visible for the other players. Keep the target visible.
9 Body: a character makes it, even if the person names only an arm or a hand. Write "body" with poses made for this idea. rtkx fx lists the fields.
  Who is it: heavy, elegant, furious, playful? That decides rhythm and pose. Say the movement in one sentence before the numbers.
  Prepare: go the other way first. Sink, turn the hips back, weight on the back foot. The bigger the blow, the longer (0.3 to 0.6 s).
  Act: floor, hips, chest, shoulder, hand, in that order. A foot steps and lands before the hand arrives (ease in, 0.08 to 0.15 s).
  Follow through: the hand passes the point and the trunk goes on. Then hold the weight, and only then recover (0.4 to 0.8 s).
  Feel: a jolt when power enters, when a foot lands and when it leaves (recoil against the shot). tremble while it holds much power.
  Both arms work: the free one aims, balances or guards. The head looks at the target. Never a mirrored pose, never two equal pauses.
  Power touches the body: it runs along limbs (anchor and to), gathers in the hand, leaves through the feet, moves dust and stones.
10 Original: an example shows the format, not the answer. Never hand over its poses, timing or drawings with new colors, unless the person asks for it.
11 Scene: only for a special or a final move, or when the person asks. camera, screen, flow and trail. Say the story in one line: what does the world do, and why?
  Time: opening 10%, the world changes 10%, build 35 to 45%, payoff 20 to 25%, release 15%. Normal under 2.5 s with no camera, combo 4 to 8 s, final move 8 to 18 s.
  The place darkens in 0.4 to 0.6 s from a visible cause, such as a ring from the feet. The sky comes about 8 frames after the floor.
  Camera: one continuous move, or cuts of 0.7 to 2.7 s that change size 1.8 times or angle 30 degrees. Cut under cover: a flash, an impact, something that passes.
  Size says meaning: the caster fills 0.6 of the picture for intent, 0.1 to 0.2 for power. Slow push while holding, pull back in the blast.
  Silence before the hit: 0.2 to 0.3 s, 0.7 to 1 s in a final move. Nothing new moves. Then the hit, many times brighter: 3 to 6 frames of impact, flash gone in 6.
  Light: 70% of the picture dark and tinted, 15 to 20% middle, 5 to 15% bright, at most 8% white. White core, then strong color, then a darker edge of another hue.
  Blow: prepare 8 to 20 frames, strike 2 to 4, hold 6 to 20. A second, larger hit 0.6 to 0.8 s later. Flash 5 frames, cut 3 to 6, beam 10 to 18, smoke 30 to 40, glitter 60 to 90.
  Depth: something near, the character, something far. Big things arrive part by part, each with a glint. End with what the blow left and the world coming back.
Then check with --close --frames 16: is each pose clear in black? Does the weight move? Is the biggest frame the impact? Does each phase differ from the last? Would it read on a light floor?
`
const elements=()=>readJson(path.join(HERE,'elements.json'),'Elements')
function plan(words){
  const all=elements(),fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  const asked=fold(words).match(/[a-z]+/g)??[]
  const hits=Object.entries(all).map(([name,e])=>({name,e,n:asked.filter(w=>name===w||e.words.split(' ').includes(w)).length})).filter(x=>x.n).sort((a,b)=>b.n-a.n).slice(0,2)
  return CHECKLIST+(hits.length?'':'\nElements: '+Object.keys(all).join(', ')+'. rtkx fx plan "blue lightning strike" adds pieces, colors and timing.\n')+
    hits.map(({name,e})=>'\n'+name+(e.example?'\n  start from: rtkx fx new NAME FILE.json '+e.example:'')+'\n  pieces: '+e.pieces+'\n  phases: '+e.phases+'\n  avoid: '+e.avoid+'\n  palette: '+JSON.stringify(e.palette)+'\n').join('')
}

// The moment of the hit: a cue with one of these names, best first, then one that contains the word and is not
// a warning, then the strongest shake, then the middle.
const HITS=[/^(damage|danos?)$/,/^(impacts?|impactos?)$/,/^(hits?|strikes?|golpes?|acertos?)$/,/^(bursts?|explosions?|explosao|explosoes|explode|blast|boom)$/]
const BEFORE=/^(pre|before|warning|warn|charge|charging|start|begin|aviso|antes|inicio|carga|preparo)$/
function hitTime(fx){
  const words=c=>c.name.replace(/([a-z])([A-Z])/g,'$1_$2').replace(/([A-Z])([A-Z][a-z])/g,'$1_$2').toLowerCase().split(/[_\d]+/).filter(Boolean)
  const named=ok=>{for(const re of HITS){const c=fx.cues.find(c=>ok(words(c),re));if(c)return c}}
  const cue=named((w,re)=>w.length===1&&re.test(w[0]))??named((w,re)=>w.some(x=>re.test(x))&&!w.some(x=>BEFORE.test(x)))??[...fx.cues].filter(c=>c.shake>0).sort((a,b)=>b.shake-a.shake)[0]
  return {at:cue?.at??round(fx.duration/2),name:cue?.name}
}
const inPlace=fx=>!fx.body&&Math.hypot(...fx.path.hit.map((x,i)=>x-fx.path.cast[i]))<.001
function ability(file,fx){
  const hit=hitTime(fx),real=x=>Number.isInteger(x)?x+'.0':String(x)
  // A shot that hits above the floor goes to the chest, whatever the height of the drawing.
  const y=inPlace(fx)?fx.path.hit[1]:Math.max(0,Math.min(fx.path.hit[1],.6))
  const fill={NAME:fx.name,HIT:real(hit.at),CUE:hit.name?', at the cue '+hit.name:'',CUES:fx.cues.map(c=>c.name).join(', ')||'none',WAIT:file.startsWith('roblox')?String(Math.max(5,Math.ceil(fx.duration)+1)):Math.max(5,Math.ceil(fx.duration)+1)+'.0',PLACE:inPlace(fx),LIFT:real(file.startsWith('roblox')?round(y*5):y)}
  // Lines marked BODY stay only for an effect with a body.
  const text=fs.readFileSync(path.join(HERE,file),'utf8').replace(fx.body?/^#\[EFFECT\].*\r?\n/gm:/^(?:#|--\[)\[BODY\]+.*\r?\n/gm,'').replace(/^(?:#\[(?:BODY|EFFECT)\]|--\[\[BODY\]\])/gm,'').replace(fx.camera||fx.screen?/^--\[\[SCENE\]\]/gm:/^--\[\[SCENE\]\].*\r?\n/gm,'')
  return Buffer.from(text.replace(/__(NAME|HIT|CUES|CUE|PLACE|LIFT|WAIT)__/g,(_,k)=>fill[k]))
}

function command(args){
  const [action,...rest]=args,flags={box:[]},files=[]
  if([undefined,'help','--help','-h'].includes(action)||rest.includes('--help'))return usage+'\n'
  for(let i=0;i<rest.length;i++){
    if(!rest[i].startsWith('--')){files.push(rest[i]);continue}
    const key=rest[i].slice(2),value=['video','close','still'].includes(key)?'yes':rest[++i]
    if(!['out','box','engine','blender','godot','ref','frames','span','video','close','still'].includes(key)||value===undefined||value.startsWith('--'))throw Error('Unknown or incomplete option '+rest[i-1]+'\n'+usage)
    if(key==='box'){if(!/^\d+(,\d+){3}$/.test(value))throw Error('--box needs x0,y0,x1,y1 in pixels');flags.box.push(value)}
    else if(flags[key]!==undefined)throw Error('Repeated --'+key)
    else flags[key]=value
  }
  const need=(n,out)=>{
    if(out&&!flags.out)throw Error('Missing --out DIR\n'+usage)
    if(files.length!==n)throw Error('rtkx fx '+action+' takes '+n+' file or name'+(n>1?'s':'')+', got '+files.length+'\n'+usage)
  }
  if(action==='plan')return plan(files.join(' '))
  if(action==='shapes'){if(files.length>1)throw Error(usage);return shapes(files[0])+(flags.out?gallery(flags,files[0]):'')}
  if(action==='aura'){
    if(files.length<2||files.length>4)throw Error(usage)
    const recipe=require('./fx/aura.cjs').generate(files[0],files[2],files[3]);compile(recipe)
    fs.writeFileSync(files[1],JSON.stringify(recipe,null,2)+'\n',{flag:'wx'});return 'Created cosmetic aura '+files[1]+'\n'
  }
  if(action==='new'){
    const all=fs.readdirSync(path.join(HERE,'examples')).filter(f=>f.endsWith('.json')).map(f=>f.slice(0,-5))
    if(!files.length)return 'Examples:\n'+all.map(n=>'  '+n+': '+readJson(path.join(HERE,'examples',n+'.json'),'Example').note).join('\n')+'\n'
    if(files.length!==3)need(2)
    const from=files[2]??'slash'
    if(!all.includes(from))throw Error('Examples: '+all.join(', '))
    const base=readJson(path.join(HERE,'examples',from+'.json'),'Example')
    compile({...base,name:files[0]})
    const text=fs.readFileSync(path.join(HERE,'examples',from+'.json'),'utf8').replace(/"name": "\w+"/,()=>'"name": '+JSON.stringify(files[0]))
    try{fs.writeFileSync(files[1],text,{flag:'wx'})}catch(e){throw Error(e.code==='EEXIST'?'File exists: '+files[1]:e.message)}
    return 'Created '+files[1]+'. It shows the format. Make your own poses, pieces, timing and colors, and change the ref boxes of the shots.\n'
  }
  if(action==='look'){
    need(1,true)
    if(!fs.statSync(files[0],{throwIfNoEntry:false})?.isFile())throw Error('Image not found: '+files[0])
    fs.mkdirSync(flags.out,{recursive:true})
    blender(find('blender',flags.blender),'fx_look.py',['look',path.resolve(files[0]),path.resolve(flags.out),...flags.box])
    return fs.readFileSync(path.join(flags.out,'look.json'),'utf8')+'\n'
  }
  if(!['check','shots','build','godot'].includes(action))throw Error('Unknown command '+action+'\n'+usage)
  need(1,action!=='check')
  const recipe=readJson(files[0],'Recipe')
  if(flags.video){
    if(action!=='shots'||flags.frames!==undefined)throw Error('--video goes with rtkx fx shots, without --frames')
    const [a,z]=flags.span?flags.span.split(',').map(Number):[0,recipe.duration];flags.frames=String(Math.max(4,Math.round((z-a)*30)))
  }
  if(flags.frames!==undefined){
    const n=Number(flags.frames)
    if(!['shots','godot'].includes(action)||!Number.isInteger(n)||n<4||n>(flags.video?400:36))throw Error('--frames goes with rtkx fx shots, 4 to 36')
    if(flags.ref!==undefined)throw Error('--frames shows movement: use it without --ref')
    // One still camera. Blender fits it to everything that shows during the effect.
    const {duration,path:{cast,hit}}=compile({...recipe,shots:[]}),height=round(Math.max(2.6,(Math.abs(hit[0]-cast[0])+2.8)*9/16))
    const [from,to]=flags.span?flags.span.split(',').map(Number):[0,duration]
    if(!(from>=0&&to>from&&to<=duration))throw Error('--span needs start,end in seconds inside 0 to '+duration)
    recipe.shots=Array.from({length:n},(_,i)=>({name:'f'+String(i).padStart(3,'0'),time:round(from+(to-from)*(i+.5)/n),look:[round((cast[0]+hit[0])/2),round(height*.32),0],height,pitch:8,size:flags.video?[960,540]:[480,270],floor:true}))
  }
  if(flags.close&&(flags.frames===undefined||recipe.body===undefined))throw Error('--close shows only the character: a recipe with body, with --frames or --video')
  if(flags.span!==undefined&&(flags.frames===undefined||!/^[\d.]+,[\d.]+$/.test(flags.span)))throw Error('--span start,end goes with --frames')
  const fx=compile(recipe,{empty:flags.frames!==undefined}),unused=fx.unused
  delete fx.unused
  const notes=models.advise(fx,fx.place,sample,fx.live),film=flags.frames!==undefined&&!flags.close&&!flags.still&&!!(fx.camera||fx.screen)
  let most=0,when=0
  for(const a of fx.actors){const n=fx.actors.filter(b=>b.at[0]<=a.at[0]&&b.at[1]>a.at[0]).length;if(n>most)[most,when]=[n,Number(a.at[0].toFixed(2))]}
  const about=fx.name+': '+Object.keys(fx.pieces).length+' pieces, '+fx.actors.length+' actors, at most '+most+' at once (at '+when+'s), '+fx.duration+'s'+(unused?'. Not used by any actor: '+unused.join(', '):'')+same(recipe)+(fx.live?.warn.length?'\nBody:\n'+fx.live.warn.map(x=>'  '+x).join('\n'):'')+(notes.length?'\nScene:\n'+notes.map(x=>'  '+x).join('\n'):'')
  if(action==='check')return about+'\n'
  if(flags.engine!==undefined&&!['roblox','godot','all'].includes(flags.engine))throw Error('--engine is roblox, godot or all')
  if(flags.ref!==undefined&&!fs.statSync(flags.ref,{throwIfNoEntry:false})?.isFile())throw Error('Image not found: '+flags.ref)
  if(action!=='build'&&!fx.shots.length)throw Error('The recipe has no shots')
  if(flags.ref!==undefined&&action!=='build'&&!fx.shots.some(s=>s.ref))throw Error('No shot has "ref", so there is nothing to compare. Add to a shot the box of its panel in the image, in pixels: "ref": [0, 0, 600, 500]')
  const out=path.resolve(flags.out),exe=find('blender',flags.blender),godot=action==='godot'?find('godot',flags.godot):null
  fs.mkdirSync(out,{recursive:true})
  // Fresh work folder, removed at the end, so a failed run never leaves old files that look new.
  const work=fs.mkdtempSync(path.join(out,'.fx-'))
  try{
    if(flags.frames)for(const s of fx.shots){const cue=fx.cues.findLast(c=>c.at<=s.time);if(!film)s.fit=flags.close?'body':'all';if(!flags.video)s.label=s.time.toFixed(2)+'s'+(cue?' '+cue.name:'')}
    const view={...fx,shots:fx.shots.map(s=>({...s,...(fx.live&&{doll:bodies.doll(fx.live.at(s.time))}),...((film||s.camera)&&{lens:models.lens(fx,s.time,fx.place,sample)}),...((film||s.camera)&&fx.screen&&{screen:true,spots:Object.fromEntries(fx.screen.filter(e=>e.kind==='lines').map(e=>[e.on,fx.place(e.on,s.time)]))})})).map(s=>{const k=flags.frames?1:Math.min(3,Math.max(1,Math.round(600/s.size[1])),2048/Math.max(...s.size));return {...s,size:s.size.map(x=>Math.round(x*k))}})}
    fs.writeFileSync(path.join(work,'fx.json'),JSON.stringify(view))
    const engines=action==='build'?(flags.engine&&flags.engine!=='all'?[flags.engine]:['roblox','godot']):action==='godot'?['godot']:[]
    blender(exe,'fx_build.py',[path.join(work,'fx.json'),work,...(action==='shots'?['shots']:[]),...(engines.includes('godot')?['glb']:[]),...(engines.includes('roblox')?['fbx']:[])])
    const parts=readJson(path.join(work,'pieces.json'),'Report'),triangles=Object.values(parts).flat().reduce((n,p)=>n+p.triangles,0)
    const made=[],kept=[],own=(from,to)=>{
      if(!fs.existsSync(path.join(out,to)))return put(from,to)
      const time=text=>text.match(/(?:HIT_TIME =|hit_time :=) ([\d.]+)/)?.[1],mine=time(fs.readFileSync(path.join(out,to),'utf8')),now=time(from.toString())
      kept.push(to+'  kept as it was: it may have your changes'+(mine&&now&&Number(mine)!==Number(now)?'. Its damage comes at '+mine+'s, the recipe now says '+now+'s: change it there':''))
    },put=(from,to)=>{fs.mkdirSync(path.dirname(path.join(out,to)),{recursive:true});if(Buffer.isBuffer(from))fs.writeFileSync(path.join(out,to),from);else fs.copyFileSync(from,path.join(out,to));made.push(to)}
    const folder='godot/'+snake(fx.name)+'/'
    const godotFiles=()=>[['fx_player.gd',path.join(HERE,'godot','fx_player.gd')],['fx_piece.gdshader',path.join(HERE,'godot','fx_piece.gdshader')],['fx_shots.gd',path.join(HERE,'godot','fx_shots.gd')],...(fx.body?[['fx_body.gd',path.join(HERE,'godot','fx_body.gd')]]:[]),...(fx.camera||fx.screen?['fx_cinema.gd','fx_screen.gdshader'].map(f=>[f,path.join(HERE,'godot',f)]):[]),...[...new Set(Object.values(fx.pieces).flatMap(p=>p.flow?.texture??[]))].map(t=>['flow_'+t+'.png',path.join(work,'flow_'+t+'.png')]),['pieces.glb',path.join(work,'pieces.glb')]]
    let shots=null
    if(action==='build'){
      if(engines.includes('roblox')){put(path.join(HERE,'roblox','FxPlayer.luau'),'roblox/FxPlayer.luau');if(fx.body)put(path.join(HERE,'roblox','FxBody.luau'),'roblox/FxBody.luau');if(fx.camera||fx.screen)put(path.join(HERE,'roblox','FxCinema.luau'),'roblox/FxCinema.luau');const lights=[...new Set(Object.values(fx.pieces).flatMap(p=>p.flow?.texture??[]))];put(Buffer.from(luau(fx,parts,Object.fromEntries(lights.map(t=>[t,fs.readFileSync(path.join(work,'flow_'+t+'.txt'),'utf8')])))),'roblox/'+fx.name+'.luau');put(path.join(work,'pieces.fbx'),'roblox/'+fx.name+'-pieces.fbx')
        if(fx.kind==='aura')put(path.join(HERE,'roblox','FxAura.luau'),'roblox/FxAura.luau');else for(const side of ['server','client'])own(ability('roblox/Ability.'+side+'.luau',fx),'roblox/'+fx.name+'Ability.'+side+'.luau')}
      if(engines.includes('godot')){for(const [to,from] of godotFiles())put(from,folder+to);put(Buffer.from(JSON.stringify(fx)),folder+'fx.json');if(fx.kind!=='aura')own(ability('godot/ability.gd',fx),folder+snake(fx.name)+'_ability.gd')}
      put(Buffer.from(fx.kind==='aura'?'# '+fx.name+'\n\nCosmetic only. Roblox: import the FBX, put Pieces under the effect ModuleScript and FxPlayer beside it in ReplicatedStorage/Fx. Put FxAura beside FxPlayer. Client: call FxAura.attach(effect, humanoidRootPart, {repeatCycle=true, height=5, feetOffset=3}); keep its returned stop function. Adjust offset and height for the character rig. Godot: FxPlayer.create(folder), add_child, set cinema=false, then play(feet, feet, height). Call aim(feet, feet, height) while moving. For looping set free_when_done=false and connect finished to play again; stop and free on unequip. No damage scripts generated. Test lifecycle and performance in the target game.\n':readme(fx,engines)),fx.name+'-LEIAME.md')
    }
    if(flags.video){
      blender(exe,'fx_look.py',['video',work,work])
      put(path.join(work,'video.mp4'),'film.mp4')
    }else if(action==='shots'&&flags.frames){
      blender(exe,'fx_look.py',['sheet',work,work,'4'])
      put(path.join(work,'sheet.png'),'film.png')
    }else if(action==='shots'){for(const s of fx.shots)put(path.join(work,'shot-'+s.name+'.png'),'shot-'+s.name+'.png');shots='shot-'}
    if(action==='godot'){
      const project=path.join(work,'project'),dir=path.join(project,'fx','effect')
      fs.mkdirSync(dir,{recursive:true})
      fs.writeFileSync(path.join(project,'project.godot'),'config_version=5\n[application]\nconfig/name="RTKX effect check"\n')
      for(const [to,from] of godotFiles())fs.copyFileSync(from,path.join(dir,to))
      fs.copyFileSync(path.join(work,'fx.json'),path.join(dir,'fx.json'))
      const run=(...a)=>{
        const r=spawnSync(godot,['--path',project,...a],{encoding:'utf8',timeout:180000,maxBuffer:32*1024*1024,windowsHide:true}),text=(r.stdout??'')+(r.stderr??'')
        const bad=text.split(/\r?\n/).filter(l=>/(?:SCRIPT|SHADER) ERROR|Parse Error/.test(l))
        if(r.error||r.status!==0||bad.length)throw Error('Godot failed: '+(bad.slice(0,6).join('\n')||r.error?.message||text.slice(-800)))
        return text
      }
      run('--headless','--import')
      // A real window is needed to draw. It opens outside the visible screen.
      if(!run('--position','4000,4000','--script','res://fx/effect/fx_shots.gd','--',work).includes('FX_SHOTS_DONE'))throw Error('Godot ended before the shots were done')
      if(flags.frames){
        for(const s of fx.shots)fs.renameSync(path.join(work,'godot-'+s.name+'.png'),path.join(work,'shot-'+s.name+'.png'))
        blender(exe,'fx_look.py',['sheet',work,work,'4']);put(path.join(work,'sheet.png'),'film-godot.png')
      }else{for(const s of fx.shots)put(path.join(work,'godot-'+s.name+'.png'),'godot-'+s.name+'.png');shots='godot-'}
    }
    let text=about.replace(/s(?=[.\n]|$)/,'s, '+triangles+' triangles in '+Object.values(parts).flat().length+' meshes')+'\n'+made.map(f=>'  '+f).join('\n')+'\n'+kept.map(f=>'  '+f+'\n').join('')+(action==='build'&&fx.kind==='aura'?'Cosmetic only; no damage scripts.\n':action==='build'?'Damage at '+hitTime(fx).at+'s'+(hitTime(fx).name?', the cue '+hitTime(fx).name:', the middle: name a cue Impact to choose')+'\n':'')
    if(shots&&flags.ref){
      blender(exe,'fx_look.py',['compare',path.resolve(flags.ref),work,path.join(work,'fx.json'),shots])
      const sheet=shots==='shot-'?'compare.png':'compare-godot.png'
      put(path.join(work,'compare.png'),sheet)
      const result=readJson(path.join(work,'look.json'),'Comparison')
      text+='  '+sheet+'  reference on top. Look at it: the numbers only point to differences\n'+Object.entries(result).map(([n,r])=>n+': layout '+r.layout+', tones '+r.tones+', color '+r.color+(r.hints.length?' | '+r.hints.join('; '):'')).join('\n')+'\n'
    }
    return text
  }finally{clean(work)}
}
module.exports={plan,ability,compile,sample,command,shapes,luau,find,SHAPES,PALETTE,HERE,usage}
