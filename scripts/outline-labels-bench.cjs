'use strict'
// Outline rows as full source lines (up to 0.7.0-beta.10) against name and parameters. Same symbols, same rows.
// node scripts/outline-labels-bench.cjs [FILE...]   without files: the code of this repository
const fs=require('node:fs'),path=require('node:path')
const {Context}=require('../context.cjs'),{outline,symbols}=require('../outline.cjs'),{tokenCount:count}=require('../token-counter.cjs')
const root=path.join(__dirname,'..'),clip=s=>s.length>110?s.slice(0,110).replace(/[\uD800-\uDBFF]$/,'')+'…':s
async function bench(files){
  const total={files:0,symbols:0,source:0,before:0,after:0,larger:0}
  for(const file of files){
    const raw=fs.readFileSync(file,'utf8'),d=new Context().put(raw,path.basename(file),'bench'),{items}=await symbols(d)
    if(!items.length||items.length>400)continue
    const now=await outline(d,{limit:400}),head=now.split('\n',1)[0]
    const old=[head,...items.map(x=>' '.repeat(Math.min(x.depth,6))+x.row+'-'+x.end+(x.guess?'~':'')+' '+clip(x.text))].join('\n')
    if(now.split('\n').length!==old.split('\n').length)throw Error('Different symbols in '+file)
    const a=count(old),b=count(now)
    total.files++;total.symbols+=items.length;total.source+=count(raw);total.before+=a;total.after+=b;if(b>a)total.larger++
  }
  return {encoding:'o200k_base',...total,saved:Math.round(1000*(1-total.after/total.before))/10+'%'}
}
const own=()=>['','gateway','scripts','dashboard','blender','fx/roblox','fx/godot'].flatMap(d=>fs.readdirSync(path.join(root,d)).filter(f=>/\.(?:cjs|js|py|luau|gd)$/.test(f)).map(f=>path.join(root,d,f)))
if(require.main===module)bench(process.argv.length>2?process.argv.slice(2):own()).then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e.message);process.exitCode=1})
module.exports={bench}
