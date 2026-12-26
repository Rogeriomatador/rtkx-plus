-- the weapon, as the game has it
local tool = I.new("Tool") tool.Name = "Espada"
local handle = I.new("Part") handle.Name = "Handle" handle.Size = V3(0.4, 1, 0.4) handle.Parent = tool
local bladeP = I.new("Part") bladeP.Name = "Blade" bladeP.Size = V3(0.3, 4.4, 0.1) bladeP.Parent = tool
tool.Parent = services.StarterPack
-- server glue
as(nil, function()
	local Combat = require(Blocks.Combat)
	Combat.weapon(services.StarterPack.Espada, { damage = 25, trail = { style = "silk", color = Color3.fromRGB(90, 190, 255) } })
end)
run(0.1)
local a = join("Ana", V3(0, 0, 0))
local b = join("Beto", V3(0, 0, -5)) -- in front: -Z
local c = join("Caio", V3(0, 0, 6)) -- behind
local d = join("Davi", V3(3, 0, -4)) -- in front, same team
a.Team, d.Team = Enum.Team.Red, Enum.Team.Red
for _, p in { a, b, c, d } do
	as(p, function() require(Blocks.Combat).play() end)
end
local mine = services.StarterPack.Espada:Clone()
mine.Parent = a.Backpack
run(0.2)
local function hp() return b.Character.Humanoid.Health, c.Character.Humanoid.Health, d.Character.Humanoid.Health end
-- cheats first: the weapon is not in the hand
as(a, function() for _ = 1, 20 do require(Blocks.Net).fire("CombatSwing", mine) end end)
run(1) print("not in hand", hp())
mine.Parent = a.Character
-- one honest swing
local seen
data(mine.Blade).events.ChildAdded = signal()
mine.Blade.ChildAdded:Connect(function(x) if x.ClassName == "Trail" and not seen then seen = now end end)
local click = now
fire(mine, "Activated") run(1.2)
print("one swing", hp()) print("trail after click", seen and string.format("%.3f", seen - click))
-- 60 messages in one second from a cheat
as(a, function() for _ = 1, 60 do require(Blocks.Net).fire("CombatSwing", mine) task.wait(1 / 60) end end)
run(1.5) print("spam 1 s", hp())
-- clicking as fast as possible for 5 s against a strong dummy
b.Character.Humanoid.MaxHealth = 1e6 b.Character.Humanoid.Health = 1e6
run(1) local h0, t0 = 1e6, now
for _ = 1, 50 do fire(mine, "Activated") run(0.1) b.Character:PivotTo(CFrame.new(0, 3, -5)) end
run(1) print("5 s of clicks: damage", h0 - b.Character.Humanoid.Health)
-- the dead do not hit
a.Character.Humanoid.Health = 0 local x = b.Character.Humanoid.Health
as(a, function() require(Blocks.Net).fire("CombatSwing", mine) end) run(1)
print("dead hits", x - b.Character.Humanoid.Health)
leave(a) run(3)
print("alive things", alive, "connections", connections)
