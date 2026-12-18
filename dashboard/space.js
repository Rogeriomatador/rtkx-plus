'use strict'
// Unit quaternions compose rotations in camera space without poles or angle limits.
function turn(axis,angle){
  const q=[0,0,0,Math.cos(angle/2)]
  q[axis]=Math.sin(angle/2)
  return q
}
function compose([x,y,z,w],[a,b,c,d]){
  const q=[w*a+x*d+y*c-z*b,w*b+y*d+z*a-x*c,w*c+z*d+x*b-y*a,w*d-x*a-y*b-z*c]
  const length=Math.hypot(...q)
  return q.map(v=>v/length)
}
function camera([x,y,z,w],s){
  const a=1-2*(y*y+z*z),b=2*(x*y-z*w),c=2*(x*z+y*w)
  const d=2*(x*y+z*w),e=1-2*(x*x+z*z),f=2*(y*z-x*w)
  const g=2*(x*z-y*w),h=2*(y*z+x*w),i=1-2*(x*x+y*y)
  // Keep focal length constant in world units. Optical zoom preserves the cursor anchor.
  function project(p){
    const X=p[0],Y=p[1],Z=p[2]
    const k=1500/Math.max(60,1500-g*X-h*Y-i*Z)
    return [(a*X+b*Y+c*Z)*k*s,(d*X+e*Y+f*Z)*k*s,k]
  }
  project.unproject=(u,v,k)=>{
    const X=u/(k*s),Y=v/(k*s),Z=1500*(1-1/k)
    return [a*X+d*Y+g*Z,b*X+e*Y+h*Z,c*X+f*Y+i*Z]
  }
  return project
}
function spaceView(pick){
  const el=id=>document.getElementById(id),canvas=el('space'),ctx=canvas.getContext('2d')
  const bg=document.createElement('canvas'),sky=bg.getContext('2d')
  let w,h,dpr,zoom=1,dx=0,dy=0,spin=0,orientation=turn(0,0),project,mode='galaxy',hover,selected,drag,points=[],links=[],prior=0
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  let playing=!reduced
  let seed=37
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function glow(c,x,y,r,color,alpha){
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color);g.addColorStop(1,'transparent')
    c.globalAlpha=alpha;c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
  }
  function orb(x,y,r,color,time){
    const g=ctx.createRadialGradient(x-r*.21,y-r*.23,0,x,y,r)
    g.addColorStop(0,'white');g.addColorStop(.35,'#f6fcff')
    g.addColorStop(.8,color);g.addColorStop(1,'#ffffff')
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
    if(r<5)return
    ctx.save()
    ctx.strokeStyle=color;ctx.lineWidth=Math.min(2,r*.1)
    for(let j=0;j<2;j++){
      const a=(j?-1:1)*time+j*Math.PI
      ctx.globalAlpha=.75-j*.25
      ctx.beginPath();ctx.arc(x,y,r*(1.24+.27*j),a,a+2.1);ctx.stroke()
      glow(ctx,x+Math.cos(a)*r*(1.24+.27*j),y+Math.sin(a)*r*(1.24+.27*j),r*.48,color,.95)
    }
    ctx.restore()
  }
  function resize(){
    w=canvas.clientWidth;h=canvas.clientHeight;dpr=Math.min(devicePixelRatio,el('eco').checked?1:2)
    for(const c of [ctx,sky]){
      c.canvas.width=w*dpr;c.canvas.height=h*dpr;c.scale(dpr,dpr)
    }
    seed=911
    for(let i=0;i<650;i++){
      const x=rand()*w,y=h*.7-x*h*.47/w+(rand()+rand()+rand()-1.5)*h*.42
      glow(sky,x,y,rand()*120+8,i%3?'#8192a2':'#84776c',.007+rand()*.018)
    }
    for(let i=0;i<w*h/170;i++){
      sky.globalAlpha=.08+rand()**4*.47;sky.fillStyle='#cccfd9'
      const r=.35+rand()**5*1.25;sky.fillRect(rand()*w,rand()*h,r,r)
    }
    sky.globalAlpha=1
  }
  el('eco').onchange=()=>{lastState='';resize()}
  new ResizeObserver(resize).observe(canvas)
  const dust=Array.from({length:5900},(_,i)=>{
    const r=i<3200?295+(rand()+rand()+rand()-1.5)*30:rand()*465
    const a=i<3200?rand()*Math.PI*2:i%3*Math.PI*2/3+r*.011+(rand()+rand()-1)*1.6
    return [Math.cos(a)*r,Math.sin(a)*r,(rand()+rand()-1)*17,rand()**4]
  })
  function update(entries,edges){
    lastState=''
    const old=new Map(points.map(n=>[n.id,n]))
    points=entries.map((entry,i)=>{
      const a=i*2.39996,r=entry.orbit,prev=old.get(entry.id)
      return {...entry,px:prev?.px,py:prev?.py,depth:prev?.depth,phase:entry.phase??a,x:prev?.x??Math.cos(a)*r,y:prev?.y??Math.sin(a)*r,
        z:prev?.z??Math.sin(a*5)*r*.32,vx:0,vy:0,birth:prev?.birth??performance.now()}
    })
    const lookup=new Map(points.map(n=>[n.id,n]))
    links=edges.map(([a,b])=>[lookup.get(a),lookup.get(b)]).filter(([a,b])=>a&&b)
    hover=null;el('tip').hidden=true
  }
  function physics(){
    const nodes=points.filter(n=>!n.star)
    for(let i=0;i<nodes.length;i++){
      const a=nodes[i]
      a.vx-=a.x*.008;a.vy-=a.y*.008
      for(let j=0;j<i;j++){
        const b=nodes[j],x=a.x-b.x,y=a.y-b.y
        const k=1700/Math.pow(60+x*x+y*y,1.5)
        a.vx+=k*x;b.vx-=k*x;a.vy+=k*y;b.vy-=k*y
      }
    }
    for(const [a,b] of links){
      if(b.star)continue
      const x=a.x-b.x,y=a.y-b.y,k=(1-145/Math.max(1,Math.hypot(x,y)))*el('force').value*.003
      a.vx-=k*x;b.vx+=k*x;a.vy-=k*y;b.vy+=k*y
    }
    for(const n of nodes){
      if(n.id==='total'||drag?.node===n)continue
      n.x+=(n.vx*=.82);n.y+=(n.vy*=.82)
    }
  }
  const unit=()=>Math.max(.1,Math.min(w/(mode==='galaxy'&&el('shape').value!=='galaxy'?820:1030),h/740))*zoom
  let lastState=''
  const renderer=modelRenderer()
  let animation=0,lastShape='',cloud=[],from=[],origins=new Map(),changeAt=-Infinity
  const duration=960
  function transition(now,next){
    from=lastShape==='network'?[]:cloud
    origins=new Map(points.map(n=>[n.id,[n.px,n.py,n.depth]]))
    changeAt=lastShape&&next&&playing&&!reduced&&Number(el('speed').value)>0?now:-Infinity
    lastShape=next
  }
  function frame(now){
    requestAnimationFrame(frame)
    if(!w||document.hidden||!el('report').hidden)return
    const moving=playing&&Number(el('speed').value)>0
    const next=mode==='galaxy'?el('shape').value:'network'
    if(next!==lastShape)transition(now,next)
    const progress=moving?Math.min(1,(now-changeAt)/duration):1
    // Keep direct manipulation and morphs responsive even in economy mode.
    const interval=drag||progress<1?30:!moving?120:el('eco').checked?64:30
    if(now-prior<interval)return
    if(progress===1&&changeAt!==-Infinity){changeAt=-Infinity;from=[];origins.clear()}
    const ease=progress*progress*(3-2*progress),bendScale=Math.sin(Math.PI*ease)*Math.min(w,h)*.16
    function blend(p,i,count){
      if(!from.length)return p
      const a=from[Math.floor(i*from.length/count)]
      const bend=bendScale*((i%17)/16-.5)
      return [a[0]+(p[0]-a[0])*ease+bend,a[1]+(p[1]-a[1])*ease-bend*.6,a[2]+(p[2]-a[2])*ease]
    }
    if(!moving&&!drag){
      const state=[w,h,zoom,dx,dy,...orientation,mode,hover?.id,selected,...['labels','dust','size','tilt','shape','tint','speed'].map(id=>el(id).type==='checkbox'?el(id).checked:el(id).value)].join('/')
      if(state===lastState)return
      lastState=state
    }else lastState=''
    const dt=Math.min(now-prior,100)*Number(el('speed').value);prior=now
    const galaxy=mode==='galaxy',s=unit(),cx=w/2+dx,cy=h/2+dy
    const model=galaxy&&el('shape').value!=='galaxy',tint=el('tint').value
    if(moving){
      if(!hover&&!drag&&el('autoSpin').checked&&galaxy)spin+=dt*(model?.0002:.000042)
      animation+=dt*.002
    }
    if(!galaxy&&moving)physics()
    const t=Number(el('tilt').value)*Math.PI/180,mult=el('size').value/10
    const base=model?compose(turn(0,t-.56),turn(1,spin)):
      galaxy?compose(turn(2,-.115),compose(turn(0,Math.PI/2-t),turn(2,spin))):turn(0,0)
    project=camera(compose(orientation,base),s)
    ctx.globalAlpha=1;ctx.fillStyle=galaxy?'#050609':'#111114';ctx.fillRect(0,0,w,h)
    if(galaxy&&el('dust').checked)ctx.drawImage(bg,0,0,w,h)
    ctx.save();ctx.translate(cx,cy)
    let pixels
    if(model){
      pixels=renderer.render(ctx,el('shape').value,s,project,dt,moving&&!hover&&!drag,tint,el('dust').checked,blend,ease)
      cloud=pixels
    }else if(galaxy){
      ctx.save()
      cloud=dust.map((p,i)=>blend(project(p),i,dust.length))
      if(el('dust').checked||progress<1){
        ctx.fillStyle='#edefff'
        for(let i=0;i<dust.length;i++){
          const r=dust[i][3]
          ctx.globalAlpha=.1+r*.57
          const p=cloud[i]
          const size=Math.min(3,(.6+r)*s*p[2])
          ctx.fillRect(p[0],p[1],size,size)
        }
      }
      ctx.globalAlpha=ease;ctx.strokeStyle='#c5c9de32'
      for(const r of new Set(points.map(n=>n.orbit))){
        if(!r)continue
        ctx.beginPath()
        for(let j=0;j<=192;j++){
          const a=j*Math.PI/96,p=project([r*Math.cos(a),r*Math.sin(a),0])
          ctx.lineTo(p[0],p[1])
        }
        ctx.stroke()
      }
      ctx.restore()
    }
    const byId=new Map(points.map(n=>[n.id,n]))
    const focus=hover||byId.get(selected)
    const related=new Set()
    for(const [a,b] of links)if(a===focus||b===focus){related.add(a);related.add(b)}
    for(const n of points){
      let x=n.x,y=n.y,z=n.z
      if(model){
        const index=Math.floor((Math.abs(n.phase*.61803)%1)*pixels.length)
        const p=pixels[index]
        n.px=p[0];n.py=p[1];n.depth=p[2]
        if(n.id==='total'){
          const anchor=next==='car'?[-128,-45,105]:next==='brain'?[0,-42,75]:[0,0,0]
          ;[n.px,n.py,n.depth]=project(anchor)
        }
        continue
      }
      if(galaxy){
        x=n.orbit*Math.cos(n.phase);y=n.orbit*Math.sin(n.phase);z=0
      }else if(n.star){
        const hub=byId.get(n.hub),r=32+Math.sqrt(n.index%480)*14
        z=(hub?.z||0)+Math.sin(n.phase*3)*r*.77
        x=(hub?.x||0)+Math.cos(n.phase)*r;y=(hub?.y||0)+Math.sin(n.phase)*r
      }
      const p=project([x,y,z]);n.px=p[0];n.py=p[1];n.depth=p[2]
    }
    if(progress<1)for(const n of points){
      const a=origins.get(n.id)
      if(!a||!Number.isFinite(a[0]))continue
      n.px=a[0]+(n.px-a[0])*ease;n.py=a[1]+(n.py-a[1])*ease;n.depth=a[2]+(n.depth-a[2])*ease
      if(n.id==='total'){
        n.py-=bendScale*.65
        n.px+=bendScale*Math.cos(Math.PI*ease)*.7
      }
    }
    for(const [a,b] of links){
      const lit=a===focus||b===focus
      if(galaxy&&!lit)continue
      if(model&&focus?.id==='total'&&!hover)continue
      ctx.globalAlpha=lit?.53:b.star?.08:.25;ctx.strokeStyle=lit?'#d1c2ff':'#c2c4d8'
      ctx.beginPath();ctx.moveTo(a.px,a.py);ctx.lineTo(b.px,b.py);ctx.stroke()
      if(lit&&moving){
        const f=(animation*.36+Math.abs(b.phase))%1
        glow(ctx,a.px+(b.px-a.px)*f,a.py+(b.py-a.py)*f,6,tint,.85)
      }
    }
    const texts=[]
    for(const n of [...points].sort((a,b)=>a.depth-b.depth)){
      const bright=focus===n,age=now-n.birth
      const r=Math.max(1,n.radius*mult*Math.sqrt(s)*n.depth*(model?.73:1)*(1+.13*Math.sin(animation+n.phase))),x=n.px,y=n.py
      if(Math.abs(x+cx-w/2)>w/2+60||Math.abs(y+cy-h/2)>h/2+60)continue
      const color=model&&!n.color?tint:bright?'#c9b2ff':n.color||(model?tint:'#f4f6ff')
      if(galaxy||bright){
        glow(ctx,x,y,r*(n.star?5:6),color,n.star?.33:.47)
        if(model)glow(ctx,x,y,r*2.3,color,.8)
      }
      ctx.globalAlpha=hover&&!related.has(n)&&!bright?.35:1
      if(!n.star&&(bright||galaxy))orb(x,y,r,color,animation+n.phase)
      else{
        ctx.fillStyle=model?'#fff':color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
      }
      if(bright||(moving&&!reduced&&age<1600)){
        ctx.globalAlpha=bright?1:1-age/1600;ctx.strokeStyle=color
        ctx.beginPath();ctx.arc(x,y,r+5+(bright?2+1.5*Math.sin(animation):age*.016),0,Math.PI*2);ctx.stroke()
      }
      if(!n.star&&el('labels').checked&&(!model||bright||zoom>1.65))texts.push(n)
    }
    ctx.font='12px Segoe UI, sans-serif';ctx.textAlign='center';ctx.globalAlpha=1
    const boxes=[]
    for(const n of texts.sort((a,b)=>Number(b===focus)-Number(a===focus))){
      const title=n.label.length>30?n.label.slice(0,28)+'…':n.label
      const x=n.px,y=n.py+Math.max(16,12+n.radius*mult*Math.sqrt(s)),width=ctx.measureText(title).width/2
      if(boxes.some(b=>Math.abs(x-b.x)<width+b.width+7&&Math.abs(y-b.y)<16))continue
      boxes.push({x,y,width});ctx.lineWidth=3;ctx.strokeStyle='#08090bed';ctx.strokeText(title,x,y)
      ctx.fillStyle=n===focus?'white':'#c6c7d1';ctx.fillText(title,x,y)
    }
    ctx.restore()
  }
  function hit(e){
    const box=canvas.getBoundingClientRect(),x=e.clientX-box.left-w/2-dx,y=e.clientY-box.top-h/2-dy
    let chosen,best=16
    for(const n of points){
      const d=Math.hypot(n.px-x,n.py-y)
      if(d<best&&(!n.star||d<8)){best=d;chosen=n}
    }
    return chosen
  }
  const pointers=new Map()
  let pinch,move=false,tap,clickTimer
  function tool(pan){
    move=pan
    el('orbit').setAttribute('aria-pressed',String(!pan))
    el('pan').setAttribute('aria-pressed',String(pan))
  }
  el('orbit').onclick=()=>tool(false)
  el('pan').onclick=()=>tool(true)
  function readout(){
    el('magnification').textContent=Number(zoom.toFixed(2)).toLocaleString('pt-BR')+'×'
    lastState=''
  }
  function scale(f,x=0,y=0){
    const next=Math.min(32,Math.max(.15,zoom*f))
    dx=x+(dx-x)*next/zoom;dy=y+(dy-y)*next/zoom;zoom=next
    if(zoom>1.5)el('autoSpin').checked=false
    readout()
  }
  function rotate(mx,my,roll=0){
    const delta=compose(turn(2,roll),compose(turn(0,-my),turn(1,mx)))
    orientation=compose(delta,orientation)
    el('autoSpin').checked=false
    lastState=''
  }
  function pos(e){
    const b=canvas.getBoundingClientRect()
    return {x:e.clientX-b.left-w/2,y:e.clientY-b.top-h/2}
  }
  function pair(){
    const [a,b]=pointers.values()
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)),angle:Math.atan2(b.y-a.y,b.x-a.x)}
  }
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onpointerdown=e=>{
    canvas.focus({preventScroll:true})
    canvas.setPointerCapture(e.pointerId)
    const p=pos(e)
    pointers.set(e.pointerId,p)
    hover=null;el('tip').hidden=true
    if(pointers.size>=2){
      pinch=pair();drag={moved:true};tap=null;clearTimeout(clickTimer);return
    }
    const pan=move||e.button!==0||e.shiftKey
    drag={...p,origin:p,node:hit(e),pan,roll:e.altKey,button:e.button}
    canvas.style.cursor='grabbing'
  }
  canvas.onpointermove=e=>{
    if(pointers.has(e.pointerId)){
      const p=pos(e)
      pointers.set(e.pointerId,p)
      if(pointers.size>=2){
        const next=pair()
        scale(next.d/pinch.d,pinch.x,pinch.y)
        dx+=next.x-pinch.x;dy+=next.y-pinch.y
        if(Math.abs(next.angle-pinch.angle)>.0001)rotate(0,0,next.angle-pinch.angle)
        pinch=next;return
      }
      const x=p.x-drag.x,y=p.y-drag.y
      if(!drag.moved&&Math.hypot(p.x-drag.origin.x,p.y-drag.origin.y)<4)return
      drag.moved=true;drag.x=p.x;drag.y=p.y
      if(drag.pan){dx+=x;dy+=y}
      else if(drag.roll)rotate(0,0,x*.01)
      else if(mode==='network'&&drag.node&&!drag.node.star&&drag.node.id!=='total'&&project){
        const n=drag.node
        ;[n.x,n.y,n.z]=project.unproject(p.x-dx,p.y-dy,n.depth)
      }else{
        const speed=Math.PI/Math.max(180,Math.min(w,h)*.75)
        rotate(x*speed,y*speed)
      }
      return
    }
    if(drag)return
    hover=hit(e);const tip=el('tip')
    canvas.style.cursor=hover?'pointer':'grab';tip.hidden=!hover
    if(hover){tip.textContent=hover.label+' · '+hover.value;tip.style.left=Math.max(0,Math.min(w-210,e.offsetX+14))+'px';tip.style.top=Math.max(0,e.offsetY-46)+'px'}
  }
  canvas.onpointerleave=()=>{hover=null;el('tip').hidden=true}
  function release(e){
    if(!pointers.delete(e.pointerId))return
    if(pointers.size>=2){pinch=pair();return}
    if(pointers.size){
      const p=pointers.values().next().value
      drag={...p,origin:p,moved:true,pan:move};return
    }
    if(e.type==='pointerup'&&!drag.moved&&drag.button===0){
      const p=pos(e),now=performance.now(),node=drag.node
      if(tap&&now-tap.time<320&&Math.hypot(p.x-tap.x,p.y-tap.y)<28){
        clearTimeout(clickTimer);tap=null
        const x=node?dx+node.px:p.x,y=node?dy+node.py:p.y
        scale(2.4,x,y);dx-=x;dy-=y
        el('autoSpin').checked=false
      }else{
        tap={...p,time:now}
        clearTimeout(clickTimer)
        if(node)clickTimer=setTimeout(()=>pick(node.id),325)
      }
    }
    drag=null;canvas.style.cursor='grab'
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=release
  canvas.onwheel=e=>{
    e.preventDefault()
    const p=pos(e)
    scale(Math.exp(-Math.max(-450,Math.min(450,e.deltaY*(e.deltaMode?16:1)))*.0016),p.x,p.y)
    hover=null;el('tip').hidden=true
  }
  el('plus').onclick=()=>scale(1.35);el('minus').onclick=()=>scale(1/1.35)
  el('home').onclick=()=>{
    clearTimeout(clickTimer);tap=null
    zoom=1;dx=dy=spin=0;orientation=turn(0,0);el('tilt').value=32
    el('autoSpin').checked=true;hover=null;el('tip').hidden=true
    tool(false);readout()
  }
  canvas.onkeydown=e=>{
    const keys={ArrowLeft:[-.14,0],ArrowRight:[.14,0],ArrowUp:[0,-.14],ArrowDown:[0,.14]}
    if(Object.hasOwn(keys,e.key))rotate(...keys[e.key])
    else if(e.key==='+'||e.key==='=')scale(1.35)
    else if(e.key==='-')scale(1/1.35)
    else if(e.key==='Home')el('home').click()
    else return
    e.preventDefault()
  }
  function play(){el('play').setAttribute('aria-pressed',String(playing));el('play').textContent=playing?'Ⅱ':'▷';el('play').title=playing?'Pausar movimento':'Retomar movimento';el('play').setAttribute('aria-label',el('play').title)}
  play();el('play').onclick=()=>{playing=!playing;play()}
  requestAnimationFrame(frame)
  return {install:paths=>{renderer.install(paths);lastState='';lastShape='import'},update,select:id=>{selected=id},mode:m=>{if(mode!==m){mode=m;el('home').click()}}}
}
