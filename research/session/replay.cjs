'use strict'
// The same list of calls against two or more versions of RTKX, with the real server and the real Claude Code reminder (hook).
// It counts what each version puts in the conversation. No model answers here: it does not show what a model would decide next.
// node research/session/replay.cjs [--case FILE.json] RTKX_FOLDER...   no account, no cost.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const repo=path.join(__dirname,'../..'),count=require('../../token-counter.cjs').tokenCount
const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
// What Claude Code 2.1.358 does with a larger reply: it keeps a file, shows the start, and the model reads the file with row numbers.
const LIMIT=50000,numbered=s=>s.split('\n').map((r,i)=>(i+1)+'\t'+r).join('\n')
async function run(folder,job){
  const {launcher}=require('../../scripts/fake-studio.cjs'),base=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-replay-'))),home=path.join(base,'home');fs.mkdirSync(home)
  const {answer}=require(path.join(path.resolve(folder),'hook.cjs')),client=new Client({name:'replay',version:'1'})
  await client.connect(new StdioClientTransport({command:process.execPath,args:[path.join(path.resolve(folder),'rtkx.cjs'),'mcp','--tools','compact','--studio',launcher(base,{scripts:job.scripts})],env:{...process.env,HOME:home,USERPROFILE:home,RTKX_NO_UPDATE_CHECK:'1'},stderr:'ignore'}))
  const out=[],ids={};let session='s'
  const rtkx=async input=>{const r=await client.callTool({name:'rtkx',arguments:input});return r.content.map(c=>c.text??'').join('\n')}
  try{
    for(const [n,s] of job.steps.entries()){
      let text='',calls=1,asked=JSON.stringify(s.input??{})
      if(s.kind==='summary'){text=(await answer({hook_event_name:'SessionStart',source:'compact',session_id:session,transcript_path:job.transcript},{home}))?.additionalContext??'';asked='';calls=0}
      else if(s.kind==='studio'){
        const r=await answer({session_id:session,hook_event_name:'PostToolUse',tool_name:'mcp__Roblox_Studio__'+s.name,tool_input:s.input??{},tool_response:[{type:'text',text:s.text}]},{home})
        text=r?.updatedToolOutput?.[0].text??s.text
        ids[n]=/RTKX (?:fold|short) (F[0-9a-f]{6})/.exec(text)?.[1]
      }else if(s.kind==='open'){
        // Bodies opened after a short view. A version that sent the text whole has nothing to open.
        if(!ids[s.of]){out.push({n,label:s.label,tokens:0,calls:0});continue}
        const input={op:'recall',id:ids[s.of],query:s.query};asked=JSON.stringify(input);text=await rtkx(input)
      }else{
        text=await rtkx(s.input)
        for(let next;(next=/NEXT, in another call: (\S+)/.exec(text.slice(-1)===''?'':text.split('\n')[calls===1?0:text.split('\n').findLastIndex(r=>r.includes('NEXT, in another call'))]??''))&&calls<4;){calls++;const more=await rtkx({op:'studio',query:next[1]});text=text.replace('NEXT, in another call','then')+'\n'+more}
      }
      let tokens=count(text)+(asked?count(asked):0)
      if(calls===1&&text.length>LIMIT){tokens=count(text.slice(0,2000))+count(numbered(text))+count(asked);calls=2}
      out.push({n,label:s.label??s.name??s.input?.query??s.kind,tokens,calls,chars:text.length})
    }
  }finally{await client.close();fs.rmSync(base,{recursive:true,force:true,maxRetries:5,retryDelay:100})}
  return {version:require(path.join(path.resolve(folder),'package.json')).version,tokens:out.reduce((n,x)=>n+x.tokens,0),calls:out.reduce((n,x)=>n+x.calls,0),steps:out}
}
async function main(args){
  const at=args.indexOf('--case'),file=at>=0?args.splice(at,2)[1]:null,job=file?JSON.parse(fs.readFileSync(file,'utf8')):require('./neutral-place.cjs').job()
  const all=[];for(const f of args.length?args:[repo])all.push(await run(f,job))
  return all
}
if(require.main===module)main(process.argv.slice(2)).then(all=>{
  for(const [i,s] of all[0].steps.entries())console.log(String(s.label).slice(0,46).padEnd(48)+all.map(a=>String(a.steps[i].tokens).padStart(8)+(a.steps[i].calls>1?'*':' ')).join(''))
  console.log('total'.padEnd(48)+all.map(a=>String(a.tokens).padStart(8)+' ').join('')+'\ncalls'.padEnd(49)+all.map(a=>String(a.calls).padStart(8)+' ').join('')+'\n'+all.map(a=>a.version).join('  ')+'   * more than one call')
}).catch(e=>{console.error(e);process.exitCode=1})
module.exports={run,main}
