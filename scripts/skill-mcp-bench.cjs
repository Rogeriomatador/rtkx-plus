'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const {tokenCount}=require('../token-counter.cjs')
const root=path.resolve(__dirname,'..')
async function main(){
  const structured=process.argv.includes('--json'),rows=[]
  const emit=row=>{rows.push(row);if(!structured)console.log(row)}
  const client=new Client({name:'skills-check',version:'1'})
  try{
    await client.connect(new StdioClientTransport({command:process.execPath,args:[require.resolve('../rtkx.cjs'),'mcp','--tools','compact','--root',root]}))
    async function ask(args){
      const req={name:'rtkx',arguments:{op:'capture',...args}}
      const res=await client.callTool(req),text=res.content[0].text
      assert.ok(!res.isError,text)
      return {data:JSON.parse(text),tokens:tokenCount(JSON.stringify(req))+tokenCount(text)}
    }
    // Count every request, including the offset needed to resume the search.
    const all=await ask({view:'skills',limit:10,budgetTokens:2000}) // One page holds every skill.
    assert.equal(all.data.nextOffset,undefined)
    const capped=await ask({view:'skills',budgetTokens:100})
    assert.deepEqual(capped.data.hits,all.data.hits.slice(0,capped.data.hits.length))
    const recovered=[...capped.data.hits]
    let total=capped.tokens,next=capped.data.nextOffset
    while(next!==undefined){
      assert.equal(next,recovered.length)
      const more=await ask({view:'skills',budgetTokens:100,offset:next})
      assert.ok(more.data.hits.length)
      recovered.push(...more.data.hits)
      total+=more.tokens
      next=more.data.nextOffset
    }
    assert.deepEqual(recovered,all.data.hits)
    emit({all:all.tokens,firstPage:capped.tokens,returned:capped.data.hits.length,matched:all.data.matched,total})
    const names=['rtkx-blender','rtkx-bench']
    for(const [i,query] of ['Blender scene','token audits'].entries()){
      const found=await ask({view:'skills',query,limit:1})
      const file=found.data.hits[0]?.file
      assert.equal(file,'skills/'+names[i]+'/SKILL.md')
      const costs=[]
      for(const name of names){
        const file='skills/'+name+'/SKILL.md'
        const lines=fs.readFileSync(path.join(root,file),'utf8').trimEnd().split(/\r?\n/).length
        const result=await ask({file,view:'ranges',query:'1:'+lines})
        assert.equal(result.data.ranges[0][1],lines)
        costs.push(result.tokens)
      }
      emit({query,readBoth:costs[0]+costs[1],knownPath:costs[i],discovery:found.tokens,discoverAndRead:found.tokens+costs[i]})
    }
    if(structured)console.log(JSON.stringify({encoding:'o200k_base',scope:'Named MCP requests and text responses; excludes schema, transport and model output.',rows},null,2))
  }finally{await client.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
