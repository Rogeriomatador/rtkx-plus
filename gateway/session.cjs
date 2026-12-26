'use strict'
// Optional operator-reviewed gateway. No MCP client can edit policy or grant approvals.
const path=require('node:path')
const {randomBytes,createHash}=require('node:crypto')
const {isDeepStrictEqual}=require('node:util')
const {loadRoutes}=require('../mcp-router.cjs')
const {readBounded,callVerified}=require('../mcp-gateway.cjs')
const {withServer,validateLaunch}=require('../mcp-discovery.cjs')
const ID=/^[a-z][a-z0-9_-]{0,31}$/
const LIMIT=32, TTL=5*60*1000, MAX_ARGS=8192, MAX_RESULT=65536
const own=(o,k)=>Object.hasOwn(o,k)
const object=o=>o&&typeof o==='object'&&!Array.isArray(o)
const strict=(o,required,optional=[])=>object(o)&&required.every(k=>own(o,k))&&Object.keys(o).every(k=>required.includes(k)||optional.includes(k))
const string=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n&&!/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(v)
const clone=v=>structuredClone(v)
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
function loadPolicy(file){
  const config=JSON.parse(readBounded(file,65536))
  if(!strict(config,['manifest','options'],['profiles','hybrid'])||!string(config.manifest,512)||!Array.isArray(config.options)||!config.options.length||config.options.length>16)
    throw Error('Expected manifest and 1..16 reviewed options')
  if(own(config,'hybrid')&&(config.hybrid!==true||!own(config,'profiles')))throw Error('Hybrid requires explicit true and local profiles')
  const routes=loadRoutes(path.resolve(path.dirname(file),config.manifest)),options=new Map()
  for(const opt of config.options){
    if(!strict(opt,['id','title','description','actions'])||typeof opt.id!=='string'||!ID.test(opt.id)||options.has(opt.id)||!string(opt.title,80)||!string(opt.description,300)||!Array.isArray(opt.actions)||!opt.actions.length||opt.actions.length>8)
      throw Error('Invalid or duplicate option')
    const actions=new Map()
    for(const a of opt.actions){
      if(!strict(a,['id','server','tool','description','mode'],['fixedArguments'])||typeof a.id!=='string'||!ID.test(a.id)||actions.has(a.id)||!string(a.description,300)||!['ask','auto-read',...(config.hybrid?['plan']:[])].includes(a.mode))throw Error('Invalid action')
      const route=routes.get(a.server),expected=route?.parsed.byName.get(a.tool)
      if(!expected||route.parsed.sourceHasNext)throw Error('Action needs a complete reviewed catalog and exact tool')
      // A hint is not a security boundary. Only the local operator can classify a
      // trusted implementation as auto-read; arguments must be fixed, not model input.
      if(a.mode==='auto-read'&&(!own(a,'fixedArguments')||expected.annotations?.readOnlyHint!==true))throw Error('Auto-read requires fixed arguments and reviewed readOnlyHint')
      if(own(a,'fixedArguments'))checkArgs(a.fixedArguments)
      // Validate executable once before serving; recheck resolved path before every launch.
      const launch=validateLaunch(route.launch)
      actions.set(a.id,{...a,expected,launch:['--',launch.command,...launch.args]})
    }
    options.set(opt.id,{id:opt.id,title:opt.title,description:opt.description,actions})
  }
  // Profiles are an opt-in restriction, never an authority to grant new actions.
  if(own(config,'profiles')){
    if(!Array.isArray(config.profiles)||!config.profiles.length||config.profiles.length>12)throw Error('Expected 1..12 profiles')
    const profiles=new Map()
    for(const p of config.profiles){
      if(!strict(p,['id','title','description','options'])||typeof p.id!=='string'||!ID.test(p.id)||profiles.has(p.id)||!string(p.title,80)||!string(p.description,300)||!Array.isArray(p.options)||!p.options.length||p.options.length>16||new Set(p.options).size!==p.options.length||p.options.some(id=>!options.has(id)))throw Error('Invalid profile or option reference')
      profiles.set(p.id,clone(p))
    }
    Object.defineProperty(options,'profiles',{value:profiles})
  }
  if(config.hybrid)Object.defineProperty(options,'hybrid',{value:true})
  return options
}
function checkArgs(args){
  if(!object(args)||Buffer.byteLength(JSON.stringify(args))>MAX_ARGS)throw Error('Expected JSON object arguments up to 8192 bytes')
}
function createSession(options,{open=withServer,now=Date.now,journal,taskId,recoveryOption}={}){
  if(journal){journal.assertTask(taskId);if(!options.hybrid)throw Error('Task journal requires hybrid policy')}
  if(recoveryOption&&(!journal||!options.has(recoveryOption)))throw Error('Recovery sharing requires journal and reviewed option')
  const pending=new Map()
  let active=0
  const profiles=options.profiles,hybrid=options.hybrid===true
  if(hybrid&&!profiles)throw Error('Hybrid requires local profiles')
  let revision=0,selected=new Set(),profile=null
  // A separate local operator selects scope. The model cannot grant itself access.
  const allowed=id=>!profiles||selected.has(id)
  const checkScope=id=>{if(!allowed(id))throw Error('Option outside selected local scope')}
  function scope(){
    if(!profiles)return null
    return {revision,profile,selected:[...selected],profiles:[...profiles.values()].map(clone),options:[...options.values()].map(({id,title,description})=>({id,title,description}))}
  }
  function setScope(expected,ids,profileId=null){
    if(!profiles||expected!==revision||active)throw Error('Scope unavailable, changed, or execution in progress')
    if(profileId!==null){const p=profiles.get(profileId);if(!p||ids!==undefined)throw Error('Unknown profile or conflicting selection');ids=p.options}
    if(!Array.isArray(ids)||ids.length>16||new Set(ids).size!==ids.length||ids.some(id=>!options.has(id)))throw Error('Invalid scope')
    // Even if an option remains selected, approvals belong to the old revision.
    // Retain terminal records, especially unknown outcomes; do not allow replay.
    for(const p of pending.values())if(['pending','ready'].includes(p.state))p.state='revoked'
    selected=new Set(ids);profile=profileId;revision++
    return scope()
  }
  const find=(option,action)=>{
    checkScope(option)
    const a=options.get(option)?.actions.get(action)
    if(!a)throw Error('Unknown option or action')
    return a
  }
  const sweep=()=>{for(const [id,p] of pending)if(p.expires<=now()&&p.state!=='running')pending.delete(id)}
  const summary=p=>p.steps?{id:p.id,state:p.state,kind:'plan',expires:p.expires,steps:p.steps.map((s,i)=>({index:i+1,option:s.option,action:s.action,state:s.state}))}:{id:p.id,state:p.state,option:p.option,action:p.action,expires:p.expires}
  const get=id=>{sweep();const p=pending.get(id);if(!p)throw Error('Unknown or expired request; prepare again only if outcome is known');return p}
  function menu(){return {options:[...options.values()].filter(o=>!profiles||!selected.size||allowed(o.id)).map(o=>{
    const actions=[...o.actions.values()],auto=actions.filter(a=>a.mode==='auto-read').length
    // A single preauthorized fixed read needs no extra discovery/schema calls.
    return {id:o.id,title:o.title,description:o.description,actions:actions.length,approval:auto===actions.length?'preauthorized-read':auto?'mixed':'local',
      ...(actions.length===1&&auto===1&&allowed(o.id)?{fixedRead:actions[0].id}:{})}
  }),...(hybrid?{hybrid:true}:{}),...(profiles?{scope:{revision,profile,selected:[...selected],...(selected.size?{}:{profiles:[...profiles.values()].map(clone)})}}:{}),note:profiles&&!selected.size?'Show options and profiles. Ask user to select scope on the local operator page before inspecting or preparing. Nothing executed.':'Show options to user; inspect chosen option unless fixedRead is present. Nothing executed.'}}
  function inspect(option,action){
    checkScope(option)
    if(action===undefined){const o=options.get(option);if(!o)throw Error('Unknown option');return {option,actions:[...o.actions.values()].map(a=>({id:a.id,description:a.description,mode:a.mode}))}}
    const a=find(option,action)
    return {option,action,description:a.description,mode:a.mode,...(own(a,'fixedArguments')?{fixedArguments:clone(a.fixedArguments)}:{inputSchema:clone(a.expected.inputSchema)})}
  }
  function bind(option,action,args){
    const a=find(option,action)
    if(own(a,'fixedArguments')){
      if(args!==undefined&&!isDeepStrictEqual(args,a.fixedArguments))throw Error('Arguments are fixed by operator')
      args=a.fixedArguments
    }
    checkArgs(args)
    const p={option,action,args:clone(args)}
    p.digest=hash({option,action,args:p.args,tool:a.expected,launch:a.launch,mode:a.mode})
    return p
  }
  function reserve(){sweep();if(pending.size>=LIMIT)throw Error('Request limit reached; wait for expiry')}
  function prepare(option,action,args){
    reserve()
    const p={...bind(option,action,args),id:randomBytes(16).toString('hex'),state:find(option,action).mode==='auto-read'?'ready':'pending',expires:now()+TTL}
    pending.set(p.id,p)
    return {...summary(p),note:p.state==='pending'?'Local operator must approve the exact arguments. Do not retry or claim approval.':'Fixed read preauthorized by local operator.'}
  }
  function preparePlan(steps){
    if(!hybrid)throw Error('Hybrid disabled')
    reserve()
    if(!Array.isArray(steps)||steps.length<2||steps.length>8)throw Error('Plan requires 2..8 exact steps')
    // Only locally classified plan-safe actions and fixed reads. No interpolation,
    // conditional execution, dynamic output references or sensitive ask actions.
    const bound=steps.map(s=>{
      if(!strict(s,['option','action'],['arguments'])||typeof s.option!=='string'||typeof s.action!=='string')throw Error('Invalid exact plan step')
      if(find(s.option,s.action).mode==='ask')throw Error('Sensitive action requires individual approval')
      return {...bind(s.option,s.action,s.arguments),state:'not-started'}
    })
    if(Buffer.byteLength(JSON.stringify(bound))>32768)throw Error('Plan exceeds 32 KiB')
    if(bound.some((s,i)=>bound.slice(0,i).some(a=>a.option===s.option&&a.action===s.action&&isDeepStrictEqual(a.args,s.args))))throw Error('Duplicate exact steps; review individually')
    const p={id:randomBytes(16).toString('hex'),steps:bound,state:'pending',expires:now()+TTL,revision}
    p.digest=hash({revision,steps:bound.map(s=>s.digest)})
    pending.set(p.id,p)
    return {...summary(p),note:'Local operator must approve all exact steps in order. Stops on first failure; no automatic retries or rollback.'}
  }
  // This method is only reachable from the local operator UI, never exported as MCP.
  function decide(id,digest,allow){
    const p=get(id)
    if(p.state!=='pending'||p.digest!==digest||typeof allow!=='boolean')throw Error('Request is not awaiting this exact approval')
    p.state=allow?'ready':'denied';return summary(p)
  }
  function details(p){
    const a=find(p.option,p.action)
    return {option:p.option,action:p.action,server:a.server,tool:a.tool,description:a.description,arguments:clone(p.args),launch:clone(a.launch)}
  }
  function review(){sweep();return [...pending.values()].filter(p=>p.state==='pending').map(p=>({
    ...summary(p),digest:p.digest,...(p.steps?{steps:p.steps.map(details)}:details(p))
  }))}
  // Operator may request a stop at the next step boundary. This cannot
  // interrupt a tool already running or undo its effects.
  function runningPlans(){return [...pending.values()].filter(p=>p.steps&&p.state==='running').map(p=>({...summary(p),digest:p.digest,stopRequested:!!p.stopRequested}))}
  function stopPlan(id,digest){
    const p=get(id)
    if(!p.steps||p.state!=='running'||p.digest!==digest)throw Error('No matching running plan')
    p.stopRequested=true
    return summary(p)
  }
  async function execute(p,parent,step,total){
    p.state='running'
    let effect,blocked
    const checkDeadline=()=>{
      const state=parent.stopRequested?'operator-stopped':now()>=parent.expires?'expired-before-dispatch':null
      if(state){blocked=Object.assign(Error('Authorization ended before tool dispatch'),{state});throw blocked}
    }
    try{
      checkDeadline()
      const a=find(p.option,p.action),launch=validateLaunch(a.launch)
      if(launch.command!==a.launch[1]||p.digest!==hash({option:p.option,action:p.action,args:p.args,tool:a.expected,launch:a.launch,mode:a.mode}))throw Error('Reviewed request changed')
      if(journal&&a.mode!=='auto-read'){
        try{effect=journal.before(taskId,{request:parent.id,step,total,option:p.option,action:p.action,digest:p.digest})}
        catch{p.state='journal-blocked';return {note:'Journal refused operation before launch. Inspect locally; no tool sent.'}}
      }
      checkDeadline()
      const result=await open(a.launch,(client,list,signal)=>{
        checkDeadline()
        return callVerified(client,list,a.expected,a.tool,clone(p.args),signal,checkDeadline)
      })
      if(!object(result)||!Array.isArray(result.content))throw Error('Invalid tool result')
      if(Buffer.byteLength(JSON.stringify(result))>MAX_RESULT){if(effect)journal.finish(effect,'uncertain');p.state='result-too-large';return {note:'Action returned an oversized result; not truncated. Do not repeat automatically.'}}
      if(effect)journal.finish(effect,result.isError?'uncertain':'done')
      p.state=result.isError?'tool-error':'done'
      return {result}
    }catch(e){
      if(effect){try{journal.finish(effect,'uncertain')}catch{/* A durable started row is still unresolved. */}}
      if(blocked&&e===blocked){
        p.state=blocked.state
        return {note:'Authorization ended before tool dispatch; no tool request sent for this step. Server startup may have effects. Inspect locally; never retry automatically.'+(effect?' Journal reservation remains unresolved until local reconciliation.':'')}
      }
      p.state='outcome-unknown';return {note:'Execution failed or could not be verified. Inspect locally; never retry automatically.'}
    }
  }
  async function run(id){
    const p=get(id)
    if(p.state!=='ready')return summary(p)
    if(active>=1)return {...summary(p),note:'Another request is running. Nothing was sent for this request.'}
    active++;p.state='running'
    try{
      if(!p.steps){const output=await execute(p,p,1,1);return {...summary(p),...output}}
      const outputs=[]
      let resultBytes=0
      // Hold the same execution lock throughout the plan. Consume each step
      // before the await; never retry it, even when the upstream result is lost.
      if(p.revision!==revision||p.digest!==hash({revision,steps:p.steps.map(s=>s.digest)})){p.state='revoked';return summary(p)}
      for(const [i,s] of p.steps.entries()){
        if(p.stopRequested){p.state='operator-stopped';break}
        if(now()>=p.expires){p.state='expired-partial';break}
        const out=await execute(s,p,i+1,p.steps.length),record={index:i+1,...out}
        resultBytes+=Buffer.byteLength(JSON.stringify(record))
        if(resultBytes>MAX_RESULT-4096){p.state='result-budget-stopped';p.omittedOutput=i+1;break}
        outputs.push(record)
        if(s.state!=='done'){p.state=s.state==='expired-before-dispatch'?'expired-partial':s.state==='operator-stopped'?'operator-stopped':'stopped';break}
      }
      if(p.state==='running')p.state='done'
      return {...summary(p),outputs,...(p.omittedOutput?{omittedOutput:p.omittedOutput}:{}),...(p.state==='done'?{}:{note:'Plan stopped. Completed effects may persist; inspect locally before preparing new work. No rollback or retry.'})}
    }finally{active--}
  }
  // Sharing the selected task is a separate, explicit operator choice. No task
  // enumeration or write/reconciliation operation is available to the agent.
  function recoverTask(offset=0){checkScope(recoveryOption);return journal.recovery(taskId,offset)}
  return {menu,inspect,prepare,run,review,decide,scope,setScope,...(recoveryOption?{recoverTask}:{}),...(hybrid?{preparePlan,runningPlans,stopPlan}:{})}

}
module.exports={loadPolicy,createSession}
