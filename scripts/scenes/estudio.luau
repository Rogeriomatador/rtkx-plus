-- A Studio with a place that was never published: the game plays and nobody is kicked.
STUDIO, NOSTORE = true, true
as(nil, function()
	local Data = require(Blocks.Data)
	Data.start({ name = "S", default = { coins = 3 }, show = { "coins" } })
end)
local a = join("Ana")
run(2)
as(nil, function()
	local Data = require(Blocks.Data)
	print("plays", Data.add(a, "coins", 4), Data.get(a).coins, a.leaderstats.Coins.Value)
end)
run(1)
print("kicked", data(a).kicked, "closes", shutdown() < 30)
