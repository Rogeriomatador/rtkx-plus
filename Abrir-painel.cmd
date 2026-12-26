@echo off
cd /d "%~dp0"
node -e "require('./dashboard.cjs').start(['local']).then(({url})=>{console.log(url);console.log('Pressione Ctrl+C para encerrar.');require('node:child_process').execFile('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true},e=>{if(e)console.error(e.message)})})"
if errorlevel 1 pause
