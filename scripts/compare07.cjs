'use strict'
// The same questions to two versions of RTKX, over the same files, counted on this computer. Shows if a new version costs more.
// node scripts/compare07.cjs FOLDER_OF_THE_OLDER_VERSION [FOLDER_TO_READ]   (the older folder needs npm ci --ignore-scripts)
const path=require('node:path'),fs=require('node:fs'),{Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js'),{tokenCount:T}=require('../token-counter.cjs')
// Each step may use the id that the step before gave.
const ASK=[
  ['connect',()=>({op:'connect'})],
  ['a file, by itself',()=>({op:'capture',view:'auto',file:'mcp.cjs'})],
  ['its parts',()=>({op:'capture',view:'outline',file:'mcp.cjs'})],
  ['a function by its name',()=>({op:'capture',view:'auto',file:'context.cjs',query:'capture'})],
  ['a function, file unknown',()=>({op:'capture',view:'auto',query:'fitSearch'})],
  ['a word in the project',()=>({op:'project_find',query:'tokenCount'})],
  ['how many times',()=>({op:'project_find',query:'tokenCount',countOnly:true})],
  ['a large file',()=>({op:'capture',view:'auto',file:'rtkx.cjs'})],
  ['60 lines of it',id=>({op:'recall',id,start:1,end:60})],
  ['a word inside it',id=>({op:'search',id,query:'catch'})],
  ['a long text',()=>({op:'capture',view:'auto',file:'CHANGELOG.md'})]
]
async function ask(home,root){
  const c=new Client({name:'rtkx-compare',version:'1'}),out={};await c.connect(new StdioClientTransport({command:process.execPath,args:[path.join(home,'rtkx.cjs'),'mcp','--tools','compact','--root',root],stderr:'ignore'}))
  try{const tools=(await c.listTools()).tools;out['what every message carries']=T(JSON.stringify(tools))+T(c.getInstructions()??'');
    let id;for(const [name,make] of ASK){const r=await c.callTool({name:'rtkx',arguments:make(id)}),t=(r.content??[]).map(x=>x.text??'').join('');id=/\b(?:id["=: ]+)?([a-f0-9]{8,}|r\d+|c\d+)\b/i.exec(t)?.[1]??id;out[name]=r.isError?'error: '+t.slice(0,80):T(t);if(process.env.SHOW)console.log('---',name,id,t.slice(0,300))}return out}finally{await c.close()}
}
module.exports={ask,ASK}
if(require.main===module)(async()=>{
  const [old,root=old]=process.argv.slice(2).map(f=>path.resolve(f));if(!old||!fs.existsSync(path.join(old,'rtkx.cjs')))throw Error('node scripts/compare07.cjs FOLDER_OF_THE_OLDER_VERSION [FOLDER_TO_READ]')
  const a=await ask(old,root),b=await ask(path.resolve(__dirname,'..'),root);for(const k of Object.keys(a))console.log(k.padEnd(30),String(a[k]).padStart(8),String(b[k]).padStart(8),typeof a[k]==='number'&&typeof b[k]==='number'?((b[k]-a[k]>0?'+':'')+(b[k]-a[k])).padStart(8):'')
})().catch(e=>{console.error(e.message);process.exitCode=1})
