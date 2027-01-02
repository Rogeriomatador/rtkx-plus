'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path')
const {existing,matches,isRtkx}=require('./portable/setup.cjs')
test('portable distinguishes existing RTKX from unrelated registrations and recognizes JSON and TOML paths',t=>{
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-setup-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}))
 const p=path.join(d,'rtkx.cjs'),json=path.join(d,'config.json'),toml=path.join(d,'config.toml')
 fs.writeFileSync(json,JSON.stringify({mcpServers:{rtkx:{args:[p,'mcp']},other:{args:['example']}}}))
 assert.ok(matches(existing({file:json}),p));assert.ok(!matches(existing({file:json}),p+'x'));assert.ok(isRtkx(existing({file:json})))
 fs.writeFileSync(toml,'[mcp_servers.other]\nargs = ["test"]\n[mcp_servers.rtkx]\ncommand = "node"\nargs = ['+JSON.stringify(p)+', "mcp"]\n[mcp_servers.another]\ncommand = "other"\n')
 const a=existing({file:toml,toml:true});assert.ok(matches(a,p));assert.ok(isRtkx(a));assert.ok(!a.text.includes('another'))
 assert.equal(existing({file:path.join(d,'missing')}),null)
})
