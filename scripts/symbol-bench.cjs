'use strict'
// Find one definition and read it: grep + exact read, outline + recall, and one symbol call.
// Counts requests and replies in o200k_base. No model, no provider tokens, no answer quality.
const path=require('node:path'),fs=require('node:fs')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const {tokenCount:count}=require('../token-counter.cjs')
const root=path.resolve(__dirname,'..')
const cases=[['install.cjs','save'],['install.cjs','setToml'],['install.cjs','stableNode'],['workspace.cjs','resolve'],['vault.cjs','aiSave'],['mcp.cjs','usage'],['outline.cjs','digest'],['godot.cjs','find'],['blender/scene_report.py','scene_report']]
async function main(){
  const client=new Client({name:'symbol-bench',version:'1'})
  await client.connect(new StdioClientTransport({command:process.execPath,args:[path.join(root,'rtkx.cjs'),'mcp','--root',root,'--tools','compact']}))
  const call=async a=>{
    const params={name:'rtkx',arguments:a},r=await client.callTool(params),text=r.content[0].text
    return {text,error:!!r.isError,tokens:count(JSON.stringify(params))+count(text)}
  }
  const rows=[]
  try{
    for(const [file,name] of cases){
      if(!fs.existsSync(path.join(root,file)))continue
      const raw=fs.readFileSync(path.join(root,file),'utf8'),lines=raw.split('\n')
      const one=await call({op:'capture',view:'auto',file,query:name}),span=one.text.match(/ rows (\d+)-(\d+)/)
      if(one.error||!span){rows.push({file,name,error:one.text.slice(0,80)});continue}
      const [start,end]=span.slice(1).map(Number),body=lines.slice(start-1,end).join('\n')
      if(!one.text.replaceAll('\r','').includes(body.replaceAll('\r','').trimEnd()))throw Error('Body mismatch: '+name)
      const map=await call({op:'capture',view:'outline',file}),two=await call({op:'recall',id:map.text.slice(0,16),start,end})
      // The favorable grep case: only this file, then a read of the exact rows without line numbers.
      const grep=JSON.stringify({name:'Grep',arguments:{pattern:name,path:file,output_mode:'content'}}),read=JSON.stringify({name:'Read',arguments:{file_path:file,offset:start,limit:end-start+1}})
      const hits=lines.flatMap((s,i)=>s.includes(name)?[(i+1)+':'+s]:[]).join('\n')
      const project=await call({op:'capture',view:'auto',query:name})
      rows.push({file,name,whole:count(raw),grepRead:count(grep)+count(hits)+count(read)+count(body),outlineRecall:map.tokens+two.tokens,symbol:one.tokens,project:/ rows \d/.test(project.text)?project.tokens:project.tokens+' (candidates only)'})
    }
  }finally{await client.close()}
  const ok=rows.filter(r=>!r.error),sum=k=>ok.reduce((n,r)=>n+r[k],0)
  const total=Object.fromEntries(['whole','grepRead','outlineRecall','symbol'].map(k=>[k,sum(k)]))
  console.log(JSON.stringify({encoding:'o200k_base',scope:'Requests and replies for one definition. Excludes model output, cache and answer quality. Files in this repository.',rows,total},null,2))
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
