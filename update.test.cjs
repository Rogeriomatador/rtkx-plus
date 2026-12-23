'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {createHash}=require('node:crypto')
const u=require('./update.cjs')
const temp=t=>{const d=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx update é '));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d}
const releases=['v0.7.0-beta.9','v0.7.0-beta.10','v0.6.0','not-a-version','v9.9.9; rm'].map(tag_name=>({tag_name,draft:false,prerelease:/beta/.test(tag_name)}))
const json=data=>async()=>new Response(JSON.stringify(data))
const base={env:{},checkout:false,installed:'0.7.0-beta.9'}
test('versions order numerically and stable follows its betas',()=>{
  const sorted=['0.6.0','0.7.0-beta.2','0.7.0-beta.10','0.7.0','0.10.0']
  assert.deepEqual([...sorted].reverse().sort(u.compare),sorted)
  assert.throws(()=>u.compare('1.0.0','../x'))
})
test('stable users never hear about betas, drafts or invalid tags',()=>{
  assert.equal(u.newest(releases,'0.6.0'),'0.6.0')
  assert.equal(u.newest(releases,'0.7.0-beta.7'),'0.7.0-beta.10')
  assert.equal(u.newest([...releases,{tag_name:'v0.7.0'}],'0.7.0-beta.10'),'0.7.0')
  assert.equal(u.newest([{tag_name:'v1.0.0',draft:true}],'0.6.0'),null)
  assert.equal(u.newest({message:'rate limit'},'0.6.0'),null)
})
test('notice asks once a day, including after a failure',async t=>{
  const home=temp(t);let calls=0
  const get=async(url,o)=>{calls++;assert.match(url,/^https:\/\/api\.github\.com\/repos\/Rogeriomatador\/rtkx-plus\/releases/);assert.deepEqual(Object.keys(o.headers).sort(),['accept','user-agent']);return json(releases)()}
  const now=1e12,expected={installed:'0.7.0-beta.9',latest:'0.7.0-beta.10',run:'rtkx update'}
  assert.deepEqual(await u.notice({...base,home,get,now}),expected)
  assert.deepEqual(await u.notice({...base,home,get,now:now+1000}),expected)
  assert.equal(calls,1)
  await u.notice({...base,home,get,now:now+86400001});assert.equal(calls,2)
  assert.equal(await u.notice({...base,home,get,now:now+86400001,installed:'0.7.0-beta.10'}),null)
  const offline=temp(t);let tries=0
  const fail=async()=>{tries++;throw Error('offline')}
  assert.equal(await u.notice({...base,home:offline,get:fail,now}),null)
  assert.equal(await u.notice({...base,home:offline,get:fail,now:now+1000}),null)
  assert.equal(tries,1)
})
test('a slow or disabled check never holds the connection',async t=>{
  const home=temp(t),never=()=>new Promise(()=>{}),start=Date.now()
  assert.equal(await u.notice({...base,home,get:never,wait:30}),null)
  assert.ok(Date.now()-start<1000)
  const forbidden=async()=>assert.fail('network used')
  for(const env of [{CI:'1'},{RTKX_NO_UPDATE_CHECK:'1'},{NO_UPDATE_NOTIFIER:'1'}])assert.equal(await u.notice({...base,home:temp(t),env,get:forbidden}),null)
  await u.command(['--off'],{home,log(){}})
  assert.equal(await u.notice({...base,home,get:forbidden}),null)
  assert.equal(await u.notice({...base,home:temp(t),checkout:true,get:forbidden}),null)
})
function server(version,{data=Buffer.from('package'),sum=createHash('sha256').update(data).digest('hex'),label}={}){
  const name='rtkx-plus-local-'+version+'.tgz'
  return async url=>{
    if(url.includes('api.github.com'))return json(releases)()
    assert.ok(url.startsWith('https://github.com/Rogeriomatador/rtkx-plus/releases/download/v'+version+'/'+name))
    return new Response(url.endsWith('.sha256')?sum+' *'+(label??name)+'\n':data)
  }
}
test('update installs only a package whose SHA-256 matches',async t=>{
  const home=temp(t),runs=[],log=[],run=(args,o)=>{runs.push([args,o]);assert.ok(fs.existsSync(args.at(-1)));return {status:0}}
  const options={home,run,log:x=>log.push(x),isGlobal:()=>true,installed:'0.7.0-beta.9'}
  await u.command([],{...options,get:server('0.7.0-beta.10'),verify:()=>'0.7.0-beta.10'})
  assert.deepEqual(runs[0][0].slice(0,3),['install','-g','--ignore-scripts']);assert.equal(runs[0][1].cwd,home)
  assert.equal(fs.existsSync(runs[0][0].at(-1)),false,'temporary package removed')
  assert.match(log.join('\n'),/Para voltar: rtkx update --to 0\.7\.0-beta\.9/)
  for(const bad of [{sum:'0'.repeat(64)},{sum:'<html>'},{label:'other.tgz'}])
    await assert.rejects(u.command([],{...options,get:server('0.7.0-beta.10',bad)}),/SHA-256/)
  assert.equal(runs.length,1)
  await assert.rejects(u.command([],{...options,get:server('0.7.0-beta.10'),verify:()=>'0.7.0-beta.9'}),/versão ativa/)
  await assert.rejects(u.command([],{...options,get:server('0.7.0-beta.10'),run:()=>({status:1,stderr:'EBUSY'})}),/EBUSY/)
  await assert.rejects(u.command([],{...options,get:server('0.7.0-beta.10'),isGlobal:()=>false}),/npm install -g/)
})
test('check changes nothing, rollback names a version and bad input is refused',async t=>{
  const log=[],options={home:temp(t),log:x=>log.push(x),run:()=>assert.fail('npm used'),isGlobal:()=>true,installed:'0.7.0-beta.9'}
  await u.command(['--check'],{...options,get:json(releases)});assert.match(log[0],/Versão nova: 0\.7\.0-beta\.10/)
  await u.command([],{...options,installed:'0.7.0-beta.10',get:json(releases)});assert.match(log[1],/já é a versão mais nova/)
  for(const args of [['--to'],['--to','../../x'],['--to','1.0.0;x'],['--force'],['--check','x']])await assert.rejects(u.command(args,{...options,get:json(releases)}))
  await u.command(['--to','0.7.0-beta.8'],{...options,run:()=>({status:0}),get:server('0.7.0-beta.8'),verify:()=>'0.7.0-beta.8'})
  assert.match(log.at(-1),/beta\.8 instalado/)
})
