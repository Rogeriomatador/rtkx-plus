'use strict'
const {spawnSync}=require('node:child_process')
function registration(client,flags){
  if(!['claude','codex'].includes(client))throw Error('Use rtkx setup claude or rtkx setup codex')
  const config=JSON.parse(require('./rtkx.cjs').run(['config','--tools','compact',...flags]))
  const {command,args}=config.mcpServers.rtkx
  const argv=client==='claude'?['mcp','add','--scope','user','--transport','stdio','rtkx']:['mcp','add','rtkx']
  return [client,[...argv,'--',command,...args]]
}
function setup([client,...flags]){
  const [program,argv]=registration(client,flags)
  const result=spawnSync(program,argv,{stdio:'inherit',shell:false,windowsHide:true})
  // Desktop users often have no claude or codex program on PATH; Windows also hides .cmd launchers.
  if(['ENOENT','EINVAL'].includes(result.error?.code))return require('./install.cjs').command([client,...flags])
  if(result.error)throw Error(result.error.message+'. Use rtkx config --tools compact with your source flags instead.')
  if(result.status!==0)throw Error('Registration failed. Review the existing MCP entry and CLI output.')
  console.log('Abra uma nova sessão e diga “Conecte ao RTKX Plus”.')
}
module.exports={registration,setup}
