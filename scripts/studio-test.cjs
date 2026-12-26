'use strict'
// Tries RTKX inside the real Roblox Studio, in an EMPTY place that was never published. It stops if the place has anything
// of someone. It drives Studio by itself, so an AI only reads the few lines at the end and looks at the pictures.
// node scripts/studio-test.cjs [--out DIR] [--studio PATH] [--wait SECONDS for each picture] [--no-map] [--no-play]
const fs=require('node:fs'),path=require('node:path'),{open}=require('../make/studio.cjs')
const read=f=>fs.readFileSync(path.join(__dirname,'studio',f),'utf8').replace(/\r\n/g,'\n'),sleep=ms=>new Promise(r=>setTimeout(r,ms))
const long=s=>{let e='';while(s.includes(']'+e+']'))e+='=';return '['+e+'[\n'+s+']'+e+']'}
// A tool of Studio may ask for more than its page says. Each one that is required gets the plainest value it accepts.
function fill(schema={},known={}){
  const out={};for(const [k,p] of Object.entries(schema.properties??{})){if(k==='studio_id')continue
    if(k in known)out[k]=known[k];else if((schema.required??[]).includes(k))out[k]=p.enum?.[0]??({boolean:false,number:1,integer:1,array:[],object:{}}[p.type]??'rtkx')}
  return out
}
// How this Studio starts and stops a play test: a yes or no, or a word of a list.
function playing(schema={},on){for(const [k,p] of Object.entries(schema.properties??{})){if(k==='studio_id')continue;if(p.type==='boolean')return {[k]:/stop/i.test(k)?!on:on};const w=(p.enum??[]).find(x=>on?/^(start_)?play$|start/i.test(x):/stop/i.test(x));if(w)return {[k]:w}}return null}
// Studio may put words of its own around an answer, or give it as JSON. Only what is between the marks counts.
const marked=code=>'local function answer()\n'+code+'\nend\nreturn "<<RTKX\\n" .. tostring((answer())) .. "\\nRTKX>>"'
function between(t){const m=/<<RTKX([\s\S]*?)RTKX>>/.exec(t);if(!m)throw Error('Studio gave an answer that this test does not know: '+t.slice(0,200));return (/\n/.test(m[1].trim())||!m[1].includes('\\n')?m[1]:m[1].replaceAll('\\n','\n').replaceAll('\\"','"')).trim()}
async function picture(s,out,name,where){
  if(!s.tools.has('screen_capture'))return null
  const r=await s.call('screen_capture',fill(s.tools.get('screen_capture'),{capture_id:name,datamodel_type:where})),i=(r.content??[]).find(x=>x.type==='image');if(!i)return null
  const f=path.join(out,name+(/jpe?g/.test(i.mimeType)?'.jpg':'.png'));fs.writeFileSync(f,Buffer.from(i.data,'base64'));return f
}
async function test({out=path.resolve('rtkx-studio-test'),wait=15,map=true,play=true,client,studio,log=console.log,make}={}){
  const lines=[],pics=[],say=l=>{for(const x of String(l).split('\n').filter(Boolean)){lines.push(x);log(x)}},s=await open({studio,client}),ask=async(code,where)=>between(await s.luau(marked(code),where))
  const shot=async (n,where='Edit')=>{try{const f=await picture(s,out,n,where);if(f)pics.push(f);else say('NOTE no picture of '+n)}catch(e){say('NOTE no picture of '+n+': '+e.message.slice(0,160))}}
  fs.mkdirSync(out,{recursive:true})
  try{
    const first=await ask('local ONLY_LOOK = false\n'+read('edit.luau'));if(!/^(ok|FAIL) Studio/.test(first))throw Error(first);say(first)
    if(map){
      const r=(make??(()=>require('../make.cjs').child({action:'build',file:path.join(__dirname,'studio/place.js'),code:read('place.js'),mesh:true,light:true,version:require('../package.json').version},[path.join(__dirname,'studio/place.js')])))()
      const luau=r.files.filter(f=>f.name.endsWith('.luau')).sort((a,b)=>/\.models/.test(b.name)-/\.models/.test(a.name)).map(f=>[f.name,Buffer.from(f.data,'base64').toString('utf8')])
      let last='';try{for(const [,code] of luau)last=await s.luau(code);say((/with smooth models/.test(last)?'ok':'FAIL')+' the map is built: '+last)}catch(e){say('FAIL the map is built: '+e.message)}
      try{say(await ask(`local m = workspace:FindFirstChild("RTKX teste") if not m then return "FAIL the map is in the place" end local n, tall, sunk = 0, 0, 0 for _, p in m:GetDescendants() do if p:IsA("MeshPart") then n += 1 local d: any = p if d.MeshSize.Magnitude < 0.01 then sunk += 1 end end end local at, size = m:GetBoundingBox() workspace.CurrentCamera.CameraType = Enum.CameraType.Fixed workspace.CurrentCamera.CFrame = CFrame.lookAt(at.Position + Vector3.new(size.X * 0.42, 34, size.Z * 0.78), at.Position - Vector3.new(0, 2, 0)) return (n > 0 and sunk == 0 and "ok " or "FAIL ") .. "smooth models have a shape: " .. n .. " copies, " .. sunk .. " empty, " .. #(m:FindFirstChild("ground") or m):GetChildren() .. " pieces of ground, " .. workspace.Terrain:CountCells() .. " cells of Terrain"`))}catch(e){say('FAIL the map is in the place: '+e.message)}
      await sleep(client?0:4000);await shot('mapa')
    }
    if(play){
      say(await ask('local function blocks()\n'+require('../script.cjs').studio(require('../script.cjs').names())+`\nend\nblocks()\nlocal folder2 = game:GetService("ReplicatedStorage").Blocks\nfolder2:SetAttribute("RtkxTest", true)\nlocal function put2(class, name, home, source)\n\tlocal s = Instance.new(class)\n\ts.Name = name\n\ts:SetAttribute("RtkxTest", true)\n\t;(s :: any).Source = source\n\ts.Parent = home\nend\nput2("Script", "RtkxTest", game:GetService("ServerScriptService"), ${long(read('server.luau'))})\nput2("LocalScript", "RtkxTestClient", game:GetService("StarterPlayer").StarterPlayerScripts, ${long('local WAIT = '+wait+'\n'+read('client.luau'))})\nreturn "ok scripts can be written: " .. #folder2:GetChildren() .. " blocks"`).catch(e=>'FAIL scripts can be written: '+e.message))
      const how=playing(s.tools.get('start_stop_play'),true);if(how)await s.call('start_stop_play',how).catch(e=>say('NOTE play did not start by itself ('+e.message.slice(0,120)+')'));if(!how)say('NOTE press Play in Studio now')
      const from=Date.now(),seen=new Set();let done=false,result='',alive=false
      while(!done&&Date.now()-from<(client?20:240)*1000){
        await sleep(client?5:700)
        try{
          const r=await ask('return (game:GetService("ReplicatedStorage"):GetAttribute("RtkxDone") and "DONE" or "WAIT") .. "\\n" .. (game:GetService("ReplicatedStorage"):GetAttribute("RtkxResult") or "")','Server');alive=true
          done=r.startsWith('DONE');result=r.replace(/^(DONE|WAIT)\s?/,'')
          if(!done){const n=(await ask('local a = workspace:GetAttribute("RtkxShow") return a ~= workspace:GetAttribute("RtkxTaken") and a or ""','Client')).trim();if(/^\w+$/.test(n)&&!seen.has(n)){seen.add(n);await shot(n,'Client');await ask('workspace:SetAttribute("RtkxTaken", "'+n+'")','Client')}}
        }catch(e){if(!alive&&Date.now()-from>90000)throw Error('The play test did not start: '+e.message)}
      }
      say(result);if(!done)say('FAIL the play test did not finish. The last line above is where it stopped')
      const stop=playing(s.tools.get('start_stop_play'),false);if(stop)await s.call('start_stop_play',stop).catch(()=>say('NOTE press Stop in Studio'));else say('NOTE press Stop in Studio')
    }
  }finally{await s.close()}
  const bad=lines.filter(l=>l.startsWith('FAIL')).length;say((bad?bad+' FAILED':'ALL PASSED')+', '+lines.filter(l=>l.startsWith('ok')).length+' ok. Pictures to look at: '+(pics.join(', ')||'none'))
  fs.writeFileSync(path.join(out,'result.txt'),lines.join('\n')+'\n');return {lines,pics,bad}
}
module.exports={test,fill,playing,between,marked}
if(require.main===module){
  const a=process.argv.slice(2),v=k=>a.includes(k)?a[a.indexOf(k)+1]:undefined
  test({out:v('--out')&&path.resolve(v('--out')),studio:v('--studio'),wait:Number(v('--wait')??15),map:!a.includes('--no-map'),play:!a.includes('--no-play')}).then(r=>{process.exitCode=r.bad?1:0},e=>{console.error(e.message);process.exitCode=2})
}
