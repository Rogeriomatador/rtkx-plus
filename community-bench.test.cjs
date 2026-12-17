'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {report,preview,command}=require('./community-bench.cjs')
test('public synthetic benchmark is deterministic and compares identical recovered hits',()=>{
  const a=report()
  assert.deepEqual(a,report())
  assert.equal(a.cases.length,4)
  for(const row of a.cases){
    assert.ok(row.baselineTokens>=row.replyTokens)
    assert.equal(row.savedTokens,row.baselineTokens-row.replyTokens)
  }
  assert.ok(a.cases[0].savedTokens>0)
  assert.equal(a.cases[3].hits,0)
})
test('benchmark never publishes by default and explicit submission uses exact preview',()=>{
  let published=0,output
  const send=(...args)=>{published++;assert.deepEqual(args,preview())}
  command([],send,s=>{output=s})
  assert.equal(published,0)
  assert.match(output,/Prévia local/)
  assert.ok(output.includes(preview()[1]))
  command(['--submit'],send)
  assert.equal(published,1)
  for(const args of [['private.json'],['--submit','secret'],['--unknown']])assert.throws(()=>command(args,send))
  assert.equal(published,1)
})
test('CLI public benchmark prints a preview without a GitHub login',()=>{
  const {execFileSync}=require('node:child_process')
  const out=execFileSync(process.execPath,[require.resolve('./rtkx.cjs'),'community-bench'],{encoding:'utf8'})
  assert.match(out,/rtkx-public-synthetic-v1/)
  assert.match(out,/Prévia local/)
})
