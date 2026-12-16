'use strict'
const {tokenCount}=require('../token-counter.cjs')
const assert=require('node:assert/strict')
function fixtures(){
  const rows=Array.from({length:320},(_,i)=>({id:i,path:'src/arquivo-'+i+'.js',mode:i%7?'editar':'ler'}))
  return {
    short:'{"op":"recall","id":"abb32568a2e41271","start":78,"end":90}',
    source:rows.map(({id})=>'export function job'+id+'(event) { return process(event, '+id+') }\n').join(''),
    records:JSON.stringify(rows),
    multilingual:'Adaptação de contexto. 日本語. 서울. İstanbul. 💡 Ação de teste nº 2.\r\n'.repeat(160),
    dense4000:'x'.repeat(4000),
    dense8000:'x'.repeat(8000)
  }
}
function report(){
  const ref=require('js-tiktoken').getEncoding('o200k_base')
  const methods={reference:s=>ref.encode(s,[],[]).length,counter:tokenCount}
  const rounds=5
  const cases=[]
  for(const [name,text] of Object.entries(fixtures())){
    const repeats=name==='short'?1000:1
    const tokens=methods.reference(text)
    assert.equal(methods.counter(text),tokens)
    const ms={reference:[],counter:[]}
    for(let i=0;i<rounds;i++){
      const order=Object.keys(methods)
      if(i%2)order.reverse()
      for(const key of order){
        const count=methods[key],start=performance.now()
        let result
        for(let j=0;j<repeats;j++)result=count(text)
        ms[key].push(+((performance.now()-start)/repeats).toFixed(5))
        assert.equal(result,tokens)
      }
    }
    const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(rounds/2)]
    cases.push({name,bytes:Buffer.byteLength(text),tokens,repeats,
      referenceMs:median(ms.reference),counterMs:median(ms.counter),samplesMs:ms})
  }
  return {node:process.version,platform:process.platform,arch:process.arch,reference:'js-tiktoken 1.0.21',
    encoding:'o200k_base',rounds,warmups:1,unit:'median ms per call',cases}
}
if(require.main===module)console.log(JSON.stringify(report(),null,2))
module.exports={report,fixtures}
