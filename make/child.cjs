'use strict'
// The only process that runs a recipe or opens a picture. Started without permission to write, to open the network
// or to start programs. It gets one job on stdin and answers with text and files for the parent to save.
const fs=require('node:fs'),path=require('node:path')
const program=require('./program.cjs'),im=require('./image.cjs'),photo=require('./photo.cjs'),render=require('./render.cjs')
const file=(name,p)=>({name,data:(Buffer.isBuffer(p)?p:im.png(p)).toString('base64')}),near=x=>Math.round(x*100)/100
const tokens=p=>Math.ceil(p.w/28)*Math.ceil(p.h/28)
function job(j){
  const dir=path.dirname(j.file),stem=path.basename(j.file).replace(/\.\w+$/,''),opened=new Map(),picture=f=>opened.get(f)??opened.set(f,im.read(f)).get(f)
  if(j.action==='guides'){
    const p=picture(j.file),points=j.points??[[p.w/2,p.h/2]]
    const guides=require('./grid-report.cjs').guides(p,points)
    return {text:p.w+' x '+p.h+' px, '+(j.points?'supplied':'assumed center')+' vanishing points '+JSON.stringify(points)+'\n  '+stem+'.guides.png ('+tokens(guides)+' tokens to look at): rulers in pixels and lines to those points',files:[file(stem+'.guides.png',guides)]}
  }
  if(j.action==='photo')return measure(j,stem,picture(j.file))
  const traces=new Map(),read=n=>{const f=path.resolve(dir,n);if(!traces.has(f)){let t;try{t=JSON.parse(fs.readFileSync(f,'utf8'))}catch(e){throw Error('trace "'+n+'": '+(e.code==='ENOENT'||e.code==='ERR_ACCESS_DENIED'?'file not found beside the recipe. Make it with: rtkx make photo IMAGE':'not a file of rtkx make photo'))}if(t.kind!=='object'||!t.all)throw Error('trace "'+n+'" is not a file of rtkx make photo');traces.set(f,t)}return traces.get(f)}
  let shape;const named=/\bphoto\(\s*['"]([^'"]+)['"]/.exec(j.code)?.[1]??null,ref=j.ref??(named?path.resolve(dir,named):null)
  const there=f=>{try{return fs.existsSync(f)}catch{return false}};if(ref&&!there(ref))throw Error('photo "'+path.basename(ref)+'": file not found beside the recipe')
  if(ref&&!/\.json$/i.test(ref)){const p=picture(ref);shape=p.w/p.h}
  const build=(code,o={})=>program.build(code,{file:path.basename(j.file),aspect:shape,phone:j.phone,trace:(n,k)=>photo.tracing(read(n),k),...o}),scene=build(j.code)
  const traced=(j.ref&&/\.json$/i.test(j.ref)?read(path.relative(dir,j.ref)):null)??(scene.ref&&/\.json$/i.test(scene.ref)?read(scene.ref):null),tall=scene.tall??(()=>{const b=program.bounds(scene.parts);return b.hi[1]-b.lo[1]})()
  const b=scene.parts.length?program.bounds(scene.parts):{lo:[0,0,0],hi:[0,0,0]},notes=require('./advise.cjs').advise(scene),k=n=>n>=1e4?Math.round(n/1e3)+' thousand':n
  const about=scene.name+': '+b.hi.map((x,i)=>near(x-b.lo[i])).join(' x ')+' studs, '+notes.cost.pieces+' pieces, '+k(notes.cost.triangles)+' triangles, about '+notes.cost.draws+' draws'+(scene.land?', with ground':'')
  const say=[about,...notes.map(x=>'! '+x),...scene.lines.map(x=>'> '+x)],files=[],C=require('./compare.cjs')
  const place=scene.photo&&ref&&shape?picture(ref):null
  const compare=(sc,big)=>traced?C.object(sc,traced,tall,{height:big?820:560}):place?C.scene(sc,place,{width:big?700:448}):null
  const colors=r=>r.colors.filter(c=>c.off>7).slice(0,5).map(c=>c.m+' '+c.drawn+' should look '+c.photo)
  const shown=()=>require('./live.cjs').light(scene)
  if(j.action==='pbr-source')return require('./pbr-source.cjs').extract(scene)
  if(j.action==='scene')return {text:say.join('\n'),scene:shown()}
  if(j.action==='camera'){if(!place)throw Error('compare needs a photo of a place: photo("place.jpg", {...}) in the recipe, or --ref FILE');const c=render.lensCam(scene.photo);return {name:scene.name,pos:c.pos,dir:c.dir,fov:scene.photo.fov}}
  if(j.action==='compare'){
    if(!place)throw Error('compare needs a photo of a place: photo("place.jpg", {...}) in the recipe, or --ref FILE')
    const r=C.screen(scene,place,picture(j.shot),{width:j.big?760:560});files.push(file(stem+'.studio.png',r.picture))
    return {text:r.text+'\n  '+stem+'.studio.png ('+tokens(r.picture)+' tokens to look at): photo, Studio',files,scene:shown(),score:r.near}
  }
  if(j.action==='draw'){
    const r=j.views?null:compare(scene,j.big)
    if(r){files.push(file(stem+'.compare.png',r.picture));say.push(r.text);const c=colors(r);if(c.length)say.push('  colors: '+c.join('; '));say.push('  '+stem+'.compare.png ('+tokens(r.picture)+' tokens to look at): photo, drawing'+(traced?', difference':''));return {text:say.join('\n'),files,scene:shown(),score:traced?r.iou:r.near}}
    const P=render.prepare(scene),d=P.hi.map((x,i)=>x-P.lo[i]),high=d[1]>Math.max(d[0],d[2])*1.15,list=j.views??(high?['front','hero','side']:P.R<40?['hero','front','top']:['hero','low','top']),k=j.big?1.6:1,one=high?[300,560]:[440,320],n=list.length,cols=high?n:Math.min(2,n)
    const size=n===1?(high?[420,640]:[840,520]):one,[w,h]=size.map(x=>Math.round(x*k)),rows=Math.ceil(n/cols),sheet=im.blank(w*cols+(cols-1)*6,h*rows+(rows-1)*6)
    // One wide picture first when there are three views of a place.
    list.forEach((v,i)=>{const wide=!high&&n===3&&i===0,W=wide?w*2+6:w,x=high?i*(w+6):n===3?(i?(i-1)*(w+6):0):(i%2)*(w+6),y=high?0:n===3?(i?h+6:0):Math.floor(i/2)*(h+6),cam=v==='photo'?render.lensCam(scene.photo):/,/.test(v)?render.look(P,v.split(',').map(Number),v.split(',').length>2?Number(v.split(',')[2]):40,W/h):render.view(P,v,W/h),q=render.draw(P,cam,W,h);im.paste(sheet,q,x,y);if(n>1)im.label(sheet,v,x+4,y+4)})
    files.push(file(stem+'.png',sheet));say.push('  '+stem+'.png ('+tokens(sheet)+' tokens to look at): '+list.join(', '));return {text:say.join('\n'),files,scene:shown()}
  }
  if(j.action==='bake'){
    if(!place||traced)throw Error('bake requires photo() and a reference image')
    const B=require('./bake.cjs'),model=B.bake(scene,place)
    const glb=B.encode(model),picture=B.preview(model,scene.look.sky),mb=n=>(n/1e6).toFixed(1)+' MB'
    files.push(file(stem+'.baked.glb',glb),file(stem+'.baked.png',picture))
    say.push('  '+stem+'.baked.glb ('+mb(glb.length)+(glb.length>12e6&&!j.phone?', --phone is much lighter':'')+')','  '+stem+'.baked.png ('+tokens(picture)+' tokens to look at): from the camera of the photo')
    if(j.viewer){
      files.push(file(stem+'.atelier.html',require('./atelier.cjs').viewer(model,glb,scene.name)))
      say.push('  '+stem+'.atelier.html ('+mb(files.at(-1).data.length*.75)+'): opens in a browser with no internet. The photo is inside it')
    }
    say.push('True only from the camera of the photo. Hidden faces use '+(scene.look.extendTextures?'estimated textures or plain colors':'plain colors')+'. Not for Roblox: use build')
    say.push(model.report.triangles+' triangles, '+model.report.textures+' textures')
    const R=require('./record.cjs'),record=R.record(j,place,files,{triangles:model.report.triangles,textures:model.report.textures,projection:R.compareRGB(place,picture)})
    files.push(file(stem+'.bake.record.json',Buffer.from(JSON.stringify(record,null,2)+'\n')))
    return {files,text:say.join('\n')}
  }
  if(j.action==='zoom'){
    if(!place||traced)throw Error('zoom requires photo() and a reference image')
    const cost={},report=require('./zoom.cjs').zoom(scene,place,j.code,j.box,j.big,(name,p)=>{files.push(file(stem+'.zoom.'+name+'.png',p));cost[name]=tokens(p)})
    files.push(file(stem+'.zoom.json',Buffer.from(JSON.stringify(report,null,2))))
    for(const r of report)say.push(r.name+': error '+r.levels.map(q=>near(q.error)).join(' / ')+' at full, half and quarter size. '+stem+'.zoom.'+r.name+'.png ('+cost[r.name]+' tokens to look at): photo, drawing')
    return {files,text:say.join('\n')}
  }
  if(j.action==='grid'){
    if(!place||traced)throw Error('grid requires photo() and a reference image')
    const {sheet,render:preview,data}=require('./grid-report.cjs').report(scene,place,j.big?1120:736)
    const tiles=require('./tiles.cjs').inspect(place,preview,data)
    files.push(file(stem+'.tiles.png',tiles))
    say.push(data.cells.filter(c=>c.match.reliable).length+' of '+data.cells.length+' cells with a distinct local match')
    const regions=require('./refine.cjs').regions(j.code).slice(1)
    if(regions.length){
      const {paper,rows}=require('./detail.cjs').details(place,preview,regions)
      data.registration=rows
      files.push(file(stem+'.details.png',paper))
    }
    files.push(file(stem+'.grid.png',sheet),file(stem+'.grid.json',Buffer.from(JSON.stringify(data,null,2))),file(stem+'.view.png',preview))
    say.push('Grid '+data.columns+' x '+data.rows+', '+data.groups.length+' groups, '+data.pins.length+' pins. Largest differences, column and row from the top left:')
    for(const c of data.cells.slice(0,6))say.push('  '+(c.x+1)+','+(c.y+1)+' error '+Math.round(c.error)+(Math.abs(c.bias)>4?', drawing '+(c.bias>0?'lighter':'darker')+' by '+Math.round(Math.abs(c.bias)):'')+(Math.abs(c.detail)>1.5?', '+(c.detail>0?'more':'less')+' detail than the photo':'')+(c.match.reliable?', move it '+near(c.match.dx)+' px right and '+near(c.match.dy)+' px down'+(c.match.scale!==1?', size x'+c.match.scale:''):''))
    for(const p of data.pins.filter(p=>p.delta>p.tolerance).slice(0,6))say.push('  pin '+p.name+' is '+near(p.delta)+' px away')
    const R=require('./record.cjs'),record=R.record(j,place,files,R.gridMetrics(data))
    files.push(file(stem+'.grid.record.json',Buffer.from(JSON.stringify(record,null,2)+'\n')))
    say.push('  To look at, only if the words are not enough: '+stem+'.tiles.png ('+tokens(tiles)+' tokens) worst parts, '+stem+'.grid.png ('+tokens(sheet)+') perspective and error, '+stem+'.view.png ('+tokens(preview)+') the drawing')
    return {files,text:say.join('\n')}
  }
  if(j.action==='refine'){
    if(!place||traced)throw Error('refine needs a scene with photo() and a reference image')
    const {code,report,picture:preview,original}=require('./refine.cjs').refine(j.code,scene,place,build,j.seconds)
    const sc=build(code)
    files.push(file(stem+'.refined.js',Buffer.from(code)),file(stem+'.errors.json',Buffer.from(JSON.stringify(report,null,2))),file(stem+'.refined.png',preview),file(stem+'.before.png',original))
    say.push('Local image error (lower is better): '+near(report.before.error)+' -> '+near(report.final.error)+' in '+report.tries+' trials. Your recipe is unchanged; the new one is '+stem+'.refined.js','  '+stem+'.refined.png ('+tokens(preview)+' tokens to look at)')
    for(const a of report.final.areas)say.push(a.name+': '+near(a.error))
    return {files,text:say.join('\n'),scene:require('./live.cjs').light(sc)}
  }
  if(j.action==='fit'){
    if(!traced&&!place)throw Error('fit needs a picture: photo("place.jpg", {...}) or trace("object.trace.json", height) in the recipe, or --ref FILE')
    const F=require('./fit.cjs'),T=traced?C.target(traced,tall,220):C.sceneTarget(place,150),loss=sc=>traced?C.objectLoss(sc,T):C.sceneLoss(sc,T),l0=loss(scene),was=C.shown(scene,l0.id),before=compare(scene)
    let code=j.code,found=null
    if(traced||j.shapes){found=F.fit(code,c=>{const sc=build(c),l=loss(sc);return l.loss*(traced?1:4)+C.hidden(was,C.shown(sc,l.id))},{seconds:j.seconds??20,scale:traced?tall:30});code=found.code}
    let painted=0,kept=code,best=null;for(let k=0;k<3;k++){const r=compare(build(code)),x=F.colors(code,r.colors);if(!x.n)break;painted=Math.max(painted,x.n);code=x.code}
    best=compare(build(code),j.big);const off=r=>r.colors.reduce((s,c)=>s+c.off*c.n,0)/(r.colors.reduce((s,c)=>s+c.n,0)||1)
    if(off(best)>off(before)+.5){code=kept;painted=0;best=compare(build(code),j.big)}
    files.push(file(stem+'.compare.png',best.picture))
    const score=r=>traced?Math.round(r.iou*1000)/10:Math.round(r.near*1000)/10
    say.push((traced?'outline ':'colors by area ')+score(before)+'% -> '+score(best)+'%, color error '+near(off(before))+' -> '+near(off(best))+(found?'. '+found.moved+' of '+found.numbers+' numbers moved in '+found.tries+' tries':'')+(painted?', '+painted+' colors':'')+'. The recipe has the new values',best.text.split('\n').slice(1).join('\n')||'  nothing large left','  '+stem+'.compare.png ('+tokens(best.picture)+' tokens to look at)')
    return {text:say.filter(Boolean).join('\n'),files,code,scene:require('./live.cjs').light(build(code)),score:traced?best.iou:best.near,before:traced?before.iou:before.near}
  }
  if(j.action==='build'){
    const R=require('./roblox.cjs'),solid=build(j.code,{coarse:true,spots:scene.spots}),L=R.luau(scene,{version:j.version,origin:j.at??[0,0,0],fixed:!!j.at,withLight:j.light,withTerrain:j.terrain,phone:j.phone,solid}),many=(l,k)=>l.map((x,i)=>({name:stem+k+(l.length>1?'.'+(i+1):'')+'.luau',data:Buffer.from(x).toString('base64')})),out=many(L.files,''),c=L.cost
    say.splice(1,0,'With parts only: '+L.parts+' Roblox parts'+(L.ground?' and '+L.ground+' of ground':'')+' in '+L.files.length+' script'+(L.files.length>1?'s':'')+(L.hidden?' ('+L.hidden+' hidden ones left out)':''))
    if(L.library.items.length){
      const g=R.gltf(scene,{only:'models'});out.push({name:stem+'.models.gltf',data:Buffer.from(g.text).toString('base64')})
      say.splice(2,0,'With its '+c.models+' smooth models: '+c.pieces+' pieces, '+k(c.triangles)+' triangles, about '+c.draws+' draws for the graphics card. Import '+stem+'.models.gltf once in Studio (3D Importer), then run the script: it copies them'+(j.mesh?'':'. Only to look at it now, with no import: build --mesh'))
      if(j.mesh)out.push(...many(R.models(L.library,scene,{version:j.version}),'.models'))
    }
    if(j.gltf){const g=R.gltf(scene);out.push({name:stem+'.gltf',data:Buffer.from(g.text).toString('base64')});say.push(stem+'.gltf: the whole thing with its textures, for Blender and other programs')}
    if(scene.photo){const c=render.lensCam(scene.photo),o=j.at??[0,0,0];say.push('Same view as the photo in Studio: camera at '+c.pos.map((x,i)=>near(x+o[i])).join(', ')+' looking at '+c.pos.map((x,i)=>near(x+o[i]+c.dir[i]*100)).join(', ')+', FieldOfView '+scene.photo.fov)}
    if(j.terrain&&(scene.land||scene.pools))say.push('--terrain: ground and water are the Terrain of Roblox and write over what is there. Without it they are pieces of the model');return {text:say.join('\n'),files:out,scene:shown(),parts:L.parts}
  }
  throw Error('unknown job')
}
function measure(j,stem,p){
  if(Math.min(p.w,p.h)<24)throw Error('The picture is only '+p.w+' x '+p.h+'. Send a larger one')
  const whole=p;if(j.box)p=im.crop(p,j.box)
  let o=null;if(!j.place)try{o=photo.object(p,{flip:j.flip,add:j.add??[],drop:j.drop??[],max:j.big?1300:900})}catch(e){if(j.object)throw e}
  const looks=o&&(j.object||o.plain>.8&&o.touch<.04)
  if(looks){
    const tall=j.tall??1,{p:q,mask,bounds,...t}=o,sheet=photo.paper(o,tall,j.big?1180:900),n=x=>near(x*tall);void q;void mask;void bounds
    return {files:[{name:stem+'.trace.json',data:Buffer.from(JSON.stringify(t)).toString('base64')},file(stem+'.paper.png',sheet)],text:[
      'object on a plain background, '+tall+' tall and '+n(t.ratio)+' wide'+(Math.abs(t.turned)>.5?', turned '+t.turned+' degrees to stand up':'')+(t.same>.84?', left and right alike ('+Math.round(t.same*100)+'%)':''),
      'width at each twelfth of the height, from the bottom: '+t.width.map(n).join(' '),
      'colors: '+colorsOf(t).join(', '),
      stem+'.paper.png ('+tokens(sheet)+' tokens): the object on ruled paper, in the units of the recipe. Look at it and read the coordinates of each part from it. If the cut is wrong: --add x,y,x,y,x,y (is object) or --drop x,y,... (is background), in pixels of the photo',
      'In the recipe: const t = trace("'+stem+'.trace.json", '+tall+'). t.all, t.cut(y0, y1), t.even(...) are outlines for inflate and extrude, t.width(y) a number'].join('\n')}
  }
  const s=photo.place(p),r=photo.ruled(p,j.big?1100:760),flat=s.palette[0]?.share+(s.sky?.share??0)>=98&&s.palette.length<2
  return {files:[file(stem+'.ruled.png',r)],text:[...(flat?['! this picture is one flat color: nothing in it to copy. Ask for the right file']:[]),'place, '+whole.w+' x '+whole.h+(j.box?' (box)':''),s.sky?'sky '+s.sky.share+'% of the picture, '+s.sky.colors.join(' to ')+'. Skyline from the top, left to right: '+s.sky.line.join(' '):'no clear sky','colors (share, middle across and down): '+s.palette.map(c=>c.color+' '+photo.word(c.color)+' '+c.share+'% at '+c.at.join(',')).join('; '),
    stem+'.ruled.png ('+tokens(r)+' tokens): the photo with rulers from 0 to 1. Decide horizon (height of the far horizon on that ruler), fov (vertical: 35 telephoto, 50 normal, 65 wide) and eye (studs above the ground, 6 for a person)',
    'In the recipe: const p = photo("'+path.basename(j.file)+'", {horizon, fov, eye}). p.spot([left, top, right, bottom]) gives {at, w, h} of what stands on the ground there, p.at(x, y) a ground point, p.far(x, distance) and p.tall(x, y, point) the rest'].join('\n')}
}
function colorsOf(t){const by=[];for(const r of t.regions){const k=by.find(c=>{const a=photo.lab(...[1,3,5].map(i=>parseInt(c.color.slice(i,i+2),16))),b=photo.lab(...[1,3,5].map(i=>parseInt(r.color.slice(i,i+2),16)));return Math.hypot((a[0]-b[0])*.6,a[1]-b[1],a[2]-b[2])<9});if(k)k.area+=r.area;else by.push({color:r.color,area:r.area})}return by.sort((a,b)=>b.area-a.area).slice(0,7).map(c=>c.color+' '+photo.word(c.color)+' '+Math.round(c.area*100)+'%')}
if(require.main===module){
  let s='';process.stdin.setEncoding('utf8').on('data',d=>s+=d).on('end',()=>{let r;try{r=job(JSON.parse(s))}catch(e){r={error:e.message}}process.stdout.write(JSON.stringify(r))})
}
module.exports={job}
