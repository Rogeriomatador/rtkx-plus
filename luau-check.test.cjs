'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js'),{StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const {check,report}=require('./luau-check.cjs'),{onDisk,map,review}=require('./studio-map.cjs'),{launcher}=require('./scripts/fake-studio.cjs')
const notes=async(s,side)=>(await check(s,{side})).notes.map(n=>n.row+' '+n.level+' '+n.text)
test('finds what will fail, with its row',async()=>{
  assert.match((await notes('local a = 1\nprint(a, coins)\n'))[0],/^2 error coins does not exist/)
  assert.match((await notes('local function a()\n\tb()\nend\na()\nlocal function b() end\n'))[0],/^2 error b is used here but is only made at row 5/)
  assert.match((await notes('while true do\n\tprint("x")\nend\n'))[0],/^1 error while true .*freezes$/)
  assert.match((await notes('game.ReplicatedStorage.Buy:FireServer(1)\n','server'))[0],/FireServer runs only on the client/)
  assert.match((await notes('local p = game.Players.LocalPlayer\nprint(p)\n','server'))[0],/LocalPlayer is nil on the server/)
  assert.match((await notes('local s = game:GetService("DataStoreService"):GetDataStore("a")\ns:SetAsync("k", 1)\n','server')).join(),/2 risk SetAsync without pcall/)
  assert.match((await notes('local e = script.Buy\ne.OnServerEvent:Connect(function(player, amount)\n\tplayer.leaderstats.Coins.Value -= amount\nend)\n','server')).join(),/remote Buy uses amount from the player/)
  assert.deepEqual(await notes('local e = script.Buy\ne.OnServerEvent:Connect(function(player, item)\n\te.Parent.Give:Fire(player, item)\nend)\n','server'),[])
  assert.match((await notes('workspace:FindFirstChild("Door").Transparency = 1\n')).join(),/can be nil here/)
})
test('says nothing about code that is right',async()=>{
  const good=`--!strict
local Players = game:GetService("Players")
local store = game:GetService("DataStoreService"):GetDataStore("a")
type Item = {name: string, price: number}
local later
local function open(item: Item): boolean
	return later(item)
end
later = function(item: Item) return item.price > 0 end
local e = script:WaitForChild("Buy")
e.OnServerEvent:Connect(function(player, amount)
	if typeof(amount) ~= "number" or amount < 1 then return end
	local ok, err = pcall(function() store:SetAsync(player.UserId, amount) end)
	if not ok then warn(\`could not save {player.Name}: {err}\`) end
	print(open({name = "x", price = amount :: number}))
end)
for i, p in Players:GetPlayers() do print(i, p) end
local n = 0
repeat local done = n > 3; n += 1 until done
while true do
	task.wait(1)
	for k = 1, 3 do if k == 2 then continue end; n += k end
end
`
  assert.deepEqual(await notes(good,'server'),[])
  const waits='local function step()\n\ttask.wait()\nend\nwhile true do\n\tstep()\nend\n';assert.deepEqual(await notes(waits),[])
})
test('equal small hints take one row',async()=>{
  const {notes:n}=await check('wait(1)\nwait(2)\nwait(3)\n');assert.equal(report(n),'1,2,3 hint old wait(): use task.wait()');assert.equal(report(n,{hints:false}),'')
})
const SHOP='local Prices = require(game.ReplicatedStorage.Prices)\ngame.ReplicatedStorage.Buy.OnServerEvent:Connect(function(player, item)\n\tif Prices.of(item) then print(player) end\nend)\ngame.ReplicatedStorage.Lost:FireAllClients()\n'
const PRICES='local Prices = {}\nfunction Prices.of(item)\n\treturn Prices[item]\nend\nreturn Prices\n',UI='game.ReplicatedStorage.Buy:FireServer("sword")\nfoo()\n'
test('the open place on one page: who needs whom and which remotes cross, and only what is wrong',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-map-')),c=new Client({name:'test',version:'1'}),scripts={'ServerScriptService.Shop':SHOP,'ReplicatedStorage.Prices':PRICES,'StarterGui.Shop.Ui':UI,'ServerStorage.Backup_1.Shop':SHOP}
  await c.connect(new StdioClientTransport({command:process.execPath,args:[path.join(__dirname,'rtkx.cjs'),'mcp','--tools','compact','--studio',launcher(dir,{scripts,classes:{'ServerScriptService.Shop':'Script','StarterGui.Shop.Ui':'LocalScript','ServerStorage.Backup_1.Shop':'Script'}})],stderr:'ignore'}))
  t.after(async()=>{await c.close();fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100})})
  const call=async a=>{const r=await c.callTool({name:'rtkx',arguments:{op:'studio',...a}});assert.ok(!r.isError,r.content[0].text);return r.content[0].text}
  const m=await call({});assert.match(m,/^3 scripts, \d+ rows, 1 backup copies left out/);assert.match(m,/ServerScriptService\n Shop server \d+ \| needs Prices \| sends Lost \| hears Buy/);assert.match(m,/ Prices module \d+ \| of/);assert.match(m,/ Ui client \d+ \| sends Buy/)
  const r=await call({view:'check'});assert.match(r,/Lost is sent to the client, and nothing there hears it/);assert.match(r,/Ui\n2 ERROR foo does not exist/);assert.match(r,/1 clean/)
  const one=await call({view:'check',query:'Ui'});assert.match(one,/^1 scripts reviewed/);assert.doesNotMatch(one,/Lost/)
})
test('a function that runs what it is given inside pcall protects a save, another does not',async()=>{
  const save='store:UpdateAsync("a", function(o) return o end)',g='local store = game:GetService("DataStoreService"):GetDataStore("S")\nlocal function try(n, fn)\n\tfor i = 1, n do\n\t\tif pcall(fn) then return true end\n\tend\nend\nlocal function go(n, fn) fn() end\n'
  assert.deepEqual(await notes(g+'try(3, function() '+save+' end)'),[]);assert.match((await notes(g+'go(3, function() '+save+' end)')).join(),/without pcall/)
})
test('the same two pages for files on disk',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rtkx-luau-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  fs.mkdirSync(path.join(dir,'server'));fs.writeFileSync(path.join(dir,'server','Shop.server.luau'),SHOP);fs.writeFileSync(path.join(dir,'Prices.luau'),PRICES);fs.writeFileSync(path.join(dir,'Ui.client.luau'),UI);fs.writeFileSync(path.join(dir,'a.spec.luau'),'describe("x", function() end)')
  assert.match(await map(onDisk(dir),{}),/server\n Shop server/);const r=await review(onDisk(dir),{});assert.match(r,/3 scripts reviewed, 2 problems/);assert.throws(()=>onDisk(path.join(dir,'nothing')))
})
