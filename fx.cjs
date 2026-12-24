'use strict'
// Effects from a reference image. One recipe describes the pieces and the timeline; Blender builds the
// pieces and the preview, and the same compiled timeline drives Roblox and Godot.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process')
const HERE=path.join(__dirname,'fx'),SHAPES=['core','shell','halo','ribbon','orbit','arc','slash','hoop','ring','flare','burst','tail','bow','rock','crystal','kite','cracks','crescent','disc']
const SOLID=new Set(['core','rock','crystal']),EASES=['linear','in','out','inout','back','step'],ANCHORS=['cast','ball','hit','path','ground'],FACES=['none','camera','x','y']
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
    const text=fs.readFileSync(path.join(__dirname,'blender','fx_shapes.py'),'utf8').replace(/\r/g,'')
    signatures=Object.fromEntries(SHAPES.map(s=>{
      const m=text.match(new RegExp('^def '+s+'\\(pal(?:, )?([\\s\\S]*?)\\):\\n(?:    \"\"\"([\\s\\S]*?)\"\"\")?','m')),line=m[1].replace(/\s+/g,' ')
      const kinds=Object.fromEntries([...line.matchAll(/(\w+)=(\(\(|'|True|False|-?[\d.]+)/g)].map(([,k,v])=>[k,v==='(('?'rows':v==="'"?'color':/^[TF]/.test(v)?'flag':v.includes('.')?'number':'count']))
      const body=name=>text.slice(text.indexOf('\ndef '+name+'(')).split(/\n(?=\n\n)/)[0]
      const code=body(s)+(body(s).includes('ramped(')?body('ramped'):''),colors=Object.keys(PALETTE).filter(c=>code.includes("'"+c+"'"))
      return [s,{line,kinds,colors,note:(m[2]??'').replace(/\s+/g,' ')}]
    }))
  }
  return signatures[shape]
}

function compile(r){
  const fail=(where,why)=>{throw Error('Recipe '+where+': '+why)}
  const known=(o,keys,where)=>{for(const k of Object.keys(o))if(!keys.includes(k))fail(where,'unknown field "'+k+'". Use '+keys.join(', '))}
  if(!plain(r))fail('file','expected a JSON object')
  known(r,['name','note','duration','path','palette','pieces','actors','cues','shots','cuts'],'top level')
  for(const k of ['actors','cues','shots'])if(r[k]!==undefined&&!Array.isArray(r[k]))fail(k,'expected a list')
  const colors=(o,where)=>{if(o===undefined)return;if(!plain(o))fail(where,'expected colors by name');known(o,Object.keys(PALETTE),where)}
  colors(r.palette,'palette')
  if(!/^[A-Z][A-Za-z0-9]{0,39}$/.test(r.name??''))fail('name','use letters and digits, starting with a capital, such as AzureOrb')
  if(r.name.toLowerCase()==='fxplayer')fail('name','FxPlayer is the name of the player script')
  if(!num(r.duration)||r.duration<=0||r.duration>30)fail('duration','seconds from 0 to 30')
  const vec=(v,where,d)=>v===undefined?d:Array.isArray(v)&&v.length===3&&v.every(num)?v:fail(where,'expected [x, y, z]')
  const palette={...PALETTE,...r.palette}
  for(const [k,v] of Object.entries(palette))if(!/^#[0-9a-f]{6}$/i.test(v))fail('palette.'+k,'expected "#rrggbb"')
  const color=(v,where)=>(Object.hasOwn(palette,v)?palette[v]:null)??(/^#[0-9a-f]{6}$/i.test(v)?v:fail(where,'unknown color '+JSON.stringify(v)))
  const travel=r.path??{}
  known(travel,['cast','hit','time','arc'],'path')
  const route={cast:vec(travel.cast,'path.cast',[0,.6,0]),hit:vec(travel.hit,'path.hit',[3,0,0]),time:travel.time??[0,0],arc:travel.arc??0}
  if(!Array.isArray(route.time)||route.time.length!==2||!route.time.every(num)||route.time[1]<route.time[0])fail('path.time','expected [start, end] in seconds')
  if(!num(route.arc))fail('path.arc','expected a number')

  const pieces={}
  if(!plain(r.pieces)||!Object.keys(r.pieces).length)fail('pieces','add at least one piece')
  for(const [name,p] of Object.entries(r.pieces)){
    if(!/^[A-Za-z][A-Za-z0-9]{0,30}$/.test(name))fail('pieces.'+name,'names use letters and digits only')
    if(!plain(p)||!SHAPES.includes(p.shape))fail('pieces.'+name,'shape must be one of '+SHAPES.join(', '))
    const {shape,palette:own,...params}=p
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
    pieces[name]={shape,params,solid:SOLID.has(shape),add:shape==='halo',...(own&&{palette:Object.fromEntries(Object.entries(own).map(([k,v])=>[k,color(v)]))})}
  }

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
  r.actors.forEach((a,n)=>{
    const w='actors['+n+']'
    if(!plain(a))fail(w,'expected an object')
    known(a,['piece','note','at','anchor','along','face','pos','shift','rot','spin','scale','alpha','wipe','erase','tint','vel','gravity','bias','scatter'],w)
    if(!Object.hasOwn(pieces,a.piece))fail(w,'unknown piece '+JSON.stringify(a.piece)+'. Pieces: '+Object.keys(pieces).join(', '))
    const at=a.at??[0,r.duration]
    if(!Array.isArray(at)||at.length!==2||!at.every(num)||at[0]<0||at[1]<=at[0]||at[1]>r.duration+1e-6)fail(w+'.at','expected [start, end] inside 0 to '+r.duration)
    if(a.anchor!==undefined&&!ANCHORS.includes(a.anchor))fail(w+'.anchor','must be '+ANCHORS.join(', '))
    if(a.face!==undefined&&!FACES.includes(a.face))fail(w+'.face','must be '+FACES.join(', '))
    if((a.anchor==='path')!==(a.along!==undefined)||a.along!==undefined&&!(num(a.along)&&a.along>=0&&a.along<=1))fail(w+'.along','anchor "path" needs along from 0 (cast) to 1 (hit)')
    for(const k of ['gravity','bias'])if(a[k]!==undefined&&!num(a[k]))fail(w+'.'+k,'expected a number')
    const base={piece:a.piece,at,anchor:a.anchor??'cast',...(a.along!==undefined&&{along:a.along}),face:a.face??'none',pos:vec(a.pos,w+'.pos',[0,0,0]),shift:vec(a.shift,w+'.shift',[0,0,0]),
      rot:vec(a.rot,w+'.rot',[0,0,0]),spin:vec(a.spin,w+'.spin',[0,0,0]),vel:vec(a.vel,w+'.vel',[0,0,0]),gravity:a.gravity??0,bias:a.bias??0,
      scale:keys(a.scale,w+'.scale',3,[1,1,1],...at),alpha:keys(a.alpha,w+'.alpha',1,1,...at),tint:keys(a.tint,w+'.tint','color',[1,1,1],...at)}
    for(const k of ['wipe','erase'])if(a[k]!==undefined){base[k]=keys(a[k],w+'.'+k,1,0,...at);wiped.add(a.piece)}
    const s=a.scatter
    if(s===undefined){actors.push(base);return}
    known(s,['count','seed','angle','radius','speed','size','delay','depth','spin','life'],w+'.scatter')
    if(!Number.isInteger(s.count)||s.count<1||s.count>60)fail(w+'.scatter.count','from 1 to 60')
    const next=random(s.seed??n+1),range=(v,d,k)=>{const q=v===undefined?d:num(v)?[v,v]:v;if(!Array.isArray(q)||q.length!==2||!q.every(num))fail(w+'.scatter.'+k,'expected a number or [min, max]');return q}
    const pick=q=>q[0]+(q[1]-q[0])*next()
    const angle=range(s.angle,[0,360],'angle'),radius=range(s.radius,[0,0],'radius'),speed=range(s.speed,[0,0],'speed'),size=range(s.size,[1,1],'size'),
      delay=range(s.delay,[0,0],'delay'),depth=range(s.depth,[0,0],'depth'),spin=range(s.spin,[0,0],'spin'),life=range(s.life,[1,1],'life')
    if(Math.min(...delay)<0)fail(w+'.scatter.delay','must not be negative')
    if(Math.min(...life)<=0||Math.max(...life)>1)fail(w+'.scatter.life','a part of the actor time, above 0 and up to 1')
    for(let i=0;i<s.count;i++){
      // Spread evenly, then jitter: random angles alone leave holes and clumps.
      const deg=angle[0]+(angle[1]-angle[0])*(i+.15+.7*next())/s.count,rad=deg*Math.PI/180,dir=[Math.cos(rad),Math.sin(rad),pick(depth)]
      const q=pick(radius),v=pick(speed),k=pick(size),late=pick(delay),t0=at[0]+late,long=(at[1]-at[0]-late)*pick(life)
      if(t0>=at[1]-.02)fail(w+'.scatter.delay','longer than the actor')
      const move=list=>list.map(([t,x,e])=>[round(t0+(t-at[0])/(at[1]-at[0])*long),x,e])
      const turn=pick(spin)
      actors.push({...base,at:[round(t0),round(t0+long)],pos:base.pos.map((x,j)=>round(x+dir[j]*q)),vel:base.vel.map((x,j)=>round(x+dir[j]*v)),
        rot:[base.rot[0],base.rot[1],round(base.rot[2]+deg)],spin:spin[0]||spin[1]?[round(turn),round(turn*.7),round(turn*.4)]:base.spin,
        scale:move(base.scale).map(([t,x,e])=>[t,x.map(y=>round(y*k)),e]),alpha:move(base.alpha),tint:move(base.tint),
        ...(base.wipe&&{wipe:move(base.wipe)}),...(base.erase&&{erase:move(base.erase)})})
    }
  })
  const height={cast:route.cast[1],ball:route.cast[1],hit:route.hit[1],ground:route.hit[1]}
  for(const a of actors){
    if(a.gravity<=0){if(a.gravity<0)fail('actors','gravity must be positive');continue}
    const v=a.vel[1],h=Math.max(0,(height[a.anchor]??route.cast[1])+a.pos[1]-.03)
    a.land=round(Math.max(0,(v+Math.sqrt(v*v+2*a.gravity*h))/a.gravity))
  }
  if(actors.length>400)fail('actors',actors.length+' after scatter. The limit is 400')
  for(const name of Object.keys(pieces))if(!actors.some(a=>a.piece===name))fail('pieces.'+name,'no actor uses it')
  const cuts=r.cuts??6
  if(!Number.isInteger(cuts)||cuts<2||cuts>12)fail('cuts','from 2 to 12')
  for(const name of wiped)pieces[name].cuts=cuts

  const cues=(r.cues??[]).map((c,i)=>{
    if(!plain(c)||!num(c.at)||typeof c.name!=='string'||!/^[A-Za-z]\w{0,30}$/.test(c.name))fail('cues['+i+']','expected {"at": seconds, "name": "Impact"}')
    known(c,['at','name','shake'],'cues['+i+']')
    if(c.at<0||c.at>r.duration)fail('cues['+i+'].at','outside the effect (0 to '+r.duration+')')
    if(c.shake!==undefined&&!num(c.shake))fail('cues['+i+'].shake','expected a number')
    return {at:c.at,name:c.name,shake:c.shake??0}
  }).sort((a,b)=>a.at-b.at)
  const shots=(r.shots??[]).map((s,i)=>{
    const w='shots['+i+']'
    if(!plain(s))fail(w,'expected an object')
    known(s,['name','time','look','height','pitch','yaw','size','floor','ref','ignore','only'],w)
    if(!/^[a-z][a-z0-9-]{0,30}$/.test(s.name??''))fail(w+'.name','start with a small letter, then small letters, digits and -')
    if(!num(s.time)||!num(s.height)||s.height<=0)fail(w,'time and height are required')
    if(s.time<0||s.time>=r.duration)fail(w+'.time',s.time+' is outside the effect (0 to '+r.duration+')')
    if(s.floor!==undefined&&typeof s.floor!=='boolean')fail(w+'.floor','expected true or false. The color is palette.floor')
    for(const k of ['pitch','yaw'])if(s[k]!==undefined&&!num(s[k]))fail(w+'.'+k,'expected degrees')
    if(s.ref!==undefined&&!(Array.isArray(s.ref)&&s.ref.length===4&&s.ref.every(num)&&s.ref[2]>s.ref[0]&&s.ref[3]>s.ref[1]))fail(w+'.ref','expected [x0, y0, x1, y1] in reference pixels')
    if(s.ignore!==undefined&&!(s.ref&&Array.isArray(s.ignore)&&s.ignore.every(b=>Array.isArray(b)&&b.length===4&&b.every(num))))fail(w+'.ignore','expected a list of [x0, y0, x1, y1] and a ref')
    if(s.only!==undefined&&!(Array.isArray(s.only)&&s.only.every(p=>Object.hasOwn(pieces,p))))fail(w+'.only','expected a list of pieces')
    const size=s.size??(s.ref?[s.ref[2]-s.ref[0],s.ref[3]-s.ref[1]]:[640,480])
    if(!Array.isArray(size)||size.length!==2||!size.every(x=>Number.isInteger(x)&&x>=32&&x<=2048))fail(w+(s.size?'.size':'.ref'),'the picture is '+size.join(' by ')+'. Each side must be a whole number from 32 to 2048 pixels')
    if(!actors.some(a=>a.at[0]<=s.time&&a.at[1]>s.time&&(!s.only||s.only.includes(a.piece))))fail(w,'nothing is visible at '+s.time+'s')
    return {name:s.name,time:s.time,look:vec(s.look,w+'.look',[0,.5,0]),height:s.height,pitch:s.pitch??5,yaw:s.yaw??0,size,floor:s.floor??false,...(s.ref&&{ref:s.ref}),...(s.ignore&&{ignore:s.ignore}),...(s.only&&{only:s.only})}
  })
  if(new Set(shots.map(s=>s.name)).size!==shots.length)fail('shots','names repeat')
  return {format:1,name:r.name,duration:r.duration,path:route,palette,pieces,actors,cues,shots}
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
function luau(fx,parts){
  const keys=(list,f)=>'{'+list.map(k=>'{'+round(k[0])+','+f(k[1])+','+JSON.stringify(k[2])+'}').join(',')+'}'
  const one=a=>'{piece='+JSON.stringify(a.piece)+',at={'+a.at.join(',')+'},anchor='+JSON.stringify(a.anchor)+(a.along!==undefined?',along='+a.along:'')+',face='+JSON.stringify(a.face)+
    ',pos='+v3(a.pos)+',shift='+v3(a.shift)+',rot='+v3(a.rot)+',spin='+v3(a.spin)+',vel='+v3(a.vel)+',gravity='+a.gravity+(a.land!==undefined?',land='+a.land:'')+',bias='+a.bias+
    ',scale='+keys(a.scale,v3)+',alpha='+keys(a.alpha,round)+',tint='+keys(a.tint,v3)+(a.wipe?',wipe='+keys(a.wipe,round):'')+(a.erase?',erase='+keys(a.erase,round):'')+'}'
  return '--!nonstrict\n-- Generated by RTKX Plus from a recipe. Edit the recipe and build again.\n-- Import '+fx.name+'-pieces.fbx and keep the result inside this ModuleScript, named Pieces.\n'+
    'local V, Z, O = Vector3.new, Vector3.zero, Vector3.one\nreturn {\n\tname='+JSON.stringify(fx.name)+',duration='+fx.duration+',model=script:FindFirstChild("Pieces"),\n\tpath={cast='+v3(fx.path.cast)+',hit='+v3(fx.path.hit)+',time='+lua(fx.path.time)+',arc='+fx.path.arc+'},\n\tpieces={\n'+
    Object.entries(fx.pieces).map(([name,p])=>'\t\t["'+name+'"]={solid='+p.solid+',add='+p.add+',parts={'+parts[name].map(q=>'{name='+JSON.stringify(q.name)+',u0='+q.u0+',u1='+q.u1+',center='+v3(q.center)+',size='+v3(q.size)+'}').join(',')+'}},').join('\n')+
    '\n\t},\n\tactors={\n'+fx.actors.map(a=>'\t\t'+one(a)+',').join('\n')+'\n\t},\n\tcues='+lua(fx.cues)+',\n}\n'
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
const readJson=(file,what)=>{let s;try{s=fs.readFileSync(file,'utf8')}catch{throw Error(what+' not found: '+file)}try{return JSON.parse(s.replace(/^\uFEFF/,''))}catch(e){throw Error(what+' is not valid JSON: '+e.message)}}

function readme(fx,engines){
  const s=snake(fx.name),out=['# '+fx.name,'','Gerado pelo RTKX Plus. Edite a receita e gere de novo, em vez de mudar estes arquivos.','','Avisos no tempo: '+(fx.cues.map(c=>c.name+' '+c.at+'s').join(', ')||'nenhum')+'. Duração '+fx.duration+'s.']
  if(engines.includes('roblox'))out.push('','## Roblox','','1. Em `ReplicatedStorage`, crie a pasta `Fx`. Coloque os ModuleScripts `FxPlayer` e `'+fx.name+'` com o conteúdo dos arquivos `.luau`.','2. No Studio, abra o importador 3D e escolha `'+fx.name+'-pieces.fbx`. Deixe **Ignore Vertex Colors** desligado. Renomeie o modelo importado para `Pieces` e coloque dentro de `'+fx.name+'`.','3. Crie um RemoteEvent `Cast` na pasta `Fx`.','',
    '```lua','-- Servidor: valide aqui o dano, o alcance e o tempo de espera. O efeito é só visual.','Fx.Cast:FireAllClients(handPosition, floorPosition, workspace:GetServerTimeNow())','','-- Cliente','local FxPlayer = require(Fx.FxPlayer)','local effect = require(Fx.'+fx.name+')','FxPlayer.preload(effect)','Fx.Cast.OnClientEvent:Connect(function(from, to, startedAt)','\tFxPlayer.play(effect, { from = from, to = to, height = 5, startedAt = startedAt, onCue = function(name, shake) end })','end)','```','','O tamanho importado não importa: o player define o tamanho de cada peça. Um Bloom suave (Threshold perto de 1) completa o brilho.')
  if(engines.includes('godot'))out.push('','## Godot 4','','Copie a pasta `godot/'+s+'` para `res://fx/'+s+'`.','','```gdscript','var fx := FxPlayer.create("res://fx/'+s+'")','add_child(fx)','fx.cue.connect(func(cue_name, shake): pass)  # sons, dano, câmera','fx.play(hand.global_position, floor_position, 1.8)  # 1.8 = altura do personagem','```','','Para o brilho, ligue Glow no Environment: blend Additive, intensity 0.35, HDR threshold 1.0. Com mais de um efeito no projeto, mantenha um só `fx_player.gd` e um `fx_piece.gdshader`. No renderer Compatibility o Glow muda a cor do fundo: teste antes de ligar.')
  return out.join('\n')+'\n'
}

const usage=`rtkx fx shapes --out DIR                                picture of every shape
rtkx fx look IMAGE --out DIR [--box x0,y0,x1,y1]...   palette, bright boxes and enlarged crops
rtkx fx new NAME FILE.json [slash|azure-orb]           start from an example: a small slash (default) or a full ability
rtkx fx check FILE.json                                validate a recipe, no Blender
rtkx fx shapes [NAME]                                  pieces and their options
rtkx fx shots FILE.json --out DIR [--ref IMAGE]        preview in Blender, compared with the reference
rtkx fx build FILE.json --out DIR [--engine roblox|godot|all]   models and scripts
rtkx fx godot FILE.json --out DIR --godot EXE [--ref IMAGE]     run in Godot and take the same shots
Options: --blender EXE (or RTKX_BLENDER), --godot EXE (or RTKX_GODOT)
Palette: ${Object.keys(PALETTE).join(', ')}
Recipe: unit = height of the character, x = direction of the shot, y = up, z = to the viewer, seconds, degrees
  piece: shape, its options (rtkx fx shapes), palette (colors for this piece only)
  actor: piece, at [start, end], anchor cast|ball|hit|path+along|ground, face none|camera|x|y, pos, shift, rot, spin, vel, gravity,
         scale, alpha, tint, wipe, erase, bias (steps of 0.004 toward the camera), scatter.
         Solid pieces have depth and hide what is inside: core (flatten with scale [r, r, 0.02]), rock, crystal. A value or keys [[time, value, ease], ...], ease linear|in|out|inout|back|step
  shot:  name, time, look, height, yaw, pitch, size, floor, only, ref [x0, y0, x1, y1] in the image, ignore [boxes]`

function shapes(name){
  if(name!==undefined&&!SHAPES.includes(name))throw Error('Unknown shape '+name+'. Use '+SHAPES.join(', '))
  return SHAPES.filter(s=>!name||s===name).map(s=>{const o=options(s);return s+'('+o.line+')'+(o.note&&'  '+o.note)+'  Colors: '+o.colors.join(', ')+'.'}).join('\n')+'\n'
}

// One picture with every shape, so nobody has to guess what a name looks like.
function gallery(flags){
  const lying=new Set(['ribbon','orbit','hoop','ring','cracks']),out=path.resolve(flags.out),exe=find('blender',flags.blender)
  const fx=compile({name:'Shapes',duration:1,path:{cast:[0,0,0],hit:[1,0,0]},pieces:Object.fromEntries(SHAPES.map(s=>[s,{shape:s}])),actors:SHAPES.map(s=>({piece:s,at:[0,1]})),
    shots:SHAPES.map(s=>({name:s,time:.5,height:2.5,size:[300,300],look:[0,s==='burst'?.5:0,0],pitch:lying.has(s)?25:0,only:[s]}))})
  fs.mkdirSync(out,{recursive:true})
  const work=fs.mkdtempSync(path.join(out,'.fx-'))
  try{
    fs.writeFileSync(path.join(work,'fx.json'),JSON.stringify(fx))
    blender(exe,'fx_build.py',[path.join(work,'fx.json'),work,'shots'])
    blender(exe,'fx_look.py',['sheet',work,work,'6'])
    fs.copyFileSync(path.join(work,'sheet.png'),path.join(out,'shapes.png'))
  }finally{fs.rmSync(work,{recursive:true,force:true,maxRetries:5,retryDelay:200})}
  return 'shapes.png, six in a row, in the order above\n'
}

function command(args){
  const [action,...rest]=args,flags={box:[]},files=[]
  if([undefined,'help','--help','-h'].includes(action)||rest.includes('--help'))return usage+'\n'
  for(let i=0;i<rest.length;i++){
    if(!rest[i].startsWith('--')){files.push(rest[i]);continue}
    const key=rest[i].slice(2),value=rest[++i]
    if(!['out','box','engine','blender','godot','ref'].includes(key)||value===undefined||value.startsWith('--'))throw Error('Unknown or incomplete option '+rest[i-1]+'\n'+usage)
    if(key==='box'){if(!/^\d+(,\d+){3}$/.test(value))throw Error('--box needs x0,y0,x1,y1 in pixels');flags.box.push(value)}
    else if(flags[key]!==undefined)throw Error('Repeated --'+key)
    else flags[key]=value
  }
  const need=(n,out)=>{
    if(out&&!flags.out)throw Error('Missing --out DIR\n'+usage)
    if(files.length!==n)throw Error('rtkx fx '+action+' takes '+n+' file or name'+(n>1?'s':'')+', got '+files.length+'\n'+usage)
  }
  if(action==='shapes'){if(files.length>1)throw Error(usage);return shapes(files[0])+(flags.out?gallery(flags):'')}
  if(action==='new'){
    if(files.length!==3)need(2)
    const from=files[2]??'slash'
    if(!['slash','azure-orb'].includes(from))throw Error('Examples: slash, azure-orb')
    const base=readJson(path.join(HERE,'examples',from+'.json'),'Example')
    compile({...base,name:files[0]})
    const text=fs.readFileSync(path.join(HERE,'examples',from+'.json'),'utf8').replace(/"name": "\w+"/,()=>'"name": '+JSON.stringify(files[0]))
    try{fs.writeFileSync(files[1],text,{flag:'wx'})}catch(e){throw Error(e.code==='EEXIST'?'File exists: '+files[1]:e.message)}
    return 'Created '+files[1]+'. Change palette, pieces, actors and the ref boxes of the shots.\n'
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
  const fx=compile(readJson(files[0],'Recipe'))
  let most=0
  for(const a of fx.actors)most=Math.max(most,fx.actors.filter(b=>b.at[0]<=a.at[0]&&b.at[1]>a.at[0]).length)
  const about=fx.name+': '+Object.keys(fx.pieces).length+' pieces, '+fx.actors.length+' actors, at most '+most+' at once, '+fx.duration+'s'
  if(action==='check')return about+'\n'
  if(flags.engine!==undefined&&!['roblox','godot','all'].includes(flags.engine))throw Error('--engine is roblox, godot or all')
  if(flags.ref!==undefined&&!fs.statSync(flags.ref,{throwIfNoEntry:false})?.isFile())throw Error('Image not found: '+flags.ref)
  if(action!=='build'&&!fx.shots.length)throw Error('The recipe has no shots')
  const out=path.resolve(flags.out),exe=find('blender',flags.blender),godot=action==='godot'?find('godot',flags.godot):null
  fs.mkdirSync(out,{recursive:true})
  // Fresh work folder, removed at the end, so a failed run never leaves old files that look new.
  const work=fs.mkdtempSync(path.join(out,'.fx-'))
  try{
    const view={...fx,shots:fx.shots.map(s=>{const k=Math.min(3,Math.max(1,Math.round(600/s.size[1])),2048/Math.max(...s.size));return {...s,size:s.size.map(x=>Math.round(x*k))}})}
    fs.writeFileSync(path.join(work,'fx.json'),JSON.stringify(view))
    const engines=action==='build'?(flags.engine&&flags.engine!=='all'?[flags.engine]:['roblox','godot']):action==='godot'?['godot']:[]
    blender(exe,'fx_build.py',[path.join(work,'fx.json'),work,...(action==='shots'?['shots']:[]),...(engines.includes('godot')?['glb']:[]),...(engines.includes('roblox')?['fbx']:[])])
    const parts=readJson(path.join(work,'pieces.json'),'Report'),triangles=Object.values(parts).flat().reduce((n,p)=>n+p.triangles,0)
    const made=[],put=(from,to)=>{fs.mkdirSync(path.dirname(path.join(out,to)),{recursive:true});if(Buffer.isBuffer(from))fs.writeFileSync(path.join(out,to),from);else fs.copyFileSync(from,path.join(out,to));made.push(to)}
    const folder='godot/'+snake(fx.name)+'/'
    const godotFiles=()=>[['fx_player.gd',path.join(HERE,'godot','fx_player.gd')],['fx_piece.gdshader',path.join(HERE,'godot','fx_piece.gdshader')],['fx_shots.gd',path.join(HERE,'godot','fx_shots.gd')],['pieces.glb',path.join(work,'pieces.glb')]]
    let shots=null
    if(action==='build'){
      if(engines.includes('roblox')){put(path.join(HERE,'roblox','FxPlayer.luau'),'roblox/FxPlayer.luau');put(Buffer.from(luau(fx,parts)),'roblox/'+fx.name+'.luau');put(path.join(work,'pieces.fbx'),'roblox/'+fx.name+'-pieces.fbx')}
      if(engines.includes('godot')){for(const [to,from] of godotFiles())put(from,folder+to);put(Buffer.from(JSON.stringify(fx)),folder+'fx.json')}
      put(Buffer.from(readme(fx,engines)),fx.name+'-LEIAME.md')
    }
    if(action==='shots'){for(const s of fx.shots)put(path.join(work,'shot-'+s.name+'.png'),'shot-'+s.name+'.png');shots='shot-'}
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
      for(const s of fx.shots)put(path.join(work,'godot-'+s.name+'.png'),'godot-'+s.name+'.png')
      shots='godot-'
    }
    let text=about+', '+triangles+' triangles in '+Object.values(parts).flat().length+' meshes\n'+made.map(f=>'  '+f).join('\n')+'\n'
    if(shots&&flags.ref&&fx.shots.some(s=>s.ref)){
      blender(exe,'fx_look.py',['compare',path.resolve(flags.ref),work,path.join(work,'fx.json'),shots])
      const sheet=shots==='shot-'?'compare.png':'compare-godot.png'
      put(path.join(work,'compare.png'),sheet)
      const result=readJson(path.join(work,'look.json'),'Comparison')
      text+='  '+sheet+'  reference on top. Look at it: the numbers only point to differences\n'+Object.entries(result).map(([n,r])=>n+': layout '+r.layout+', tones '+r.tones+', color '+r.color+(r.hints.length?' | '+r.hints.join('; '):'')).join('\n')+'\n'
    }
    return text
  }finally{fs.rmSync(work,{recursive:true,force:true,maxRetries:5,retryDelay:200})}
}
module.exports={compile,sample,command,shapes,luau,find,SHAPES,PALETTE,HERE,usage}
