'use strict'
// Fixed public synthetic data only. No user files, usage databases, IDs or environment details.
const {fitSearch,unpackSearch,tokenCount}=require('./context-governor.cjs')
const {isDeepStrictEqual}=require('node:util')
const {publishIssue}=require('./contribute.cjs')
function report(){
  const cases=[
    ['repeated-path',Array.from({length:60},(_,i)=>({file:'src/modules/synthetic-example.luau',line:i+1,preview:'synthetic match '+i}))],
    ['distinct-paths',Array.from({length:30},(_,i)=>({file:'src/example-'+i+'.js',line:1,preview:'synthetic match '+i}))],
    ['unicode-paths',Array.from({length:30},(_,i)=>({file:'exemplo/日本語-'+Math.floor(i/10)+'.lua',line:i+1,preview:'ação sintética '+i}))],
    ['empty',[]]
  ]
  const results=cases.map(([name,hits])=>{
    const source={hits,files:new Set(hits.map(x=>x.file)).size,bytes:0,skipped:0,complete:true,reason:null,offset:0}
    const r=fitSearch(source,32768)
    const page=JSON.parse(r.text)
    if(r.omitted||!page.complete||!isDeepStrictEqual(unpackSearch(page),hits))throw Error('Benchmark verification failed: '+name)
    const baseline=tokenCount(JSON.stringify({...source,omittedByBudget:0}))
    if(baseline!==r.baselineTokens||r.tokens>baseline)throw Error('Inconsistent benchmark: '+name)
    return {case:name,hits:hits.length,baselineTokens:baseline,replyTokens:r.tokens,savedTokens:baseline-r.tokens,format:r.format}
  })
  return {schema:'rtkx-public-synthetic-v1',version:require('./package.json').version,encoding:'o200k_base',scope:'reply text only; identical synthetic hits; no model cost',cases:results}
}
function preview(){
  const data=report()
  return ['Benchmark público · '+data.schema,'Resultado sintético reproduzível; enviado voluntariamente pelo autor desta issue. Não contém arquivos, histórico, identificadores de instalação ou uso real.\n\n~~~json\n'+JSON.stringify(data,null,2)+'\n~~~\n\nRevisão: reproduzir com a mesma revisão do código antes de aceitar. Não contar como economia real de agentes.']
}
function command(args=[],publish=publishIssue,log=console.log){
  if(args.length>1||(args.length&&args[0]!=='--submit'))throw Error('Use rtkx community-bench [--submit]')
  const [title,body]=preview()
  if(!args.length){log(title+'\n'+body+'\n\nPrévia local. Se desejar publicar com sua conta GitHub, rode novamente com --submit.');return}
  publish(title,body)
}
module.exports={report,preview,command}
