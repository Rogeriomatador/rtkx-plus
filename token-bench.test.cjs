'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {command,brief}=require('./scripts/token-bench.cjs')
const {tokenCount}=require('./token-counter.cjs')
const recorded=require('./docs/data/adaptive07.json')

test('fixed A/B cases reproduce offline with normalized IDs and signed results',async()=>{
  let text
  await command([],value=>{text=value})
  const data=JSON.parse(text)
  const agents=data.cases.find(c=>c.id==='agents')
  assert.ok(agents.candidateTokens<=850,'Keep AGENTS.md under the 850-token budget')
  assert.equal(agents.candidateTokens,recorded.cases.find(c=>c.id==='agents').candidateTokens,'AGENTS.md changed. Review npm run bench:tokens and update docs/data/adaptive07.json.')
  assert.deepEqual(data,recorded)
  assert.ok(data.synthetic)
  assert.equal(data.version,require('./package.json').version)
  assert.equal(data.encoding,'o200k_base')
  const names=new Set()
  for(const c of data.cases){
    assert.ok(!names.has(c.id))
    names.add(c.id)
    assert.equal(c.savedTokens,c.baselineTokens-c.candidateTokens)
    if(c.scope==='requests-and-replies'){
      assert.equal(c.before.request+c.before.reply,c.baselineTokens)
      assert.equal(c.after.request+c.after.reply,c.candidateTokens)
    }
  }
  for(const id of ['ranges-single','records-single','recheck-inside'])assert.ok(data.cases.find(c=>c.id===id).savedTokens<0)
  for(const id of ['ranges-fresh','recheck-outside','search-adjacent','packet-numbered'])assert.ok(data.cases.find(c=>c.id===id).savedTokens>0)
  assert.doesNotMatch(text,/\\Users\\|\/home\/|rtkx-synthetic-|sample\.txt|field01|\.sqlite/i)
  assert.ok(tokenCount(brief(data))<tokenCount(text))
})
test('CLI prints only requested local metrics, refuses path input and publication flags',async()=>{
  const text=execFileSync(process.execPath,[require.resolve('./rtkx.cjs'),'token-bench','--brief'],{encoding:'utf8'})
  assert.equal(text.trimEnd(),brief(recorded))
  for(const args of [['--submit'],['--brief','--submit'],['file.txt'],['--upload']])
    await assert.rejects(command(args,()=>assert.fail('no output expected')),/Local synthetic/)
})
