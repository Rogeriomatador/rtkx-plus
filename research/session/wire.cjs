'use strict'
// What reaches the model at each moment of a session, with the real Claude Code and a local stand-in for the API.
// node research/session/wire.cjs [RTKX_FOLDER]   needs the claude program; no account, no model, no cost.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process')
const {start,claude}=require('./api.cjs'),count=require('../../token-counter.cjs').tokenCount
const repo=path.resolve(process.argv[2]??path.join(__dirname,'../..')),TOOL='mcp__rtkx__rtkx'
const RULE=/In every later message too, use rtkx|RTKX stays on for the rest|before Read, grep or cat on code/
const source=n=>Array.from({length:400},(_,i)=>'function '+n+i+'(x){\n  return x+'+i+'\n}\n').join('')
async function main(){
  const base=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-wire-'))),home=path.join(base,'home'),cwd=path.join(base,'project')
  fs.mkdirSync(path.join(home,'.claude'),{recursive:true});fs.mkdirSync(cwd)
  for(const n of 'abcdefgh')fs.writeFileSync(path.join(cwd,n+'.js'),source(n))
  const api=await start(),clean={...process.env}
  for(const k of Object.keys(clean))if(/^(?:ANTHROPIC|CLAUDE)/.test(k)&&k!=='CLAUDE_BIN')delete clean[k]
  const env={...clean,HOME:home,USERPROFILE:home,ANTHROPIC_API_KEY:'local-stand-in',ANTHROPIC_BASE_URL:api.url,ENABLE_TOOL_SEARCH:'true',CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1',DISABLE_AUTOUPDATER:'1',RTKX_NO_UPDATE_CHECK:'1',IS_SANDBOX:'1'}
  try{
    // The registration a person gets, with the reminder when that version has one.
    const set=spawnSync(process.execPath,[path.join(repo,'rtkx.cjs'),'install','claude','--root','auto','--memory','wire','--meter','o200k_base'],{env,cwd,encoding:'utf8'})
    if(set.status)throw Error(set.stdout+set.stderr)
    const run=async(prompt,replies,extra=[])=>{
      api.play(replies)
      const from=api.seen.length,r=await claude({cwd,env,prompt,timeout:60000,args:['--model','claude-opus-5','--output-format','json','--permission-mode','bypassPermissions',...extra]})
      let out
      try{out=JSON.parse(r.out)}catch{throw Error('claude: '+(r.err||r.out).slice(0,400))}
      return {id:out.session_id,requests:api.seen.slice(from)}
    }
    const at=body=>{
      const t=(body.tools??[]).find(t=>t.name===TOOL),talk=JSON.stringify(body.messages)+JSON.stringify(body.system)
      const loaded=t&&!t.defer_loading?'session':talk.includes('"tool_reference"')?'after ToolSearch':'no'
      return {schema:loaded,rule:RULE.test(talk+(loaded==='session'?t.description:''))}
    }
    const connect={name:TOOL,input:{op:'connect',video:true,usage:true}},search={name:'ToolSearch',input:{query:'select:'+TOOL}}
    const first=at((await run('oi',[])).requests[0]),steps=first.schema==='session'?[connect]:[search,connect]
    const a=await run('Conecte ao RTKX Plus',[...steps,{text:'ok'}]),reply=JSON.stringify(a.requests.at(-1).messages).match(/"text":"(\{\\"rtkx\\".*?\})"\}/)?.[1]
    const b=await run('O que a função a77 faz?',[],['--resume',a.id])
    const c=await run('/compact',[{text:'<summary>resumo</summary>'}],['--resume',b.id]),d=await run('E a b78?',[],['--resume',c.id||b.id])
    const e=await run('veja',[{name:'Agent',input:{description:'look',prompt:'read a.js',subagent_type:'Explore'}}])
    const read=n=>({name:'Read',input:{file_path:path.join(cwd,n+'.js')}})
    const f=await run('leia',[...'abcdefgh'].map(read)),said=JSON.stringify(f.requests.at(-1).messages).match(/RTKX Plus: this native read/g)?.length??0
    const ask=async x=>{const r=await run('leia',x);return JSON.stringify(r.requests.at(-1).messages).length}
    const none=await ask([]),native=await ask([read('a')]),named=await ask([...steps.slice(0,-1),{name:TOOL,input:{op:'capture',view:'auto',query:'a77'}}])
    const version=require(path.join(repo,'package.json')).version,client=spawnSync(process.env.CLAUDE_BIN||'claude',['--version'],{env,encoding:'utf8'}).stdout?.trim()
    return {version,client,note:'Local stand-in for the API: no model answered.',
      moments:{'first message':first,'message after connecting':at(b.requests[0]),'after /compact':at(d.requests.at(-1)),subagent:at(e.requests.find(r=>!(r.tools??[]).some(t=>t.name==='Agent')&&(r.tools??[]).length)??{})},
      requestsToConnect:a.requests.length,connectReplyTokens:reply?count(JSON.parse('"'+reply+'"')):null,
      remindersIn8LargeReads:said,contextCharsAdded:{'whole file with Read':native-none,'one function by name':named-none}}
  }finally{api.close();fs.rmSync(base,{recursive:true,force:true})}
}
main().then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e.message);process.exitCode=1})
