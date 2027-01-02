const test=require('node:test'),assert=require('node:assert/strict')
const {digest}=require('./outline.cjs')
function run(rows,offset=0){const raw=rows.join('\n');return digest({id:'sample',type:'lines',raw,rows,bytes:Buffer.byteLength(raw)},{limit:3,offset})}
test('middle unlabelled sample and count',()=>{
const out=run(['INFO begin','[INFO] load','silent stall','silent stall','DEBUG stage','INFO finish'])
assert.match(out,/unlabelled=2/);assert.match(out,/silent stall/)
})
test('page references are local',()=>{
const out=run(['hello','two','three','hello','five','hello','seven'],3)
assert.match(out,/4 hello/);assert.match(out,/6 ↺4/)
})
test('alerts survive beyond limit',()=>{
for(const line of ['ERROR x','WARN y','fatal z','panic w'])assert.ok(run(['ERROR x','WARN y','fatal z','panic w','ordinary']).includes(line))
})
