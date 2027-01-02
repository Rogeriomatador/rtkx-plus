'use strict'
// Pictures that a tool brings to the model: a render, a capture of a game or of a page. The same content for fewer tokens:
// the flat border goes, the size follows how fine the detail is, and when little changed since the last picture only that part
// comes. The whole picture stays on this computer and one more Read shows it.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto')
const TILE=28,WORK=760,REFERENCE=1600,CELL=16,STEP=4,KEEP=40
// Price of a picture: squares of 28 points, after the size limit of the model. Claude 4.7 and later see up to 2576 points.
function tokens(w,h,high=true){
  const [side,most]=high?[2576,4784]:[1568,1568];let k=Math.min(1,side/Math.max(w,h));const n=()=>Math.ceil(w*k/TILE)*Math.ceil(h*k/TILE)
  while(n()>most)k*=.995
  return n()
}
const folder=home=>path.join(home,'.rtkx','looks')
// Width and height from the first bytes, before any work on the points.
function sides(b){
  if(b.length>24&&b.readUInt32BE(0)===0x89504e47)return [b.readUInt32BE(16),b.readUInt32BE(20)]
  if(b.length>4&&b.readUInt16BE(0)===0xffd8)for(let i=2;i<b.length-9;){if(b[i]!==255)break;if(b[i+1]>=0xc0&&b[i+1]<=0xc3)return [b.readUInt16BE(i+7),b.readUInt16BE(i+5)];i+=2+b.readUInt16BE(i+2)}
  return null
}
const grey=(p,o)=>(p.rgb[o]*77+p.rgb[o+1]*150+p.rgb[o+2]*29)>>8
function solid(p){
  if(!p.a)return p
  const rgb=new Uint8Array(p.rgb.length);for(let i=0;i<p.a.length;i++){const a=p.a[i]/255;for(let c=0;c<3;c++)rgb[i*3+c]=p.rgb[i*3+c]*a+255*(1-a)}
  return {w:p.w,h:p.h,rgb}
}
// Color of each 4 x 4 square. Two pictures are compared by it: a part that only changes color changes too.
function small(p){
  const w=Math.floor(p.w/STEP),h=Math.floor(p.h/STEP),q=Buffer.alloc(w*h*3)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let c=0;c<3;c++){let n=0;for(let j=0;j<STEP;j++)for(let i=0;i<STEP;i++)n+=p.rgb[((y*STEP+j)*p.w+x*STEP+i)*3+c];q[(y*w+x)*3+c]=n>>4}
  return {w,h,q}
}
// The part with something in it, as [x0,y0,x1,y1], or null when the picture is full to the edges.
function subject(p){
  const w=Math.ceil(p.w/CELL),h=Math.ceil(p.h/CELL),on=new Uint8Array(w*h)
  for(let y=0;y<p.h-2;y+=2)for(let x=0;x<p.w-2;x+=2){const o=(y*p.w+x)*3,a=grey(p,o);if(Math.abs(a-grey(p,o+6))>10||Math.abs(a-grey(p,o+p.w*6))>10)on[Math.floor(y/CELL)*w+Math.floor(x/CELL)]=1}
  const row=y=>{let n=0;for(let x=0;x<w;x++)n+=on[y*w+x];return n},col=x=>{let n=0;for(let y=0;y<h;y++)n+=on[y*w+x];return n}
  let y0=0,y1=h-1,x0=0,x1=w-1;while(y0<y1&&!row(y0))y0++;while(y1>y0&&!row(y1))y1--;while(x0<x1&&!col(x0))x0++;while(x1>x0&&!col(x1))x1--
  const b=[Math.max(0,(x0-1)*CELL),Math.max(0,(y0-1)*CELL),Math.min(p.w,(x1+2)*CELL),Math.min(p.h,(y1+2)*CELL)],area=(b[2]-b[0])*(b[3]-b[1])/(p.w*p.h)
  return area<.85&&area>.01?b:null
}
// Share of the picture covered by letters or other thin lines. In a letter both sides of a stroke are different from it.
// Letters need their size, while a rendered scene says the same with fewer points.
const LETTERS=48
function letters(p){
  const w=Math.floor(p.w/LETTERS),h=Math.floor(p.h/LETTERS);let n=0
  for(let cy=0;cy<h;cy++)for(let cx=0;cx<w;cx++){
    let thin=0,edge=0
    for(let y=Math.max(3,cy*LETTERS);y<Math.min(p.h-3,(cy+1)*LETTERS);y+=2)for(let x=Math.max(3,cx*LETTERS);x<Math.min(p.w-3,(cx+1)*LETTERS);x+=2){
      const o=(y*p.w+x)*3,a=grey(p,o);let e=false,s=false
      // Two and three points away: the next stroke of a small letter is already four points away.
      for(const k of [6,9]){const l=a-grey(p,o-k),r=a-grey(p,o+k),u=a-grey(p,o-p.w*k),d=a-grey(p,o+p.w*k);e||=Math.max(Math.abs(l),Math.abs(r),Math.abs(u),Math.abs(d))>36;s||=l>36&&r>36||l<-36&&r<-36||u>36&&d>36||u<-36&&d<-36}
      if(e)edge++;if(s)thin++
    }
    if(edge>40&&thin>edge*.45)n++
  }
  return w*h?n/(w*h):0
}
// Pixel art drawn with large squares: the side of one square, or 0. Fewer points for each square lose nothing.
function squares(p){
  const near=(a,b)=>Math.abs(p.rgb[a]-p.rgb[b])<9&&Math.abs(p.rgb[a+1]-p.rgb[b+1])<9&&Math.abs(p.rgb[a+2]-p.rgb[b+2])<9,across=[],down=[]
  for(let y=1;y<p.h;y+=7)for(let x=1;x<p.w;x++){const o=(y*p.w+x)*3;if(!near(o,o-3))across.push(x)}
  for(let x=1;x<p.w;x+=7)for(let y=1;y<p.h;y++){const o=(y*p.w+x)*3;if(!near(o,o-p.w*3))down.push(y)}
  if(across.length<60||down.length<60)return 0
  for(let n=32;n>=5;n--)if([across,down].every(list=>{let on=0;for(const v of list)if(v%n===0)on++;return on>=list.length*.985}))return n
  return 0
}
// One color for each square, drawn again with fewer points.
function redraw(p,n,budget){
  const w=Math.floor(p.w/n),h=Math.floor(p.h/n);let m=n;while(m>4&&tokens(w*m,h*m)>Math.min(budget,WORK)*.7)m--
  if(m===n)return p
  const rgb=new Uint8Array(w*m*h*m*3);for(let y=0;y<h*m;y++)for(let x=0;x<w*m;x++){const o=((Math.floor(y/m)*n+(n>>1))*p.w+Math.floor(x/m)*n+(n>>1))*3,q=(y*w*m+x)*3;rgb[q]=p.rgb[o];rgb[q+1]=p.rgb[o+1];rgb[q+2]=p.rgb[o+2]}
  return {w:w*m,h:h*m,rgb}
}
function shrink(p,budget){
  const k=Math.sqrt(budget*TILE*TILE/(p.w*p.h));if(k>=.94)return p
  const w=Math.max(TILE,Math.floor(p.w*k/TILE)*TILE);return require('./make/image.cjs').resize(p,w,Math.max(8,Math.round(p.h*w/p.w)))
}
function fit(p,budget){
  const n=letters(p);if(n>.1)return p
  const full=p.w*p.h/TILE/TILE
  // Never under 60% of the size, or 80% when a few letters are in it.
  return shrink(p,Math.max(budget,full*(n>.012?.64:.36)))
}
const box=b=>b.map(Math.round).join(',')
// {p, said} for the model, or null to leave the picture as it came.
function view(p,{before,budget=WORK,high=true}={}){
  const I=require('./make/image.cjs'),full=tokens(p.w,p.h,high),now=small(p);let part=null,said=''
  if(before&&before.w===now.w&&before.h===now.h){
    let n=0,x0=now.w,y0=now.h,x1=-1,y1=-1
    for(let y=0;y<now.h;y++)for(let x=0;x<now.w;x++){const o=(y*now.w+x)*3,far=c=>Math.abs(now.q[o+c]-before.q[o+c])>7;if(far(0)||far(1)||far(2)){n++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}}
    if(!n)return {same:true,now,full}
    const b=[Math.max(0,x0*STEP-32),Math.max(0,y0*STEP-32),Math.min(p.w,(x1+1)*STEP+32),Math.min(p.h,(y1+1)*STEP+32)]
    if((b[2]-b[0])*(b[3]-b[1])<p.w*p.h*.4){part=b;said='only the part that changed since the last picture, '+box(b)+' of '+p.w+' x '+p.h}
  }
  const n=squares(p)
  if(n&&!part){const q=redraw(p,n,budget),cost=tokens(q.w,q.h,high);return cost>full*.8?{now,full,whole:true}:{p:q,said:'all of '+Math.floor(p.w/n)+' x '+Math.floor(p.h/n)+' squares, each one with '+q.w/Math.floor(p.w/n)+' points instead of '+n,now,full,cost,part:null}}
  if(!part&&(part=subject(p)))said='the part '+box(part)+' of '+p.w+' x '+p.h+', the rest is plain'
  const cut=part?I.crop(p,part):p,q=n?cut:fit(cut,budget),cost=tokens(q.w,q.h,high)
  if(q!==cut)said=(said||'all of '+p.w+' x '+p.h)+', at '+Math.round(100*q.w/cut.w)+'% of the size'
  return cost>full*.8?{now,full,whole:true}:{p:q,said,now,full,cost,part}
}
const load=dir=>{try{return JSON.parse(fs.readFileSync(path.join(dir,'index.json'),'utf8'))}catch{return {list:[],saved:{}}}}
function store(dir,d){
  while(d.list.length>KEEP){const x=d.list.shift();for(const e of ['.grey',x.ext??''])if(e)fs.rmSync(path.join(dir,'look-'+x.n+e),{force:true})}
  const days=Object.keys(d.saved).sort();while(days.length>90)delete d.saved[days.shift()]
  const f=path.join(dir,'index.json'),t=f+'.'+process.pid;fs.writeFileSync(t,JSON.stringify(d),{mode:0o600});fs.renameSync(t,f)
}
// One picture of a tool. from: the file it was read from, when there is one. Returns {data,type,said} or {said} or null.
function picture(data,{key,from,kept,drawn=false,home=os.homedir(),now=Date.now(),high=true}={}){
  const b=Buffer.from(data,'base64'),wh=b.length<4000?null:sides(b)
  if(wh&&b.toString('latin1',33,60).includes('Software\0RTKX'))return null
  // Too small to matter, too large to work on while the model waits, or another kind of file.
  if(!wh||wh[0]*wh[1]<90000||wh[0]*wh[1]>16e6)return null
  const dir=folder(home),d=load(dir),sha=crypto.createHash('sha256').update(b).digest('hex').slice(0,16)
  if(from&&(path.resolve(from).startsWith(dir+path.sep)||d.list.some(x=>x.kept===from)))return null
  const mine=d.list.filter(x=>x.key===key)
  // Asked for again: the answer is the whole picture.
  if(from&&!drawn&&mine.some(x=>x.sha===sha&&x.from===from))return null
  const I=require('./make/image.cjs')
  let age=0;if(from)try{age=now-fs.statSync(from).mtimeMs}catch{}
  // A picture that was here before the work is a reference: its detail matters more.
  const p=solid(I.decode(b)),budget=age>1800000?REFERENCE:WORK
  const last=mine.findLast(x=>x.w===p.w&&x.h===p.h&&(!from||x.dir===path.dirname(from)));let before
  if(last)try{before={w:Math.floor(p.w/STEP),h:Math.floor(p.h/STEP),q:fs.readFileSync(path.join(dir,'look-'+last.n+'.grey'))}}catch{}
  let v=view(p,{before,budget,high});if(v.same&&last?.sha!==sha)v={now:v.now,full:v.full,whole:true}
  const n=v.same?last.n:now.toString(36)+process.pid.toString(36)+sha.slice(0,4)
  fs.mkdirSync(dir,{recursive:true,mode:0o700})
  const ext=b[0]===137?'.png':'.jpg',day=new Date(now).toISOString().slice(0,10),count=saved=>{const s=d.saved[day]??={looks:0,tokens:0};s.looks++;s.tokens+=saved}
  if(v.same){count(v.full);store(dir,d);return {same:true,said:'RTKX: this picture is the same as the last one, already above. Nothing changed.'}}
  fs.writeFileSync(path.join(dir,'look-'+n+'.grey'),v.now.q,{mode:0o600})
  if(!from&&!kept&&!v.whole)fs.writeFileSync(path.join(dir,'look-'+n+ext),b,{mode:0o600})
  d.list.push({n,key,sha,w:p.w,h:p.h,...(from?{from,dir:path.dirname(from)}:kept?{kept}:v.whole?{}:{ext})})
  if(v.whole){store(dir,d);return null}
  count(v.full-v.cost);store(dir,d)
  const out=require('jpeg-js').encode({width:v.p.w,height:v.p.h,data:rgba(v.p)},90).data
  return {data:out.toString('base64'),type:'image/jpeg',w:v.p.w,h:v.p.h,all:v.part?null:[p.w,p.h],said:'RTKX picture: '+v.said+'. For the whole picture '+(from?'Read the same file again.':kept?'Read its source, below.':'Read '+path.join(dir,'look-'+n+ext))}
}
function rgba({w,h,rgb}){const d=Buffer.alloc(w*h*4,255);for(let i=0;i<w*h;i++){d[i*4]=rgb[i*3];d[i*4+1]=rgb[i*3+1];d[i*4+2]=rgb[i*3+2]}return d}
// After a summary the pictures are gone from the conversation, so nothing can be compared with them.
function forget({session},{home=os.homedir()}={}){
  const dir=folder(home),d=load(dir);if(!d.list.some(x=>x.key.startsWith(session)))return
  for(const x of d.list)if(x.key.startsWith(session))x.key='-'
  store(dir,d)
}
function totals({home=os.homedir(),days=0,now=Date.now()}={}){
  const from=days?new Date(now-(days-1)*86400000).toISOString().slice(0,10):''
  return Object.entries(load(folder(home)).saved).filter(([k])=>k>=from).reduce((t,[,v])=>({looks:t.looks+v.looks,tokens:t.tokens+v.tokens}),{looks:0,tokens:0})
}
// The picture of a test, whole, in a file that another model can open. The newest 40 stay, for three days.
function keep(source,{home,now=Date.now()}={}){
  if(typeof source?.data!=='string')return null
  const dir=path.join(home,'.rtkx','shots');fs.mkdirSync(dir,{recursive:true,mode:0o700})
  const f=path.join(dir,now.toString(36)+'-'+require('node:crypto').randomBytes(3).toString('hex')+(/png/.test(source.media_type)?'.png':'.jpg'));fs.writeFileSync(f,Buffer.from(source.data,'base64'),{mode:0o600})
  fs.readdirSync(dir).sort().reverse().forEach((n,i)=>{const o=path.join(dir,n);try{if(i>=40||now-fs.statSync(o).mtimeMs>3*86400000)fs.rmSync(o,{force:true})}catch{}})
  return f
}
module.exports={keep,picture,view,tokens,subject,letters,squares,fit,forget,totals,small}
