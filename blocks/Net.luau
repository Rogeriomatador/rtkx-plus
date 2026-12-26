-- Net: messages between player and server that nobody can abuse. Every message has a list of what it may carry and how many
-- per second. What does not fit is dropped before your code sees it. Works on both sides.
-- Server: Net.on("Buy", {Net.text(20), Net.int(1, 10)}, function(player, item, count) end, {rate = 5})  Net.send(player, "Hit", 3)
--         Net.all("Round", "start")
-- Player: Net.fire("Buy", "sword", 1)  Net.on("Hit", function(n) end)
-- Checks: number(min, max) int(min, max) text(longest) bool() vector(longest) part(within) one("a", "b") maybe(check)
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Net = {}
local SERVER = RunService:IsServer()
local folder: Folder

local function remote(name: string): RemoteEvent
	if SERVER then
		if not folder then
			folder = ReplicatedStorage:FindFirstChild("Net") :: Folder or Instance.new("Folder")
			folder.Name = "Net"
			folder.Parent = ReplicatedStorage
		end
		local r = folder:FindFirstChild(name) :: RemoteEvent?
		if not r then
			r = Instance.new("RemoteEvent")
			r.Name = name
			r.Parent = folder
		end
		return r :: RemoteEvent
	end
	folder = folder or ReplicatedStorage:WaitForChild("Net", 1e9) :: Folder
	return folder:WaitForChild(name, 1e9) :: RemoteEvent
end

function Net.number(min: number?, max: number?)
	return function(x)
		-- x == x is false only for NaN, that passes every comparison and ruins what it touches.
		return type(x) == "number" and x == x and x >= (min or -1e9) and x <= (max or 1e9)
	end
end
function Net.int(min: number?, max: number?)
	local ok = Net.number(min, max)
	return function(x)
		return ok(x) and x % 1 == 0
	end
end
function Net.text(longest: number?)
	return function(x)
		-- Broken letters would make a save fail later.
		return type(x) == "string" and #x <= (longest or 100) and utf8.len(x) ~= nil
	end
end
function Net.bool()
	return function(x)
		return type(x) == "boolean"
	end
end
function Net.vector(longest: number?)
	return function(x)
		return typeof(x) == "Vector3" and x.Magnitude <= (longest or 1e5)
	end
end
function Net.part(within: Instance?)
	return function(x)
		return typeof(x) == "Instance" and x:IsA("BasePart") and x:IsDescendantOf(within or workspace)
	end
end
function Net.one(...)
	local set = {}
	for _, v in { ... } do
		set[v] = true
	end
	return function(x)
		return x ~= nil and set[x] == true
	end
end
function Net.maybe(check)
	return function(x)
		return x == nil or check(x)
	end
end

-- Told when someone sends what does not fit or far too much: function(player, name, why).
Net.abuse = nil :: any

local budgets: { [Player]: { [string]: { left: number, at: number } } } = {}

function Net.on(name: string, checks: any, fn: any?, options: any?)
	if not SERVER then
		-- The script goes on while the server gets ready.
		local link: any = { Connected = true }
		function link:Disconnect()
			link.Connected = false
			if link.real then
				link.real:Disconnect()
			end
		end
		task.spawn(function()
			local r = remote(name)
			if link.Connected then
				link.real = r.OnClientEvent:Connect(checks)
			end
		end)
		return link
	end
	local r = remote(name)
	assert(type(checks) == "table" and type(fn) == "function", "Net.on on the server needs the checks and a function")
	local rate = options and options.rate or 10
	local most = math.max(1, rate)
	return r.OnServerEvent:Connect(function(player, ...)
		local mine = budgets[player]
		if not mine then
			mine = {}
			budgets[player] = mine
		end
		local b = mine[name]
		if not b then
			b = { left = most, at = os.clock() }
			mine[name] = b
		end
		local t = os.clock()
		b.left = math.min(most, b.left + (t - b.at) * rate)
		b.at = t
		if b.left < 1 then
			if Net.abuse then
				Net.abuse(player, name, "too many")
			end
			return
		end
		b.left -= 1
		local got = { ... }
		for i, ok in checks do
			if not ok(got[i]) then
				if Net.abuse then
					Net.abuse(player, name, "value " .. i)
				end
				return
			end
		end
		(fn :: any)(player, table.unpack(got, 1, #checks))
	end)
end

-- Makes the channels before the first message, on the server.
function Net.open(...: string)
	for _, name in { ... } do
		remote(name)
	end
end
function Net.send(player: Player, name: string, ...)
	remote(name):FireClient(player, ...)
end
function Net.all(name: string, ...)
	remote(name):FireAllClients(...)
end
function Net.fire(name: string, ...)
	remote(name):FireServer(...)
end

if SERVER then
	Players.PlayerRemoving:Connect(function(player)
		budgets[player] = nil
	end)
end

return Net
