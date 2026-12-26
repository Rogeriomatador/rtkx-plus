'use strict'
// Synthetic stand-in for the official Roblox Studio MCP, for tests and benchmarks. It copies the reply
// shapes of the read-only tools. No Studio, network or real project is involved.
// node scripts/fake-studio.cjs PLACE.json    PLACE: {"studios":[...],"scripts":{"Path.Name":"source"},"log":"text","classes":{"Path.Name":"LocalScript"}}
const fs=require('node:fs'),path=require('node:path')
const str={type:'string'},num={type:'number'},base={studio_id:str,datamodel_type:{type:'string',enum:['Edit','Client','Server']}}
const tool=(name,properties,required=[])=>({name,description:name,inputSchema:{type:'object',properties,required}})
const definitions=[
  tool('list_roblox_studios',{}),
  tool('search_game_tree',{...base,path:str,instance_type:str,keywords:str,max_depth:num,head_limit:num},['datamodel_type','studio_id']),
  tool('script_read',{...base,target_file:str,should_read_entire_file:{type:'boolean'},start_line_one_indexed:num,end_line_one_indexed_inclusive:num},['target_file','datamodel_type','studio_id']),
  tool('script_grep',{...base,query:str},['query','datamodel_type','studio_id']),
  tool('get_console_output',{studio_id:str},['studio_id'])
]
// The part of Lua patterns that the lookup uses.
function luaPattern(p){
  let out='',i=0
  const classes={s:'\\s',w:'A-Za-z0-9',d:'0-9',a:'A-Za-z'}
  function set(){ // after [
    let body='',not=false
    if(p[i]==='^'){not=true;i++}
    while(p[i]!==']'){
      if(p[i]==='%'){i++;body+=classes[p[i]]??'\\'+p[i];i++}
      else body+=/[\\\]^]/.test(p[i])?'\\'+p[i++]:p[i++]
    }
    i++
    return [body,not]
  }
  while(i<p.length){
    const c=p[i++]
    if(c==='%'){
      const k=p[i++]
      if(k==='f'){i++;const [body,not]=set(),yes=not?'[^'+body+']':'['+body+']';out+='(?<!'+yes+')(?='+yes+(not?'|$':'')+')'}
      else out+=k in classes?(k==='s'?'\\s':'['+classes[k]+']'):'\\'+k
    }else if(c==='['){const [body,not]=set();out+=(not?'[^':'[')+body+']'}
    else if(c==='-')out+='*?'
    else if('.*+?^$()'.includes(c))out+=c
    else out+=c.replace(/[\\{}|/]/g,'\\$&')
  }
  return new RegExp(out)
}
function handlers(place){
  const studios=place.studios??[{id:'studio-1',name:'Synthetic (placeId: 1)',placeId:1,mode:'Edit'}]
  const scripts=Object.entries(place.scripts??{}),lines=s=>s.split('\n')
  const need=(a,keys)=>{for(const k of keys)if(a[k]===undefined)throw Error(k+' is required')
    if(!studios.some(s=>s.id===a.studio_id))throw Error('The requested studio is not connected')}
  return {
    list_roblox_studios:()=>JSON.stringify({studios}),
    search_game_tree(a){
      need(a,['datamodel_type','studio_id'])
      const words=(a.keywords??'').toLowerCase().split(/[\s,]+/).filter(Boolean),rows=new Map()
      for(const [p] of scripts){
        const parts=p.split('.')
        parts.forEach((name,i)=>{
          const fullPath=parts.slice(0,i+1).join('.'),leaf=i===parts.length-1
          if(leaf||!rows.has(fullPath))rows.set(fullPath,{name,className:leaf?place.classes?.[p]??'ModuleScript':'Folder',fullPath,parentName:i?parts[i-1]:'Place1'})
        })
      }
      const shown=[...rows.values()].filter(r=>(!a.path||r.fullPath===a.path||r.fullPath.startsWith(a.path+'.'))&&
        (!a.instance_type||/Lua|Script/.test(a.instance_type)&&/Script$/.test(r.className))&&
        (!words.length||words.some(w=>r.name.toLowerCase().includes(w))))
      return JSON.stringify(shown.slice(0,a.head_limit??200))
    },
    script_read(a){
      need(a,['target_file','datamodel_type','studio_id'])
      const found=scripts.find(([p])=>'game.'+p===a.target_file)
      if(!found)throw Error('sabuiltin_Assistant.rbxm.Assistant.Tools.ReadFileTool:55: Script not found: '+a.target_file)
      const all=lines(found[1]),part=a.start_line_one_indexed!==undefined
      const from=part?a.start_line_one_indexed:1,to=part?a.end_line_one_indexed_inclusive:all.length
      return all.slice(from-1,to).map((s,i)=>String(from+i).padStart(6)+'→'+s).join('\n')+
        (to>all.length?'\nNote: Requested to read until line '+to+', but file only has '+all.length+' lines':'')
    },
    script_grep(a){
      need(a,['query','datamodel_type','studio_id'])
      const re=luaPattern(a.query),hits=scripts.flatMap(([p,s])=>lines(s).flatMap((t,i)=>re.test(t)?['Path: '+p+' | Line: '+(i+1)+' | '+t]:[]))
      if(!hits.length)return 'No matches found for the given query.'
      return hits.slice(0,50).join('\n')+(hits.length>50?'\n... Search stopped after reaching the limit of 50 matches.':'')
    },
    get_console_output(a){need(a,['studio_id']);return place.log??''}
  }
}
// StdioClientTransport takes one executable. This writes a launcher for the current system.
function launcher(dir,place){
  const data=path.join(dir,'place.json'),win=process.platform==='win32',file=path.join(dir,win?'fake-studio.cmd':'fake-studio')
  fs.writeFileSync(data,JSON.stringify(place))
  fs.writeFileSync(file,win?'@"'+process.execPath+'" "'+__filename+'" "'+data+'"\r\n':'#!/bin/sh\nexec "'+process.execPath+'" "'+__filename+'" "'+data+'"\n',{mode:0o755})
  return file
}
async function main(){
  const {Server}=require('@modelcontextprotocol/sdk/server/index.js'),{StdioServerTransport}=require('@modelcontextprotocol/sdk/server/stdio.js')
  const {ListToolsRequestSchema,CallToolRequestSchema}=require('@modelcontextprotocol/sdk/types.js')
  // Read on every call, so a test can edit the place between two calls.
  const place=()=>JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
  const server=new Server({name:'fake-studio',version:'1.0.0'},{capabilities:{tools:{}}})
  server.setRequestHandler(ListToolsRequestSchema,()=>({tools:definitions}))
  server.setRequestHandler(CallToolRequestSchema,({params})=>{
    if(process.env.FAKE_STUDIO_LOG)fs.appendFileSync(process.env.FAKE_STUDIO_LOG,JSON.stringify(params)+'\n')
    try{return {content:[{type:'text',text:handlers(place())[params.name](params.arguments??{})}]}}
    catch(e){return {isError:true,content:[{type:'text',text:e.message}]}}
  })
  await server.connect(new StdioServerTransport())
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1})
module.exports={definitions,handlers,launcher,luaPattern}
