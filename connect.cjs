'use strict'
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
module.exports=async (args=[],silent=false)=>{
  const config=JSON.parse(require('./rtkx.cjs').run(['config',...args]))
  const client=new Client({name:'rtkx-check',version:require('./package.json').version})
  try{
    await client.connect(new StdioClientTransport(config.mcpServers.rtkx))
    const {tools}=await client.listTools()
    const request=tools.some(t=>t.name==='connect')
      ? {name:'connect',arguments:{video:true,usage:true}}
      : {name:'rtkx',arguments:tools.find(t=>t.name==='rtkx')?.inputSchema?.properties?.args?{op:'connect',args:{video:true,usage:true}}:{op:'connect',video:true,usage:true}}
    const result=await client.callTool(request)
    if(result.isError)throw Error(result.content[0].text)
    const status=JSON.parse(result.content[0].text)
    if(status.mcp!=='ok')throw Error('Unexpected MCP response')
    // This probe closes the MCP server immediately, including its temporary dashboard.
    if(status.dashboard){
      delete status.dashboard
      const i=args.lastIndexOf('--memory')
      if(i>=0)status.dashboardCommand='rtkx dashboard '+args[i+1]
    }
    if(silent)return status
    console.log('RTKX Plus '+status.rtkx+' conectado via MCP local.')
    console.log(JSON.stringify(status,null,2))
    if(status.studio.error)process.exitCode=1
  }finally{await client.close()}
}
