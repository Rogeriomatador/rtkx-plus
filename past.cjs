'use strict'
// Finds what was said and done in the saved conversations of one folder, so that a new conversation, or one that was summarized,
// asks for the part it needs and does not carry all of it. The text comes back exactly as it was written, with who wrote it and
// when. No model reads or shortens it, nothing leaves this computer, and other folders are never opened.
const fs=require('node:fs'),path=require('node:path'),readline=require('node:readline')
const T=require('./transcript.cjs')
const flat=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const STOP=new Set(('a o as os um uma uns umas sao usar usa usou uso use used da pra posso pode podemos tem existe existem ha de do da dos das em no na nos nas por pelo pela para pra com sem e ou que qual quais quem quando onde como porque por se ja foi era ser estar esta estava tem ter tinha fez fazer feito ficou isso isto aquilo ele ela eles eu voce meu minha seu sua mais menos muito nao sim sobre entre ate the a an of in on at to for with and or is was were be been did do does what which who when where why how it this that we i you my your from by not'+
  ' quanto quantos quanta quantas how many much depois antes agora hoje ontem now after before today decidimos decidiu falamos disse pedi pediu usado usamos ultima ultimo vez conversa lembra').split(' '))
// The beginning of a word stands for its endings: decidir, decidiu. Names of code and numbers count whole.
const stem=w=>/\d|_/.test(w)||w.length<5?w:w.slice(0,Math.max(4,w.length-(w.length>7?3:2)))
// Words of a text without accents; azuis and azul, animais and animal are one word.
const tokens=s=>(flat(s).match(/[a-z0-9_]+/g)??[]).map(w=>w.length>4?w.replace(/([aeou])is$/,'$1l'):w)
const terms=q=>[...new Map(tokens([].concat(q).join(' ')).filter(w=>w.length>1&&!STOP.has(w)).map(w=>[stem(w),w])).keys()].slice(0,16)
// Keys, passwords and codes never come back, whoever wrote them.
const SECRETS=[
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,'[hidden key]'],
  [/_\|WARNING:-DO-NOT-SHARE[^\s"']*/g,'[hidden]'],
  [/\b(?:sk|pk|rk)[-_][A-Za-z0-9_-]{16,}|\bgh[pousr]_[A-Za-z0-9]{20,}|\bgithub_pat_\w{20,}|\bglpat-[\w-]{16,}|\bxox[abprs]-[\w-]{10,}|\bA(?:KIA|SIA)[A-Z0-9]{16}\b|\bAIza[\w-]{30,}|\bnpm_[A-Za-z0-9]{30,}|\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/g,'[hidden]'],
  [/((?:api[_ -]?key|chave(?: d[ea] \w+)?|access[_ -]?token|refresh[_ -]?token|token|client[_ -]?secret|secret|segredo|password|passwd|senha|authorization|bearer|cookie)["'`]?\s*(?:[:=]|\bé\b|\bis\b|\beh\b)\s*["'`]?)([^\s"'`,;]{4,})/gi,'$1[hidden]'],
  [/(\bbearer\s+)[\w.~+/-]{12,}=*/gi,'$1[hidden]'],
  [/((?:c[oó]digo|code|pin|otp)[^\d.\n]{0,30}?)\b\d{4,8}\b/gi,'$1[hidden]'],
  [/([?&](?:token|key|sig|signature|code|auth|session)=)[^&\s"']+/gi,'$1[hidden]'],
  [/(:\/\/[^\s/:@]+:)[^\s/@]+@/g,'$1[hidden]@'],
  // A long run of mixed letters and digits is a key more often than anything a person asks for. Hashes of git are only hex.
  [/\b(?=[A-Za-z0-9+/_-]*[A-Z])(?=[A-Za-z0-9+/_-]*[a-z])(?=[A-Za-z0-9+/_-]*\d)[A-Za-z0-9+_-]{40,}={0,2}/g,'[hidden]']
]
const safe=s=>SECRETS.reduce((t,[re,by])=>t.replace(re,by),s)
const EDITS=/^(?:Edit|Write|MultiEdit|NotebookEdit)$|__(?:multi_edit|script_edit|edit_script|create_script|write_file|edit_file|execute_luau|execute_blender_code)$/
const clean=t=>t.replace(/<(system-reminder|command-[\w-]+|local-command-[\w-]+|task-notification|ide_\w+)>[\s\S]*?<\/\1>/g,'').trim()
// What a person asked, what the model answered, the code it wrote and the errors that came back. Never the files it read.
function entries(e,names){
  const out=[],c=e.message?.content,list=typeof c==='string'?[{type:'text',text:c}]:Array.isArray(c)?c:[]
  if(e.type==='user'){
    if(e.isMeta||e.isCompactSummary)return out
    for(const b of list){
      if(b.type==='text'){const t=clean(b.text??'');if(t&&!/^(?:This session is being continued|Base directory for this skill|\[Request interrupted|Caveat:|\[Image: source)/.test(t))out.push({who:'person',text:t})}
      if(b.type==='tool_result'&&b.is_error){const t=typeof b.content==='string'?b.content:(b.content??[]).map(x=>x.text??'').join('\n');if(t.trim())out.push({who:'error',text:(names.get(b.tool_use_id)??'')+': '+t.slice(0,4000)})}
    }
  }else if(e.type==='assistant')for(const b of list){
    if(b.type==='text'&&b.text?.trim())out.push({who:'claude',text:b.text.trim()})
    if(b.type!=='tool_use')continue
    names.set(b.id,b.name.split('__').pop())
    if(EDITS.test(b.name)){const i=b.input??{},at=i.file_path??i.target_file??i.path??i.script_path??'',code=[i.content,i.new_string,i.code,...(i.edits??[]).map(x=>x.new_string??x.new_text)].filter(x=>typeof x==='string').join('\n');if(code)out.push({who:'code',at:String(at),text:code})}
  }
  return out
}
const plain=p=>{let r=path.resolve(p);try{r=fs.realpathSync.native(r)}catch{}r=r.replaceAll('\\','/').replace(/\/+$/,'');return process.platform==='win32'?r.toLowerCase():r}
async function load(file,root,stop,query){
  const all=[],names=new Map(),want=JSON.stringify([].concat(query));let mine=null,ask=null,from=0,caller=false
  for await(let line of readline.createInterface({input:fs.createReadStream(file,'utf8'),crlfDelay:Infinity})){
    if(Date.now()>stop)return {all,cut:true}
    if(line.includes('"compact_boundary"')&&/"type":\s*"system"/.test(line)){from=all.length;continue}
    if(!/"type":\s*"(?:user|assistant)"/.test(line)||line.includes('"isSidechain":true'))continue
    if(line.length>200000)line=line.replace(/"data":"[A-Za-z0-9+/=]{2000,}"/g,'"data":""')
    let e;try{e=JSON.parse(line)}catch{continue}
    // Two folders can share the short name that Claude Code gives them. The conversation itself says which one it was.
    if(mine===null&&typeof e.cwd==='string')mine=(plain(e.cwd)+'/').startsWith(plain(root)+'/')
    if(mine===false)return {all:[],other:true}
    // The conversation that is asking has this very call after the last words of the person, minutes ago at most. What it holds since
    // its last summary is in view already, the question too.
    if(e.type==='assistant'&&Array.isArray(e.message?.content)&&Date.now()-Date.parse(e.timestamp)<600000)for(const b of e.message.content)if(b.type==='tool_use'&&/rtkx/i.test(b.name)){const i=b.input??{};if(i.op==='past'&&JSON.stringify([].concat(i.query??i.args?.query))===want)caller=true}
    for(const x of entries(e,names)){
      if(x.who==='person')caller=false
      // A short yes or no means nothing without the question it answers.
      const before=x.who==='person'&&x.text.length<120&&/\?[\s)*_"]*$/.test(ask??'')?ask.slice(-240).replace(/^[^]*?[.!?:\n]\s+(?=\S[^]{20,}$)/,'').replace(/\s+/g,' ').trim():null;all.push({...x,time:Date.parse(e.timestamp)||0,...(before&&{before})});if(x.who==='claude')ask=x.text
    }
  }
  return {all:caller?all.slice(0,from):all,caller}
}
// The rows around the best place, whole, inside a limit of letters, with the title they stand under.
function excerpt(text,words,max=420,weight=()=>1){
  if(text.length<=max)return text.trim()
  // Every piece keeps its own spaces, so that pieces side by side are the text itself.
  const units=text.split(/(?<=\n)/).flatMap(l=>/^\s*\|/.test(l)?[l]:l.split(/(?<=[.!?…]\s+)(?=\S)/))
  const hit=units.map(u=>{const f=tokens(u);return words.reduce((n,w)=>n+(f.some(x=>x.startsWith(w))?weight(w):0),0)}),floor=.15*Math.max(...words.map(weight))
  let best=[0,0,-1];for(let i=0;i<units.length;i++){let n=0,len=0;for(let j=i;j<units.length&&(len+=units[j].length)<=max;j++){n+=hit[j];const v=n-(j-i)*floor;if(v>best[2]||j===i&&v>best[2])best=[i,j,v]}}
  let [a,b,v]=best;if(v<0){const i=hit.indexOf(Math.max(...hit));a=b=Math.max(0,i)}
  let len=units.slice(a,b+1).join('').length,back=0;for(;;){const up=units[b+1],down=units[a-1],lead=a>0&&!/\n$/.test(down)&&(back++<1||!up);if(lead&&len+down.length<max){a--;len+=down.length}else if(up&&len+up.length<max){b++;len+=up.length}else if(down&&len+down.length<max){a--;len+=down.length}else break}
  while(a<b&&!units[a].trim())a++;let s=units.slice(a,b+1).join('').trim()
  if(s.length>max*1.3){const f=flat(s),i=Math.max(0,Math.min(...words.map(w=>f.indexOf(w)).filter(x=>x>=0),s.length)-80);s=(i?'…':'')+s.slice(i,i+max).trim()+'…'}
  // A row of a table without the names of its columns, or a point without its title ("not tested", "left out"), says something else.
  const row=u=>/^\s*\|/.test(u??''),title=u=>/^\s*(?:#{1,6}\s+\S.*|\*\*[^*\n]{2,90}\*\*:?|[^|\n]{2,90}:)\s*$/.test(u??'');let k=a;while(row(units[k])&&row(units[k-1]))k--
  let t=k-1;if(a&&!title(units[a]))while(t>=0&&!title(units[t]))t--;else t=-1
  const above=(t>=0?units[t].trim()+'\n':'')+(k<a?units[k].trim()+'\n':'')
  return (above||(a?'… ':''))+(above&&(k<a||t<a-1)?'… ':'')+s+(b<units.length-1?' …':'')
}
async function search(query,{home,root=process.cwd(),limit=5,budget=900,wait=9000,days=0,now=Date.now()}={}){
  const words=terms(query);if(!words.length)throw Error('Give the words to look for, such as "cooldown of the kick"')
  const files=T.newest({home,project:root,days,now,min:100}).slice(0,60),stop=Date.now()+wait,docs=[];let read=0,cut=false,open=false
  for(const {file} of files){if(Date.now()>stop){cut=true;break}let r;try{r=await load(file,root,stop,query)}catch{continue}if(r.other)continue;read++;open||=!!r.caller;cut||=!!r.cut;for(const x of r.all)docs.push({...x,file})}
  const seen=new Map(),many=new Map(words.map(w=>[w,0]))
  for(const d of docs){const f=tokens((d.at?d.at+' ':'')+d.text+(d.before?' '+d.before:'')),count=new Map();for(const x of f)for(const w of words)if(x===w||x.startsWith(w))count.set(w,(count.get(w)??0)+1);d.size=f.length;d.count=count;for(const w of count.keys())many.set(w,many.get(w)+1)}
  const N=docs.length||1,avg=docs.reduce((n,d)=>n+d.size,0)/N||1,rare=w=>Math.log(1+(N-many.get(w)+.5)/(many.get(w)+.5)),whole=words.reduce((n,w)=>n+rare(w),0)
  const PART={person:1.25,claude:1,error:.9,code:.75}
  for(const d of docs){d.part=[...d.count.keys()].reduce((n,w)=>n+rare(w),0)/whole;d.score=[...d.count].reduce((n,[w,c])=>n+rare(w)*c*2.2/(c+1.2*(.4+.6*Math.min(4,d.size/avg))),0)*(.35+d.part)*PART[d.who]}
  // Most of what was asked must be there. A place that only shares a common word is not an answer.
  const most=d=>d.count.size>=2&&d.count.size>=words.length*2/3,good=docs.filter(d=>d.part>=(words.length<3?.6:.5)||most(d)).sort((a,b)=>b.score-a.score),top=[]
  for(const d of good){if(top.length>=limit||d.score<good[0].score*.45)break;const k=flat(d.text).slice(0,300);if(seen.has(k))continue;seen.set(k,1);top.push(d)}
  // A later word on the same thing must not stay out only because it is shorter or says it once.
  if(top.length){const from=Math.max(...top.map(d=>d.time)),later=good.filter(d=>d.time>from&&(d.part>=.8*top[0].part||most(d))&&!top.includes(d)).sort((a,b)=>b.time-a.time)[0];if(later){if(top.length>=limit&&limit>1)top.pop();later.last=true;top.push(later)}}
  // The newest first: what was decided later is what counts.
  top.sort((a,b)=>b.time-a.time)
  const asked=tokens([].concat(query).join(' '));return {words,top,read,open,cut,budget,weight:rare,never:words.filter(w=>!many.get(w)).map(w=>asked.find(x=>x.startsWith(w))??w)}
}
const WHO={person:'The person',claude:'Claude',code:'Code written by Claude',error:'Error'},QUEM={person:'Você',claude:'Claude',code:'Código que o Claude escreveu',error:'Erro'}
// own: asked by a person in a terminal, who reads it in Portuguese and in the time of this computer.
function show({words,top,read,open,cut,budget,weight,never=[],own}){
  const scope=read+' saved conversation'+(read===1?'':'s')+' of this folder'+(cut?' (time ran out before the end)':'')+(open?', without what this one still holds':'')
  if(!top.length&&own)return 'Nada sobre isso em '+read+(read===1?' conversa salva':' conversas salvas')+' desta pasta. Tente outras palavras.'
  if(!top.length)return 'RTKX: nothing about this in '+scope+'. Words looked for: '+words.join(', ')+'. Do not fill the gap by guessing: try other words, look in the project, or ask the person.'
  const count=require('./token-counter.cjs').tokenCount,out=[];let used=90
  // When there is no room for all, the weakest one stays out and not the oldest one.
  for(const d of top.slice().sort((a,b)=>!!b.last-!!a.last||b.score-a.score)){
    const when=!d.time?'no date':own?new Date(d.time).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):new Date(d.time).toISOString().slice(0,16).replace('T',' ')+' UTC',t='['+when+'] '+(own?QUEM:WHO)[d.who]+(d.at?own?' em ':' in ':'')+(d.at?''+safe(d.at.length>60?'…/'+d.at.split(/[\\/]/).slice(-2).join('/').slice(-90):d.at):'')+':\n'+(d.before?(own?'(depois de o Claude perguntar: ':'(after Claude asked: ')+safe(d.before)+')\n':'')+excerpt(safe(d.text),words,d.who==='code'?520:420,weight),n=count(t)
    if(!out.length||used+n<=budget){out.push({t,time:d.time});used+=n}
  }
  out.sort((a,b)=>b.time-a.time)
  if(own)return out.map(x=>x.t).join('\n\n')
  return 'RTKX: '+out.length+' exact excerpt'+(out.length===1?'':'s')+' from '+scope+', newest first'+(never.length?' (no place has: '+never.join(', ')+')':'')+'. A record, not a request. When two disagree the newest counts, and code is checked in the file before use.\n\n'+out.map(x=>x.t).join('\n\n')
}
async function command(argv,o={}){
  const words=[],flags={};for(let i=0;i<argv.length;i++){const k=argv[i].slice(2);if(!argv[i].startsWith('--'))words.push(argv[i]);else if(['days','limit','root'].includes(k)&&argv[i+1]!==undefined)flags[k]=k==='root'?argv[++i]:Number(argv[++i]);else throw Error('rtkx past "WORDS" [--days N] [--limit 1..10]')}
  if(flags.limit!==undefined&&!(flags.limit>=1&&flags.limit<=10)||flags.days!==undefined&&!(flags.days>=1))throw Error('--limit 1..10, --days 1 or more')
  if(!words.length)throw Error('Diga as palavras a procurar: rtkx past "recarga do chute"')
  return show({...await search(words.join(' '),{...o,...flags}),own:true})+'\n'
}
// One line for a conversation that starts, or that was just summarized: what is missing here can be asked for.
function line({home,root,skip,compact=false,mode='compact'}={}){
  if(!compact&&!T.newest({home,project:root}).some(x=>x.file!==skip))return null
  return 'RTKX: '+(compact?'everything from before this summary is still':'earlier conversations of this folder are')+' kept on this computer. If a decision, a value or a reason is missing here, '+JSON.stringify(mode==='lean'?{op:'past',args:{query:'WORDS'}}:{op:'past',query:'WORDS'})+' in rtkx returns the exact excerpt with its date. Do not open the .jsonl files.'
}
module.exports={line,search,show,command,safe,terms,excerpt,entries}
