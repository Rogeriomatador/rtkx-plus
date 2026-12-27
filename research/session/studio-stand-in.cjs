'use strict'
// Local stand-in for the official Studio server, with an invented game. It answers script_read like Studio does.
const {Server}=require('@modelcontextprotocol/sdk/server/index.js'),{StdioServerTransport}=require('@modelcontextprotocol/sdk/server/stdio.js')
const {ListToolsRequestSchema,CallToolRequestSchema}=require('@modelcontextprotocol/sdk/types.js')
const steps=(n,name)=>Array.from({length:n},(_,i)=>'\tlocal '+name+i+' = math.clamp((dt + '+i+') * SPEED, 0, '+(i+10)+') -- step '+i).join('\n')
const script=(name,n)=>'-- '+name+'\nlocal RunService = game:GetService("RunService")\nlocal '+name+' = {}\nlocal SPEED = 16\n\n'+
  Array.from({length:n},(_,i)=>'function '+name+'.stage'+i+'(self: any, dt: number): number\n'+steps(20,'v'+i+'_')+'\n\treturn if dt > 1 then v'+i+'_1 else v'+i+'_2\nend\n').join('\n')+'\nreturn '+name
const scripts=Object.fromEntries(['Door','Lift','Lamp','Bridge'].map(n=>[n,script(n,14)]))
const numbered=s=>s.split('\n').map((r,i)=>String(i+1).padStart(6)+'→'+r).join('\n')
if(require.main===module){
  const server=new Server({name:'studio-stand-in',version:'1'},{capabilities:{tools:{}}}),any={type:'object'}
  server.setRequestHandler(ListToolsRequestSchema,()=>({tools:['script_read','execute_luau','search_game_tree'].map(name=>({name,description:'Stand-in',inputSchema:any}))}))
  server.setRequestHandler(CallToolRequestSchema,({params:{name,arguments:a}})=>({content:[{type:'text',text:name==='search_game_tree'?require('./neutral-place.cjs').objects():name==='script_read'?numbered(scripts[a.target_file]??'missing'):Object.entries(scripts).slice(2).map(([n,s])=>'====='+n+'\n'+s).join('\n')}]}))
  server.connect(new StdioServerTransport())
}
module.exports={scripts,numbered}
