'use strict'
// What it takes to know every script of a game: 0.7.0 (the tree, then a script_read of each, which answers with the script
// or its outline) and 0.8 (op studio alone, then view check). Real MCP processes over a stand-in of the official Studio.
// Tokens of requests and replies, o200k_base. No model takes part, so this is not a saving on anyone's bill.
// node research/studio-map/bench.cjs FOLDER_WITH_LUAU OLD_RTKX_FOLDER [MORE_FOLDERS...]
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const root=path.resolve(__dirname,'../..'),{tokenCount}=require(path.join(root,'token-counter.cjs')),{launcher}=require(path.join(root,'scripts/fake-studio.cjs')),{onDisk}=require(path.join(root,'studio-map.cjs'))
async function open(where,exe){const c=new Client({name:'bench',version:'1'});await c.connect(new StdioClientTransport({command:process.execPath,args:[path.join(where,'rtkx.cjs'),'mcp','--tools','compact','--studio',exe],stderr:'ignore'}));let tokens=0,calls=0;return {async call(a){const args={op:'studio',...a},r=await c.callTool({name:'rtkx',arguments:args},undefined,{timeout:120000}),t=r.content.map(x=>x.text??'').join('');if(r.isError)throw Error(t.slice(0,200));tokens+=tokenCount(JSON.stringify(args))+tokenCount(t);calls++;return t},get sum(){return {calls,tokens}},close:()=>c.close()}}
async function one(folder,old){
  const files=onDisk(folder).files,scripts={},classes={};for(const f of files){const p='ReplicatedStorage.'+f.path;scripts[p]=f.text;classes[p]=f.cls}
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-bench-')),exe=launcher(dir,{scripts,classes});try{
    const a=await open(old,exe);await a.call({source:'search_game_tree',params:{instance_type:'LuaSourceContainer',max_depth:12,head_limit:400}});for(const p of Object.keys(scripts))await a.call({source:'script_read',params:{target_file:'game.'+p}});const before=a.sum;await a.close()
    const b=await open(root,exe),text=await b.call({}),mapped=b.sum,said=await b.call({view:'check'}),both=b.sum;await b.close()
    const whole=Object.values(scripts).reduce((s,x)=>s+tokenCount(x),0),functions=new Set(files.flatMap(f=>[...f.text.matchAll(/^(?:local )?function\s+([\w.:]+)/gm)].map(m=>m[1].split(/[.:]/).at(-1))))
    return {name:path.basename(folder)==='package'?path.basename(path.dirname(folder)):path.basename(folder),scripts:files.length,rows:files.reduce((s,f)=>s+f.text.split('\n').length,0),whole,before,map:mapped,mapAndCheck:both,cut:1-mapped.tokens/before.tokens,functionsNamed:[...functions].filter(f=>text.includes(f)).length,functions:functions.size,check:said.split('\n')[0]}
  }finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100})}
}
;(async()=>{const [first,old,...more]=process.argv.slice(2);const out=[];for(const f of [first,...more])out.push(await one(path.resolve(f),path.resolve(old)));console.log(JSON.stringify(out,null,1))})().catch(e=>{console.error(e.message);process.exitCode=1})
