'use strict'
// Validate the answer independently of the retrieval engine. Emit numbers only.
const fs=require('node:fs')
const assert=require('node:assert/strict')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const enc=require('js-tiktoken').getEncoding('o200k_base')
const tokens=s=>enc.encode(s,[],[]).length
const [scene,script]=process.argv.slice(2)
const {TREE_QUERY,STUDIOPATH}=process.env
const flags=['--tools','compact','--file',scene,'--file',script]
if(TREE_QUERY)flags.push('--studio',STUDIOPATH||'auto')
function verifyImports(raw,answer){
  // This oracle only accepts the simple single-line imports used by the fixtures.
  const imports=[]
  raw.split('\n').forEach((line,i)=>{
    const m=line.replace(/--.*$/,'').match(/\brequire\s*\((.*)\)\s*;?\s*$/)
    if(m)imports.push([i+1,m[1].trim()])
  })
  assert.ok(!answer.warnings.length && imports.length===answer.matches)
  assert.ok(answer.rows.every(([n,,rel,to],i)=>rel==='requires'&&n===imports[i][0]&&to===imports[i][1]))
  return imports.length
}
function verifyGroups(objects,answer,values){
  assert.equal(objects.length,answer.selected)
  const seen=new Set()
  for(const [refs,total,...columns] of answer.rows){
    const before=seen.size
    for(const span of refs.split(',')){
      const [first,last=first]=span.split('-').map(Number)
      for(let i=first;i<=last;i++){
        assert.ok(!seen.has(i)&&i>=1&&i<=objects.length)
        seen.add(i)
        assert.ok(JSON.stringify(values(objects[i-1]))===JSON.stringify(columns))
      }
    }
    assert.equal(total,seen.size-before)
  }
  assert.equal(objects.length,seen.size)
  return seen.size
}
async function main(){
  if(!scene||!script)throw Error('node proof.cjs SCENE.json SCRIPT.luau')
  const {rtkx}=JSON.parse(require('./rtkx.cjs').run(['config',...flags])).mcpServers
  const client=new Client({name:'proof',version:'1'})
  try {
    await client.connect(new StdioClientTransport(rtkx))
    const summary={version:client.getServerVersion().version,encoding:'o200k_base',
      tools:tokens(JSON.stringify((await client.listTools()).tools)),instructions:tokens(client.getInstructions()||''),tasks:[]}
    async function call(args){
      const request={name:'rtkx',arguments:args}
      const result=await client.callTool(request)
      assert.ok(!result.isError && result.content.length===1 && result.content[0].type==='text','MCP request failed')
      const text=result.content[0].text
      return {text,cost:tokens(JSON.stringify(request))+tokens(text)}
    }
    summary.connect=(await call({op:'connect'})).cost
    summary.files=(await call({op:'capture'})).cost
    async function task(label,args,check,file){
      const {text,cost}=await call(args)
      const answer=JSON.parse(text)
      assert.ok(!answer.next && answer.rows.length===answer.matches)
      const original=await call({op:'recall',id:answer.id,format:'raw'})
      if(file)assert.ok(original.text===fs.readFileSync(file,'utf8'))
      const checked=check(original.text,answer)
      const recheck=await call({...args,prior:answer.receipt})
      const state=JSON.parse(recheck.text)
      assert.ok(state.viewUnchanged && state.id===answer.id)
      summary.tasks.push({label,records:answer.sourceRows,checked,raw:tokens(original.text),cost,recheck:recheck.cost,
        fullRecall:original.cost})
    }
    await task('scene',{op:'capture',file:'f1',view:'group',fields:['materials','evaluated.faces']},
      (raw,a)=>verifyGroups(JSON.parse(raw).objects_shown,a,x=>[x.materials??{missing:true},x.evaluated?.faces??{missing:true}]),scene)
    await task('local',{op:'capture',file:'f2',view:'graph',query:'requires'},verifyImports,script)
    if(TREE_QUERY){
      const discovery=await call({op:'studio',source:'list_roblox_studios'})
      const {studios}=JSON.parse(discovery.text)
      assert.equal(studios.length,1,'Open exactly one Studio project for this test')
      summary.discovery=discovery.cost
      const studio_id=studios[0].id
      await task('tree',{op:'studio',source:'search_game_tree',
        params:{studio_id,datamodel_type:'Edit',max_depth:6,head_limit:200,instance_type:'ModuleScript'},
        view:'group',fields:['className']},(raw,a)=>{
          if(raw.startsWith('Note:'))assert.ok(a.warning)
          return verifyGroups(JSON.parse(raw.slice(raw.indexOf('['))),a,x=>[x.className])
        })
      await task('studio',{op:'studio',source:'script_read',params:{studio_id,target_file:'game.'+TREE_QUERY},
        view:'graph',query:'requires'},verifyImports)
    }
    const sum=key=>summary.tasks.reduce((s,x)=>s+x[key],0)
    summary.overhead=summary.tools+summary.instructions+summary.connect+summary.files+(summary.discovery||0)
    summary.totalRaw=sum('raw')
    summary.total=summary.overhead+sum('cost')
    summary.withRecheck=summary.total+sum('recheck')
    summary.withFullRecall=summary.total+sum('fullRecall')
    console.log(JSON.stringify(summary,null,2))
  }finally{await client.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
