'use strict'
const fs=require('node:fs'),path=require('node:path')
const {tools}=require('./demo-server.cjs')
function createDemo(dir,{profiles=false,hybrid=false}={}){
  // Exclusive new directory; never overwrite existing policy.
  const root=path.resolve(dir);fs.mkdirSync(root,{mode:0o700})
  const write=(f,v)=>fs.writeFileSync(path.join(root,f),JSON.stringify(v,null,2)+'\n',{flag:'wx',mode:0o600})
  write('catalog.json',{tools})
  write('routes.json',{servers:[{id:'demo',catalog:'catalog.json',launch:[process.execPath,require.resolve('./demo-server.cjs')]}]})
  write('policy.json',{manifest:'routes.json',...(hybrid?{hybrid:true}:{}),...(profiles||hybrid?{profiles:[{id:'read',title:'Somente leitura',description:'Consultar status fictício.',options:['status']},{id:'work',title:'Simulação de desenvolvimento',description:'Consultar e propor mudanças fictícias; alterações ainda exigem aprovação.',options:['status','preview']}]}:{}),options:[
    {id:'status',title:'Consultar projeto',description:'Exibir status fictício. Nenhuma alteração.',actions:[{id:'check',server:'demo',tool:'status',description:'Consultar status de demonstração',mode:'auto-read',fixedArguments:{}}]},
    {id:'preview',title:'Simular alteração',description:'Prévia fictícia, com aprovação local. Não grava arquivos.',actions:[{id:'show',server:'demo',tool:'preview',description:'Mostrar a alteração proposta',mode:hybrid?'plan':'ask'}]}
  ]})
  return path.join(root,'policy.json')
}
if(require.main===module){try{if(process.argv.length!==3&&!(process.argv.length===4&&['--profiles','--hybrid'].includes(process.argv[3])))throw Error('Use node gateway/demo.cjs NEW_DIRECTORY [--profiles|--hybrid]');console.log(createDemo(process.argv[2],{profiles:process.argv[3]==='--profiles',hybrid:process.argv[3]==='--hybrid'}))}catch(e){console.error(e.message);process.exitCode=1}}
module.exports={createDemo}
