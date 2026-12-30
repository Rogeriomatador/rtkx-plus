'use strict'
let busy=false
module.exports=async function device(client,query='status',params={}){
  if(busy) throw Error('Device operation already in progress')
  if(typeof query!=='string'||!['status','list','phone','iphone_7','pc','default'].includes(query))
    throw Error('Use status, list, phone, iphone_7, pc or default')
  if(!params||typeof params!=='object'||Array.isArray(params)||Object.keys(params).some(k=>k!=='studio_id'))
    throw Error('Only params.studio_id is supported')
  busy=true
  try{
    async function call(name,args){
      const r=await client.callTool({name,arguments:args},undefined,{timeout:60000})
      const text=r.content?.[0]?.text
      if(r.isError||!text)throw Error(text||'No Studio response')
      return text
    }
    const {studios}=JSON.parse(await call('list_roblox_studios',{}))
    const target=params.studio_id===undefined && studios.length===1?studios[0]:
      studios.find(s=>s.id===params.studio_id)
    if(!target?.id)throw Error('Select one open Studio with params.studio_id')
    if(target.mode!=='Edit')throw Error('Stop Play first')
    const run=code=>call('execute_luau',{studio_id:target.id,datamodel_type:'Edit',timeout:60,
      code:'local s=game:GetService("StudioDeviceSimulatorService")\n'+code})
    if(query==='list')return await run('return s:GetDeviceListAsync()')
    const phone=['phone','iphone_7'].includes(query)
    if(phone)await run('s:SetDeviceAsync("iphone_7") task.wait(.3) s:SetOrientationAsync(Enum.ScreenOrientation.LandscapeRight) return true')
    if(query!=='status'&&!phone)await run('s:StopSimulationAsync() return true')
    if(query!=='status')await new Promise(resolve=>setTimeout(resolve,phone?350:1000))
    const state=JSON.parse(await run('local v=workspace.CurrentCamera.ViewportSize return game:GetService("HttpService"):JSONEncode({device=s:GetDeviceAsync(),width=v.X,height=v.Y})'))
    if(query!=='status'&&state.device!==(phone?'iphone_7':'default'))throw Error('Unexpected device: '+state.device)
    return JSON.stringify({studio_id:target.id,placeId:target.placeId,...state})
  }finally{busy=false}
}
