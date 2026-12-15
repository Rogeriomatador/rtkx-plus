'use strict'
const path=require('node:path')
const fs=require('node:fs')

// Resolve the path used by the official launcher without invoking a shell or batch script.
module.exports=function studioPath() {
  if(process.platform!=='win32'||!process.env.LOCALAPPDATA)throw Error('Pass --studio PATH to the official StudioMCP executable')
  const root=path.join(process.env.LOCALAPPDATA,'Roblox')
  const launcher=path.join(root,'mcp.bat')
  const match=fs.existsSync(launcher)&&fs.readFileSync(launcher,'utf8').match(/if exist "[^"]*\\Versions\\(version-[a-f0-9]+)\\StudioMCP\.exe"/i)
  if(match){
    const file=path.join(root,'Versions',match[1],'StudioMCP.exe')
    if(fs.existsSync(file))return fs.realpathSync(file)
  }
  throw Error('StudioMCP not located. Pass --studio PATH to the official executable.')
}
