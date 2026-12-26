-- A wall between two fighters, messages that come once in five seconds, broken letters, and a player script that goes on.
local tool = I.new("Tool") tool.Name = "Espada"
local h = I.new("Part") h.Name = "Blade" h.Size = V3(0.3, 4, 0.1) h.Parent = tool
tool.Parent = services.StarterPack
local a, b = join("Ana", V3(0, 0, 0)), join("Beto", V3(0, 0, -5))
local went
as(a, function() require(Blocks.Combat).play() went = now end)
run(0.5) print("goes on before the server is ready", went ~= nil)
local names = 0
as(nil, function()
	require(Blocks.Combat).weapon(services.StarterPack.Espada, { damage = 25, heavy = 1 })
	local Net = require(Blocks.Net)
	Net.on("Slow", { Net.text(10) }, function() names += 1 end, { rate = 0.2 })
end)
run(0.5)
local mine = services.StarterPack.Espada:Clone() mine.Parent = a.Character
local wall = I.new("Part") wall.Size = V3(12, 12, 0.5) wall.Anchored = true wall.CFrame = CFrame.new(0, 4, -2.5) wall.Parent = workspace
local function swing() as(a, function() require(Blocks.Net).fire("CombatSwing", mine) end) run(1.2) return b.Character.Humanoid.Health end
print("behind a wall", swing())
wall.CanCollide = false print("through a curtain", swing())
wall:Destroy() print("in the open", swing())
as(a, function()
	local Net = require(Blocks.Net)
	Net.fire("Slow", "\255\254") Net.fire("Slow", "um") Net.fire("Slow", "dois") task.wait(5.2) Net.fire("Slow", "tres")
end)
run(6) print("slow messages", names)
-- a very tall avatar on a thin plate
local plate = I.new("Part") plate.Size = V3(8, 1, 8) plate.Anchored = true plate.CFrame = CFrame.new(40, 0.5, 0) plate:AddTag("Alta") plate.Parent = workspace
b.Character.Humanoid.HipHeight = 3.6 b.Character:PivotTo(CFrame.new(40, 1 + 3.6 + 1, 0))
local inside = 0
as(nil, function() require(Blocks.Zone).on("Alta", { enter = function() inside += 1 end }) end)
run(1) print("tall avatar", inside)
