'use strict'
// Reads the conversation that Claude Code keeps on this computer and adds up what was really paid: new tokens, rereads of the
// cache and what the model wrote. Only numbers and tool names leave this file. Nothing is sent anywhere.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),readline=require('node:readline')
// Price of each kind of token against a new input token, from the public table of the models (December 2026).
// https://platform.claude.com/docs/en/build-with-claude/prompt-caching
const WRITE1H=2,WRITE5M=1.25,OUTPUT=5
const REREAD=[[/(?:fable|mythos)-5-[12]/,.025],[/(?:opus|sonnet)-5-[56]/,.05]]
const reread=model=>REREAD.find(([p])=>p.test(model))?.[1]??.1
const folder=home=>path.join(process.env.CLAUDE_CONFIG_DIR||path.join(home??os.homedir(),'.claude'),'projects')
const slug=dir=>path.resolve(dir).replace(/[^A-Za-z0-9]/g,'-')
// Newest conversation of a project folder, or of any project.
function newest({home,project,days=0,now=Date.now(),min=2000}={}){
  const base=folder(home),dirs=project?[slug(project)]:(()=>{try{return fs.readdirSync(base)}catch{return []}})(),all=[]
  for(const d of dirs){
    let names=[];try{names=fs.readdirSync(path.join(base,d))}catch{}
    for(const f of names)if(f.endsWith('.jsonl'))try{const s=fs.statSync(path.join(base,d,f));if(s.size>min&&(!days||now-s.mtimeMs<days*86400000))all.push({file:path.join(base,d,f),at:s.mtimeMs})}catch{}
  }
  return all.sort((a,b)=>b.at-a.at)
}
// Width and height sit in the first bytes of a PNG and in a frame header of a JPEG. A picture costs about w*h/750 tokens.
function picture(data){
  try{
    const b=Buffer.from(String(data).slice(0,87384),'base64');let w=0,h=0
    if(b.readUInt32BE(0)===0x89504e47){w=b.readUInt32BE(16);h=b.readUInt32BE(20)}
    else for(let i=2;i<b.length-9;){if(b[i]!==255)break;if(b[i+1]>=0xc0&&b[i+1]<=0xc3){h=b.readUInt16BE(i+5);w=b.readUInt16BE(i+7);break}i+=2+b.readUInt16BE(i+2)}
    if(w&&h){const k=Math.min(1,1568/Math.max(w,h),Math.sqrt(1.2e6/(w*h)));return Math.round(w*k*h*k/750)}
  }catch{}
  return 1500
}
const STUDIO=/__(?:script_read|execute_luau|multi_edit|script_grep|search_game_tree|inspect_instance|get_console_output|screen_capture)$/
const short=n=>{const m=/^mcp__(.+?)__(.+)$/.exec(n);return m?(/rtkx/i.test(m[1])?'rtkx':m[2]):n}
// A whole script asked from Studio: by RTKX rows, by name, or by the official read.
function whole(name,input={}){
  if(/rtkx/i.test(name)&&input.op==='studio'&&input.query!==undefined)return [].concat(input.query).join(',').split(',').map(q=>/^\s*([\w. ]+?)\s*:\s*1\s*[-:]\s*(\d+)\s*$/.exec(q)).filter(m=>m&&+m[2]>=120).map(m=>m[1].split('.').at(-1))
  if(/__script_read$/.test(name)&&typeof input.target_file==='string'&&input.start_line_one_indexed===undefined)return [input.target_file.split('.').at(-1)]
  return []
}
// Skills of one plugin share the start of their names. `- plugin:skill: what it is for`
function groups(listing,count){
  const by={}
  for(const row of listing.split(/\n(?=- )/)){const m=/^- ([\w.-]+?)(?::([\w.-]+))?(?::|$)/.exec(row);if(!m)continue;const g=by[m[2]?m[1]:'']??={plugin:m[2]?m[1]:'',skills:0,tokens:0};g.skills++;g.tokens+=count(row)}
  return Object.values(by).sort((a,b)=>b.tokens-a.tokens)
}
const LISTS={skill_listing:'skills',deferred_tools_delta:'tools',agent_listing_delta:'agents',mcp_instructions_delta:'connectors',nested_memory:'notes'}
// count: a token counter for the texts. Without it only what the client itself wrote down is reported.
async function read(file,{count=s=>s.length/3.4}={}){
  const calls=[],byId=new Map(),names=new Map(),items=[],scripts=[];let epoch=0,model='',skills=null,cost=null;const lists={},used=new Set()
  const add=(kind,tokens,o)=>items.push({kind,tokens,call:o?.call??calls.length,epoch,wrote:!!o?.wrote})
  for await(const line of readline.createInterface({input:fs.createReadStream(file,'utf8'),crlfDelay:Infinity})){
    if(!line)continue
    let e;try{e=JSON.parse(line)}catch{continue}
    if(e.isSidechain)continue
    if(e.type==='cost-state'){cost=e;continue}
    if(e.type==='system'&&e.subtype==='compact_boundary'){epoch++;continue}
    if(e.type==='attachment'){
      const a=e.attachment??{},name=LISTS[a.type]
      if(name&&!calls.length){
        const text=[].concat(e.rendered??[]).map(r=>r?.content??'').join('\n')||(typeof a.content==='string'?a.content:[a.addedLines,a.addedBlocks,a.addedNames].find(Array.isArray)?.join('\n')??'')
        lists[name]=(lists[name]??0)+count(text)
        if(name==='skills')skills={count:a.skillCount??a.names?.length??0,by:groups(typeof a.content==='string'?a.content:text,count)}
      }
      continue
    }
    const m=e.message
    if(e.type==='assistant'&&m?.usage){
      const u=m.usage,id=m.id??e.uuid
      if(/synthetic/.test(m.model??''))continue
      model=m.model??model
      let i=byId.get(id)
      if(i===undefined){
        const c1=u.cache_creation?.ephemeral_1h_input_tokens??0,all=u.cache_creation_input_tokens??0
        i=calls.push({epoch,write:all,hour:c1,read:u.cache_read_input_tokens??0,fresh:u.input_tokens??0,out:0,said:0})-1;byId.set(id,i)
      }
      const c=calls[i];c.out=Math.max(c.out,u.output_tokens??0)
      for(const b of [].concat(m.content??[])){
        const n=count(b.type==='tool_use'?JSON.stringify(b.input??{}):b.text??b.thinking??'')
        if(b.type==='tool_use'){names.set(b.id,b.name);if(b.name==='Skill'&&b.input?.skill)used.add(String(b.input.skill));for(const s of whole(b.name,b.input))scripts.push({name:s,epoch})}
        c.said+=n;add(b.type==='tool_use'?'code':'text',n,{call:i,wrote:true})
      }
    }else if(e.type==='user'&&m){
      for(const b of typeof m.content==='string'?[{type:'text',text:m.content}]:m.content??[]){
        if(b.type==='tool_result'){
          const kind=short(names.get(b.tool_use_id)??'?')
          for(const x of typeof b.content==='string'?[{type:'text',text:b.content}]:b.content??[])x.type==='image'?add('picture',picture(x.source?.data)):add(kind,count(x.text??''))
        }else if(b.type==='image')add('picture',picture(b.source?.data))
        else if(!e.isMeta)add('person',count(b.text??''))
      }
    }
  }
  return report({calls,items,scripts,model,skills,lists,used:[...used],cost})
}
function report({calls,items,scripts,model,skills,lists={},used=[],cost}){
  if(!calls.length)return null
  const sum=k=>calls.reduce((n,c)=>n+c[k],0),first=new Map(),last=new Map()
  calls.forEach((c,i)=>{if(!first.has(c.epoch))first.set(c.epoch,i);last.set(c.epoch,i)})
  // The client counts with its own tokenizer. This conversation tells how far the local one is from it.
  const begins=new Set(first.values())
  let real=0,mine=0
  calls.forEach((c,i)=>{if(!begins.has(i))real+=c.write+c.fresh})
  for(const it of items)if(it.epoch===calls[Math.min(it.call,calls.length-1)].epoch&&!begins.has(it.wrote?it.call+1:it.call)&&it.kind!=='picture')mine+=it.tokens
  const pictures=items.filter(i=>i.kind==='picture').reduce((n,i)=>n+i.tokens,0)
  const k=mine>5000?Math.min(2,Math.max(1,(real-pictures)/mine)):1.3
  const r=reread(model),price=c=>c.write?(c.hour*WRITE1H+(c.write-c.hour)*WRITE5M)/c.write:1
  const told=Object.values(cost?.modelUsage??{}).reduce((n,u)=>n+(u.outputTokens??0),0)
  const out=Math.max(told,sum('out'),Math.round(sum('said')*k))
  const total=calls.reduce((n,c)=>n+c.write*price(c)+c.fresh+c.read*r,0)+out*OUTPUT
  const share={},put=(name,n)=>share[name]=(share[name]??0)+n
  for(const [e,i] of first){const c=calls[i],left=last.get(e)-i;put('opening',c.write*price(c)+c.fresh+c.read*r+(c.write+c.fresh+c.read)*r*left)}
  for(const it of items){
    if(!it.wrote&&begins.has(it.call))continue
    const c=calls[Math.min(it.wrote?it.call+1:it.call,calls.length-1)],left=Math.max(0,(last.get(it.epoch)??it.call)-it.call),n=it.tokens*(it.kind==='picture'?1:k)
    put(it.wrote?'written':it.kind,n*((it.wrote?OUTPUT:0)+price(c)+r*left))
  }
  const all=Math.max(total,Object.values(share).reduce((n,x)=>n+x,0))
  const parts=Object.entries(share).map(([name,n])=>({name,percent:Math.round(1000*n/all)/10})).sort((a,b)=>b.percent-a.percent)
  const by={};for(const it of items)if(!it.wrote){const t=by[it.kind]??={calls:0,tokens:0};t.calls++;t.tokens+=it.tokens*(it.kind==='picture'?1:k)}
  const again={};for(const s of scripts)again[s.name]=(again[s.name]??0)+1
  const now=calls.at(-1)
  return {model,steps:calls.length,summaries:first.size-1,openedWith:calls[0].write+calls[0].read+calls[0].fresh,context:now.write+now.read+now.fresh,
    newTokens:sum('write')+sum('fresh'),reread:sum('read'),written:out,opening:Object.fromEntries(Object.entries(lists).map(([n,t])=>[n,Math.round(t*k)])),skills:skills&&{count:skills.count,by:skills.by.map(g=>({...g,tokens:Math.round(g.tokens*k)}))},skillsUsed:used,parts,
    tools:Object.fromEntries(Object.entries(by).map(([n,t])=>[n,{calls:t.calls,tokens:Math.round(t.tokens)}])),
    readAgain:Object.entries(again).filter(([,n])=>n>1).map(([name,times])=>({name,times})),weight:Math.round(total),tokenizer:Math.round(k*100)/100}
}
// Only the beginning of the file: what the first call of the conversation carried.
function opening(file,bytes=4194304,details=false,onAttachment){
  let text
  const fd=fs.openSync(file,'r')
  try{const b=Buffer.alloc(Math.min(bytes,fs.fstatSync(fd).size));fs.readSync(fd,b,0,b.length,0);text=b.toString('utf8')}finally{fs.closeSync(fd)}
  let skills=0
  for(const line of text.split('\n')){
    if(!line.includes('"skill_listing"')&&!line.includes('"usage"')&&!(onAttachment&&line.includes('"attachment"')))continue
    let e;try{e=JSON.parse(line)}catch{continue}
    if(e.isSidechain)continue
    if(e.attachment?.type==='skill_listing')skills=Math.max(skills,e.attachment.skillCount??0)
    if(onAttachment&&e.type==='attachment')onAttachment(e.attachment??{})
    const u=e.type==='assistant'&&!e.isSidechain&&e.message?.usage
    if(!u||/synthetic/.test(e.message.model??''))continue
    const {cache_read_input_tokens:read=0,cache_creation_input_tokens:write=0,input_tokens:direct=0}=u
    if(![read,write,direct].every(n=>Number.isSafeInteger(n)&&n>=0))continue
    const tokens=read+write+direct
    if(tokens)return details?{tokens,skills,read,write,direct}:{tokens,skills}
  }
  return null
}
// Scripts read whole since the last summary, in the order of the first time.
async function scriptsRead(file){
  let list=[]
  for await(const line of readline.createInterface({input:fs.createReadStream(file,'utf8'),crlfDelay:Infinity})){
    if(line.includes('"compact_boundary"')){let e;try{e=JSON.parse(line)}catch{};if(e?.subtype==='compact_boundary'){if(list.length)list.before=list.slice();list=Object.assign([],{before:list.before})};continue}
    if(!line.includes('"tool_use"')||!/"op":"studio"|__script_read"/.test(line))continue
    let e;try{e=JSON.parse(line)}catch{continue}
    if(e.type!=='assistant'||e.isSidechain)continue
    for(const b of e.message?.content??[])if(b.type==='tool_use')for(const s of whole(b.name,b.input))if(!list.includes(s))list.push(s)
  }
  // The client can write the boundary before or after it calls the hook.
  return list.length?[...list]:list.before??[]
}
// Diagnostic only. Token counts of visible text use the local tokenizer,
// not the provider's tokenizer, and exclude unseen system instructions.
function startup(file,{count=require('./token-counter.cjs').tokenCount}={}){
  const visible={},plugins=new Map()
  let listed=0,limited=false
  function measure(a){
    if(!LISTS[a.type])return
    const text=typeof a.content==='string'?a.content:[a.addedLines,a.addedBlocks,a.addedNames].find(Array.isArray)?.filter(x=>typeof x==='string').join('\n')??''
    if(Buffer.byteLength(text)>262144){limited=true;return}
    const kind=LISTS[a.type]
    visible[kind]=(visible[kind]??0)+count(text)
    if(kind!=='skills')return
    for(const row of text.split(/\n(?=- )/)){
      const m=/^- ([\w.-]+(?::[\w.-]+)?)(?::[ \t]|$)/.exec(row.trimEnd())
      if(!m)continue
      listed++
      const group=m[1].includes(':')?m[1].split(':')[0]:'(standalone)'
      const g=plugins.get(group)??{group,skills:0,described:0,simulatedSavings:0}
      g.skills++
      const saving=Math.max(0,count(row)-count('- '+m[1]))
      if(saving){g.described++;g.simulatedSavings+=saving}
      plugins.set(group,g)
    }
  }
  const usage=opening(file,undefined,true,measure)
  if(!usage)return null
  const groups=[...plugins.values()].sort((a,b)=>b.simulatedSavings-a.simulatedSavings||a.group.localeCompare(b.group))
  return {usage,visible,listed,limited,groups,simulatedSavings:groups.reduce((n,g)=>n+g.simulatedSavings,0),estimate:'local-tokenizer; row-wise name-only simulation, not provider billing or measured savings'}
}
function context(file,bytes=262144){
  const fd=fs.openSync(file,'r');let text
  try{const size=fs.fstatSync(fd).size,b=Buffer.alloc(Math.min(bytes,size));fs.readSync(fd,b,0,b.length,size-b.length);text=b.toString('utf8')}finally{fs.closeSync(fd)}
  for(const line of text.split('\n').reverse()){
    if(line.includes('"compact_boundary"'))try{if(JSON.parse(line).subtype==='compact_boundary')return 0}catch{}
    if(!line.includes('"usage"')||!line.includes('"assistant"'))continue
    let e;try{e=JSON.parse(line)}catch{continue}
    const u=e.type==='assistant'&&!e.isSidechain&&!/synthetic/.test(e.message?.model??'')&&e.message?.usage
    if(u)return (u.cache_creation_input_tokens??0)+(u.cache_read_input_tokens??0)+(u.input_tokens??0)
  }
  return 0
}
module.exports={context,read,report,opening,startup,scriptsRead,newest,whole,reread,folder,slug,picture,STUDIO}
