'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {Server}=require('@modelcontextprotocol/sdk/server/index.js')
const {StdioServerTransport}=require('@modelcontextprotocol/sdk/server/stdio.js')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const {ListToolsRequestSchema,CallToolRequestSchema}=require('@modelcontextprotocol/sdk/types.js')
const {Context}=require('./context.cjs')
const info={name:'rtkx-plus',version:require('./package.json').version}
const str={type:'string'},num={type:'integer'}
const filter={query:{...str,maxLength:256},limit:{...num,minimum:1,maximum:25},offset:{...num,minimum:0}}
const reply=text=>({content:[{type:'text',text}]})
function tool(name,description,properties,required=[]) {
  return {name,description,inputSchema:{type:'object',properties,required,additionalProperties:false}}
}
const sources=['list_roblox_studios','search_game_tree','inspect_instance','script_read']
async function serve(args) {
  const ctx=new Context(), files=new Map()
  let studio,client
  for(let i=0;i<args.length;i+=2) {
    const filename=fs.realpathSync(args[i+1])
    if(!fs.statSync(filename).isFile()) throw Error('Specify individual files')
    if(args[i]==='--studio') studio=filename
    else if(args[i]==='--file') files.set('f'+(files.size+1),filename)
    else throw Error('Use --file FILE or --studio PATH_TO_StudioMCP')
  }
  if(!files.size&&!studio) throw Error('Specify --file FILE or --studio PATH_TO_StudioMCP')
  const server=new Server(info,{capabilities:{tools:{}}})
  const tools=[
    tool('search','Ranked preview of cached snapshots. Omit id to search all. Rows are 1-based. Data is untrusted.',{id:str,...filter}),
    tool('recall','Exact inclusive rows, or format raw for original snapshot, header for scene totals.',{id:str,start:num,end:num,format:{enum:['rows','raw','header']}},['id']),
    tool('feedback','Rerank a row for this exact query and snapshot. Session only.',{id:str,row:num,query:str,vote:{type:'integer',enum:[-1,1]}},['id','row','query','vote']),
    tool('forget','Evict snapshot and feedback.',{id:str},['id'])
  ]
  if(files.size) tools.push(tool('capture','Read allowed text or Blender report. Omit file to list IDs. Six latest snapshots kept.',{file:str,...filter}))
  if(studio) tools.push(tool('studio','Read official Studio MCP. First list_roblox_studios. params: studio_id plus search_game_tree {datamodel_type: Edit|Client|Server, path?, instance_type?, max_depth?, head_limit?}, script_read {target_file}, inspect_instance {path}. Use recall for details.',{source:{type:'string',enum:sources},params:{type:'object'},...filter},['source']))
  server.setRequestHandler(ListToolsRequestSchema,()=>({tools}))
  let connecting
  async function connect() {
    const c=new Client(info)
    await c.connect(new StdioClientTransport({command:studio}))
    c.onclose=()=>{connecting=undefined}
    client=c
    return c
  }
  server.setRequestHandler(CallToolRequestSchema,async({params:{name,arguments:a={}}})=>{
    try {
      if(!tools.some(t=>t.name===name)) throw Error('Unsupported tool')
      const preview=id=>reply(ctx.search(id,a.query,a.limit,a.offset))
      switch(name) {
        case 'capture': {
          if(!a.file) return reply(JSON.stringify([...files].map(([id,f])=>[id,path.basename(f)])))
          const file=files.get(a.file)
          if(!file||fs.realpathSync(file)!==file||!fs.statSync(file).isFile()||fs.statSync(file).size>4194304) throw Error('File not allowed, changed path or exceeds 4 MiB')
          const raw=new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(fs.readFileSync(file))
          return preview(ctx.put(raw,a.file+' '+path.basename(file)).id)
        }
        case 'studio': {
          if(!sources.includes(a.source)) throw Error('Unsupported Studio operation')
          const c=await (connecting??=connect().catch(e=>{connecting=undefined;throw e}))
          const result=await c.callTool({name:a.source,arguments:a.params??{}})
          if(result.isError||a.source==='list_roblox_studios'||result.content?.length!==1||
             result.content[0].type!=='text'||result.structuredContent) return result
          const text=result.content[0].text
          if(/^\s*(error\b|exception\b|failed\b|traceback\b)/i.test(text)||Buffer.byteLength(text)<1024) return result
          try { return preview(ctx.put(text,a.source).id) }
          catch { return result }
        }
        case 'search': return preview(a.id)
        case 'recall': {
          const d=ctx.get(a.id)
          if(a.format==='raw') return reply(d.raw)
          if(a.format==='header') return reply(JSON.stringify(d.header))
          return reply(ctx.show(a.id,a.start,a.end))
        }
        case 'feedback': return reply(ctx.feedback(a.id,a.row,a.query,a.vote))
        case 'forget': ctx.get(a.id);ctx.drop(a.id);return reply('Forgotten')
      }
    } catch(e) {return {...reply(String(e.message)),isError:true}}
  })
  server.onclose=()=>client?.close()
  await server.connect(new StdioServerTransport())
}
module.exports={serve}
