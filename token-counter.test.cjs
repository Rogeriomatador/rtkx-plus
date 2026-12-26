'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {tokenCount}=require('./token-counter.cjs')
const ref=require('js-tiktoken').getEncoding('o200k_base')
function check(text){
  assert.equal(tokenCount(text),ref.encode(text,[],[]).length,'mismatch for '+JSON.stringify(text.slice(0,200)))
}
test('ordinary o200k_base agrees at segment boundaries and treats special-looking text as data',()=>{
  for(const s of ['', ' ','a','<|endoftext|> <|endofprompt|>','\uFEFFok\0\n',
    '\t a\r\n\r\n中🇧🇷 000123456789 🧑🏾‍💻','\uD800','\uDFFFa\uD800',
    'são João café ação. どこですか？ 𠜎 ⚡️हिन्दी Привет 한국어 العربية',
    "we're I've I'M she'll héLLo123 001 this_is_not_a_url://<>","İıßΣςΔδ e\u0301",
    'a'.repeat(255),'    '.repeat(64),'z'.repeat(129)+'\r\n','abcdef'.repeat(42),
    '{"labels":["🐉","∑"],"value":-0.0000012,"code":"000238"}'])check(s)
  assert.throws(()=>tokenCount(null),/Expected text/)
})
test('6000 seeded mixed Unicode, CRLF, special and malformed UTF-16 inputs match js-tiktoken',()=>{
  let seed=259816
  const rand=n=>(seed=Math.imul(seed,1664525)+1013904223>>>0)%n
  const alphabet=['a','x','Z','7','\ud800','\udf00','e\u0301','\r','\n','\t',' ','  ','\u0000','\uFEFF','\u2028','\u00e9','\u65e5','\ud83d\ude42','==','">',':','En',"'t",'<|endoftext|>']
  for(let i=0;i<6000;i++)check(Array.from({length:rand(84)+1},()=>alphabet[rand(alphabet.length)]).join(''))
})
test('overlapping merges, ties and changing neighbors agree for binary strings and long identifiers',()=>{
  for(let n=1;n<=10;n++){
    for(let bits=0;bits<(1<<n);bits++)check(bits.toString(2).padStart(n,'0').replaceAll('0','a').replaceAll('1','b'))
  }
  for(const fragment of ['x','!','汉','abacaba','123','\r\n','........','aaaba','😃']){
    for(const n of [2,7,11,19,25])check(fragment.repeat(n)+'z')
  }
})
test('long single pieces count without splitting into arbitrary chunks',()=>{
  const block='x'.repeat(128)
  const cost=ref.encode(block,[],[]).length
  assert.equal(tokenCount(block.repeat(2048)),2048*cost)
  assert.equal(tokenCount(block.repeat(2048)+'x'),2048*cost+1)
  check('const i = 5\n'.repeat(500))
})
