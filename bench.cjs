'use strict'
// Verify exact recovery separately from the measured task.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const enc=require('js-tiktoken').getEncoding('o200k_base')
const count=s=>enc.encode(s,[],[]).length
const client=new Client({name:'rtkx-bench',version:'1'})
const [scene,luau,needle]=process.argv.slice(2)
const studio=process.env.STUDIOPATH
const args=[path.join(__dirname,'rtkx.cjs'),'mcp','--file',scene,'--file',luau]
if(studio) args.push('--studio',studio)
let cost=0
async function call(name,a) {
  const res=await client.callTool({name,arguments:a})
  if(res.isError) throw Error(res.content[0].text)
  const text=res.content[0].text
  cost+=count(JSON.stringify({name,arguments:a}))+count(text)
  return text
}
async function measure(task,tool,input,span,verify,source) {
  cost=0
  const view=await call(tool,{...input,limit:1})
  const id=view.split(' ')[0]
  if(!/^[a-f0-9]{16}$/.test(id)) throw Error('Expected a large indexed response. Choose a longer example.')
  const start=Number(view.split('\n').at(-1).split(' ')[0])
  if(start+span-1>Number(view.match(/ (\d+) rows/)[1])) throw Error('Not enough rows after match for the benchmark')
  assert.ok(start>0)
  const detail=await call('recall',{id,start,end:start+span-1})
  const compact=cost
  const raw=await call('recall',{id,format:'raw'})
  if(source) assert.ok(raw===fs.readFileSync(source,'utf8'))
  verify(raw,detail,start)
  console.log({task,raw:count(raw),compact,reduction:((1-compact/count(raw))*100).toFixed(1)+'%'})
}
async function main() {
  await client.connect(new StdioClientTransport({command:process.execPath,args}))
  console.log('tool definitions',count(JSON.stringify((await client.listTools()).tools)))
  await measure('Blender','capture',{file:'f1',query:'Coral'},1,(raw,detail)=>{
    const item=JSON.parse(detail)
    assert.deepEqual(item,JSON.parse(raw).objects_shown.find(x=>x.name==='Box_087'))
    assert.equal(item.mesh.faces,6)
    assert.equal(item.evaluated.faces,96)
    assert.ok(item.materials.includes('Coral'))
  },scene)
  await measure('Luau','capture',{file:'f2',query:needle},40,(raw,detail,start)=>{
    const lines=raw.split(/(?<=\n)/)
    assert.equal(start,1+lines.findIndex(s=>s.includes('function '+needle+'(')))
    assert.ok(detail===lines.slice(start-1,start+39).join(''))
  },luau)
  if(studio) {
    cost=0
    const {studios}=JSON.parse(await call('studio',{source:'list_roblox_studios'}))
    console.log('Studio discovery',cost)
    assert.equal(studios.length,1)
    const params={studio_id:studios[0].id,datamodel_type:'Edit',max_depth:6,head_limit:200,instance_type:'ModuleScript'}
    await measure('Studio','studio',{source:'search_game_tree',params,query:process.env.TREE_QUERY},1,(raw,detail)=>{
      const records=JSON.parse(raw.slice(raw.indexOf('[')))
      const match=records.find(x=>x.fullPath===process.env.TREE_QUERY)
      assert.ok(match && JSON.stringify(match)===detail)
      console.log('Studio records',records.length)
    })
    await measure('Studio source','studio',{source:'script_read',params:{
      studio_id:studios[0].id,target_file:'game.'+process.env.TREE_QUERY
    },query:'function'},40,(raw,detail,start)=>{
      const lines=raw.split(/(?<=\n)/)
      assert.equal(start,1+lines.findIndex(s=>/→\s*(?:local\s+)?function\s+[\w.:]+/.test(s)))
      assert.ok(detail===lines.slice(start-1,start+39).join(''))
    })
  }
}
main().finally(()=>client.close())
