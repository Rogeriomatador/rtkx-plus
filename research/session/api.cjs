'use strict'
// Local stand-in for the Messages API. It records what the client sends and plays a fixed list of replies.
// There is no model here: it shows what a model would receive, never what a model would decide.
const http=require('node:http'),zlib=require('node:zlib'),{spawn}=require('node:child_process')
function start(used={}){
  const seen=[]
  let script=[]
  const server=http.createServer((req,res)=>{
    const chunks=[]
    req.on('data',c=>chunks.push(c)).on('end',()=>{
      const raw=Buffer.concat(chunks),json=(code,x)=>{res.writeHead(code,{'content-type':'application/json'});res.end(JSON.stringify(x))}
      let body={}
      try{body=JSON.parse((req.headers['content-encoding']==='gzip'?zlib.gunzipSync(raw):raw).toString()||'{}')}catch{}
      if(!req.url.startsWith('/v1/messages')||req.url.includes('count_tokens'))return json(200,{input_tokens:10})
      seen.push(body)
      // Titles and summaries of the client itself carry few or no tools and must not use up the script.
      const next=(body.tools??[]).length>3||/<summary>|compact/i.test(JSON.stringify(body.messages?.at(-1)??''))?script.shift()??{text:'ok'}:{text:'ok'}
      const content=[].concat(next).map((c,i)=>c.text!==undefined?{type:'text',text:c.text}:{type:'tool_use',id:'toolu_'+seen.length+'_'+i,name:c.name,input:c.input})
      const stop=content.some(b=>b.type==='tool_use')?'tool_use':'end_turn',usage={input_tokens:10,output_tokens:5,cache_creation_input_tokens:0,cache_read_input_tokens:0,...used}
      const message={id:'msg_'+seen.length,type:'message',role:'assistant',model:body.model,stop_sequence:null,usage}
      if(!body.stream)return json(200,{...message,content,stop_reason:stop})
      res.writeHead(200,{'content-type':'text/event-stream'})
      const send=(type,data)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...data})+'\n\n')
      send('message_start',{message:{...message,content:[],stop_reason:null}})
      content.forEach((b,index)=>{
        const tool=b.type==='tool_use'
        send('content_block_start',{index,content_block:tool?{...b,input:{}}:{type:'text',text:''}})
        send('content_block_delta',{index,delta:tool?{type:'input_json_delta',partial_json:JSON.stringify(b.input)}:{type:'text_delta',text:b.text}})
        send('content_block_stop',{index})
      })
      send('message_delta',{delta:{stop_reason:stop,stop_sequence:null},usage:{output_tokens:5}})
      send('message_stop',{});res.end()
    })
  })
  return new Promise(done=>server.listen(0,'127.0.0.1',()=>done({url:'http://127.0.0.1:'+server.address().port,seen,play(list){script=[...list]},close:()=>server.close()})))
}
// One `claude -p` run. Windows needs the .cmd launcher, which only a shell starts; no argument here comes from outside.
function claude({cwd,args,prompt,env=process.env,timeout=600000,bin=process.env.CLAUDE_BIN||'claude'}){
  return new Promise(done=>{
    const p=spawn(bin,['-p',...args],{cwd,env,stdio:['pipe','pipe','pipe'],windowsHide:true})
    let out='',err=''
    p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d)
    const timer=setTimeout(()=>p.kill(),timeout)
    p.on('error',e=>{err+=e.message}).on('close',code=>{clearTimeout(timer);done({code,out,err})})
    p.stdin.on('error',()=>{}).end(prompt)
  })
}
module.exports={start,claude}
