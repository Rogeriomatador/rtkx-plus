'use strict'
// Builds one isolated folder per run for the task trial. Deterministic, except for the folder name.
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'../..')
const tasks={
  bug:'Na pasta {dir}/proj, a paginação da busca está errada: projectFind(ws, texto, 10, 20) devolve nextOffset 10 quando ainda há resultados, e deveria devolver 30. Encontre a causa e corrija o código. Mude só o necessário. Responda com o arquivo e a linha corrigida.',
  values:'Na pasta {dir}/proj, leia o código e responda só com um objeto JSON com estes campos: "stableNode" (expressão que a função stableNode devolve quando nenhuma pasta do PATH serve), "projectFind" (maior limit aceito pela função projectFind), "parseRanges" (quantidade máxima de intervalos aceitos pela função parseRanges), "automaticRoot" (nome da variável de ambiente que a função automaticRoot consulta antes de usar cwd).',
  log:'O arquivo {dir}/build.log é a saída de um build que falhou. Encontre a causa raiz, não as falhas em cascata. Responda só com um objeto JSON com os campos "module" (módulo que falhou primeiro), "key" (nome da chave citada) e "got" (tamanho encontrado, número).',
  usages:'Na pasta {dir}/proj, liste todos os arquivos que carregam o módulo bounded-file.cjs com require. Responda só com um array JSON de caminhos relativos a proj, em ordem alfabética.'
}
function log(){
  const out=[],mods=['Audio','Camera','Cards','Chat','Effects','Lobby','Matchmaking','Music','Passes','Physics','Quests','Ranking','Shop','Skins','Trading','World']
  for(let i=0;i<3600;i++){
    const m=mods[(i*7)%mods.length],t='12:'+String(Math.floor(i/60)%60).padStart(2,'0')+':'+String(i%60).padStart(2,'0')
    if(i===2217)out.push(t+' ERROR Inventory: DataStore key "inventory_v7_player_season_snapshot_with_equipped_items_2026" has 62 characters, limit is 50')
    else if(i>2217&&i%97===0)out.push(t+' ERROR '+m+': dependency Inventory not loaded')
    else if(i%211===0)out.push(t+' WARN '+m+': asset cache miss, retry succeeded after 1 error')
    else if(i%53===0)out.push(t+' INFO '+m+': tests finished, 0 errors, '+(i%9+3)+' passed')
    else out.push(t+' INFO '+m+': compiled chunk '+i+' in '+((i*13)%90+4)+' ms')
  }
  out.push('12:59:59 ERROR Build failed with 15 errors. See above.')
  return out.join('\n')+'\n'
}
function build(dir,task){
  if(!Object.hasOwn(tasks,task))throw Error('Unknown task')
  fs.mkdirSync(dir,{recursive:true})
  if(task==='log')fs.writeFileSync(path.join(dir,'build.log'),log(),{flag:'wx'})
  else for(const sub of ['','gateway','scripts']){
    fs.mkdirSync(path.join(dir,'proj',sub),{recursive:true})
    for(const f of fs.readdirSync(path.join(root,sub)))if(f.endsWith('.cjs')&&!f.includes('.test.')){
      let s=fs.readFileSync(path.join(root,sub,f),'utf8')
      if(task==='bug'&&f==='project-search.cjs'){
        const good='result.nextOffset=offset+hits.length'
        if(s.split(good).length!==2)throw Error('Fixture anchor changed')
        s=s.replace(good,'result.nextOffset=hits.length')
      }
      fs.writeFileSync(path.join(dir,'proj',sub,f),s,{flag:'wx'})
    }
  }
  return tasks[task].replaceAll('{dir}',dir)
}
const list=(dir,sub='')=>fs.readdirSync(path.join(dir,sub),{withFileTypes:true}).flatMap(e=>e.isDirectory()?list(dir,sub+e.name+'/'):[sub+e.name])
function answer(text){
  const at=text.search(/[[{]/)
  for(let end=text.length;end>at&&at>=0;end--)try{return JSON.parse(text.slice(at,end))}catch{}
  return null
}
function grade(dir,task,text){
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),a=answer(text)
  if(task==='log')return a?.module==='Inventory'&&a.key==='inventory_v7_player_season_snapshot_with_equipped_items_2026'&&Number(a.got)===62
  if(task==='values')return String(a?.stableNode).trim()==='process.execPath'&&Number(a.projectFind)===100&&Number(a.parseRanges)===32&&/^(?:process\.env\.|env\.)?CLAUDE_PROJECT_DIR$/.test(a.automaticRoot)
  if(task==='usages'){
    const expected=list(path.join(dir,'proj')).filter(f=>/require\(['"][^'"]*bounded-file\.cjs['"]\)/.test(fs.readFileSync(path.join(dir,'proj',f),'utf8'))).sort()
    return Array.isArray(a)&&same([...a].sort(),expected)
  }
  // The edited file must equal the original source: a wider edit is a failure too, unless behavior is right and only this file changed.
  const changed=list(path.join(dir,'proj')).filter(f=>fs.readFileSync(path.join(dir,'proj',f),'utf8')!==fs.readFileSync(path.join(root,f),'utf8'))
  if(changed.length===0)return true
  if(!same(changed,['project-search.cjs']))return false
  const os=require('node:os'),ws=fs.mkdtempSync(path.join(os.tmpdir(),'trial-'))
  try{
    fs.writeFileSync(path.join(ws,'a.txt'),'needle\n'.repeat(60))
    const {projectFind}=require(path.join(dir,'proj','project-search.cjs')),{workspace}=require(path.join(root,'workspace.cjs'))
    return projectFind(workspace(ws),'needle',10,20).nextOffset===30&&projectFind(workspace(ws),'needle',10).nextOffset===10
  }finally{fs.rmSync(ws,{recursive:true,force:true})}
}
module.exports={tasks,build,grade,answer}
if(require.main===module)console.log(build(path.resolve(process.argv[2]),process.argv[3]))
