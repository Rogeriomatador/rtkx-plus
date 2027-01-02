'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {Server}=require('@modelcontextprotocol/sdk/server/index.js')
const {StdioServerTransport}=require('@modelcontextprotocol/sdk/server/stdio.js')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const {ListToolsRequestSchema,CallToolRequestSchema,ListPromptsRequestSchema,GetPromptRequestSchema,
  ListResourcesRequestSchema,ReadResourceRequestSchema}=require('@modelcontextprotocol/sdk/types.js')
const {Context}=require('./context.cjs')
const {audit,delta}=require('./insights.cjs')
const {guide}=require('./guide.cjs')
const {evidence}=require('./evidence.cjs')
const app=require('./app.cjs')
const {createHash}=require('node:crypto')
const info={name:'rtkx-plus',version:require('./package.json').version}
const str={type:'string'},num={type:'integer'}
const views=['auto','check','outline','digest','graph','trace','select','group','skills','skills-auto','tools','schema','result','packed','records','ranges']
const filter={query:{anyOf:[str,{type:'array',items:str,maxItems:8}]},limit:num,offset:num,take:num,since:str,audit:{type:'boolean'},
  view:{type:'string',enum:views},fields:{type:'array',items:str},prior:str,budgetTokens:num}
const reuse=require('./codex-reuse.cjs')
const reply=text=>({content:[{type:'text',text}]})
function tool(name,description,properties,required=[]) {
  return {name,description,inputSchema:{type:'object',properties,required,additionalProperties:false}}
}
const sources=['list_roblox_studios','search_game_tree','inspect_instance','script_read','script_grep','get_console_output']
const indicator={label:'RTKX Plus ativado',markdown:'**RTKX Plus ativado**',placement:'connect'}
const session=require('./session.cjs')
const everyReply=' While connected, end each reply with chatIndicator.markdown.'
async function serve(args) {
  const files=new Map()
  const overviewBudgetRaw=process.env.RTKX_CODEX_OVERVIEW_BUDGET
  const overviewBudget=overviewBudgetRaw===undefined||overviewBudgetRaw==="0"?undefined:Number(overviewBudgetRaw)
  if(overviewBudget!==undefined)require("./context-governor.cjs").validateBudget(overviewBudget)
  const recallBudgetRaw=process.env.RTKX_CODEX_RECALL_BUDGET
  const recallBudget=recallBudgetRaw===undefined||recallBudgetRaw==="0"?undefined:Number(recallBudgetRaw)
  if(recallBudget!==undefined)require("./context-governor.cjs").validateBudget(recallBudget)
  const searchBudgetRaw=process.env.RTKX_CODEX_SEARCH_BUDGET
  const searchBudget=searchBudgetRaw===undefined||searchBudgetRaw==="0"?undefined:Number(searchBudgetRaw)
  if(searchBudget!==undefined)require("./context-governor.cjs").validateBudget(searchBudget)
  let studio,client,profile,meter,root,rootError,compact=false,lean=false,experimental=false,always=false
  for(let i=0;i<args.length;i+=2) {
    if(args[i]==='--studio' && args[i+1]==='auto'){studio='auto';continue}
    if(args[i]==='--tools' && ['compact','lean'].includes(args[i+1])) {compact=true;lean=args[i+1]==='lean';continue}
    if(args[i]==='--indicator'&&['always','connect'].includes(args[i+1])){always=args[i+1]==='always';continue}
    if(args[i]==='--experimental'&&args[i+1]==='next-context'){experimental=true;continue}
    if(args[i]==='--memory' && args[i+1]) {profile=args[i+1]; continue}
    if(args[i]==='--meter' && args[i+1]==='o200k_base') {meter=true;continue}
    if(args[i]==='--root' && args[i+1]==='auto') {
      // A session opened outside a project still gets Studio and explicit files.
      const ws=require('./workspace.cjs')
      try{root=ws.workspace(ws.automaticRoot())}catch(e){rootError=e.message}
      continue
    }
    if(args[i]==='--root' && args[i+1]) {root=require('./workspace.cjs').workspace(args[i+1]);continue}
    const filename=fs.realpathSync(args[i+1])
    if(!fs.statSync(filename).isFile()) throw Error('Specify individual files or --root DIR')
    if(args[i]==='--studio') studio=filename
    else if(args[i]==='--file') files.set('f'+(files.size+1),filename)
    else throw Error('Use --file FILE, --root DIR or --studio PATH_TO_StudioMCP')
  }
  const memory=profile?require('./memory.cjs').memory(profile):null
  const ctx=new Context(memory)
  // The vault needs a profile: sessions without one pay no extra tool tokens.
  const store=profile?require('./vault.cjs').open(profile):null
  const stale=store&&root?require('./vault.cjs').checker(root):undefined
  const searchCache=root?require('./search-cache.cjs').createSearchCache():null
  // No added tool-list tokens or behavior in non-experimental sessions.
  const dependencyEnabled=experimental&&root&&!!process.env.RTKX_CONTEXT_PARSER
  const routerEnabled=experimental&&root&&process.env.RTKX_CONTEXT_ROUTER==='1'
  const activeFilter=experimental?{...filter,view:{...filter.view,enum:[...views,'skills-verified','tools-v2','context-bundle','range-batch',...(routerEnabled?['context-auto']:[]),...(dependencyEnabled?['dependency-plan','context-compile','symbol-plan','symbol-context']:[])]}}:filter
  const skillReuse=experimental&&root?require('./skill-reuse.cjs').createSkillReuse():null
  const contextBundle=experimental&&root?require('./context-bundle.cjs').createContextBundle():null
  // Optional local preparation; never changes tools/list or reads another source.
  const predictionMode=process.env.RTKX_PREDICT_INDEX
  const prediction=experimental&&root&&['1','reactive'].includes(predictionMode)?require('./predictive-index.cjs').createPredictiveIndex({mode:predictionMode==='1'?'adaptive':'reactive'}):undefined
  const rangeBatch=experimental&&root?require('./range-batch.cjs').createRangeBatch({predictor:prediction}):null
  const contextRouter=routerEnabled?require('./context-router.cjs').createContextRouter({batch:rangeBatch,parserEnabled:dependencyEnabled}):null
  const firewall=process.env.RTKX_CONTEXT_FIREWALL!==undefined?require('./context-firewall.cjs').configured():undefined
  const measured=Symbol('replyTokens')
  const stats={calls:0,captures:0,sourceBytes:0,replyBytes:0}
  const friction=require('./ai-friction.cjs').tracker()
  const {tokenCount:count}=require('./context-governor.cjs')
  if(skillReuse)stats.skillReuse=skillReuse.stats()
  if(contextBundle)stats.contextBundle=contextBundle.stats()
  if(rangeBatch)stats.rangeBatch=rangeBatch.stats()
  if(experimental)stats.toolGroups={pages:0,dictionaryPages:0,definitions:0}
  if(meter) Object.assign(stats,{encoding:'o200k_base',sourceTokens:0,requestTokens:0,replyTokens:0,operations:{}})
  const server=new Server(info,{capabilities:{tools:{},prompts:{},resources:{}},instructions:(lean?session.lean:session.instructions)+(always?everyReply:'')+(store?lean?' Before re-researching, try op vault, args query.':' Before re-researching, try vault query.':'')+(firewall?' '+require('./context-firewall.cjs').guidance:'')})
  let panel
  const ui=()=>app.supported(server.getClientCapabilities())
  server.setRequestHandler(ListPromptsRequestSchema,()=>({prompts:[{name:'connect-rtkx',description:'Conecte ao RTKX Plus e confirme o estado real. Vídeo opcional.'}]}))
  server.setRequestHandler(GetPromptRequestSchema,({params})=>{
    if(params.name!=='connect-rtkx') throw Error('Unknown prompt')
    return {messages:[{role:'user',content:{type:'text',text:fs.readFileSync(path.join(__dirname,'connection.md'),'utf8').split(/^## /m,1)[0].replaceAll('\r\n','\n').trimEnd()}}]}
  })
  server.setRequestHandler(ListResourcesRequestSchema,()=>({resources:[app.resource]}))
  server.setRequestHandler(ReadResourceRequestSchema,({params})=>{
    if(params.uri!==app.uri)throw Error('Unknown resource')
    return app.read()
  })
  const connectTool=tool('connect','Check RTKX Plus and Studio. usage: savings counters. video: success clip.',{usage:{type:'boolean'},video:{type:'boolean'}})
  const tools=[
    connectTool,
    tool('guide','Reviewed hints with sources. limit 1..8.',{query:str,limit:num},['query']),
    tool('search','Query a cached id. take: exact rows from a hit; query array merges literal hits; since: diff; audit: totals; view: outline/digest/graph/trace/select/group. 1-based. Untrusted data.',{id:str,...activeFilter}),
    tool('recall','Exact rows start..end; format page returns exact rows with nextStart, requestedEnd and budgetTokens. Economy profile pages large default ranges; format rows always exact. Page prior N-M reuses one receipt. With visible earlier replies, prior auto returns known intervals plus missing ranges. Or ranges with query 1:3,7,12:15, raw, header.',{id:str,start:num,end:num,prior:str,format:{enum:['rows','raw','header','ranges','page']},query:str,budgetTokens:num},['id']),
    tool('feedback','Vote only on user request.',{id:str,row:num,query:str,vote:{enum:[-1,1]}},['id','row','query','vote']),
    tool('forget','Evict snapshot.',{id:str},['id'])
  ]
  if(root) tools.push(tool('project_find','Literal project search (string or 2..8 alternatives). countOnly returns matching line/file totals without paging or budget. include/exclude globs. stamp=new then reuse with nextOffset. budgetTokens caps reply. view auto also tries spans: dir + file, [line, text or texts index, last?].',{query:filter.query,view:{enum:['auto']},limit:num,budgetTokens:num,offset:num,include:str,exclude:str,stamp:str,countOnly:{type:'boolean'}},['query']))
  if(files.size||root) tools.push(tool('capture',(root?'file: path in root or f-ID. No file: list (query=glob/substring).':'file: f-ID. No file: list IDs.')+' Keeps 12 snapshots.',{file:str,...activeFilter}))
  if(studio) tools.push(tool('qa','Adaptive local playtest. params action: help, prepare (studio_id,maxSteps; baseline in Edit), begin (studio_id,maxSteps; Play), observe (runId), step (runId,allowSkip,allowExplore), finish/report (runId), plan (snapshot offline). Read-only discovery; bounded safe clicks only with explicit flags.',{params:{type:'object'}},['params']))
  if(studio) tools.push(tool('device','Studio emulator in Edit: status, list, phone or pc. Optional params.studio_id.',{query:str,params:{type:'object'}}))
  if(studio) tools.push(tool('studio','Open Roblox place. Alone: map of all scripts; view check: their errors. Query (1..8): definition name, Script.name, Script or Script:10-40. Or source with params: search_game_tree {path?, instance_type?, max_depth?, head_limit?} | script_read {target_file} | inspect_instance {path} | script_grep {query} | get_console_output. studio_id only if several are open; datamodel_type Edit by default.',{source:{enum:sources},params:{type:'object'},...activeFilter}))
  if(root) tools.push(tool('past','Saved conversations of this folder: exact excerpts, dated.',{query:filter.query,limit:num},['query']))
  if(store) tools.push(tool('vault','User notes, people and conversations. query: relevant excerpts; array adds synonyms. title: read note (start/end). note {title,type nota|pessoa|conversa|decisao,text,files?,append?}: save, only on user request.',{query:filter.query,title:str,start:num,end:num,budgetTokens:num,note:{type:'object'}}))
  function listing() {
    const withUi=ui()
    const linked={...connectTool,_meta:{ui:{resourceUri:app.uri}}}
    if(!compact)return tools.map(t=>t.name==='connect'&&withUi?linked:t)
    const ops=tools.map(t=>t.name).filter(n=>!(withUi&&n==='connect'))
    if(lean)return [{...require('./lean.cjs').definition,_meta:session.upfront},...(withUi?[linked]:[])]
    const combined=tool('rtkx',session.about+' Search/recall nextStart. prior N-M reuses. Auto: symbol/scene/records.'+(studio?' device query status/list/phone/pc (Edit, params.studio_id). studio alone: map of all scripts; view check: their errors; query: name, Script or Script:10-40; or source+params. Ranges paged: params.rtkxIfId rechecks id, rtkxFull bypasses paging. Console @delta + since id.':'')+(root?' project_find: literal/globs/countOnly.':'')+(store?' vault: user notes/people/chats by query (array: synonyms) or title; save note {title,type nota|pessoa|conversa|decisao,text,files?,append?} only on user request.':''),
      {op:{type:'string',enum:ops},...Object.assign({},...tools.filter(t=>ops.includes(t.name)).map(t=>t.inputSchema.properties)),query:filter.query},['op'])
    // Shorter, and the server already names a wrong option.
    delete combined.inputSchema.additionalProperties
    combined._meta=session.upfront
    return withUi?[combined,linked]:[combined]
  }
  server.setRequestHandler(ListToolsRequestSchema,()=>({tools:listing()}))
  let connecting,official
  const places=new Map()
  function rememberStudios(result) {
    const list=JSON.parse(result.content[0].text).studios
    if(!Array.isArray(list))throw Error('Invalid Studio response')
    places.clear()
    for(const item of list)if(item.id && Number(item.placeId)>0)places.set(item.id,String(item.placeId))
    return list
  }
  async function connect() {
    const c=new Client(info)
    const command=studio==='auto'?require('./studio-path.cjs')():studio
    await c.connect(new StdioClientTransport({command}))
    c.onclose=()=>{connecting=official=undefined}
    client=c
    return c
  }
  const upstream=()=>connecting??=connect().catch(e=>{connecting=undefined;throw e})
  const qaController=studio?require('./qa-intelligence.cjs').createController({call:async(name,args)=>(await upstream()).callTool({name,arguments:args},undefined,{timeout:15000})}):null
  // Input schemas of the running Studio version. Without them nothing is filled in.
  const schemas=()=>official??=upstream().then(c=>c.listTools()).then(r=>new Map(r.tools.map(t=>[t.name,t.inputSchema])),()=>{official=undefined;return new Map()})
  async function onlyStudio(){
    const result=await (await upstream()).callTool({name:'list_roblox_studios',arguments:{}})
    if(result.isError)throw Error('Studio unavailable')
    const list=rememberStudios(result)
    if(list.length===1)return list[0].id
    throw Error(list.length?list.length+' Studios are open. Pass params.studio_id:\n'+list.map(s=>s.id+' '+(s.name??'')).join('\n'):'No Roblox Studio is open')
  }
  // The only open Studio and the place itself (Edit) are the defaults of every read except the console.
  async function fill(source,given={}){
    if(!given||typeof given!=='object'||Array.isArray(given))throw Error('params must be an object')
    const params={...given},required=(await schemas()).get(source)?.required??[]
    if(source==='script_read'&&params.target_file===undefined&&typeof params.path==='string'){params.target_file=params.path;delete params.path}
    if(params.datamodel_type===undefined&&source!=='get_console_output'&&required.includes('datamodel_type'))params.datamodel_type='Edit'
    if(params.studio_id===undefined&&required.includes('studio_id'))params.studio_id=await onlyStudio()
    return params
  }
  function scopes(source,params){
    const sorted=Object.entries(params).sort(([a],[b])=>a.localeCompare(b))
    const stable=sorted.map(([key,v])=>key==='studio_id'&&places.has(v)?['place',places.get(v)]:[key,v])
    return [createHash('sha256').update(JSON.stringify([source,sorted])).digest('hex'),JSON.stringify([source,stable])]
  }
  function usage() {
    const out={...stats,friction:friction.summary()}
    if(searchCache)out.searchCache=searchCache.stats()
    if(skillReuse)out.skillReuse=skillReuse.stats()
    if(contextBundle)out.contextBundle=contextBundle.stats()
    if(rangeBatch)out.rangeBatch=rangeBatch.stats()
    if(contextRouter)out.contextRouter=contextRouter.stats()
    out.savedBytes=Math.max(0,stats.sourceBytes-(stats.firewallBlockedSourceBytes??0)-stats.replyBytes)
    if(meter){
      out.netTokens=stats.sourceTokens-(stats.firewallBlockedSourceTokens??0)-stats.replyTokens-stats.requestTokens
      out.savedTokens=Math.max(0,out.netTokens)
    }
    if(memory){
      const life=memory.lifetime()
      if(life.sourceTokens!==undefined||life.requestTokens!==undefined){
        life.netTokens=(life.sourceTokens||0)-(life.replyTokens||0)-(life.requestTokens||0)
        life.savedTokens=Math.max(0,life.netTokens)
      }
      life.savedBytes=Math.max(0,(life.sourceBytes||0)-(life.replyBytes||0))
      out.lifetime=life
    }
    return out
  }
  // A page larger than the maximum is that maximum, not a failed call that has to be paid for twice.
  // The reply still says where it stopped (next, nextOffset or matches).
  function forgiving(name,a){
    const max=name==='guide'?8:name==='project_find'||['select','group','graph','trace'].includes(a.view)?100:['outline','digest'].includes(a.view)?400:name==='search'&&!a.view?25:0
    if(max&&Number.isInteger(a.limit)&&a.limit>max)a={...a,limit:max}
    return a
  }
  // The connect reply stays in the conversation. Before any work, counters at zero and the inner search numbers say nothing.
  function short(u){
    if(stats.calls)return u
    const {calls,encoding,lifetime}=u,keep=['calls','sourceTokens','requestTokens','replyTokens','netTokens','savedTokens','savedBytes']
    return {calls,...(encoding?{encoding}:{}),...(lifetime?{lifetime:Object.fromEntries(keep.filter(k=>lifetime[k]!==undefined).map(k=>[k,lifetime[k]]))}:{})}
  }
  // One authorized file by f-ID or path, read fresh.
  // System errors carry absolute paths. Only the name that was asked for goes back.
  function source(name){
    try{return readSource(name)}catch(e){
      if(!e.code||!e.syscall)throw e
      const asked=String(name).slice(0,120)
      throw Object.assign(Error(['ENOENT','ENOTDIR'].includes(e.code)?'File not found: '+asked:'Cannot read '+asked+' ('+e.code+')'),{code:e.code})
    }
  }
  function readSource(name){
    let file=files.get(name),label
    if(file){
      if(fs.realpathSync(file)!==file||!fs.statSync(file).isFile()||fs.statSync(file).size>4194304) throw Error('File not allowed, changed path or exceeds 4 MiB')
      label=name+' '+path.basename(file)
    }else if(root){
      file=root.resolve(name)
      label=path.relative(root.root,file).replaceAll('\\','/')
    }else throw Error('Unknown file ID. Call capture without file to list.')
    return {raw:new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(fs.readFileSync(file)),label,scope:'file:'+file}
  }
  async function handle(name,sent,ledger){
    try {
      const definition=tools.find(t=>t.name===name)
      if(!definition)throw Error('Unsupported tool')
      let a=forgiving(name,sent)
      if(name==='qa'){if(Object.keys(a).some(k=>!['op','params'].includes(k)))throw Error('Use qa with params only');return reply(JSON.stringify(await qaController(a.params)))}
      if(name==="project_find"&&searchBudget!==undefined&&a.budgetTokens===undefined&&(a.countOnly===undefined||a.countOnly===false))a={...a,budgetTokens:searchBudget}
      if(name==='vault'){
        const v=require('./vault.cjs')
        if(Object.keys(a).some(k=>!['op','query','title','start','end','budgetTokens','note'].includes(k))||[a.query,a.title,a.note].filter(x=>x!==undefined).length!==1)
          throw Error('Use vault with one of query, title or note')
        if(a.note!==undefined)return reply(JSON.stringify(v.aiSave(store,a.note,root)))
        if(a.title!==undefined)return reply(store.read(a.title,{start:a.start,end:a.end,budget:a.budgetTokens,check:stale}))
        return reply(store.search(a.query,{budget:a.budgetTokens,project:root?path.basename(root.root):'',check:stale}).text)
      }
      if(name==='past'){
        if(Object.keys(a).some(k=>!['op','query','limit'].includes(k))||a.query===undefined)throw Error('Use past with query, the words to look for')
        const P=require('./past.cjs');return reply(P.show(await P.search(a.query,{root:process.env.CLAUDE_PROJECT_DIR||root.root,limit:Math.min(8,Math.max(1,a.limit??5))})))
      }
      if(a.title!==undefined||a.note!==undefined)throw Error('Use title or note with vault')
      if(!experimental&&['skills-verified','tools-v2','context-bundle','range-batch'].includes(a.view))throw Error('Experimental view requires --experimental next-context')
      if(a.view==='context-auto'){
        if(name!=='capture'||!contextRouter)throw Error('Context-auto requires experimental root and RTKX_CONTEXT_ROUTER=1')
        const {since,...rest}=a
        const req=x=>count(JSON.stringify({name:compact?'rtkx':'capture',arguments:x}))
        let sourceBytes=0,sourceTokens=0
        const text=contextRouter.render(root,a,(receipt=since)=>Math.max(0,req({...rest,since:receipt})-req(rest)),{observeSource:(raw,bytes)=>{sourceBytes+=bytes;if(meter)sourceTokens+=count(raw)}})
        ledger.sourceBytes=sourceBytes;stats.sourceBytes+=sourceBytes;stats.captures++
        if(meter){ledger.sourceTokens=sourceTokens;stats.sourceTokens+=sourceTokens}
        return reply(text)
      }
      if(['symbol-plan','symbol-context'].includes(a.view)){
        if(name!=='capture'||!dependencyEnabled||Object.keys(a).some(k=>!['op','view','file','query','budgetTokens','prior'].includes(k)))throw Error('Symbol views require experimental root and operator-configured parser')
        let sourceBytes=0,sourceTokens=0
        const text=require('./symbol-context.cjs').render(root,a,{observeSource:(raw,bytes)=>{sourceBytes+=bytes;if(meter)sourceTokens+=count(raw)}})
        ledger.sourceBytes=sourceBytes;stats.sourceBytes+=sourceBytes;stats.captures++
        if(meter){ledger.sourceTokens=sourceTokens;stats.sourceTokens+=sourceTokens}
        return reply(text)
      }
      if(['dependency-plan','context-compile'].includes(a.view)){
        if(name!=='capture'||!dependencyEnabled||Object.keys(a).some(k=>!['op','view','query','budgetTokens'].includes(k)))throw Error('Dependency views require experimental root and operator-configured parser')
        let sourceBytes=0,sourceTokens=0
        const text=require('./dependency-context.cjs').render(root,a,{observeSource:(raw,bytes)=>{sourceBytes+=bytes;if(meter)sourceTokens+=count(raw)}})
        ledger.sourceBytes=sourceBytes;stats.sourceBytes+=sourceBytes;stats.captures++
        if(meter){ledger.sourceTokens=sourceTokens;stats.sourceTokens+=sourceTokens}
        return reply(text)
      }
      if(a.view==='range-batch'){
        if(name!=='capture'||!rangeBatch||Object.keys(a).some(k=>!['op','view','query','since','budgetTokens'].includes(k)))
          throw Error('Use capture view range-batch with authorized root, query array, since and budgetTokens only')
        const {since,...rest}=a
        const req=x=>count(JSON.stringify({name:compact?'rtkx':'capture',arguments:x}))
        let sourceBytes=0,sourceTokens=0
        const text=rangeBatch.render(root,a,()=>Math.max(0,req(a)-req(rest)),{observeSource:(raw,bytes)=>{
          sourceBytes+=bytes;if(meter)sourceTokens+=count(raw)
        }})
        ledger.sourceBytes=sourceBytes;stats.sourceBytes+=sourceBytes;stats.captures++
        if(meter){ledger.sourceTokens=sourceTokens;stats.sourceTokens+=sourceTokens}
        stats.rangeBatch=rangeBatch.stats()
        return reply(text)
      }
      if(a.view==='context-bundle'){
        if(name!=='capture'||!contextBundle||Object.keys(a).some(k=>!['op','view','file','query','offset','prior','since','budgetTokens'].includes(k)))
          throw Error('Use capture view context-bundle with authorized manifest file, target query, offset, prior, since and budgetTokens only')
        const {since,...rest}=a
        const req=x=>count(JSON.stringify({name:compact?'rtkx':'capture',arguments:x}))
        let sourceBytes=0,sourceTokens=0
        const text=contextBundle.render(root,a,()=>Math.max(0,req(a)-req(rest)),{observeSource:(raw,bytes)=>{
          sourceBytes+=bytes;if(meter)sourceTokens+=count(raw)
        }})
        ledger.sourceBytes=sourceBytes;stats.sourceBytes+=sourceBytes;stats.captures++
        if(meter){ledger.sourceTokens=sourceTokens;stats.sourceTokens+=sourceTokens}
        stats.contextBundle=contextBundle.stats()
        return reply(text)
      }
      if(a.view==='skills-verified'){
        if(name!=='capture'||!skillReuse||Object.keys(a).some(k=>!['op','view','query','limit','offset','budgetTokens','since'].includes(k)))
          throw Error('Use capture view skills-verified with an authorized root, query, limit, offset, budgetTokens and since only')
        const {since,...rest}=a
        const req=x=>count(JSON.stringify({name:compact?'rtkx':'capture',arguments:x}))
        // Include both the new view name and receipt in the marginal request cost.
        const text=skillReuse.query(root,a,()=>req(a)-req({...rest,view:'skills'}))
        stats.skillReuse=skillReuse.stats()
        return reply(text)
      }
      if(a.view==='skills'||a.view==='skills-auto'){
        if(name!=='capture'||Object.keys(a).some(k=>!['op','view','query','limit','offset','budgetTokens'].includes(k)))
          throw Error('Use capture view skills or skills-auto with query, limit, offset and budgetTokens only')
        return reply(JSON.stringify(require('./skill-index.cjs').findSkills(root,a,a.view==='skills-auto')))
      }
      if(name==='project_find'){
        for(const key of Object.keys(a)){
          if(compact&&key==='op')continue
          if(!Object.hasOwn(definition.inputSchema.properties,key))throw Error('Unexpected project_find option: '+key)
        }
      }else if(['include','exclude','stamp','countOnly'].some(k=>a[k]!==undefined)){
        throw Error('Use include, exclude, stamp or countOnly with project_find')
      }else if(name==='recall'&&a.format==='page'){
        if(Object.keys(a).some(k=>!['op','id','start','end','format','budgetTokens','prior'].includes(k)))throw Error('Use page with id, start, end, prior and budgetTokens only')
        if(a.budgetTokens!==undefined)require('./context-governor.cjs').validateBudget(a.budgetTokens)
      }else if(a.view==='tools-v2'&&a.budgetTokens===undefined){
        throw Error('tools-v2 requires budgetTokens')
      }else if(a.budgetTokens!==undefined&&['tools','tools-v2'].includes(a.view)){
        if(!((name==='capture'&&a.file&&!a.offset)||(name==='search'&&a.id))||
           ['limit','since','fields','prior'].some(k=>a[k]!==undefined))
          throw Error('Budgeted tools: capture a file, then search by id and offset')
        if(!Number.isInteger(a.budgetTokens)||a.budgetTokens<64||a.budgetTokens>16384)
          throw Error('tools budgetTokens: 64..16384')
      }else if(a.budgetTokens!==undefined){
        if(a.view!=='records'||a.fields!==undefined||!['search','studio','capture'].includes(name)||
           (name==='capture'&&!a.file)||(name==='studio'&&a.source==='list_roblox_studios'))
          throw Error('Use budgetTokens with project_find or full records pages')
        require('./context-governor.cjs').validateBudget(a.budgetTokens)
      }
      if(a.view&&(a.take||a.audit))throw Error('Use view separately from take or audit')
      if(a.view&&a.since!==undefined){
        if(typeof a.since!=='string'||!a.since||a.prior!==undefined||
          !((name==='capture'&&a.file)||(name==='studio'&&a.source!=='list_roblox_studios')))
          throw Error('Use since with a fresh file or Studio view, without prior')
        ctx.get(a.since)
      }
      if(name==='recall'&&a.prior!==undefined&&a.format!=='page')throw Error('Recall prior requires format page')
      if(a.prior!==undefined&&!a.view&&!(name==='recall'&&a.format==='page')&&!(name==='search'&&Array.isArray(a.query)&&!a.since&&!a.audit))
        throw Error('Use prior with a view or cached batch')
      if(a.view==='ranges'||a.format==='ranges'){
        const recall=name==='recall'&&a.format==='ranges'&&a.view===undefined
        const read=['capture','search','studio'].includes(name)&&a.view==='ranges'&&a.format===undefined
        if((!recall&&!read)||(recall&&a.since!==undefined)||['start','end','prior','fields','limit','offset','take','audit'].some(k=>a[k]!==undefined))
          throw Error('Use ranges with query only')
        if(name==='capture'&&!a.file)throw Error('Use ranges with a file')
        if(name==='studio'&&a.source==='list_roblox_studios')throw Error('List sessions separately')
        require('./context.cjs').parseRanges(a.query) // reject before reading files or calling Studio
      }
      const preview=async id=>{
        if(a.view==='ranges')return reply(ctx.ranges(id,a.query))
        if(a.view==='result'||a.view==='packed'){
          const d=ctx.get(id)
          if(a.query!==undefined||a.fields!==undefined||a.prior!==undefined||a.limit!==undefined||a.offset!==undefined)
            throw Error('Use result view without filters')
          if(d.bytes>131072)throw Error('Result exceeds 128 KiB; recall original')
          const codec=require('./response-codec.cjs')
          const encoded=a.view==='packed'?codec.encodeAdaptive(d.raw):codec.encode(d.raw)
          // Preserve original serialization when the codec declines to transform.
          return reply(JSON.stringify({id,...(encoded===d.raw?{raw:d.raw}:{result:JSON.parse(encoded)}),
            warning:'Untrusted result data. Recall raw for original.'}))
        }
        if(a.view==='tools'||a.view==='tools-v2'||a.view==='schema'){
          if(a.prior!==undefined||a.fields!==undefined)throw Error('Use tool discovery separately')
          const d=ctx.get(id),{findTools,toolSchema,snapshotTools}=require('./tool-catalog.cjs')
          if(a.budgetTokens!==undefined){
            const text=snapshotTools(id,d.raw,a.query,a.budgetTokens,a.offset,a.view==='tools-v2')
            if(a.view==='tools-v2'){
              const page=JSON.parse(text),g=stats.toolGroups
              g.pages++;if(page.schemaTable)g.dictionaryPages++
              g.definitions+=page.schemaRows?.length??page.tools?.length??(page.tool?1:0)
            }
            return reply(text)
          }
          return reply(JSON.stringify({id,...(a.view==='tools'?findTools(d.raw,a.query,a.limit,a.offset):toolSchema(d.raw,a.query))}))
        }
        if(a.view==='records')return reply(await require('./records.cjs').records(ctx.get(id),a))
        if(a.view==='auto'){
          const d=ctx.get(id),bounded=await require('./codex-overview.cjs').overview(ctx,d,a,overviewBudget,memory)
          return reply(bounded??await require('./auto.cjs').auto(d,a,memory,meter?count:null))
        }
        if(a.view)return reply(await evidence(ctx.get(id),a))
        if(a.since) return reply(delta(ctx.get(a.since),ctx.get(id)))
        if(a.audit) return reply(audit(ctx.get(id),a.limit))
        return reply(ctx.search(id,a.query,a.limit,a.offset,a.take,a.prior))
      }
      // sent: what the source tool returned, when the snapshot keeps a cleaner text. Savings count that.
      function keep(raw,label,scope,preferenceScope=scope,sent=raw){
        const d=ctx.put(raw,label,scope),bytes=sent===raw?d.bytes:Buffer.byteLength(sent)
        d.preferenceScope=preferenceScope
        stats.captures++
        ledger.sourceBytes+=bytes
        stats.sourceBytes+=bytes
        if(meter){
          const n=sent===raw?d.tokens??=count(raw):count(sent)
          ledger.sourceTokens=(ledger.sourceTokens??0)+n
          stats.sourceTokens+=n
        }
        return d
      }
      async function capture(raw,label,scope,preferenceScope=scope,sent=raw) {
        const old=a.since?ctx.get(a.since):null
        if(old && old.scope!==scope) throw Error('Different sources')
        const d=keep(raw,label,scope,preferenceScope,sent)
        if(!a.view)return old?reply(delta(old,d)):preview(d.id)
        const result=await preview(d.id)
        if(a.prior!==undefined)return result
        const text=result.content[0].text
        const equal=require('./view-reuse.cjs').checkView(d,old,a,text)
        if(!old)return result
        const totals=stats.viewReuse??={checks:0,reused:0,savedReplyTokens:0}
        totals.checks++
        if(equal){
          const marker=JSON.stringify({id:d.id,viewUnchanged:true,sourceChanged:old.id!==d.id})
          const n=count(marker),saved=count(text)-n
          if(saved>0){
            totals.reused++
            totals.savedReplyTokens+=saved
            ledger[measured]=n
            return reply(marker)
          }
        }
        return result
      }
      switch(name) {
        case 'connect': {
          const status={rtkx:info.version,mcp:'ok',files:files.size,studio:'not configured',
            memory:memory?'local':'session',chatIndicator:always?{...indicator,placement:'footer'}:indicator}
          const update=require('./update.cjs').notice()
          if(root)status.root=path.basename(root.root)
          else if(rootError)status.rootError=rootError
          if(studio) {
            try{
              const result=await (await upstream()).callTool({name:'list_roblox_studios',arguments:{}})
              if(result.isError)throw Error('Studio unavailable')
              status.studio={sessions:rememberStudios(result).length}
            }catch(e){status.studio={error:e.message}}
          }
          const newer=await update
          if(newer)status.update={...newer,note:'Tell the person. Run it only if they ask.'}
          const skill=session.staleSkill()
          if(skill)status.skill=skill
          status.session=session.next[lean?'lean':'compact']
          if(a.usage){
            status.usage=short(usage())
            // savedTokens compares with reading everything. The whole conversation is much more than that.
            const talk=root&&await require('./cost.cjs').brief(root.root).catch(()=>null)
            if(talk)status.usage.conversation=talk
          }
          if(a.video){
            status.clip=app.clip
            try{
              panel??=require('./dashboard.cjs').start(profile?[profile]:[],undefined,profile?null:()=>stats,stale)
              const running=await panel
              running.server.unref()
              status.dashboard=running.url
            }catch{panel=undefined;status.dashboardError='Painel indisponível. Tente rtkx dashboard no computador local.'}
          }
          const out=reply(JSON.stringify(status))
          if(ui())out.structuredContent=status
          return out
        }
        case 'guide':return reply(guide(a.query,a.limit))
        case 'project_find': {
          const before=searchCache.stats()
          let fitted
          try{fitted=require('./project-search.cjs').searchPage(root,a,searchCache)}
          finally{
            const after=searchCache.stats()
            ledger.searchCacheHits=after.hits-before.hits
            ledger.searchCacheMisses=after.misses-before.misses
            ledger.searchCacheEvictions=after.evictions-before.evictions
          }
          if(a.view==='auto'){
            const totals=stats.searchAdaptive??={calls:0,spans:0,baselineTokens:0,replyTokens:0,savedFormatTokens:0}
            totals.calls++
            if(fitted.format==='spans')totals.spans++
            totals.baselineTokens+=fitted.baselineTokens
            totals.replyTokens+=fitted.tokens
            totals.savedFormatTokens+=fitted.savedFormatTokens
            ledger[measured]=fitted.tokens
          }
          if(a.budgetTokens===undefined)return reply(fitted.text)
          ledger[{by_file:'searchGrouped',hits:'searchHits',spans:'searchSpans'}[fitted.format]]=1
          ledger.searchBudgetOmitted=fitted.omitted
          ledger.searchBudgetReplyTokens=fitted.tokens
          ledger.searchFormatBaselineTokens=fitted.baselineTokens
          ledger.searchFormatSavedTokens=fitted.savedFormatTokens
          const totals=stats.searchBudget??={calls:0,byFile:0,omitted:0,replyTokens:0,baselineTokens:0,savedFormatTokens:0}
          totals.calls++
          if(fitted.format==='by_file')totals.byFile++
          if(fitted.format==='spans')totals.spans=(totals.spans??0)+1
          for(const key of ['omitted','baselineTokens','savedFormatTokens'])totals[key]+=fitted[key]
          totals.replyTokens+=fitted.tokens
          return reply(fitted.text)
        }
        case 'capture': {
          if(!a.file) {
            const ids=JSON.stringify([...files].map(([id,f])=>[id,path.basename(f)]))
            if(!root)return reply(ids)
            if(a.view==='auto'&&a.query!==undefined){
              if(['limit','offset','since','prior','fields'].some(k=>a[k]!==undefined))throw Error('Project symbol lookup uses query only')
              return reply(await require('./symbol.cjs').inProject(root,a.query,(raw,rel)=>{
                const d=ctx.put(raw,rel,'file:'+root.resolve(rel))
                stats.captures++;stats.sourceBytes+=d.bytes;ledger.sourceBytes+=d.bytes
                if(meter){const n=d.tokens??=count(raw);stats.sourceTokens+=n;ledger.sourceTokens=(ledger.sourceTokens??0)+n}
                return d
              }))
            }
            const q=typeof a.query==='string'?a.query:''
            return reply((files.size?ids+'\n':'')+root.list(q,Math.min(Math.max(a.limit??300,1),1000)))
          }
          const {raw,label,scope}=source(a.file)
          if(a.view==='check'){const {report,check}=require('./luau-check.cjs'),n=label.replace(/\.luau?$/,'');if(n===label)throw Error('View check reads .luau or .lua');const r=await check(raw,{side:/\.client$/.test(n)?'client':/\.server$/.test(n)?'server':'unknown'});return reply(label+' '+r.rows+' rows: '+(report(r.notes)||'no problem found'))}
          return await capture(raw,label,scope)
        }
        case 'device': return reply(await require('./studio-device.cjs')(await upstream(),a.query,a.params))
        case 'studio': {
          const code=require('./studio-code.cjs')
          if(a.source===undefined){
            // Alone: every script of the place on one page. view check: only what is wrong in them.
            const wide=a.view==='check'||(a.query===undefined&&(a.view===undefined||a.view==='auto')),run=wide?require('./studio-map.cjs')[a.view==='check'?'review':'map']:code.lookup
            if(a.query===undefined&&!wide)throw Error('Use studio with query (definition name, Script.name, Script or Script:10-40), with source and params, or alone for the map of all scripts')
            const c=await upstream()
            return reply(await run({
              async call(name,args){
                const r=await c.callTool({name,arguments:args}),text=r.content?.find(x=>x.type==='text')?.text??''
                if(r.isError||!text)throw Error((text.replace(/^\S*sabuiltin_\S+:\d+: /,'')||'Studio returned no text').slice(0,500))
                return text
              },
              put:(raw,target,params,sent)=>keep(raw,target.replace(/^game\./,'')+' script_read',...scopes('script_read',params),sent)
            },{...a,params:await fill('script_read',a.params)}))
          }
          if(!sources.includes(a.source)) throw Error('Unsupported Studio operation')
          // The text to find belongs to the official tool, not to a search inside its reply.
          if(a.source==='script_grep'&&typeof a.query==='string'&&a.params?.query===undefined)a={...a,params:{...a.params,query:a.query},query:undefined}
          // Another view of a tree, without the fields it needs, only cost a step with an error. The condensed tree answers all of them.
          if(a.source==='search_game_tree'&&['auto','outline','digest','group','select'].includes(a.view)&&a.fields===undefined&&a.where===undefined)delete a.view
          const params=await fill(a.source,a.params),bare=!['view','query','take','since','audit','prior'].some(k=>a[k]!==undefined)
          // A range is cut here from the whole script, so rows are always the real script lines.
          const from=a.source==='script_read'?params.start_line_one_indexed:undefined,to=params.end_line_one_indexed_inclusive??params.end_line_one_indexed
          if(from!==undefined)for(const k of ['should_read_entire_file','start_line_one_indexed','end_line_one_indexed_inclusive','end_line_one_indexed'])delete params[k]
          const c=await upstream()
          const result=await c.callTool({name:a.source,arguments:params})
          if(a.source==='list_roblox_studios'&&!result.isError){
            try{rememberStudios(result)}catch{places.clear()}
          }
          if(result.isError||a.source==='list_roblox_studios'||result.content?.length!==1||
             result.content[0].type!=='text'||result.structuredContent) return result
          const text=result.content[0].text,[scope,stable]=scopes(a.source,params)
          if(a.source==='get_console_output'&&a.query==='@delta'&&!a.view){
            let old
            if(a.since)try{old=ctx.get(a.since)}catch{}
            const prior=old?.scope===scope?old.raw:null
            const d=keep(text,a.source,scope,stable)
            const append=typeof prior==='string'&&text.startsWith(prior)
            const body=append?text.slice(prior.length):text
            return reply(d.id+' console '+(append?(body?'appended':'unchanged'):'full')+'\n'+body)
          }
          const source=a.source==='script_read'?code.script(text):null
          if(source?.first===1){
            const label=String(params.target_file).replace(/^game\./,''),rows=source.text.match(/[^\n]*\n|[^\n]+$/g)??['']
            const [start,end]=from===undefined?[1,rows.length]:[Number(from),Math.min(Number(to??rows.length),rows.length)]
            if(from!==undefined&&(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start))throw Error(label+' has '+rows.length+' rows. Use start_line_one_indexed and end_line_one_indexed_inclusive')
            const sent=from===undefined?text:code.numbered(rows.slice(start-1,end),start)
            if(!bare)return await capture(source.text,label+' script_read',scope,stable,sent)
            const d=keep(source.text,label+' script_read',scope,stable,sent)
            if(from!==undefined)return reply(d.id+' '+label+' rows '+start+'-'+end+' of '+rows.length+'\n'+rows.slice(start-1,end).join(''))
            if(d.bytes<=code.WHOLE)return reply(d.id+' '+label+' '+rows.length+' rows\n'+d.raw)
            return reply(await require('./outline.cjs').outline(d))
          }
          if(/^\s*(error\b|exception\b|failed\b|traceback\b)/i.test(text))return result
          if(bare&&a.source==='script_grep'){
            const found=code.matches(text),short=found&&code.summary(found)+'\n'+code.grouped(found,params.query)
            if(short&&Buffer.byteLength(short)<Buffer.byteLength(text))return reply(keep(text,a.source,scope,stable).id+' '+short)
          }
          if(Buffer.byteLength(text)<1024&&!a.take&&!a.since&&!a.audit&&!a.view&&!Array.isArray(a.query)) return result
          // The first rows of a tree or a log rarely answer anything. Show all of it, condensed.
          if(bare&&a.source==='search_game_tree'){
            const t=require('./tree.cjs'),f=t.tree(text)
            if(f)return reply(keep(text,a.source,scope,stable).id+' '+t.about(f)+f.text)
            a={...a,view:'outline'}
          }
          if(bare&&a.source==='get_console_output')a={...a,view:'digest'}
          try { return await capture(text,a.source,scope,stable) }
          catch(e) {
            if(/^(Expected UTF-8|Limit 100000|Index too large)/.test(e.message))return result
            throw e
          }
        }
        case 'search': return await preview(a.id)
        case 'recall': {
          if(require('./efficiency-v4.cjs').ID.test(a.id))return reply(require('./efficiency-v4.cjs').recall(a))
          const kept=require('./fold-store.cjs')
          if(kept.ID.test(a.id)){
            if(a.format==='page')throw Error('Paged recall requires a live context snapshot; folded IDs use explicit ranges')
            // A script that the Claude Code hook folded. Bodies come back exact, by name or rows.
            const rows=kept.get(a.id).split('\n')
            if(a.format==='raw')return reply(rows.join('\n'))
            const folds=require('./fold.cjs'),whole=await folds.shorten(rows.join('\n')),shown=[]
            if(whole&&kept.shown(a.id)){let at=1;for(const [x,y] of [...whole.hide,[rows.length+1,0]]){if(x-1>at)shown.push([at,x-2]);at=y+1}}
            const o=await folds.open(rows,a.query??(a.start?a.start+':'+(a.end??a.start):undefined)??'',shown)
            if(whole)kept.mark('opened',a.id,o.spans.reduce((n,[x,y])=>n+whole.hide.reduce((m,[c,d])=>m+Math.max(0,Math.min(y,d)-Math.max(x,c)+1),0),0))
            if(!o.text)throw Error('Not in '+a.id+': '+o.missing.join(', '))
            return reply(a.id+' '+o.rows+' rows'+(o.missing.length?' NOT FOUND: '+o.missing.join(', '):'')+'\n'+o.text)
          }
          const d=ctx.get(a.id)
          if(a.query!==undefined&&a.format!=='ranges')throw Error('Use recall query with format ranges')
          const page=a.prior!==undefined?reuse.extend(ctx,d,{...a,budgetTokens:a.budgetTokens??recallBudget??1200}):require('./codex-recall-page.cjs').maybePage(ctx,d,a,recallBudget)
          if(page!==null){const p=JSON.parse(page);return reuse.stage(reply(page),d,p.start,p.end)}
          if(a.format==='ranges')return reply(ctx.ranges(d.id,a.query))
          if(a.query!==undefined)throw Error('Use recall query with format ranges')
          if(a.format==='raw') return reply(d.raw)
          if(a.format==='header') return reply(JSON.stringify(d.header))
          return reuse.stage(reply(ctx.show(a.id,a.start,a.end)),d,a.start??1,a.end??a.start??1)
        }
        case 'feedback': return reply(ctx.feedback(a.id,a.row,a.query,a.vote))
        case 'forget': ctx.get(a.id);ctx.drop(a.id);return reply('Forgotten')
      }
    } catch(e) {return {...reply(String(e.message)),isError:true}}
  }
  let active,queue=Promise.resolve()
  const brief=lean?require('./lean.cjs').createLean({root,ctx,count,source,ops:tools.map(t=>t.name),
    captured(d){
      stats.captures++;stats.sourceBytes+=d.bytes;active.sourceBytes+=d.bytes
      if(meter){const n=d.tokens??=count(d.raw);stats.sourceTokens+=n;active.sourceTokens=(active.sourceTokens??0)+n}
    },
    auto:d=>require('./auto.cjs').auto(d,{},memory,count),
    search:args=>require('./project-search.cjs').projectFind(root,args.query,args.limit,args.offset,searchCache,args)}):null
  // Lean calls take turns: each one counts its own sources.
  function leanCall(a,ledger){
    const turn=queue.then(async()=>{active=ledger;try{return reply(await brief.run(a))}catch(e){return {...reply(String(e.message)),isError:true}}})
    queue=turn
    return turn
  }
  server.setRequestHandler(CallToolRequestSchema,async({params:{name,arguments:sent={}}})=>{
    let a=lean?{...sent}:sent
    const direct=name==='connect'&&compact&&ui()
    if(compact && name!=='rtkx' && !direct)return {...reply('Use rtkx with op'),isError:true}
    const ledger={calls:1,sourceBytes:0}
    let op=compact&&!direct?a.op:name,original
    if(lean&&!direct){
      if(op===undefined||op===null||op===''){delete a.op;op={file:'capture',symbol:'capture',focus:'capture',rows:'recall',find:'project_find'}[brief.kind(a)];original=await leanCall(a,ledger)}
      else if(op==='help')original=reply(brief.help())
      else try{a=brief.regular(a)}catch(e){original={...reply(String(e.message)),isError:true}}
    }
    if(compact&&!lean&&!direct){try{a=require('./ai-friction.cjs').normalize(a,tools);op=a.op;if(op==='help')original=reply(require('./ai-friction.cjs').help(tools,a.query));else if(op==='guide'&&typeof a.query==='string'&&/^rtkx help(?: [a-z_]+)?$/.test(a.query))original=reply(require('./ai-friction.cjs').help(tools,a.query.split(' ')[2]))}catch(e){original={...reply(String(e.message)),isError:true}}}
    original??=await handle(op,a,ledger)
    const result=firewall?firewall.guard(original):original
    if(result===original&&!result.isError)reuse.delivered(result)
    if(firewall){
      stats.firewall=firewall.stats()
      if(result!==original){
        // A withheld response is not compression or a completed task.
        stats.firewallBlockedSourceBytes=(stats.firewallBlockedSourceBytes??0)+(ledger.sourceBytes??0)
        ledger.sourceBytes=0
        if(meter){stats.firewallBlockedSourceTokens=(stats.firewallBlockedSourceTokens??0)+(ledger.sourceTokens??0);ledger.sourceTokens=0}
        delete ledger[measured];delete ledger.searchBudgetReplyTokens
      }
    }
    stats.calls++
    friction.record(op,a,result)
    const text=result.content.filter(c=>c.type==='text').map(c=>c.text).join('\n')
    const replyBytes=Buffer.byteLength(text)
    stats.replyBytes+=replyBytes
    ledger.replyBytes=replyBytes
    if(meter){
      const asked=count(JSON.stringify({name,arguments:sent})),returned=ledger[measured]??ledger.searchBudgetReplyTokens??count(text)
      stats.requestTokens+=asked
      stats.replyTokens+=returned
      Object.assign(ledger,{requestTokens:asked,replyTokens:returned})
      const key=result.isError?'errors':op==='studio'&&sources.includes(a.source)?a.source:op
      const byOp=stats.operations[key]??={calls:0,tokens:0}
      byOp.calls++
      byOp.tokens+=asked+returned
    }
    try{memory?.record(ledger,result.isError?'errors':op,a.view??a.format)}catch(e){
      if(!stats.storageErrors)console.error('RTKX: local usage unavailable',e.code)
      stats.storageErrors=(stats.storageErrors??0)+1
    }
    return result
  })
  server.onclose=()=>{panel?.then(p=>p.server.close(),()=>{});searchCache?.clear();memory?.close();client?.close()}
  await server.connect(new StdioServerTransport())
}
module.exports={serve}
