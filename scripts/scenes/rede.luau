local a = join("Ana", V3(0, 0, 0))
local got, why = 0, {}
as(nil, function()
	local Net = require(Blocks.Net)
	Net.abuse = function(_, name, w) why[w] = (why[w] or 0) + 1 end
	Net.on("Buy", { Net.text(10), Net.int(1, 5) }, function(p, item, n) got += n end, { rate = 5 })
end)
run(0.2)
as(a, function()
	local Net = require(Blocks.Net)
	Net.fire("Buy", "sword", 1)
	Net.fire("Buy", "sword", 0 / 0)
	Net.fire("Buy", "sword", 1e9)
	Net.fire("Buy", { "sword" }, 1)
	task.wait(1.2)
	for _ = 1, 100 do Net.fire("Buy", "sword", 1) end
end)
run(3)
print("got", got) for k, v in why do print(k, v) end
