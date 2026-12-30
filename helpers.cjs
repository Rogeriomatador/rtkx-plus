'use strict'
// Three helpers for Claude Code. A conversation is read again at every step, so the same work costs less where little is loaded:
//   rtkx-read  a cheap model that only reads and answers with copied rows. RTKX compares the rows with what it read.
//   rtkx-work  the same model as the conversation, that does one long job from a brief and starts empty.
//   rtkx-test  a cheap model that runs the game. RTKX compares its answer with the console, so no error stays hidden.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const NAMES=['rtkx-read','rtkx-work','rtkx-test'],READ=NAMES[0],TEST=NAMES[2]
// The tester brings its own check of each script it runs, so that the check costs nothing in other conversations.
const guard=(node=process.execPath,mode='compact')=>'hooks:\n  PreToolUse:\n    - matcher: "__execute_luau$"\n      hooks:\n        - type: command\n          command: '+JSON.stringify(node)+'\n          args: '+JSON.stringify([path.join(__dirname,'hook.cjs'),mode,'rtkx-aviso'])+'\n          timeout: 10\n'
const text=(n,node)=>fs.readFileSync(path.join(__dirname,'agents',n+'.md'),'utf8').replaceAll('\r\n','\n').replace('{{HOOK}}',()=>guard(node))
const folder=home=>path.join(process.env.CLAUDE_CONFIG_DIR||path.join(home??os.homedir(),'.claude'),'agents')
const ready=home=>process.env.RTKX_AGENTS?process.env.RTKX_AGENTS.split(','):/* agents given to one conversation by --agents, as the trial does */NAMES.filter(n=>fs.existsSync(path.join(folder(home),n+'.md')))
// Rows are compared without the spaces around them and between words, the way an editor would still find them.
const plain=s=>s.replace(/\s+/g,' ').trim()
const base=p=>p.split(/[\\/.]/).filter(Boolean)
const leaf=p=>{const f=p.split(/[\\/]/).pop(),b=/\.[a-z]{1,5}$/.test(f)?f.replace(/(?:\.(?:server|client|test|spec|d))?\.[a-z]{1,5}$/,''):f.split('.').pop();return b}
// Old, New2, _backup, Copy: the names that make a reader open the wrong one.
const kin=n=>n.toLowerCase().replace(/[\s_-]+/g,'').replace(/(?:old|new|copy|copia|backup|bak|antigo|novo|legacy|v?\d+)+$/,'')||n.toLowerCase()
// Every project has many of these, and they say nothing about each other.
const COMMON=new Set(['index','init','main','mod','types','utils','util','config','readme','package','test','tests','setup','styles','style'])
const QUOTE=/^\s*(?:[-*]\s+)?`?([^|`\n]{1,300}?):(\d{1,7})(?:-\d+)?`?\s*\|\s?(.*?)\s*$/
const DEF=/^(?:export\s+|local\s+|async\s+|public\s+|private\s+|static\s+|default\s+)*(?:function|def|class|interface|type|struct)\s+([\w.:]+)/
// What the helper really received: rows, their numbers and the places they came from.
function received(file){
  const calls=new Map(),rows=new Map(),places=new Set(),defs=new Map()
  const put=(row,n,from)=>{const k=plain(row);if(!k)return;let l=rows.get(k);if(!l)rows.set(k,l=[]);if(l.length<200)l.push({n,from});const d=DEF.exec(k);if(d&&from){let s=defs.get(d[1]);if(!s)defs.set(d[1],s=new Set());s.add(from)}}
  for(const line of fs.readFileSync(file,'utf8').split('\n')){
    if(!line.includes('"tool_'))continue
    let e;try{e=JSON.parse(line)}catch{continue}
    for(const b of Array.isArray(e.message?.content)?e.message.content:[]){
      if(b.type==='tool_use')calls.set(b.id,b)
      if(b.type!=='tool_result')continue
      const c=calls.get(b.tool_use_id)??{input:{}},i=c.input??{},at=i.file_path??i.target_file??i.params?.target_file??i.file??(i.op==='studio'?[].concat(i.query??[]).join(','):null)
      let from=typeof at==='string'?at:''
      const whole=/^(?:Read|.*__script_read)$/.test(c.name??'')||i.params?.target_file
      if(from&&whole)places.add(from)
      // Names inside code are not places: only searches and trees say where things are.
      const lists=/(?:Glob|Grep|_grep|_search|search_\w+|_tree|list_\w+)$/.test(c.name??'')||/^(?:search_game_tree|script_grep)$/.test(i.source??'')
      for(const t of typeof b.content==='string'?[b.content]:(b.content??[]).map(x=>x.text??'')){
        // A search of RTKX: [file,[[line,text],..]] or {file,line,preview}
        if(/^\s*\{"/.test(t))try{
          const j=JSON.parse(t);for(const h of j.hits??[]){places.add(h.file);put(h.preview,h.line,h.file)}
          for(const g of j.groups??[]){places.add(g[0]);for(const [n,x] of g[1]??[])if(typeof x==='string')put(x,n,g[0])}
          if(j.hits||j.groups)continue
        }catch{}
        let next=0
        for(const raw of t.split(/\r?\n/)){
          // "rows 40-52" of RTKX: the rows below it follow in order, without their numbers.
          let m=/^(?:RTKX: |[0-9a-fF]{6,16} )?(?:.{0,80} )?rows (\d+)-(\d+)\b/.exec(raw);if(m){next=+m[1];continue}
          // The search of Studio: "Path: game.A.B | Line: 3 | row"
          m=/^\s*Path: (.{1,300}?) \| Line: (\d{1,7}) \| ?(.*)$/.exec(raw);if(m){places.add(m[1]);put(m[3],+m[2],m[1]);continue}
          // "  12→row", "12: row", "path:12:row", "path:12: row"
          m=/^\s*(\d{1,7})(?:→|\t|:|\|)\s?(.*)$/.exec(raw)
          if(m&&!next){put(m[2],+m[1],from);continue}
          m=/^(.{1,300}?):(\d{1,7}):\s?(.*)$/.exec(raw)
          if(m&&!next&&!/\s{2}/.test(m[1])){places.add(m[1]);put(m[3],+m[2],m[1]);continue}
          put(raw,next,from);if(next)next++
          if(lists)for(const p of raw.match(/(?:[\w$-]+(?: [\w$-]+)?[./\\]){1,}[\w$ -]*\w/g)??[])if(p.length<200&&/[A-Za-z]/.test(p))places.add(p.trim())
        }
      }
    }
  }
  return {rows,places,defs}
}
// The rows of the answer against what was received and against the file on the disk. Only what is certainly wrong is listed.
function check(report,file,{cwd=process.cwd()}={}){
  const got=received(file),wrong=[],quoted=[],lines=String(report).split('\n')
  for(const line of lines){
    if(/^\s*UNCHECKED\b/.test(line))continue
    const m=QUOTE.exec(line);if(!m)continue
    const place=m[1].trim(),n=+m[2],row=plain(m[3].replace(/^`|`$/g,''));if(!row)continue
    quoted.push({place,n,row})
    let disk=null;try{const f=path.resolve(cwd,place);if(fs.statSync(f).size<2e7)disk=fs.readFileSync(f,'utf8').split(/\r?\n/)}catch{}
    if(disk){
      if(plain(disk[n-1]??'')===row)continue
      const at=disk.flatMap((l,i)=>plain(l)===row?[i+1]:[])
      wrong.push(at.length?place+':'+n+' is another row. This text is at '+at.slice(0,4).join(', '):place+':'+n+' does not have this text. The row there is: '+plain(disk[n-1]??'(no such row)').slice(0,200));continue
    }
    const l=got.rows.get(row)
    if(!l){wrong.push(place+':'+n+' | this text is in nothing you read');continue}
    const same=l.filter(x=>x.from&&base(x.from).at(-1)===base(place).at(-1)),numbered=(same.length?same:l).filter(x=>x.n)
    if(numbered.length&&!numbered.some(x=>x.n===n))wrong.push(place+':'+n+' is another row. This text is at '+[...new Set(numbered.map(x=>x.n))].slice(0,4).join(', '))
    else if(!same.length&&l.some(x=>x.from)&&l.every(x=>x.from&&!/[*?,]/.test(x.from)&&kin(leaf(x.from))===kin(leaf(place))))wrong.push('this row came from '+l[0].from+', not from '+place)
  }
  const said=lines.join('\n'),low=said.toLowerCase(),ask=[]
  // The same or almost the same name in another place that the answer does not mention.
  for(const q of quoted){
    const mine=leaf(q.place),k=kin(mine);if(k.length<3||COMMON.has(k))continue
    for(const p of got.places){const l=leaf(p);if(kin(l)===k&&base(p).join('/').toLowerCase()!==base(q.place).join('/').toLowerCase()&&!base(q.place).join('/').toLowerCase().endsWith(base(p).join('/').toLowerCase())&&!base(p).join('/').toLowerCase().endsWith(base(q.place).join('/').toLowerCase())&&!low.includes(p.toLowerCase()))ask.push(p)}
    const d=DEF.exec(q.row);if(d)for(const from of got.defs.get(d[1])??[])if(leaf(from)!==mine&&!low.includes(leaf(from).toLowerCase()))ask.push(from+' (also has '+d[1]+')')
  }
  // Numbers of the answer that no copied row has.
  const answer=/^\s*\**ANSWER:?\**:?([\s\S]*?)(?=^\s*(?:[-*]\s+)?`?[^|\n]{1,300}?:\d+(?:-\d+)?`?\s*\||^\s*\**(?:SAME NAME|NOT READ|SEEN|UNCHECKED)|(?![\s\S]))/m.exec(said)?.[1]??'',proof=quoted.map(q=>q.row+' '+q.n).join('\n')
  const loose=[...new Set((answer.match(/(?<![\w.])\d+(?:\.\d+)?(?![\w.]*\d)/g)??[]).filter(x=>x.length>1&&!proof.includes(x)))]
  return {quoted:quoted.length,wrong,ask:[...new Set(ask)].slice(0,6),loose:loose.slice(0,6)}
}
// What goes back to the helper, or null when the answer may leave.
function judge(report,file,{cwd,round=0}={}){
  if(!String(report??'').trim())return null
  const r=check(report,file,{cwd}),out=[]
  if(r.wrong.length)out.push('Rows that do not match:\n'+r.wrong.slice(0,8).map(w=>'- '+w).join('\n'))
  if(r.ask.length&&!round)out.push('Same or almost the same name in places your answer does not mention: '+r.ask.join('; ')+'. Say under SAME NAME which one is in use and how you know, or that you do not know.')
  if(r.loose.length&&!round)out.push('Numbers in ANSWER that no copied row shows: '+r.loose.join(', ')+'. Copy the row that has each, or write that you counted it.')
  if(!r.quoted&&!round&&!/NOT FOUND|not found|SEEN:|NOT READ:\s*(?!none)\S/i.test(report))out.push('No row was copied. Add PLACE:LINE | row for each fact.')
  if(!out.length)return null
  return 'RTKX compared your answer with what you read.\n'+out.join('\n')+(round?'\nIf you cannot fix a row now, write UNCHECKED before it.':'')+'\nSend the whole answer again, corrected.'
}
// How many times an answer went back, kept for a day.
function rounds(key,{home=os.homedir(),now=Date.now()}={}){
  const dir=path.join(home,'.rtkx','reads'),f=path.join(dir,require('node:crypto').createHash('sha256').update(String(key)).digest('hex').slice(0,16));let n=0
  try{n=+fs.readFileSync(f,'utf8')||0}catch{}
  fs.mkdirSync(dir,{recursive:true,mode:0o700});fs.writeFileSync(f,String(n+1),{mode:0o600})
  if(!n)for(const o of fs.readdirSync(dir))try{if(now-fs.statSync(path.join(dir,o)).mtimeMs>86400000)fs.rmSync(path.join(dir,o),{force:true})}catch{}
  return n
}
// The reader's own transcript when a tool call of it asks: the hook only names the one of the conversation.
function transcript(input){
  if(typeof input.agent_transcript_path==='string')return input.agent_transcript_path
  if(typeof input.transcript_path!=='string'||!/^[\w-]{1,80}$/.test(String(input.agent_id??'')))return null
  if(input.transcript_path.includes('agent-'+input.agent_id))return input.transcript_path
  return path.join(input.transcript_path.replace(/\.jsonl$/,''),'subagents','agent-'+input.agent_id+'.jsonl')
}
// The runs of a tester: what the console showed before the first start, what came after it, and whether the game was stopped.
const BAD=/\b(?:error|exception|failed|failure|attempt to|invalid|not a valid|unable to|cannot|infinite yield|is not a|expected|timed? ?out|stack begin)\b|:\d+: /i
const kind=r=>plain(r.replace(/^\s*(?:\d{1,2}:\d\d:\d\d(?:\.\d+)?|\[\d[^\]]*\])\s*(?:-\s*)?/,'').replace(/\s*\(x\d+\)\s*$/,'')).toLowerCase().replace(/\d+/g,'#')
function ran(file){
  const calls=new Map(),r={started:0,running:false,before:new Set(),read:false,errors:new Map(),after:false}
  const add=x=>{const k=kind(x);if(k&&!r.before.has(k)&&!r.errors.has(k))r.errors.set(k,plain(x))}
  for(const line of fs.readFileSync(file,'utf8').split('\n')){
    if(!line.includes('"tool_'))continue
    let e;try{e=JSON.parse(line)}catch{continue}
    for(const b of Array.isArray(e.message?.content)?e.message.content:[]){
      if(b.type==='tool_use')calls.set(b.id,b)
      if(b.type!=='tool_result')continue
      const c=calls.get(b.tool_use_id)??{name:'',input:{}},t=typeof b.content==='string'?b.content:(b.content??[]).map(x=>x.text??'').join('\n'),n=c.name.split('__').pop()
      if(n==='start_stop_play'&&!b.is_error){if(c.input?.is_start){r.started++;r.running=true}else r.running=false}
      if(n==='get_console_output'){
        if(r.started)r.after=true;else r.read=true
        for(const x of t.split('\n'))if(BAD.test(x))r.started?add(x):r.before.add(kind(x))
      }
      // A script of the test that failed, while the game ran.
      if(n==='execute_luau'&&r.started&&b.is_error&&!t.includes('RTKX: '))add(t.split('\n').find(x=>x.trim())??'')
    }
  }
  return r
}
function tried(report,file,{round=0}={}){
  const r=ran(file),said=String(report??''),out=[],have=new Set(said.split('\n').flatMap(l=>[kind(l),kind(l.replace(/^\s*(?:[-*]\s+|ERRORS?:\s*)/i,'')),kind(l.replace(/^\s*(?:[-*]\s+|ERRORS?:\s*)/i,'').replace(/^`|`$/g,''))])),flat=kind(said)
  const hidden=[...r.errors].filter(([k])=>!have.has(k)&&!flat.includes(k)).map(([,x])=>x),verdict=/RESULT:?\**:?\s*\**(PASSED|BROKEN|NOT TESTED)/i.exec(said)?.[1]?.toUpperCase()
  if(hidden.length)out.push('Rows of the console after the start that your answer does not have:\n'+hidden.slice(0,8).map(x=>'- '+x.slice(0,400)).join('\n')+(hidden.length>8?'\nand '+(hidden.length-8)+' more kinds':''))
  if(r.running)out.push('The game is still running. Stop it.')
  if(verdict==='PASSED'){
    if(!r.started)out.push('The game was never started, so nothing passed.')
    else if(!r.after)out.push('The console was not read after the start. Read it before you say PASSED.')
    else if(r.errors.size)out.push('There are new errors, so RESULT is not PASSED.')
    if(/^\s*\**STEP[^|\n]*\bbroken\b/im.test(said))out.push('A step is broken, so RESULT is not PASSED.')
  }else if(!verdict)out.push('RESULT is missing: PASSED, BROKEN or NOT TESTED.')
  return {hidden,wrong:out.length>0,said:out.length?'RTKX compared your answer with the run.\n'+out.join('\n')+'\nSend the whole answer again, corrected.':null,round}
}
// Only looking is allowed outside a run: what a tester changes in Edit would stay in the place.
const WRITES=/(?:^|[^=<>~])=(?!=)[\s\S]*?$|Instance\.new|:(?:Destroy|Clone|Remove|ClearAllChildren|SetAttribute|PivotTo|MoveTo|SetPrimaryPartCFrame|UpdateSourceAsync|FireAllClients|FireServer|FireClient|InvokeServer|AddTag|RemoveTag|SetAsync|UpdateAsync|RemoveAsync)\b|loadstring|require\s*\(/
function guarded(input){
  if(input.agent_type!==TEST||input.tool_input?.datamodel_type==='Server'||input.tool_input?.datamodel_type==='Client')return null
  const code=String(input.tool_input?.code??'').replace(/--\[\[[\s\S]*?\]\]|--[^\n]*/g,'').replace(/(["'])(?:\\.|(?!\1)[^\\\n])*\1/g,'""').replace(/\blocal\s+[\w\s,]+=(?!=)/g,'local ').replace(/\bfor\s+\w+\s*=(?!=)/g,'for ')
  // A name of the script itself may change, as in n = n + 1 or t[#t+1] = x; a property of the place may not.
  const own=code.replace(/(^|[\s;({,])[A-Za-z_]\w*(?:\[[^\]\n]*\])?\s*(?:[-+*/]|\.\.)?=(?!=)/g,'$1')
  return WRITES.test(own)?{hookSpecificOutput:{hookEventName:'PreToolUse',permissionDecision:'deny',permissionDecisionReason:'RTKX: the tester changes nothing in the place. Run this with datamodel_type Server or Client while the game runs; what changes there goes away when it stops.'}}:null
}
// What stayed hidden after two rounds goes to the conversation by itself, with the next reply it gets.
const pending=(home,session)=>path.join(home??os.homedir(),'.rtkx','reads','h-'+require('node:crypto').createHash('sha256').update(String(session)).digest('hex').slice(0,16))
function leave(session,said,home){const f=pending(home,session);fs.mkdirSync(path.dirname(f),{recursive:true,mode:0o700});fs.appendFileSync(f,said+'\n',{mode:0o600})}
function late(input,{home}={}){if(input.agent_id||!input.session_id)return null;const f=pending(home,input.session_id);try{const t=fs.readFileSync(f,'utf8').trim();fs.rmSync(f,{force:true});return t||null}catch{return null}}
function stop(input,{home}={}){
  if(input.hook_event_name==='PreToolUse'&&/__execute_luau$/.test(input.tool_name))return guarded(input)
  if(input.agent_type!==READ&&input.agent_type!==TEST)return null
  const hand=input.hook_event_name==='PreToolUse',file=transcript(input)
  if(hand&&input.tool_name!=='SubagentHandback'||!file||!fs.existsSync(file))return null
  // In the automatic permission mode the answer goes by that tool, and what comes at the end is only a closing line.
  if(!hand&&fs.readFileSync(file,'utf8').includes('"name":"SubagentHandback"'))return null
  const key=input.session_id+' '+input.agent_id,report=hand?input.tool_input?.message:input.last_assistant_message
  let n=0;try{n=+fs.readFileSync(path.join(home??os.homedir(),'.rtkx','reads',require('node:crypto').createHash('sha256').update(key).digest('hex').slice(0,16)),'utf8')||0}catch{}
  const run=input.agent_type===TEST?tried(report,file,{round:n}):null
  if(n>=2){ // Twice is enough. What the answer still lacks goes to the conversation without it.
    const left=run?run.hidden.map(x=>'- '+x.slice(0,400)):check(report,file,{cwd:input.cwd}).wrong.map(x=>'- '+x)
    if(left.length)leave(input.session_id,'RTKX: the last answer of '+input.agent_type+(run?' left out these rows of the console:':' has rows that do not match:')+'\n'+left.slice(0,12).join('\n'),home)
    return null
  }
  const said=run?run.said:judge(report,file,{cwd:input.cwd,round:n});if(!said)return null
  rounds(key,{home})
  return hand?{hookSpecificOutput:{hookEventName:'PreToolUse',permissionDecision:'deny',permissionDecisionReason:said}}:{decision:'block',reason:said}
}
// One line with a request in a heavy conversation, at the only moment when it can still change who does the work.
// From an estimate on seven long conversations: starting empty costs about 40 thousand tokens of price, and each step then saves
// what the conversation would be read again for. Below 150 thousand tokens it seldom pays.
const FROM=150000,steps=n=>n>=300000?8:n>=220000?10:14
function nudge(input,{home}={}){
  if(input.agent_id||typeof input.transcript_path!=='string'||String(input.prompt??'').startsWith('/'))return null
  if(!ready(home).includes('rtkx-work'))return null
  const n=require('./transcript.cjs').context(input.transcript_path);if(!(n>=FROM))return null
  return 'RTKX: this conversation holds '+Math.round(n/1000)+' thousand tokens and every step reads them again. If this request takes over '+steps(n)+' steps and its goal fits a brief, give it whole to the agent rtkx-work and do not redo what it did. A question that needs much reading goes to rtkx-read. A small change: do it here.'
}
// What this request has already read into the conversation. Past 25 thousand tokens it is told once, so that the rest of the
// reading can go to the cheap reader without depending on anybody remembering it. One small line for each reply.
const MUCH=25000,meterFile=(home,session)=>path.join(home??os.homedir(),'.rtkx','reads','m-'+require('node:crypto').createHash('sha256').update(String(session)).digest('hex').slice(0,16))
function said(r){
  if(typeof r==='string')return r.length
  if(Array.isArray(r))return r.reduce((n,c)=>n+(c?.type==='text'?c.text?.length??0:0),0)
  return (r?.stdout?.length??0)+(typeof r?.file?.content==='string'?r.file.content.length:0)
}
function meter(input,{home}={}){
  if(input.agent_id||!input.session_id)return null
  const n=Math.round(said(input.tool_response)/3);if(n<300)return null
  const f=meterFile(home,input.session_id);let old='';try{old=fs.readFileSync(f,'utf8')}catch{}
  if(old.includes('told'))return null
  const all=old.split('\n').reduce((a,x)=>a+(+x||0),n)
  if(all<MUCH||!ready(home).includes(READ)){fs.mkdirSync(path.dirname(f),{recursive:true,mode:0o700});fs.appendFileSync(f,n+'\n',{mode:0o600});return null}
  fs.writeFileSync(f,'told',{mode:0o600})
  return 'RTKX: this request has read '+Math.round(all/1000)+' thousand tokens into the conversation, and every step reads them again. What is still only to be understood: ask rtkx-read, several questions in one. What will be edited: ask for the function by name.'
}
const newRequest=(session,{home}={})=>fs.rmSync(meterFile(home,session),{force:true})
module.exports={NAMES,READ,TEST,text,ran,tried,guarded,late,folder,ready,received,check,judge,stop,nudge,steps,meter,newRequest,transcript,kin,leaf,FROM}
