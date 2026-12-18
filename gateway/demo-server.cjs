'use strict'
// Harmless demonstration: no files changed and no network access.
const tools=[
  {name:'status',description:'Return synthetic project status',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true}},
  {name:'preview',description:'Simulate a change without writing any file',inputSchema:{type:'object',properties:{text:{type:'string'}},required:['text'],additionalProperties:false}}
]
async function main(){
  const {Server}=require('@modelcontextprotocol/sdk/server/index.js'),{StdioServerTransport}=require('@modelcontextprotocol/sdk/server/stdio.js'),{ListToolsRequestSchema,CallToolRequestSchema}=require('@modelcontextprotocol/sdk/types.js')
  const s=new Server({name:'rtkx-demo',version:'1.0.0'},{capabilities:{tools:{}}})
  s.setRequestHandler(ListToolsRequestSchema,()=>({tools}))
  s.setRequestHandler(CallToolRequestSchema,({params})=>{
    const a=params.arguments??{}
    if(params.name==='status'&&!Object.keys(a).length)return {content:[{type:'text',text:'Demo: projeto saudável (dados fictícios).'}]}
    if(params.name==='preview'&&typeof a.text==='string'&&Object.keys(a).length===1)return {content:[{type:'text',text:'Demo, nenhuma alteração real: '+a.text}]}
    return {isError:true,content:[{type:'text',text:'Invalid demo action'}]}
  })
  await s.connect(new StdioServerTransport())
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1})
module.exports={tools}
