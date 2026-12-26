local function plate(name, tag, x) local p = I.new("Part") p.Name = name p.Anchored = true p.Size = V3(8, 1, 8) p.CFrame = CFrame.new(x, 0.5, 0) p.Parent = workspace p:AddTag(tag) return p end
plate("1", "Checkpoint", 20) plate("2", "Checkpoint", 40) plate("3", "Checkpoint", 60) plate("Lava", "Lava", 80)
as(nil, function() local Zone = require(Blocks.Zone) Zone.checkpoints("Checkpoint", function(p, n) print("reached", n) end) Zone.damage("Lava", 20) end)
local a = join("Ana", V3(0, 1, 0)) run(0.5)
local function go(x) a.Character:PivotTo(CFrame.new(x, 4, 0)) run(0.6) end
go(60) print("skip", a:GetAttribute("Checkpoint")) go(20) go(40) go(80) run(2) print("health", math.floor(a.Character.Humanoid.Health))
a.Character:Destroy() a.Character = character("Ana", V3(0, 0, 0)) a.Character.Parent = workspace fire(a, "CharacterAdded", a.Character) run(0.5)
print("back at", a.Character:GetPivot().Position.X)
