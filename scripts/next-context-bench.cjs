'use strict'
// Default: real o200k_base counter. --local-bytes is a separate diagnostic.
// No model or network. Request serialization matches compact MCP, with a stable
// synthetic snapshot ID. Tool definitions/transport/user+model tokens excluded.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {packTools,unpackTools}=require('../tool-catalog.cjs'),{findSkills}=require('../skill-index.cjs')
const {createSkillReuse}=require('../skill-reuse.cjs'),{workspace}=require('../workspace.cjs')
const bytes=process.argv.includes('--local-bytes'),count=bytes?Buffer.byteLength:require('../token-counter.cjs').tokenCount
const request=a=>count(JSON.stringify({name:'rtkx',arguments:a}))
const makeSchema=n=>({type:'object',properties:{query:{type:'string',description:'Search exact authorized local project content and preserve original line numbers; category '+n},limit:{type:'integer',minimum:1,maximum:50},filter:{type:'object',properties:{include:{type:'string'},exclude:{type:'string'}},additionalProperties:false}},required:['query'],additionalProperties:false})
const shapes={mixed:[0,1,0,2,1,0,3,1,2,3,0,4],uniform:Array(12).fill(0),unique:Array.from({length:12},(_,i)=>i),sparse:[0,1,2,3,4,5,0,6,7,8,9,10]}
const guidance='schemaTable lists shared input schemas; schemaRows are [index, tool without inputSchema] or [null, complete tool]. Restore inputSchema from the indexed table. Preserve all other fields.'
const skillGuidance='Only send since with a receipt and its full retained page in current context. unchanged:true means reuse that metadata only; read the selected skill body separately. If unavailable, omit since.'
const catalog=[]
for(const [scenario,shape] of Object.entries(shapes)){
  const tools=shape.map((n,i)=>({name:'search_'+String(i).padStart(2,'0'),description:'Search collection '+i,inputSchema:makeSchema(n),annotations:{readOnlyHint:true},custom:{locale:'pt-BR'}})),raw=JSON.stringify({tools})
  for(const cap of (bytes?[1500,16384]:[400,16384])){
    for(const groups of [false,true]){
      let offset=0,calls=0,requests=0,responses=0,decoded=[],dictPages=0
      const instructions=groups?count(guidance):0
      do{
        const args=offset?{op:'search',id:'sample-snapshot',view:groups?'tools-v2':'tools',query:'collection',offset,budgetTokens:cap}:{op:'capture',file:'catalog.json',view:groups?'tools-v2':'tools',query:'collection',budgetTokens:cap}
        const text=packTools(raw,'collection',cap,offset,undefined,true,'sample-snapshot',{groups,count}),page=JSON.parse(text)
        assert.ok(count(text)<=cap);decoded.push(...unpackTools(page));requests+=request(args);responses+=count(text);calls++;if(page.schemaTable)dictPages++
        offset=page.nextOffset
      }while(offset!==undefined)
      assert.deepEqual(decoded,tools)
      catalog.push({scenario,cap,strategy:groups?'v2':'v1',calls,requests,responses,instructions,dictPages,total:requests+responses+instructions})
    }
  }
}
const skills=[]
for(const scenario of ['one','many','header-change','forgotten','zero']){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-next-bench-'))
  try{
    const ws=workspace(root),n=scenario==='one'?1:5
    function write(i,description){const dir=path.join(root,'skills','check-'+i);fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'SKILL.md'),`---\nname: check-${i}\ndescription: ${description}\n---\nExact instructions for project evidence.\n`)}
    for(let i=0;i<n;i++)write(i,'Check project evidence and code quality; verify exact sources before edits.')
    const query=scenario==='zero'?'missing':'check',base={op:'capture',view:'skills',query,limit:5},v2={...base,view:'skills-verified'}
    let first
    for(const phase of ['cold','warm']){
      if(phase==='warm'&&scenario==='header-change')write(0,'Check project evidence and code quality; verify exact sources before editZ.')
      const full=JSON.stringify(findSkills(ws,base)),expected=JSON.parse(full)
      skills.push({scenario,phase,strategy:'ordinary',calls:1,requests:request(base),responses:count(full),instructions:0,total:request(base)+count(full),reused:false})
      if(phase==='cold')first={server:createSkillReuse({count,key:Buffer.alloc(32,7)})}
      const since=phase==='warm'&&scenario!=='forgotten'?first.page.receipt:undefined,args={...v2,...(since?{since}:{})}
      const text=first.server.query(ws,args,()=>request(args)-request(base)),page=JSON.parse(text)
      let restored
      if(page.unchanged){assert.ok(since);restored={...first.page};delete restored.receipt}
      else{restored={...page};delete restored.receipt;first.page=page}
      assert.deepEqual(restored,expected)
      const instructions=phase==='cold'?count(skillGuidance):0
      skills.push({scenario,phase,strategy:'verified',calls:1,requests:request(args),responses:count(text),instructions,total:request(args)+count(text)+instructions,reused:!!page.unchanged})
    }
  }finally{fs.rmSync(root,{recursive:true,force:true})}
}
console.log(JSON.stringify({unit:bytes?'utf8-bytes (not tokens)':'o200k_base',scope:'local simulated MCP payloads + new decoder guidance; excludes actual tool listing, transport, model output and provider billing',catalog,skills},null,2))
