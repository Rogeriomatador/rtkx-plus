'use strict'
// What reaches the model when it reads whole Studio scripts, with the real Claude Code and a local stand-in for the API.
// node research/session/fold-wire.cjs [RTKX_FOLDER]...   needs the claude program; no account, no model, no cost.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process')
const {start,claude}=require('./api.cjs'),count=require('../../token-counter.cjs').tokenCount,{scripts}=require('./studio-stand-in.cjs')
const read=n=>({name:'mcp__Roblox_Studio__script_read',input:{target_file:n}}),all={name:'mcp__Roblox_Studio__execute_luau',input:{code:'return every source'}}
const texts=body=>(body.messages??[]).flatMap(m=>Array.isArray(m.content)?m.content:[]).filter(b=>b.type==='tool_result').map(b=>typeof b.content==='string'?b.content:b.content.map(c=>c.text??'').join(''))
async function one(repo){
  const base=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-fold-wire-'))),home=path.join(base,'home'),cwd=path.join(base,'project')
  fs.mkdirSync(path.join(home,'.claude'),{recursive:true});fs.mkdirSync(cwd)
  const api=await start({cache_creation_input_tokens:120000}),clean={...process.env}
  for(const k of Object.keys(clean))if(/^(?:ANTHROPIC|CLAUDE)/.test(k)&&k!=='CLAUDE_BIN')delete clean[k]
  const env={...clean,HOME:home,USERPROFILE:home,ANTHROPIC_API_KEY:'local-stand-in',ANTHROPIC_BASE_URL:api.url,ENABLE_TOOL_SEARCH:'false',CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1',DISABLE_AUTOUPDATER:'1',RTKX_NO_UPDATE_CHECK:'1',IS_SANDBOX:'1'}
  try{
    const set=spawnSync(process.execPath,[path.join(repo,'rtkx.cjs'),'install','claude','--root','auto','--memory','wire','--meter','o200k_base'],{env,cwd,encoding:'utf8'})
    if(set.status)throw Error(set.stdout+set.stderr)
    const file=path.join(home,'.claude.json'),config=JSON.parse(fs.readFileSync(file,'utf8'))
    config.mcpServers.Roblox_Studio={type:'stdio',command:process.execPath,args:[path.join(__dirname,'studio-stand-in.cjs')]}
    fs.writeFileSync(file,JSON.stringify(config))
    const run=async(replies,extra=[],prompt='veja os scripts')=>{
      api.play(replies)
      const from=api.seen.length,r=await claude({cwd,env,prompt,timeout:60000,args:['--model','claude-opus-5','--output-format','stream-json','--verbose','--permission-mode','bypassPermissions',...extra]})
      return {id:/"session_id":"([^"]+)"/.exec(r.out)?.[1],out:r.out,seen:api.seen.slice(from),last:api.seen.slice(from).at(-1)}
    }
    const a=await run([[read('Door'),read('Lift')],all]),got=texts(a.last)
    const id=/RTKX fold (F[0-9a-f]{6})/.exec(got[0])?.[1],rows=scripts.Door.split('\n'),at=rows.findIndex(r=>r.startsWith('function Door.stage3')),want=rows.slice(at,rows.indexOf('end',at)+1).join('\n')
    const b=id?texts((await run([{name:'mcp__rtkx__rtkx',input:{op:'recall',id,query:'stage3'}},read('Door')],['--resume',a.id])).last):[]
    const place=await run([{name:'mcp__Roblox_Studio__search_game_tree',input:{}}]),list=texts(place.last).at(-1)
    await run([{text:'<summary>resumo</summary>'}],['--resume',a.id],'/compact')
    const after=JSON.stringify((await run([],['--resume',a.id],'continue')).last.messages),HEAVY=/abriu com 120 mil tokens/
    return {version:require(path.join(repo,'package.json')).version,tokens:{'two script_read':count(got[0])+count(got[1]),'two scripts in one execute_luau':count(got[2]),'200 objects':count(list)},'after a summary the model is told which scripts it had read':/scripts read whole before this summary: Door, Lift/.test(after),
      'heavy opening':{'the person sees it':HEAVY.test(a.out),'the model receives it':HEAVY.test(JSON.stringify(a.seen))},
      ...(id?{'open one function':count(b.at(-2)),'opened text is exact':b.at(-2).includes(want),'same read again is whole':b.at(-1).replace(/^ *\d+→/gm,'')===scripts.Door}:{})}
  }finally{api.close();fs.rmSync(base,{recursive:true,force:true})}
}
async function main(repos){
  const client=spawnSync(process.env.CLAUDE_BIN||'claude',['--version'],{encoding:'utf8'}).stdout?.trim(),out=[]
  for(const r of repos)out.push(await one(path.resolve(r)))
  return {client,note:'Local stand-in for the API: no model answered.',results:out}
}
if(require.main===module)main(process.argv.length>2?process.argv.slice(2):[path.join(__dirname,'../..')]).then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e.message);process.exitCode=1})
module.exports={one}
