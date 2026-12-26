-- Server side of scripts/studio-test.cjs: prepares what the player tries and says what the server saw.
local CollectionService = game:GetService("CollectionService")
local LogService = game:GetService("LogService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")
local StarterPack = game:GetService("StarterPack")
local Blocks = ReplicatedStorage:WaitForChild("Blocks")
local Net = require(Blocks:WaitForChild("Net"))
local Combat = require(Blocks:WaitForChild("Combat"))
local Data = require(Blocks:WaitForChild("Data"))
local Round = require(Blocks:WaitForChild("Round"))
local Zone = require(Blocks:WaitForChild("Zone"))

local HOME = Vector3.new(0, 60, 140)
local lines = {}
local function say(ok: any, name: string, more: any?)
	table.insert(lines, (ok and "ok " or "FAIL ") .. name .. (more ~= nil and ": " .. tostring(more) or ""))
	ReplicatedStorage:SetAttribute("RtkxResult", table.concat(lines, "\n"))
end
local errors = 0
LogService.MessageOut:Connect(function(text, kind)
	if kind == Enum.MessageType.MessageError then
		errors += 1
		if errors <= 5 then
			say(false, "error on the server", string.sub(text, 1, 200))
		end
	end
end)

local function part(name: string, size: Vector3, at: Vector3, props: any?): Part
	local p = Instance.new("Part")
	p.Name, p.Size, p.CFrame, p.Anchored = name, size, CFrame.new(at), true
	for k, v in props or {} do
		(p :: any)[k] = v
	end
	p.Parent = workspace
	return p
end
part("Floor", Vector3.new(120, 2, 60), HOME - Vector3.new(0, 1, 0), { Color = Color3.fromRGB(70, 74, 82) })
CollectionService:AddTag(part("1", Vector3.new(8, 1, 8), HOME + Vector3.new(40, 0.5, 0)), "RtkxCheckpoint")
CollectionService:AddTag(part("Lava", Vector3.new(8, 1, 8), HOME + Vector3.new(-40, 0.5, 0), { Color = Color3.fromRGB(255, 90, 30), Material = Enum.Material.Neon }), "RtkxLava")

local sword = Instance.new("Tool")
sword.Name = "RtkxSword"
local handle = Instance.new("Part")
handle.Name, handle.Size, handle.CanCollide = "Handle", Vector3.new(0.4, 1.2, 0.4), false
handle.Parent = sword
local blade = Instance.new("Part")
blade.Name, blade.Size, blade.CanCollide, blade.Massless = "Blade", Vector3.new(0.2, 4, 0.5), false, true
blade.CFrame = handle.CFrame * CFrame.new(0, 2.6, 0)
blade.Material, blade.Color = Enum.Material.Metal, Color3.fromRGB(200, 210, 225)
blade.Parent = sword
local weld = Instance.new("WeldConstraint")
weld.Part0, weld.Part1 = handle, blade
weld.Parent = blade
sword.Parent = StarterPack
Combat.weapon(sword, { damage = 25, trail = { style = "silk", color = Color3.fromRGB(90, 190, 255) } })

Data.start({ name = "RtkxTest", default = { coins = 3 }, show = { "coins" } })
Zone.damage("RtkxLava", 30)
Zone.checkpoints("RtkxCheckpoint")
local rounds = {}
Round.run({ min = 1, lobby = 1, time = 2, rest = 1, start = function(list)
	table.insert(rounds, "start " .. #list)
end, finish = function(winners, why)
	table.insert(rounds, why .. " " .. #winners)
end })
local flood, abuse = 0, 0
Net.abuse = function()
	abuse += 1
end
Net.on("RtkxFlood", { Net.int(1, 10) }, function()
	flood += 1
end, { rate = 5 })

local dummy: Model?
local function makeDummy(at: Vector3): Model
	local m = Instance.new("Model")
	m.Name = "Dummy"
	local root = part("HumanoidRootPart", Vector3.new(2, 2, 1), at + Vector3.new(0, 3, 0), { Anchored = false, Color = Color3.fromRGB(230, 180, 60) })
	local head = part("Head", Vector3.new(1.2, 1.2, 1.2), at + Vector3.new(0, 4.6, 0), { Anchored = false, Color = Color3.fromRGB(230, 200, 140) })
	local w = Instance.new("WeldConstraint")
	w.Part0, w.Part1 = root, head
	w.Parent = head
	local h = Instance.new("Humanoid")
	h.RequiresNeck, h.HipHeight, h.MaxHealth, h.Health = false, 2, 1000, 1000
	h.Parent = m
	root.Parent, head.Parent = m, m
	m.PrimaryPart = root
	m.Parent = workspace
	return m
end
local wall: Part?
local answers: { [string]: (Player, any) -> any } = {}
function answers.say(_, a)
	say(a[1], a[2], a[3])
end
function answers.dummy()
	if dummy then
		dummy:Destroy()
	end
	dummy = makeDummy(HOME + Vector3.new(0, 0, -5))
	return dummy
end
function answers.health()
	local h = dummy and dummy:FindFirstChildOfClass("Humanoid")
	return h and h.Health or -1
end
function answers.wall(_, on)
	if wall then
		wall:Destroy()
		wall = nil
	end
	if on then
		wall = part("Wall", Vector3.new(14, 12, 0.6), HOME + Vector3.new(0, 6, -2.5))
	end
end
function answers.flood()
	return flood, abuse
end
function answers.data(player)
	local d = Data.get(player)
	local first = d and d.coins
	Data.add(player, "coins", 4)
	local stats = player:FindFirstChild("leaderstats")
	local shown = stats and stats:FindFirstChildWhichIsA("ValueBase") :: any
	return first, d and d.coins, shown and shown.Value
end
function answers.rounds()
	return table.concat(rounds, ", ")
end
function answers.again(player)
	player:LoadCharacter()
end
function answers.done()
	say(errors == 0, "no error on the server", errors)
	ReplicatedStorage:SetAttribute("RtkxDone", true)
end
local ask = Instance.new("RemoteFunction")
ask.Name = "RtkxAsk"
ask.OnServerInvoke = function(player, what, value)
	local fn = answers[what]
	if fn then
		return fn(player, value)
	end
	return nil
end
ask.Parent = ReplicatedStorage
Players.PlayerAdded:Connect(function() end)
say(true, "the blocks load on the server", ServerStorage.Name ~= "" and #Blocks:GetChildren() .. " blocks")
