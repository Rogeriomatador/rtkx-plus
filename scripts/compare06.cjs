'use strict'
// npm ci; CLI5 points to the installed 0.5.0 rtkx.cjs.
// No source text, Studio IDs or file paths are included in the result.
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const {unpack}=require('../auto.cjs')
const {isDeepStrictEqual:equal}=require('node:util')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const enc=require('js-tiktoken').getEncoding('o200k_base')
const count=s=>enc.encode(s,[],[]).length
const {CLI5,TREE_QUERY,STUDIOPATH,STUDIO_ID,CLI6}=process.env
const file=process.argv[2]
const reference=new Map()
let symbol
async function run(modern){
  const client=new Client({name:'rtkx-check',version:'1'})
  const cli=modern?(CLI6||require.resolve('../rtkx.cjs')):CLI5
  const args=[cli,'mcp','--tools','compact','--file',file,'--meter','o200k_base']
  if(TREE_QUERY)args.push('--studio',STUDIOPATH||'auto')
  try{
    await client.connect(new StdioClientTransport({command:process.execPath,args}))
    const version=client.getServerVersion().version
    assert.equal(version,modern?'0.6.0':'0.5.0')
    const result={version,startup:count(JSON.stringify((await client.listTools()).tools))+count(client.getInstructions())}
    let cost=0
    async function call(input,measure=true){
      const req={name:'rtkx',arguments:input}
      const r=await client.callTool(req)
      if(r.isError)throw Error(r.content[0].text)
      const text=r.content[0].text
      if(measure)cost+=count(JSON.stringify(req))+count(text)
      return text
    }
    async function original(label,id){
      const raw=await call({op:'recall',id,format:'raw'},false)
      if(!modern)reference.set(label,raw)
      assert(raw===reference.get(label),'Source changed between runs')
      return raw
    }
    async function table(label,source){
      cost=0
      const text=await call({...source,...(modern?{view:'auto'}:{take:500})})
      const page=modern?JSON.parse(text):null
      const id=modern?page.id:text.split(' ')[0]
      const raw=await original(label,id)
      const scene=label==='blender'
      const rows=modern?unpack(page):text.split('\n').slice(1).map(s=>JSON.parse(s))
      if(modern)assert(page.next===undefined)
      if(scene){
        assert(raw===fs.readFileSync(file,'utf8'))
        const header=modern?page.header:JSON.parse(await call({op:'recall',id,format:'header'}))
        assert(equal({...header,objects_shown:rows},JSON.parse(raw)),'Scene mismatch')
      }else{
        const start=raw.indexOf('['),note=raw.slice(0,start).trim()
        assert(text.includes(note)&&equal(rows,JSON.parse(raw.slice(start))),'Tree mismatch')
      }
      result[label]=cost
      result[label+'Rows']=rows.length
    }
    await table('blender',{op:'capture',file:'f1'})
    if(TREE_QUERY){
      cost=0
      const {studios}=JSON.parse(await call({op:'studio',source:'list_roblox_studios'}))
      const usable=studios.filter(x=>x.mode==='Edit'&&(!STUDIO_ID||x.id===STUDIO_ID))
      assert.equal(usable.length,1,'Select one Edit session')
      const studio_id=usable[0].id
      result.discovery=cost
      await table('tree',{op:'studio',source:'search_game_tree',params:{studio_id,datamodel_type:'Edit',max_depth:6,head_limit:200,instance_type:'ModuleScript'}})
      const source={op:'studio',source:'script_read',params:{studio_id,target_file:'game.'+TREE_QUERY}}
      // Determine a unique named symbol for both clients, outside the measured task.
      if(!modern){
        const all=JSON.parse(await call({...source,view:'graph',query:'defines',limit:100},false))
        const items=all.rows.filter(x=>x[2]==='defines'&&!x[3].startsWith('anon@'))
        symbol=items.find(x=>items.filter(y=>y[3]===x[3]).length===1)
        assert(symbol)
      }
      cost=0
      const text=await call({...source,view:modern?'auto':'graph',query:symbol[3]})
      const id=modern?text.split(' ')[0]:JSON.parse(text).id
      const raw=await original('module',id)
      if(!modern)assert(JSON.parse(text).rows.some(r=>equal(r,symbol)))
      const [start,,,,end]=symbol
      const body=modern?text.slice(text.indexOf('\n')+1):await call({op:'recall',id,start,end})
      assert(body===raw.match(/[^\n]*\n|[^\n]+$/g).slice(start-1,end).join(''),'Function mismatch')
      result.function=cost
      result.lines=end-start+1
    }
    result.total=result.startup+result.blender+(result.discovery||0)+(result.tree||0)+(result.function||0)
    return result
  }finally{await client.close()}
}
async function main(){
  assert(CLI5&&file,'Pass CLI5 environment variable and a report file')
  console.log(JSON.stringify([await run(false),await run(true)],null,2))
}
main().catch(e=>{console.error(e);process.exitCode=1})
