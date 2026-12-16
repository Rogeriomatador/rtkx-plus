'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const {tokenCount}=require('../token-counter.cjs')
const root=path.resolve(__dirname,'..')
async function main(){
  const client=new Client({name:'skills-check',version:'1'})
  try{
    await client.connect(new StdioClientTransport({command:process.execPath,args:[require.resolve('../rtkx.cjs'),'mcp','--tools','compact','--root',root]}))
    async function ask(args){
      const req={name:'rtkx',arguments:{op:'capture',...args}}
      const res=await client.callTool(req),text=res.content[0].text
      assert.ok(!res.isError,text)
      return {data:JSON.parse(text),tokens:tokenCount(JSON.stringify(req))+tokenCount(text)}
    }
    const names=['rtkx','rtkx-bench']
    for(const [i,query] of ['Blender','token audits'].entries()){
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
      console.log({query,readBoth:costs[0]+costs[1],knownPath:costs[i],discovery:found.tokens,discoverAndRead:found.tokens+costs[i]})
    }
  }finally{await client.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
