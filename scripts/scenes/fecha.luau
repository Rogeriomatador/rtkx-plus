-- The server closes while coins were just won, with three players and a slow Roblox.
as(nil, function()
	local Data = require(Blocks.Data)
	Data.start({ name = "S", default = { coins = 0 } })
end)
local list = { join("Ana"), join("Beto"), join("Caio") }
run(1)
as(nil, function()
	for i, p in list do require(Blocks.Data).add(p, "coins", i * 10) end
end)
FAIL = 2
local took = shutdown()
print("closed in time", took < 30, store.S.player_100.data.coins, store.S.player_101.data.coins, store.S.player_102.data.coins, store.S.player_100.lock, store.S.player_102.lock)
