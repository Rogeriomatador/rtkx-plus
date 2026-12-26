'use strict'
// Only local STDIO, exact reviewed policy. Do not accept arbitrary launch commands.
async function launch(args){
  if(args.length!==2)throw Error('Expected POLICY.json and review receipt')
  const {verify,runtime}=require('./install.cjs')
  const {policy,policyPath}=verify(args[0],args[1])
  if(!runtime().ready)throw Error('Gateway requires Node 24+ and installed MCP SDK; run npm ci --ignore-scripts in the reviewed project')
  // Pass the same compiled policy used for the receipt check, avoiding a second
  // policy read between review verification and session creation.
  return require('./host.cjs').main({argv:[policyPath],reviewedPolicy:policy})
}
if(require.main===module)launch(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1})
module.exports={launch}
