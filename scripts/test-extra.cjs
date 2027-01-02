'use strict'
// CI also covers tracked experiments outside the published npm package.
const {execFileSync}=require('node:child_process')
const root=require('node:path').resolve(__dirname,'..')
const files=execFileSync('git',['ls-files','-z','--','*.test.cjs','*.test.js','*.test.mjs','test.cjs'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean)
const main=require('../package.json').scripts.test.split(/\s+/).slice(2)
const missing=main.filter(f=>!files.includes(f))
if(missing.length||new Set(main).size!==main.length)throw Error('Duplicate or untracked npm test entries: '+missing.join(', '))
const extra=files.filter(f=>!main.includes(f))
console.log('Tracked test files: '+files.length+', npm: '+main.length+', additional: '+extra.length)
if(extra.length)execFileSync(process.execPath,['--test','--',...extra],{cwd:root,stdio:'inherit'})
