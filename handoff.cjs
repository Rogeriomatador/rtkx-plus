'use strict'
// The end of the last work in a folder, for the conversation that starts after it. Nothing is written by the model and nothing is
// kept apart: it comes, word for word, from the file that Claude Code already keeps of that conversation.
const fs=require('node:fs'),path=require('node:path')
const EDITS=/^(?:Edit|Write|MultiEdit|NotebookEdit)$|__(?:multi_edit|script_edit|edit_script|create_script|write_file|edit_file)$/
const cut=(s,n)=>{s=s.replace(/\s+/g,' ').trim();return s.length>n?s.slice(0,n-1).replace(/\s+\S*$/,'')+'…':s}
// Only the end of a long file: the last job is there.
function tail(file,bytes=3145728){
  const fd=fs.openSync(file,'r');try{const size=fs.fstatSync(fd).size,b=Buffer.alloc(Math.min(bytes,size));fs.readSync(fd,b,0,b.length,size-b.length);const t=b.toString('utf8');return b.length<size?t.slice(t.indexOf('\n')+1):t}finally{fs.closeSync(fd)}
}
const words=c=>typeof c==='string'?c:Array.isArray(c)?c.filter(b=>b.type==='text').map(b=>b.text??'').join('\n'):''
function read(file,{root}={}){
  const asked=[],changed=new Map();let said='',cwd=null,worked=0
  for(const line of tail(file).split('\n')){
    if(!line)continue
    let e;try{e=JSON.parse(line)}catch{continue}
    if(e.isSidechain)continue
    cwd=e.cwd??cwd
    if(e.type==='user'&&!e.isMeta&&!e.isCompactSummary&&!e.toolUseResult){
      const t=words(e.message?.content).replace(/<(system-reminder|command-[\w-]+|local-command-[\w-]+|task-notification|ide_\w+)>[\s\S]*?<\/\1>/g,'').trim()
      if(t&&!/^\[Request interrupted|^This session is being continued|^Caveat:/.test(t)){asked.push(t);said=''}
    }
    if(e.type==='assistant')for(const b of Array.isArray(e.message?.content)?e.message.content:[]){
      if(b.type==='text'&&b.text.trim())said=b.text
      if(b.type!=='tool_use'||!EDITS.test(b.name))continue
      worked++;let f=b.input?.file_path??b.input?.target_file??b.input?.path??b.input?.script_path;if(typeof f!=='string')continue
      if(root&&path.isAbsolute(f)){const r=path.relative(root,f);if(!r.startsWith('..'))f=r.replaceAll('\\','/')}
      const n=changed.get(f)??0;changed.delete(f);changed.set(f,n+1)
    }
  }
  return {asked,changed:[...changed.keys()].reverse(),said,cwd,worked}
}
// The last conversation of this folder that changed something, up to two weeks old.
function last({home,root,skip,now=Date.now(),days=14}={}){
  const T=require('./transcript.cjs')
  for(const {file,at} of T.newest({home,project:root,days,now}).filter(x=>x.file!==skip).slice(0,4)){
    let r;try{r=read(file,{root})}catch{continue}
    if(r.worked||r.said.length>200)return {...r,at,file}
  }
  return null
}
function note(r,{full=false}={}){
  const n=full?3:1,day=new Date(r.at).toISOString().slice(0,10),k=full?12:8
  // The end of the last answer tells what is left; its beginning tells what was done.
  const said=r.said.replace(/```[\s\S]*?```/g,' ').trim(),done=full?cut(said,1800):said.length<=520?cut(said,520):cut(said,300)+' […] '+said.slice(-200).replace(/^\S*\s/,'').replace(/\s+/g,' ').trim()
  return ['RTKX: end of the last work in this folder ('+day+'), a record and not a request. Use it only if the person goes on with it; check the exact code before you change it.',
    r.asked.length?'Asked: '+r.asked.slice(-n).map(a=>cut(a,full?400:200)).join(' / '):'',
    r.changed.length?'Changed: '+r.changed.slice(0,k).join(', ')+(r.changed.length>k?' and '+(r.changed.length-k)+' more':''):'',
    done?'Answered: '+done:''].filter(Boolean).join('\n')
}
function command(argv,{home,root=process.cwd()}={}){
  if(argv.some(a=>a!=='--json'))throw Error('rtkx last [--json]')
  const r=last({home,root});if(!r)return 'Nenhum trabalho recente nesta pasta.\n'
  return (argv.length?JSON.stringify({at:new Date(r.at).toISOString(),asked:r.asked.slice(-3),changed:r.changed,answered:r.said},null,1):note(r,{full:true}))+'\n'
}
module.exports={read,last,note,command}
