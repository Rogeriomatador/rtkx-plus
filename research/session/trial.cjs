'use strict'
// Does a real Claude keep using RTKX in the message after “Conecte ao RTKX Plus”?
// node research/session/trial.cjs --yes [--runs 2] [--task values|bug|log] [--model NAME] [--rtkx FOLDER]... [--out FILE]
// Uses the signed-in claude program, so it SPENDS tokens of that account. Each --rtkx folder is one version under test.
// The second message never mentions RTKX. User settings, hooks and skills stay out; each version brings its own reminder.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {claude}=require('./api.cjs'),fixture=require('../task-trial/fixture.cjs'),{tokenCount}=require('../../token-counter.cjs')
const TOOL='mcp__rtkx__rtkx'
function options(argv){
  const o={runs:2,task:'values',rtkx:[]}
  for(let i=0;i<argv.length;i++){
    const k=argv[i].slice(2)
    if(argv[i]==='--yes')o.yes=true
    else if(['runs','task','model','out'].includes(k)&&argv[i+1])o[k]=argv[++i]
    else if(k==='rtkx'&&argv[i+1])o.rtkx.push(path.resolve(argv[++i]))
    else throw Error('Unknown option '+argv[i])
  }
  o.runs=Number(o.runs)
  if(!Number.isInteger(o.runs)||o.runs<1||o.runs>10||!Object.hasOwn(fixture.tasks,o.task))throw Error('--runs 1..10, --task '+Object.keys(fixture.tasks).join('|'))
  if(!o.rtkx.length)o.rtkx.push(path.resolve(__dirname,'../..'))
  return o
}
// Tool calls and what each reply put in the context, from the stream-json of one turn.
function measure(text){
  const calls=new Map(),r={rtkx:{calls:0,tokens:0},native:{calls:0,tokens:0},search:0,errors:0,usage:null,cost:null,answer:'',done:false}
  for(const line of text.split('\n')){
    let e
    try{e=JSON.parse(line)}catch{continue}
    for(const c of [].concat(e.message?.content??[])){
      if(c?.type==='tool_use')calls.set(c.id,c.name)
      if(c?.type!=='tool_result')continue
      const name=calls.get(c.tool_use_id),body=typeof c.content==='string'?c.content:[].concat(c.content??[]).map(x=>x.text??'').join('')
      if(c.is_error)r.errors++
      if(name==='ToolSearch')r.search++
      else if(name){const side=name===TOOL?r.rtkx:r.native;side.calls++;side.tokens+=tokenCount(body)}
    }
    if(e.type==='result'){r.done=!e.is_error;r.answer=e.result??'';r.usage=e.usage;r.cost=e.total_cost_usd;r.session=e.session_id}
  }
  return r
}
async function one(repo,o){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-trial-'))
  try{
    const prompt=fixture.build(dir,o.task),{version}=require(path.join(repo,'package.json')),hook=path.join(repo,'hook.cjs')
    const mcp={mcpServers:{rtkx:{type:'stdio',command:process.execPath,args:[path.join(repo,'rtkx.cjs'),'mcp','--root','auto','--tools','compact']}}}
    const settings=fs.existsSync(hook)?{hooks:{PostToolUse:[{matcher:'Read|Bash|PowerShell',hooks:[{type:'command',command:process.execPath,args:[hook,'compact','rtkx-aviso'],timeout:5}]}]}}:{}
    const file=(name,x)=>{const f=path.join(dir,name);fs.writeFileSync(f,JSON.stringify(x));return f}
    const args=['--output-format','stream-json','--verbose','--strict-mcp-config','--mcp-config',file('.mcp-trial.json',mcp),'--setting-sources','project','--settings',file('.settings-trial.json',settings),
      '--permission-mode','acceptEdits','--allowedTools',[TOOL,'Read','Grep','Glob',...['cat','rg','grep','sed -n','head','tail','ls','find','wc'].map(c=>'Bash('+c+' *)')].join(','),...(o.model?['--model',o.model]:[])]
    const env={...process.env,RTKX_NO_UPDATE_CHECK:'1'},turn=async(prompt,extra=[])=>{const r=await claude({cwd:dir,args:[...args,...extra],prompt,env}),m=measure(r.out);if(!m.session)throw Error('claude: '+(r.err||r.out).trim().slice(-400));return m}
    const first=await turn('Conecte ao RTKX Plus'),second=await turn(prompt,['--resume',first.session])
    const keep=({answer,session,...x})=>x
    return {version,task:o.task,connect:keep(first),work:keep(second),correct:second.done&&fixture.grade(dir,o.task,second.answer),usedRtkx:second.rtkx.calls>0}
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
async function main(){
  const o=options(process.argv.slice(2))
  if(!o.yes)throw Error('This spends tokens of the signed-in account: '+o.runs*o.rtkx.length*2+' messages to Claude. Add --yes to run it')
  const rows=[]
  for(let i=0;i<o.runs;i++)for(const repo of o.rtkx){
    const r=await one(repo,o);rows.push(r)
    console.log([r.version,'run '+(i+1),r.usedRtkx?'used RTKX':'did NOT use RTKX','rtkx '+r.work.rtkx.calls+' calls/'+r.work.rtkx.tokens+' tokens','native '+r.work.native.calls+' calls/'+r.work.native.tokens+' tokens',r.correct?'correct':'WRONG'].join(' | '))
  }
  if(o.out)fs.writeFileSync(o.out,JSON.stringify({date:new Date().toISOString().slice(0,10),model:o.model??'default',rows},null,2)+'\n')
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1})
module.exports={measure,options}
