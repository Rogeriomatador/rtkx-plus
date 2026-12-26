'use strict'
// Sends the finished scripts to the open Studio through its official MCP server. This is the only part of RTKX that
// changes a place, it runs only as `rtkx make studio` or `rtkx script studio`, and it only touches the model with the name
// of the recipe and the folder of the blocks.
async function open({studio,client}={}){
  let c=client
  if(!c){const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js');c=new Client({name:'rtkx-make',version:require('../package.json').version});await c.connect(new StdioClientTransport({command:studio??require('../studio-path.cjs')(),stderr:'ignore'}))}
  const close=async()=>{if(!client)await c.close().catch(()=>{})}
  try{
    const tools=new Map((await c.listTools()).tools.map(t=>[t.name,t.inputSchema??{}])),run=tools.get('execute_luau');if(!run)throw Error('This Studio has no execute_luau')
    const asks=(name,k)=>{const s=tools.get(name)??{};return !!s.properties?.[k]||(s.required??[]).includes(k)},extra={}
    if(asks('execute_luau','studio_id')){const l=JSON.parse((await c.callTool({name:'list_roblox_studios',arguments:{}})).content[0].text).studios;if(l.length!==1)throw Error(l.length?l.length+' Studios are open. Close the others, or paste the script of `rtkx make build` in the Command Bar':'No Roblox Studio is open');extra.studio_id=l[0].id}
    const call=(name,args={},timeout=180000)=>c.callTool({name,arguments:{...(asks(name,'studio_id')?extra:{}),...args}},undefined,{timeout})
    const luau=async(code,where='Edit')=>{const r=await call('execute_luau',{...(asks('execute_luau','datamodel_type')?{datamodel_type:where}:{}),code}),said=(r.content??[]).map(x=>x.text??'').join(' ').trim();if(r.isError)throw Error('Studio: '+said.slice(0,500));return said}
    return {tools,call,luau,close}
  }catch(e){await close();throw e}
}
async function send(scripts,o={}){
  const s=await open(o)
  try{let last='';for(const code of scripts)last=await s.luau(code);return last.replace(/\s+/g,' ').slice(0,300)||'sent'}finally{await s.close()}
}
module.exports={send,open}
