'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict'),{parseTap}=require('./scripts/release-check.cjs')
const tap=(lines,counts)=>lines+'\n'+['tests','pass','fail','cancelled','skipped','todo'].map((s,i)=>`# ${s} ${counts[i]}`).join('\n')+'\n'
test('release TAP gate accepts real success and expected negative-path skip',()=>{
 assert.equal(parseTap(tap('ok 1 - actual test\nok 2 - live probe fails explicitly if runtime is unavailable # SKIP',[2,1,0,0,1,0])).ok,true)
})
test('release TAP gate rejects unavailable integrations, zero tests and errors',()=>{
 for(const text of [tap('ok 1 - real MCP # SKIP SDK missing',[1,0,0,0,1,0]),tap('ok 1 - actual test\nok 2 - real MCP # SKIP SDK missing',[2,1,0,0,1,0]),tap('',[0,0,0,0,0,0]),tap('not ok 1 - broken',[1,0,1,0,0,0]),tap('ok 1 - actual test',[2,1,0,0,1,0]),tap('ok 1 - actual test',[2,1,0,1,0,0])])assert.equal(parseTap(text).ok,false)
 assert.throws(()=>parseTap('truncated output'),/summary/)
})
