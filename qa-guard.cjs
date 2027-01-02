'use strict'
function guard(input){
 if(input.agent_type!=='rtkx-test'||!/__execute_luau$/.test(input.tool_name??''))return null
 const code=String(input.tool_input?.code??'')
 const deny=reason=>({hookSpecificOutput:{hookEventName:'PreToolUse',permissionDecision:'deny',permissionDecisionReason:'RTKX QA: '+reason}})
 if(code.length>16000)return deny('Keep observation bounded.')
 if(/\b(?:DataStoreService|MarketplaceService|TeleportService|MemoryStoreService|MessagingService|HttpGet|RequestAsync|PostAsync|loadstring|getfenv|setfenv|require|FireServer|FireClient|FireAllClients|InvokeServer|InvokeClient|Purchase|PromptPurchase|SetAttribute|SetAsync|UpdateAsync|RemoveAsync|Kick|Destroy|Clone|ClearAllChildren|PivotTo|MoveTo|Instance\s*\.\s*new|SetDeviceAsync|SetOrientationAsync)\b/i.test(code))return deny('Read-only QA; use real input instead of mutations, remote calls or external services.')
 const finding=require('./helpers.cjs').guarded({...input,tool_input:{...input.tool_input,datamodel_type:'Edit'}})
 return finding?deny('Read-only QA in every DataModel; use actual mouse/keyboard/navigation input.'):null
}
module.exports={guard}