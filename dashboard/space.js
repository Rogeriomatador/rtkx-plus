'use strict'
function spaceView(pick){
  const el=id=>document.getElementById(id),canvas=el('space'),ctx=canvas.getContext('2d')
  const bg=document.createElement('canvas'),sky=bg.getContext('2d')
  let w,h,dpr,zoom=1,dx=0,dy=0,spin=0,tilt=0,mode='galaxy',hover,selected,drag,points=[],links=[],prior=0
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  let playing=!reduced
  let seed=37
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function glow(c,x,y,r,color,alpha){
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color);g.addColorStop(1,'transparent')
    c.globalAlpha=alpha;c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
  }
  function resize(){
    w=canvas.clientWidth;h=canvas.clientHeight;dpr=Math.min(devicePixelRatio,2)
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
  new ResizeObserver(resize).observe(canvas)
  const dust=Array.from({length:5900},(_,i)=>{
    const a=rand()*Math.PI*2,r=i<3900?295+(rand()+rand()+rand()-1.5)*30:rand()*465
    return [Math.cos(a)*r,Math.sin(a)*r,(rand()+rand()-1)*17,rand()**4]
  })
  function update(entries,edges){
    lastState=''
    const old=new Map(points.map(n=>[n.id,n]))
    points=entries.map((entry,i)=>{
      const a=i*2.39996,r=entry.orbit,prev=old.get(entry.id)
      return {...entry,phase:entry.phase??a,x:prev?.x??Math.cos(a)*r,y:prev?.y??Math.sin(a)*r,
        vx:0,vy:0,birth:prev?.birth??performance.now()}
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
  const unit=()=>Math.max(.1,Math.min(w/960,h/665))*zoom
  let lastState=''
  const renderer=modelRenderer()
  let animation=0
  function frame(now){
    requestAnimationFrame(frame)
    if(!w||document.hidden||!el('report').hidden||now-prior<(playing||drag?30:120))return
    if(!playing&&!drag){
      const state=[w,h,zoom,dx,dy,tilt,mode,hover?.id,selected,...['labels','dust','size','tilt','shape','tint','speed'].map(id=>el(id).type==='checkbox'?el(id).checked:el(id).value)].join('/')
      if(state===lastState)return
      lastState=state
    }else lastState=''
    const dt=Math.min(now-prior,100)*Number(el('speed').value);prior=now
    const galaxy=mode==='galaxy',s=unit(),cx=w/2+dx,cy=h/2+dy
    const model=galaxy&&el('shape').value!=='galaxy',tint=el('tint').value
    if(playing&&!hover&&!drag){spin+=dt*(model?.0002:.000042);animation+=dt*.002}
    if(!galaxy&&playing)physics()
    const t=Number(el('tilt').value)*Math.PI/180,c=Math.sin(t),rot=spin+tilt
    const co=Math.cos(rot),si=Math.sin(rot),mult=el('size').value/10
    ctx.globalAlpha=1;ctx.fillStyle=galaxy?'#050609':'#111114';ctx.fillRect(0,0,w,h)
    if(galaxy&&el('dust').checked)ctx.drawImage(bg,0,0,w,h)
    ctx.save();ctx.translate(cx,cy)
    let pixels
    if(model){
      pixels=renderer.render(ctx,el('shape').value,s,rot,t-.56,dt,playing,tint,el('dust').checked)
    }else if(galaxy){
      ctx.save();ctx.rotate(-.115)
      if(el('dust').checked){
        ctx.fillStyle='#edefff'
        for(const [x,y,z,r] of dust){
          ctx.globalAlpha=.1+r*.57
          const size=Math.min(2.4,(.6+r)*s)
          ctx.fillRect((x*co-y*si)*s,((x*si+y*co)*c+z)*s,size,size)
        }
      }
      ctx.globalAlpha=1;ctx.strokeStyle='#c5c9de32'
      for(const r of new Set(points.map(n=>n.orbit))){
        if(!r)continue
        ctx.beginPath();ctx.ellipse(0,0,r*s,r*s*c,0,0,Math.PI*2);ctx.stroke()
      }
      ctx.restore()
    }
    const byId=new Map(points.map(n=>[n.id,n]))
    const focus=hover||byId.get(selected)
    const related=new Set()
    for(const [a,b] of links)if(a===focus||b===focus){related.add(a);related.add(b)}
    for(const n of points){
      let x=n.x,y=n.y
      if(model){
        const index=Math.floor((Math.abs(n.phase*.61803)%1)*pixels.length)
        const p=pixels[index]
        n.px=p[0];n.py=p[1];n.depth=p[2]
        if(n.id==='total')n.px=n.py=0
        continue
      }
      if(galaxy){
        const a=n.phase+rot
        x=n.orbit*Math.cos(a);y=n.orbit*Math.sin(a)*c
        const u=x*Math.cos(.115)+y*Math.sin(.115)
        y=y*Math.cos(.115)-x*Math.sin(.115);x=u
      }else if(n.star){
        const hub=byId.get(n.hub),r=32+Math.sqrt(n.index%480)*14
        x=(hub?.x||0)+Math.cos(n.phase)*r;y=(hub?.y||0)+Math.sin(n.phase)*r
      }
      n.px=x*s;n.py=y*s
    }
    for(const [a,b] of links){
      const lit=a===focus||b===focus
      if(galaxy&&!lit)continue
      if(model&&focus?.id==='total'&&!hover)continue
      ctx.globalAlpha=lit?.53:b.star?.08:.25;ctx.strokeStyle=lit?'#d1c2ff':'#c2c4d8'
      ctx.beginPath();ctx.moveTo(a.px,a.py);ctx.lineTo(b.px,b.py);ctx.stroke()
      if(lit&&playing){
        const f=(animation*.36+Math.abs(b.phase))%1
        glow(ctx,a.px+(b.px-a.px)*f,a.py+(b.py-a.py)*f,6,tint,.85)
      }
    }
    const texts=[]
    for(const n of points){
      const bright=focus===n,age=now-n.birth
      const r=Math.max(1,n.radius*mult*Math.sqrt(s)*(model?n.depth*.73:1)*(1+.13*Math.sin(animation+n.phase))),x=n.px,y=n.py
      if(Math.abs(x+cx-w/2)>w/2+60||Math.abs(y+cy-h/2)>h/2+60)continue
      const color=bright?'#c9b2ff':n.color||(model?tint:'#f4f6ff')
      if(galaxy||bright){
        glow(ctx,x,y,r*(n.star?5:6),color,n.star?.33:.47)
        if(model)glow(ctx,x,y,r*2.3,color,.8)
      }
      ctx.globalAlpha=hover&&!related.has(n)&&!bright?.35:1
      ctx.fillStyle=model?'#fff':color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
      if(bright||(playing&&!reduced&&age<1600)){
        ctx.globalAlpha=bright?1:1-age/1600;ctx.strokeStyle=color
        ctx.beginPath();ctx.arc(x,y,r+5+(bright?0:age*.016),0,Math.PI*2);ctx.stroke()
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
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,dx,dy,tilt,node:hit(e),angle:+el('tilt').value}
    el('tip').hidden=true
  }
  canvas.onpointermove=e=>{
    if(drag){
      const x=e.clientX-drag.x,y=e.clientY-drag.y
      if(Math.hypot(x,y)>4)drag.moved=true
      if(e.shiftKey&&mode==='galaxy'){tilt=drag.tilt+x*.01;el('tilt').value=drag.angle+y*.25}
      else if(mode==='network'&&drag.node&&!drag.node.star&&drag.node.id!=='total'){
        const box=canvas.getBoundingClientRect()
        drag.node.x=(e.clientX-box.left-w/2-dx)/unit();drag.node.y=(e.clientY-box.top-h/2-dy)/unit()
      }else{dx=drag.dx+x;dy=drag.dy+y}
      return
    }
    hover=hit(e);const tip=el('tip')
    canvas.style.cursor=hover?'pointer':'grab';tip.hidden=!hover
    if(hover){tip.textContent=hover.label+' · '+hover.value;tip.style.left=Math.max(0,Math.min(w-210,e.offsetX+14))+'px';tip.style.top=Math.max(0,e.offsetY-46)+'px'}
  }
  canvas.onpointerleave=()=>{hover=null;el('tip').hidden=true}
  canvas.onpointerup=()=>{if(drag&&!drag.moved&&drag.node)pick(drag.node.id);drag=null}
  canvas.onpointercancel=()=>drag=null
  function scale(f,x=0,y=0){
    const next=Math.min(9,Math.max(.25,zoom*f))
    dx=x+(dx-x)*next/zoom;dy=y+(dy-y)*next/zoom;zoom=next
  }
  canvas.onwheel=e=>{e.preventDefault();scale(Math.exp(-e.deltaY*.001),e.offsetX-w/2,e.offsetY-h/2)}
  el('plus').onclick=()=>scale(1.25);el('minus').onclick=()=>scale(.8)
  el('home').onclick=()=>{zoom=1;dx=dy=tilt=0}
  function play(){el('play').textContent=playing?'Ⅱ':'▷';el('play').title=playing?'Pausar movimento':'Retomar movimento'}
  play();el('play').onclick=()=>{playing=!playing;play()}
  requestAnimationFrame(frame)
  return {install:paths=>{renderer.install(paths);lastState=''},update,select:id=>{selected=id},mode:m=>{mode=m;el('home').click()}}
}
