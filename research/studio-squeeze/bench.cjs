'use strict'
// Made-up answers of Studio, of the kinds that are long: a console, a list of parts, properties, a wave log. No real game.
const {squeeze,about}=require('../../squeeze.cjs'),{tokenCount}=require('../../token-counter.cjs'),{random}=require('../../make/geom.cjs')
const r=random(5),clock=i=>'14:'+String(20+Math.floor(i/60)).padStart(2,'0')+':'+String(i%60).padStart(2,'0')+'.'+String(Math.floor(r.next()*999)).padStart(3,'0'),v=()=>r.range(-200,200).toFixed(9)
const cases={
  console:Array.from({length:240},(_,i)=>i%80===7?clock(i)+'  ServerScriptService.Round:42: attempt to index nil with \'Position\' - Server - Round:42':i%80===8?clock(i)+'  Stack Begin - Studio':clock(i)+'  [Round] tick '+i+' players 8 - Server - Round:'+(12)).join('\n'),
  parts:Array.from({length:260},(_,i)=>'Workspace.Map.District.'+['North','South','East'][i%260/90|0]+'.Building'+(i/13|0)+'.'+['Wall','Window','Door','Roof'][i%4]+i+'\tPart').join('\n'),
  positions:Array.from({length:160},(_,i)=>'Tree'+i+' = CFrame.new('+[v(),v(),v()].join(', ')+')').join('\n'),
  tree:JSON.stringify(Array.from({length:120},(_,i)=>({name:'Lamp'+i,className:'Model',path:'Workspace.Street.Lamps.Lamp'+i,childCount:6})),null,2),
  prose:Array.from({length:60},(_,i)=>'Note '+'abcdefghij'[i%10]+': '+Array.from({length:18},()=>r.pick(['door','round','player','coin','wave','light','sound','score','team','spawn','timer','shop'])).join(' ')).join('\n')
}
const out={};let a=0,b=0;for(const [k,t] of Object.entries(cases)){const f=squeeze(t),x=tokenCount(t),y=f?tokenCount(about('F000000',f)+f.text):x;out[k]={before:x,after:y,exactRowsKept:!!f&&f.rows.join('\n').length>0||!f};a+=x;b+=y}
out.total={before:a,after:b,less:Math.round((1-b/a)*1000)/10+'%'};console.log(JSON.stringify(out,null,1))
if(process.argv.includes('--show'))for(const [k,t] of Object.entries(cases)){const f=squeeze(t);console.log('\n'+k+'\n'+(f?about('F000000',f)+f.text:'unchanged').slice(0,700))}
