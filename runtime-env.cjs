'use strict'
const fs=require('node:fs'),path=require('node:path')
if(process.env.RTKX_CONTEXT_PARSER===undefined)try{process.env.RTKX_CONTEXT_PARSER=require.resolve('typescript')}catch{}
const exe=path.join(require('node:os').homedir(),'.rtkx','bin',process.platform==='win32'?'luau.exe':'luau')
if(!process.env.LUAU&&fs.existsSync(exe))process.env.LUAU=exe
