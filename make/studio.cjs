'use strict'
// Sends the finished scripts to the open Studio through its official MCP server. This is the only part of RTKX that
// changes a place, it runs only as `rtkx make studio`, and it only touches the model with the name of the recipe.
async function send(scripts,{studio,client}={}){
  let c=client
  if(!c){const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js');c=new Client({name:'rtkx-make',version:require('../package.json').version});await c.connect(new StdioClientTransport({command:studio??require('../studio-path.cjs')(),stderr:'ignore'}))}
  try{
    const tools=new Map((await c.listTools()).tools.map(t=>[t.name,t.inputSchema])),run=tools.get('execute_luau');if(!run)throw Error('This Studio has no execute_luau')
    const need=run.required??[],props=run.properties??{},extra={}
    if(props.studio_id||need.includes('studio_id')){const l=JSON.parse((await c.callTool({name:'list_roblox_studios',arguments:{}})).content[0].text).studios;if(l.length!==1)throw Error(l.length?l.length+' Studios are open. Close the others, or paste the script of `rtkx make build` in the Command Bar':'No Roblox Studio is open');extra.studio_id=l[0].id}
    if(props.datamodel_type||need.includes('datamodel_type'))extra.datamodel_type='Edit'
    let last='';for(const code of scripts){const r=await c.callTool({name:'execute_luau',arguments:{...extra,code}},undefined,{timeout:180000});last=(r.content??[]).map(x=>x.text??'').join(' ').trim();if(r.isError)throw Error('Studio: '+last.slice(0,500))}
    return last.replace(/\s+/g,' ').slice(0,300)||'sent'
  }finally{if(!client)await c.close().catch(()=>{})}
}
module.exports={send}
