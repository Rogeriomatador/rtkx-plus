'use strict'
// The generated materials as pictures: color (light and warmth, white is the color of the material) and relief (normal map,
// OpenGL sense, as glTF and Roblox use).
const {tile}=require('./surface.cjs'),im=require('./image.cjs')
const cache=new Map()
function pages(name,n=256){
  const k=name+n;if(cache.has(k))return cache.get(k)
  const t=tile(name),q=t.levels.find(l=>l.n<=n),s=q.n,A={w:s,h:s,rgb:new Uint8Array(s*s*3)},B={w:s,h:s,rgb:new Uint8Array(s*s*3)};let top=0;for(const x of q.L)top=Math.max(top,x);top=Math.min(1.08,top)
  const enc=x=>{x=Math.max(0,Math.min(1,x));return Math.round((x<=.0031308?x*12.92:1.055*x**(1/2.4)-.055)*255)}
  for(let i=0;i<s*s;i++){const l=q.L[i]/top,w=q.W[i];A.rgb[i*3]=enc(l*(1+w*.13));A.rgb[i*3+1]=enc(l*(1+w*.02));A.rgb[i*3+2]=enc(l*(1-w*.15));const x=-q.X[i],y=q.Y[i],d=Math.hypot(x,y,1);B.rgb[i*3]=Math.round((x/d*.5+.5)*255);B.rgb[i*3+1]=Math.round((y/d*.5+.5)*255);B.rgb[i*3+2]=Math.round((1/d*.5+.5)*255)}
  const o={studs:t.studs,size:s,png:{color:im.png(A),normal:im.png(B)}};cache.set(k,o);return o
}
module.exports={pages}
