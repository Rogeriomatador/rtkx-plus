local log = {}
as(nil, function()
	local Round = require(Blocks.Round)
	Round.run({ min = 2, lobby = 3, time = 10, rest = 2, start = function(l) print("start", #l) if #log == 1 then error("bug in the game") end end, finish = function(w, why) table.insert(log, why) print("finish", why, #w, w[1] and w[1].Name) end })
end)
run(3) print(services.ReplicatedStorage:GetAttribute("RoundState"))
local a, b, c = join("Ana"), join("Beto"), join("Caio")
run(5) print(services.ReplicatedStorage:GetAttribute("RoundState"), services.ReplicatedStorage:GetAttribute("RoundTime"))
a.Character.Humanoid.Health = 0 run(1) leave(b) run(3)
-- Ana comes back; round two has an error in start, and ends by time
a.Character = character("Ana", V3(0, 0, 0)) a.Character.Parent = workspace
run(20) print("rounds", #log)
