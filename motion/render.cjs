// Optional release asset. Install @napi-rs/canvas, provide ffmpeg on PATH.
// Run from a scratch directory. The clip illustrates a successful connection.
const {createCanvas}=require('@napi-rs/canvas')
const {spawn}=require('node:child_process')
const fs=require('node:fs')
const {once}=require('node:events')
const W=1600,H=900,fps=30,T=8,canvas=createCanvas(W,H),c=canvas.getContext('2d')
const {PI,sin,cos,exp}=Math
const clamp=x=>Math.min(1,Math.max(0,x))
const ease=x=>(1-cos(PI*clamp(x)))/2
let state=917
const rnd=()=>((state=16807*state%2147483647)/2147483647)
const particles=Array.from({length:1150},()=>[rnd(),rnd(),rnd(),rnd()])
const sky=createCanvas(W,H),s=sky.getContext('2d')
s.fillStyle='#030911';s.fillRect(0,0,W,H)
for(let i=0;i<19000;i++){
  s.fillStyle='rgba(145,213,255,'+rnd()*.14+')';s.fillRect(rnd()*W,rnd()*H,1,1)
}
function glow(x,y,r,color,a) {
  let g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color);g.addColorStop(1,'transparent')
  c.globalAlpha=a;c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
}
function txt(str,x,y,font,color,alpha=1,align='left'){
  c.globalAlpha=alpha;c.font=font;c.fillStyle=color;c.textAlign=align;c.fillText(str,x,y)
}
function line(x,y,X,Y,color,width,a) {
  c.globalAlpha=a;c.strokeStyle=color;c.lineWidth=width
  c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()
}
function draw(t) {
  const lock=ease((t-3.3)/1.25),pulse=exp(-(((t-4.45)/.23)**2))
  const x0=800-lock*392,y0=432
  c.globalAlpha=1;c.drawImage(sky,0,0)
  c.globalCompositeOperation='lighter'
  glow(x0,y0,650,'#004160',.56)
  glow(x0+90,y0,410,'#183063',.32)
  for(let n=0;n<18;n++){
    let phase=n*PI/9,curve=sin(phase),z=cos(phase)
    c.beginPath()
    for(let i=-130;i<=130;i++){
      const x=i*7,u=x/900,f=sin(u*5-t*1.4+phase)
      const y=y0+(f*148+curve*77)*(1-exp(-u*u*18))*(1-.72*lock)+f*8
      c.lineTo(x0+x,y)
    }
    c.lineWidth=.85;c.globalAlpha=(.12+.07*z)*(1-.91*lock)
    c.strokeStyle=n%3?'#46ffd4':'#569aff';c.stroke()
  }
  for(const [a,b,d,k] of particles){
    let u=(a-t*(.12+k*.08)+4)%1,angle=PI*2*b+t*.93+u*8
    let x=(b<.5?1:-1)*u*1010
    const v=d*2-1,rad=(1-exp(-u*u*19))*(125+94*k)+u*65
    let y=rad*sin(angle)+v*27
    const arm=b<.5?1:-1,rx=v*116,ry=arm*v*146
    const blend=lock*(a<.86?1:0)
    x=x*(1-blend)+(rx+(k-.5)*41)*blend
    y=y*(1-blend)+(ry+(a-.45)*9)*blend
    const light=.5+.5*cos(angle)
    const alpha=(.17+light*.7)*((1-lock)+lock*(a<.86?.48:.14))
    line(x0+x,y0+y,x0+x+Math.sign(x)*(1+10*k*(1-lock)),y0+y,
      b<.5?'#37ffd0':'#60abff',.65+1.9*k,alpha)
  }
  for(let j=0;j<3;j++){
    c.beginPath(); const r=65+j*17+sin(t*2)*3+lock*(121-j*9)
    c.arc(x0,y0,r,t*(j-1)*.7+j,t*(j-1)*.7+j+PI*(1.15+j*.24))
    c.strokeStyle='#57e4fd';c.globalAlpha=.22*(1-lock*.6);c.lineWidth=1;c.stroke()
  }
  glow(x0,y0,88,'#18f5da',(.45+.2*sin(t*5))*(1-lock)+pulse)
  glow(x0,y0,20,'#c7ffff',1-lock)
  glow(x0,y0,410,'#50ffdf',pulse*.65)
  c.globalCompositeOperation='source-over'
  c.save();c.translate(x0,y0);c.scale(.83+lock*.17,.83+lock*.17)
  for(const [pts,color] of [
    [[-144,-148,-64,-148,144,148,64,148],'#52f0cf'],
    [[144,-148,64,-148,16,-80,56,-23],'#f1ffff'],
    [[-144,148,-64,148,-16,80,-56,23],'#88baff']]){
    c.beginPath()
    for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1])
    c.closePath();c.fillStyle=color;c.globalAlpha=lock;c.fill()
  }
  c.restore()
  const bold='bold 146px "Segoe UI", sans-serif',mono='22px Consolas, monospace'
  txt('RTKX   /   PLUS',82,85,mono,'#bcdaef')
  txt('MCP   ·   LOCAL',1518,85,mono,'#8fb5ca',1,'right')
  const reveal=ease((t-4.22)/.8),y=455+25*(1-reveal)
  txt('RTKX',660,y,bold,'#f1f9ff',reveal)
  txt('Plus',1048,y,bold,'#57f3ce',reveal)
  txt('Conexão estabelecida',669,539,'42px "Segoe UI", sans-serif','#b9cee0',ease((t-4.67)/.68))
  txt(t<2?'Iniciando conexão':'Verificando o servidor',800,697,'34px "Segoe UI", sans-serif','#dfecf6',1-ease((t-3.28)/.55),'center')
  const p=clamp(t/4.5)
  line(82,794,1518,794,'#18364b',2,1);line(82,794,82+1436*p,794,'#57f3ce',3,1)
  txt(p===1?'CONECTADO':'CONECTANDO',82,845,mono,'#57f3ce')
  txt(String(Math.floor(p*100)).padStart(3,'0')+' %',1518,845,mono,'#b5d2e1',1,'right')
}
async function main(){
  const audio=Buffer.alloc(48000*T*2)
  for(let i=0;i<audio.length/2;i++){
    const t=i/48000
    let v=.12*sin(2*PI*82.407*t)*ease(t)*ease((7.9-t)/2)
    for(const [at,hz] of [[.3,329.63],[2,493.88],[4.4,659.26],[4.54,987.77],[4.75,1318.51]]){
      let dt=t-at
      if(dt>0)v+=.13*sin(2*PI*hz*dt)*exp(-dt*1.9)*ease(dt*45)*ease((T-t)*3)
    }
    audio.writeInt16LE(Math.round(30000*v),i*2)
  }
  fs.writeFileSync('tone.pcm',audio,{flag:'wx'})
  const ff=spawn(process.env.FFMPEG||'ffmpeg',['-n','-loglevel','error','-f','rawvideo','-pix_fmt','rgba','-s',W+'x'+H,'-r',fps,'-i','-','-f','s16le','-ar','48000','-ac','1','-i','tone.pcm','-c:v','libx264','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart','rtkx-connected.mp4'],{stdio:['pipe','inherit','inherit']})
  for(let i=0;i<fps*T;i++) {
    draw(i/fps)
    if(!ff.stdin.write(canvas.data())) await once(ff.stdin,'drain')
  }
  ff.stdin.end()
  if((await once(ff,'close'))[0])throw Error('ffmpeg failed')
}
main()
