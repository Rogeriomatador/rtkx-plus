'use strict'
// Pictures in and out: PNG here, JPEG with jpeg-js. Everything is {w,h,rgb,a?}.
const zlib=require('node:zlib'),fs=require('node:fs')
const crc=zlib.crc32
// The sheets of RTKX already have the size that their detail needs. The mark tells look.cjs to leave them alone.
function png({w,h,rgb},plain=false){
  const raw=Buffer.alloc((w*3+1)*h);for(let y=0;y<h;y++){const o=y*(w*3+1);raw[o]=y?2:0;for(let x=0;x<w*3;x++)raw[o+1+x]=y?rgb[y*w*3+x]-rgb[(y-1)*w*3+x]&255:rgb[x]}
  const chunk=(t,d)=>{const b=Buffer.alloc(d.length+12);b.writeUInt32BE(d.length);b.write(t,4,'latin1');d.copy(b,8);b.writeUInt32BE(crc(b.subarray(4,d.length+8)),d.length+8);return b},head=Buffer.alloc(13);head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=2
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),...plain?[]:[chunk('tEXt',Buffer.from('Software\0RTKX','latin1'))],chunk('IDAT',zlib.deflateSync(raw,{level:8})),chunk('IEND',Buffer.alloc(0))])
}
const LIMIT=120e6
function readPng(b){
  let o=8,w,h,depth,type,lace,plte,trns;const data=[]
  while(o<b.length){const n=b.readUInt32BE(o),t=b.toString('latin1',o+4,o+8),d=b.subarray(o+8,o+8+n);if(t==='IHDR'){w=d.readUInt32BE();h=d.readUInt32BE(4);depth=d[8];type=d[9];lace=d[12]}else if(t==='PLTE')plte=d;else if(t==='tRNS')trns=d;else if(t==='IDAT')data.push(d);else if(t==='IEND')break;o+=n+12}
  if(!w||!h)throw Error('The picture is damaged. Send it again');if(w*h>LIMIT)throw Error('The picture is '+w+' x '+h+'. Send a smaller copy, up to '+LIMIT/1e6+' million points')
  if(lace)throw Error('Interlaced PNG is not supported. Save it again as a normal PNG or JPEG')
  const ch={0:1,2:3,3:1,4:2,6:4}[type],bpp=Math.max(1,ch*depth>>3),line=Math.ceil(w*ch*depth/8),raw=zlib.inflateSync(Buffer.concat(data),{maxOutputLength:(line+1)*h+1024}),px=Buffer.alloc(line*h)
  for(let y=0;y<h;y++){const f=raw[y*(line+1)];for(let x=0;x<line;x++){const v=raw[y*(line+1)+1+x],a=x>=bpp?px[y*line+x-bpp]:0,u=y?px[(y-1)*line+x]:0,c=x>=bpp&&y?px[(y-1)*line+x-bpp]:0;let p=0;if(f===1)p=a;else if(f===2)p=u;else if(f===3)p=a+u>>1;else if(f===4){const q=a+u-c,A=Math.abs(q-a),B=Math.abs(q-u),C=Math.abs(q-c);p=A<=B&&A<=C?a:B<=C?u:c}px[y*line+x]=v+p&255}}
  const rgb=new Uint8Array(w*h*3),al=type===4||type===6||trns&&type===3?new Uint8Array(w*h).fill(255):null
  const get=(y,i)=>depth===8?px[y*line+i]:depth===16?px[y*line+i*2]:(px[y*line+(i*depth>>3)]>>8-depth-(i*depth&7))&(1<<depth)-1,up=type===3?1:depth<8?255/((1<<depth)-1):1
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const o=y*w+x,i=x*ch;if(type===3){const k=get(y,i);rgb.set(plte.subarray(k*3,k*3+3),o*3);if(al)al[o]=trns[k]??255}else if(ch<3){rgb.fill(get(y,i)*up,o*3,o*3+3);if(al)al[o]=get(y,i+1)}else{for(let j=0;j<3;j++)rgb[o*3+j]=get(y,i+j);if(al)al[o]=get(y,i+3)}}
  return {w,h,rgb,...(al&&al.some(v=>v<128)&&{a:al})}
}
function read(file){
  const size=fs.statSync(file,{throwIfNoEntry:false});if(!size?.isFile())throw Error('Picture not found: '+file);if(size.size>60e6)throw Error('Picture is over 60 MB')
  return decode(fs.readFileSync(file))
}
function decode(b){
  const broken=()=>Error('The picture is damaged or incomplete. Send it again')
  if(b[0]===137&&b[1]===80)try{return readPng(b)}catch(e){throw /^The picture|^Interlaced/.test(e.message)?e:broken()}
  if(b[0]===255&&b[1]===216){let j;try{j=require('jpeg-js').decode(b,{useTArray:true,formatAsRGBA:false,maxResolutionInMP:LIMIT/1e6,maxMemoryUsageInMB:2600})}catch(e){throw /limit exceeded/.test(e.message)?Error('The picture is too large to open here. Send a smaller copy, up to '+LIMIT/1e6+' million points'):broken()}const r={w:j.width,h:j.height,rgb:j.data};return turned(r,exif(b))}
  const head=b.toString('latin1',0,16),kind=/WEBP/.test(head)?'WebP':/^GIF/.test(head)?'GIF':/^BM/.test(head)?'BMP':/ftyp(heic|heix|mif1|avif)/.test(head)?'HEIC or AVIF':null
  throw Error(kind?'This is a '+kind+' picture. Save it as PNG or JPEG first':'Use a PNG or JPEG picture'+(b.length?'':'. This file is empty'))
}
// Phones save the side that is up in the Exif data.
function exif(b){let o=2;while(o+4<b.length&&b[o]===255){const n=b.readUInt16BE(o+2);if(b[o+1]===225&&b.toString('latin1',o+4,o+8)==='Exif'){const t=o+10,le=b[t]===73,r16=q=>le?b.readUInt16LE(q):b.readUInt16BE(q),r32=q=>le?b.readUInt32LE(q):b.readUInt32BE(q),d=t+r32(t+4);if(d+2>b.length)return 1;for(let i=0,c=r16(d);i<c&&d+14+i*12<b.length;i++)if(r16(d+2+i*12)===274)return r16(d+10+i*12);return 1}if(b[o+1]===218)break;o+=n+2}return 1}
function turned(p,o){if(![3,6,8].includes(o))return p;const {w,h,rgb}=p,W=o===3?w:h,H=o===3?h:w,q=new Uint8Array(rgb.length);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const [a,b]=o===3?[w-1-x,h-1-y]:o===6?[y,h-1-x]:[w-1-y,x];q.set(rgb.subarray((b*w+a)*3,(b*w+a)*3+3),(y*W+x)*3)}return {w:W,h:H,rgb:q}}
// Average over the covered area, so thin lines do not vanish.
function resize(p,w,h){
  if(p.w===w&&p.h===h)return p;const rgb=new Uint8Array(w*h*3),a=p.a&&new Uint8Array(w*h),fx=p.w/w,fy=p.h/h
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const x0=Math.floor(x*fx),x1=Math.max(x0+1,Math.min(p.w,Math.ceil((x+1)*fx))),y0=Math.floor(y*fy),y1=Math.max(y0+1,Math.min(p.h,Math.ceil((y+1)*fy)));let r=0,g=0,b=0,n=0,t=0;for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){const o=(j*p.w+i)*3;r+=p.rgb[o];g+=p.rgb[o+1];b+=p.rgb[o+2];if(a)t+=p.a[j*p.w+i];n++}const o=(y*w+x)*3;rgb[o]=r/n;rgb[o+1]=g/n;rgb[o+2]=b/n;if(a)a[y*w+x]=t/n}
  return {w,h,rgb,...(a&&{a})}
}
function crop(p,[x0,y0,x1,y1]){x0=Math.max(0,Math.round(x0));y0=Math.max(0,Math.round(y0));x1=Math.min(p.w,Math.round(x1));y1=Math.min(p.h,Math.round(y1));const w=x1-x0,h=y1-y0;if(w<8||h<8)throw Error('The box is empty or outside the picture');const rgb=new Uint8Array(w*h*3),a=p.a&&new Uint8Array(w*h);for(let y=0;y<h;y++){rgb.set(p.rgb.subarray(((y+y0)*p.w+x0)*3,((y+y0)*p.w+x1)*3),y*w*3);if(a)a.set(p.a.subarray((y+y0)*p.w+x0,(y+y0)*p.w+x1),y*w)}return {w,h,rgb,...(a&&{a})}}
const blank=(w,h,c=[18,21,28])=>{const rgb=new Uint8Array(w*h*3);for(let i=0;i<w*h;i++)rgb.set(c,i*3);return {w,h,rgb}}
const paste=(to,p,x,y)=>{for(let j=0;j<p.h;j++){if(y+j<0||y+j>=to.h)continue;const n=Math.min(p.w,to.w-x);to.rgb.set(p.rgb.subarray(j*p.w*3,(j*p.w+n)*3),((y+j)*to.w+x)*3)}}
// Tiny letters, 3x5, for the names of the panels.
const FONT={A:'757',B:'',0:''};void FONT
const G='A25755 B65656 C34443 D65556 E74647 F74644 G34553 H55755 I72227 J11152 K55655 L44447 M57755 N65555 O25552 P65644 Q25573 R65655 S34216 T72222 U55557 V55552 W55775 X55255 Y55222 Z71247 025552 126227 261247 361216 455711 574616 634652 771222 825252 925316 .00002 -00700 ,00024 :02020 %51245 /11244 x00525'
const GLYPH=Object.fromEntries(G.split(' ').map(s=>[s[0],[...s.slice(1)].map(Number)]))
function text(p,s,x,y,k=2,c=[240,244,250]){for(const ch of String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase()){const g=GLYPH[ch]??(ch==='X'?GLYPH.x:null);if(g)g.forEach((r,j)=>{for(let i=0;i<3;i++)if(r>>2-i&1)for(let b=0;b<k;b++)for(let a=0;a<k;a++){const X=x+i*k+a,Y=y+j*k+b;if(X>=0&&Y>=0&&X<p.w&&Y<p.h)p.rgb.set(c,(Y*p.w+X)*3)}});x+=4*k}return x}
function label(p,s,x,y,k=2){const w=String(s).length*4*k+k*3;for(let j=0;j<7*k;j++)for(let i=0;i<w;i++){const X=x+i,Y=y+j;if(X<p.w&&Y<p.h){const o=(Y*p.w+X)*3;for(let a=0;a<3;a++)p.rgb[o+a]*=.25}}text(p,s,x+k*2,y+k,k)}
module.exports={png,read,decode,resize,crop,blank,paste,text,label}
