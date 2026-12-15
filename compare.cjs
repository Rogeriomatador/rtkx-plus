'use strict'
// Local comparison only. No original text, path or Studio identifier is printed.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const enc=require('js-tiktoken').getEncoding('o200k_base')
const tokens=s=>enc.encode(s,[],[]).length
const [report,script,needle]=process.argv.slice(2)
const {BASE_CLI,STUDIOPATH,TREE_QUERY}=process.env
const originals=new Map(),expected=new Map()
const lines=s=>s.match(/[^\n]*\n|[^\n]+$/g)||[]
const params=['mcp','--file',report,'--file',script]
if(STUDIOPATH)params.push('--studio',STUDIOPATH)
async function compare(mode) {
  const old=mode==='0.2', previous=mode==='0.3', compact=mode==='compact'||previous||mode==='0.5'
  const cli=mode==='0.5'?process.env.CLI5:old?BASE_CLI:previous?process.env.PREV_CLI:path.join(__dirname,'rtkx.cjs')
  const client=new Client({name:'comparison',version:'1'})
  const totals={mode}
  try{
    await client.connect(new StdioClientTransport({command:process.execPath,
      args:[cli,...params,...(compact?['--tools','compact']:[])]}))
    const version=client.getServerVersion().version
    assert.equal(version,mode==='0.5'?'0.5.0':old?'0.2.0':previous?'0.3.0':require('./package.json').version)
    let cost=0,luauStart
    async function call(op,args,measure=true) {
      const req=compact?{name:'rtkx',arguments:{op,...args}}:{name:op,arguments:args}
      const res=await client.callTool(req)
      if(res.isError) throw Error(res.content[0].text)
      const text=res.content[0].text
      if(measure)cost+=tokens(JSON.stringify(req))+tokens(text)
      return text
    }
    totals.tools=tokens(JSON.stringify((await client.listTools()).tools))
    async function task(label,op,input,n,answer,source) {
      cost=0
      const view=await call(op,{...input,...(old?{limit:1}:{take:n})})
      const id=view.split(' ')[0]
      assert.ok(/^[a-f0-9]{16}$/.test(id),'Need a large indexed sample')
      const start=old?Number(view.split('\n').at(-1).split(' ')[0]):Number(view.match(/ rows (\d+)-\d+\n/)[1])
      const detail=old?await call('recall',{id,start,end:start+n-1}):view.slice(view.indexOf('\n')+1)
      totals[label]=cost
      const raw=await call('recall',{id,format:'raw'},false)
      if(source)assert.ok(raw===fs.readFileSync(source,'utf8'))
      if(!originals.has(label))originals.set(label,raw)
      assert.ok(raw===originals.get(label),'Source drifted between runs')
      const target=answer(raw)
      assert.ok(target && detail===target,'Incorrect retrieval: '+label)
      if(!expected.has(label))expected.set(label,detail)
      assert.ok(detail===expected.get(label),'Result drifted between versions')
      if(label==='luau')luauStart=start
      return id
    }
    const id=await task('blender','capture',{file:'f1',query:'Coral'},1,raw=>{
      const item=JSON.parse(raw).objects_shown.find(x=>x.name==='Box_087')
      assert.equal(item.mesh.faces,6)
      assert.equal(item.evaluated.faces,96)
      return JSON.stringify(item)
    },report)
    cost=0
    // Both refresh the file. Version 0.2 can compare the id without a second recall.
    const refreshed=await call('capture',old?{file:'f1',query:'Coral',limit:1}:{file:'f1',since:id})
    assert.equal(refreshed.split(' ')[0],id)
    if(!old) assert.match(refreshed,/unchanged/)
    const repeat=cost
    const luauId=await task('luau','capture',{file:'f2',query:needle},40,raw=>{
      const source=lines(raw),i=source.findIndex(s=>s.includes('function '+needle+'('))
      assert.ok(i>=0&&i+40<=source.length)
      return source.slice(i,i+40).join('')
    },script)
    let batch=null
    if(process.env.ANCHORS_JSON) {
      const queries=JSON.parse(process.env.ANCHORS_JSON)
      const source=lines(originals.get('luau'))
      const starts=queries.map(q=>source.findIndex(s=>s.includes(q))+1)
      assert.ok(starts.every(n=>n>0 && n+19<=source.length))
      cost=0
      if(old) {
        for(const [i,query] of queries.entries()){
          const result=await call('search',{id:luauId,query,limit:1})
          const start=Number(result.split('\n').at(-1).split(' ')[0])
          assert.equal(start,starts[i])
          assert.ok(await call('recall',{id:luauId,start,end:start+19})===source.slice(start-1,start+19).join(''))
        }
      } else {
        const reuse=!previous&&!process.env.NO_REUSE
        const prior=luauStart+'-'+(luauStart+39)
        const result=await call('search',{id:luauId,query:queries,take:20,...(reuse?{prior}:{})})
        assert.ok(result.includes('anchors='+JSON.stringify(starts)))
        const restored=new Map()
        if(reuse){
          const cached=lines(expected.get('luau'))
          const spans=JSON.parse(result.split(' reuse=')[1].split('\n')[0])
          for(const [start,end] of spans){
            assert.ok(start>=luauStart&&end<luauStart+40)
            for(let i=start;i<=end;i++)restored.set(i,cached[i-luauStart])
          }
        }
        for(const m of result.matchAll(/^\[(\d+):(\d+)\]\n/gm)){
          const start=+m[1],end=+m[2]
          const body=lines(result.slice(m.index+m[0].length))
          for(let i=start;i<=end;i++)restored.set(i,body[i-start])
        }
        for(const n of starts)for(let i=n;i<n+20;i++)assert.ok(restored.get(i)===source[i-1],'Missing exact row')
      }
      batch=cost
    }
    if(STUDIOPATH) {
      cost=0
      const {studios}=JSON.parse(await call('studio',{source:'list_roblox_studios'}))
      const available=studios.filter(s=>s.mode==='Edit'&&(!process.env.STUDIO_ID||s.id===process.env.STUDIO_ID))
      assert.equal(available.length,1)
      totals.discovery=cost
      const studio_id=available[0].id
      await task('tree','studio',{source:'search_game_tree',params:{studio_id,datamodel_type:'Edit',max_depth:6,head_limit:200,instance_type:'ModuleScript'},query:TREE_QUERY},1,
        raw=>JSON.stringify(JSON.parse(raw.slice(raw.indexOf('['))).find(x=>x.fullPath===TREE_QUERY)))
      await task('source','studio',{source:'script_read',params:{studio_id,target_file:'game.'+TREE_QUERY},query:'function'},40,raw=>{
        const rows=lines(raw),i=rows.findIndex(s=>/→\s*(?:local\s+)?function\s+[\w.:]+/.test(s))
        assert.ok(i>=0&&i+40<=rows.length)
        return rows.slice(i,i+40).join('')
      })
    }
    const sum=Object.values(totals).slice(1).reduce((a,b)=>a+b,0)
    const instructions=tokens(client.getInstructions()||'')
    return {...totals,sum,repeat,batch,all:sum+repeat+batch,instructions,withInstructions:sum+repeat+batch+instructions}
  }finally{await client.close()}
}
async function main(){
  const results=[]
  const modes=process.env.CLI5?['0.5','compact']:[...(BASE_CLI?['0.2']:[]),...(process.env.PREV_CLI?['0.3']:[]),'full','compact']
  for(const mode of modes)results.push(await compare(mode))
  const raw=Object.fromEntries([...originals].map(([k,v])=>[k,tokens(v)]))
  console.log('Raw texts',raw,'total',Object.values(raw).reduce((x,y)=>x+y,0))
  console.table(results)
}
main()
