'use strict'
// Compare text visible to the model. The catalog comes from a fresh local RTKX process.
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const {tokenCount}=require('../token-counter.cjs')
const {unpackTools}=require('../tool-catalog.cjs')
async function main(){
  const structured=process.argv.includes('--json'),rows=[]
  const emit=row=>{rows.push(row);if(!structured)console.log(JSON.stringify(row))}
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-budget-'))
  const clients=[]
  async function open(...opts){
    const client=new Client({name:'budget-check',version:'1'})
    clients.push(client)
    await client.connect(new StdioClientTransport({command:process.execPath,args:[require.resolve('../rtkx.cjs'),'mcp','--root',root,...opts]}))
    return client
  }
  try{
    const {tools}=await (await open()).listTools()
    const file='catalog.json'
    fs.writeFileSync(path.join(root,file),JSON.stringify({tools}))
    const client=await open('--tools','compact')
    async function measure(query,mode){
      let tokens=0,calls=0
      async function call(args){
        const req={name:'rtkx',arguments:args}
        const res=await client.callTool(req),text=res.content[0].text
        assert.ok(!res.isError,text)
        if(args.budgetTokens)assert.ok(tokenCount(text)<=args.budgetTokens)
        calls++
        tokens+=tokenCount(JSON.stringify(req))+tokenCount(text)
        return JSON.parse(text)
      }
      const capture={op:'capture',file,view:'tools',query}
      let got=[]
      if(mode==='auto'){
        const budgetTokens=2048
        let page=await call({...capture,budgetTokens})
        for(;;){
          got.push(...unpackTools(page))
          if(page.nextOffset===undefined)break
          assert.equal(page.nextOffset,got.length)
          page=await call({op:'search',id:page.id,view:'tools',query,offset:page.nextOffset,budgetTokens})
        }
      }else if(mode==='schema'){
        got.push((await call({...capture,view:'schema'})).tool)
      }else{
        const page=await call({...capture,limit:20})
        assert.equal(page.nextOffset,undefined)
        for(const [name] of page.hits)
          got.push((await call({op:'search',id:page.id,view:'schema',query:name})).tool)
      }
      assert.ok(got.length)
      for(const item of got)assert.deepEqual(item,tools.find(t=>t.name===item.name))
      return {tokens,calls,names:got.map(t=>t.name)}
    }
    for(const query of ['capture','search','file']){
      const before=await measure(query,query==='file'?'discovery':'schema')
      const after=await measure(query,'auto')
      assert.deepEqual(after.names,before.names)
      emit({query,before,after})
    }
    if(structured)console.log(JSON.stringify({encoding:'o200k_base',scope:'Named MCP requests and text responses; excludes catalog creation, transport and model output.',rows},null,2))
  }finally{
    await Promise.all(clients.map(c=>c.close()))
    fs.rmSync(root,{recursive:true,force:true})
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
