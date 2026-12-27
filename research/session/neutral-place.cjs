'use strict'
// An invented place and an invented list of calls for replay.cjs. Nothing here comes from a real game.
const roll=seed=>()=>(seed=Math.imul(seed^seed>>>15,2246822519)+0x9e3779b9|0,(seed>>>0)/4294967296)
const VERBS=['open','close','move','check','update','start','stop','count','show','hide','reset','apply'],THINGS=['Door','Lift','Lamp','Crate','Boat','Bridge','Clock','Fence','Garden','Tower','Train','Window']
function logic(name,functions,seed){
  const r=roll(seed),pick=a=>a[r()*a.length|0],rows=['-- '+name+': invented script for a measurement','local '+name+' = {}','local RunService = game:GetService("RunService")','local LIMIT, STEP = '+(10+r()*90|0)+', 0.'+(1+r()*8|0),'']
  for(let i=0;i<functions;i++){
    const thing=pick(THINGS),fn=pick(VERBS)+thing+i
    rows.push('-- '+fn+' keeps the '+thing.toLowerCase()+' in step with the others','function '+name+'.'+fn+'(model: Model, amount: number, owner: Player?): boolean','\tlocal part = model:FindFirstChild("'+thing+'")','\tif not part then return false end')
    for(let k=4+r()*22|0;k>0;k--)rows.push([
      ()=>'\tlocal '+pick(VERBS)+k+' = math.clamp(amount * '+(r()*9).toFixed(2)+', 0, LIMIT)',()=>'\tpart.Position += Vector3.new(0, STEP * '+(r()*4).toFixed(1)+', amount / '+(2+r()*20|0)+')',
      ()=>'\tif owner and owner:GetAttribute("'+pick(THINGS)+'") then amount += '+(1+r()*6|0)+' end',()=>'\ttask.delay('+(r()*2).toFixed(2)+', function() part.Transparency = '+r().toFixed(2)+' end)',
      ()=>'\tpart:SetAttribute("'+pick(VERBS)+pick(THINGS)+'", amount > '+(r()*50|0)+')'][r()*5|0]())
    rows.push('\treturn part.Parent ~= nil','end','')
  }
  return rows.concat('return '+name).join('\n')
}
function numbers(name,sets,seed){
  const r=roll(seed),n=()=>(r()*180-90).toFixed(r()>.6?1:0),rows=['-- '+name+': keys of invented movements','local '+name+' = {}','']
  for(let i=0;i<sets;i++){
    rows.push(name+'.'+VERBS[i%12]+THINGS[(i*5+(i/12|0))%12]+' = {','\tFrom = 0, To = '+(1+r()*2).toFixed(2)+',')
    for(const joint of ['root','neck','left','right','hip','knee'])rows.push('\t'+joint+' = { '+Array.from({length:6},(_,k)=>'{ '+(k*.2).toFixed(1)+', '+n()+', '+n()+', '+n()+' }').join(', ')+' },')
    rows.push('}','')
  }
  return rows.concat('return '+name).join('\n')
}
function objects(){
  const out=[],add=(up,name,className,extra={})=>{const fullPath=up+'.'+name;out.push({parentName:up.split('.').at(-1),fullPath,name,className,...extra});return fullPath}
  const root=add('Workspace','Village','Folder')
  for(let h=0;h<6;h++){
    const m=add(root,'House'+(h+1),'Model')
    for(const [n,k] of [['Wall',8],['Beam',6],['Tile',9],['Step',3]])for(let i=0;i<k;i++)add(m,n,'Part',n==='Beam'?{childSummary:'1 child (1 Weld)',unexploredChildCount:1}:{})
    for(const n of ['Door','Chimney','Lamp','Sign'])add(m,n,n==='Lamp'?'Model':'Part')
    add(m+'.Lamp','Light','PointLight')
  }
  return 'Note: Output limited to 200 nodes (results truncated)\n\n'+JSON.stringify(out.slice(0,200))
}
const lined=s=>s.split('\n').map((r,i)=>String(i+1).padStart(6)+'→'+r).join('\n')
function job(){
  const s={'ServerScriptService.Harbor':logic('Harbor',34,11),'ServerScriptService.Market':logic('Market',26,12),'ServerScriptService.Traffic':logic('Traffic',22,13),'ReplicatedStorage.Weather':logic('Weather',18,14),
    'ReplicatedStorage.Moves':numbers('Moves',14,15).replace(/\nreturn Moves$/,'')+'\n'+logic('Moves',14,17).split('\n').slice(2).join('\n'),'ReplicatedStorage.Machines':logic('Machines',60,16)}
  const rows=n=>s[Object.keys(s).find(k=>k.endsWith('.'+n))].split('\n').length,ask=n=>({kind:'rtkx',label:n+' whole, by rows',input:{op:'studio',query:n+':1-'+rows(n)}})
  const read=n=>({kind:'studio',label:n.split('.').at(-1)+' whole, by script_read',name:'script_read',input:{target_file:'game.'+n},text:lined(s[n])}),log={kind:'studio',label:'console, nothing new',name:'get_console_output',text:Array.from({length:14},(_,i)=>'09:1'+i%6+':0'+i%9+'.412  '+THINGS[i%12]+' ready in place '+(i*7919%97)+' - Server - Harbor:'+(20+i*3)).join('\n')}
  return {scripts:s,steps:[{kind:'studio',label:'200 objects of a village',name:'search_game_tree',text:objects()},{...log,label:'console, first look'},read('ServerScriptService.Harbor'),{kind:'open',of:2,label:'opens nearly all of it',query:'1:'+rows('Harbor')},
    read('ServerScriptService.Market'),{kind:'open',of:4,label:'opens nearly all of it',query:'1:'+rows('Market')},ask('Moves'),ask('Machines'),log,log,ask('Weather'),
    {kind:'rtkx',label:'three functions by name',input:{op:'studio',query:s['ServerScriptService.Traffic'].match(/Traffic\.\w+(?=\()/g).slice(0,3)}},log,log]}
}
module.exports={job,logic,numbers,objects,lined}
