as(nil, function()
	local Data = require(Blocks.Data)
	Data.start({ name = "S", default = { coins = 5, bag = { gems = 1 } }, show = { "coins" } })
end)
run(0.1)
local a = join("Ana")
run(1)
as(nil, function()
	local Data = require(Blocks.Data)
	print("start", Data.get(a).coins, a.leaderstats.Coins.Value)
	print("add", Data.add(a, "coins", 10), "too much", Data.add(a, "coins", -99), Data.get(a).coins, a.leaderstats.Coins.Value)
end)
run(0.5)
FAIL = 3
leave(a)
run(20)
print("saved", store.S.player_100.data.coins, "lock", store.S.player_100.lock)
-- again, with a server that died and left its lock
store.S.player_100.lock = { id = "other", at = os.time() }
local b = join("Ana")
run(10)
print("locked by another: ready?", b:FindFirstChild("leaderstats") ~= nil)
run(300)
print(b and data(b).kicked)
-- broken: roblox is down when they join
FAIL = 100
local c = join("Bia")
run(60)
print("down: kicked", data(c).kicked, "data untouched", store.S["player_" .. c.UserId])
