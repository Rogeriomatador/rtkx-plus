-- Player side of scripts/studio-test.cjs. For each effect it stops, sets workspace attribute RtkxShow and waits for the picture.
local ContentProvider = game:GetService("ContentProvider")
local LogService = game:GetService("LogService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local me = Players.LocalPlayer
local ask = ReplicatedStorage:WaitForChild("RtkxAsk", 60) :: RemoteFunction
local Blocks = ReplicatedStorage:WaitForChild("Blocks")
local HOME = Vector3.new(0, 60, 140)
local function say(ok: any, name: string, more: any?)
	ask:InvokeServer("say", { ok and true or false, name, more ~= nil and tostring(more) or nil })
end
local errors = 0
LogService.MessageOut:Connect(function(text, kind)
	if kind == Enum.MessageType.MessageError and errors < 5 then
		errors += 1
		task.spawn(say, false, "error on the player's side", string.sub(text, 1, 200))
	end
end)
local function try(name: string, fn: () -> any)
	local ok, a, b = pcall(fn)
	say(ok and a, name, ok and b or not ok and a or nil)
end
local character = me.Character or me.CharacterAdded:Wait()
character:WaitForChild("HumanoidRootPart", 20)
local humanoid = character:WaitForChild("Humanoid", 20) :: Humanoid
local camera = workspace.CurrentCamera
local function go(at: Vector3, look: Vector3?)
	character:PivotTo(CFrame.lookAt(at + Vector3.new(0, 3.2, 0), (look or at + Vector3.new(0, 0, -10)) + Vector3.new(0, 3.2, 0)))
	task.wait(0.35)
end
-- Holds an effect in front of the camera until the picture is taken.
local function show(name: string, from: Vector3, at: Vector3, again: (() -> ())?)
	camera.CameraType = Enum.CameraType.Scriptable
	camera.CFrame = CFrame.lookAt(from, at)
	task.wait(0.5)
	workspace:SetAttribute("RtkxShow", name)
	local t = os.clock()
	repeat
		if again then
			again()
		end
		task.wait(0.35)
	until workspace:GetAttribute("RtkxTaken") == name or os.clock() - t > WAIT
	camera.CameraType = Enum.CameraType.Custom
end
local function count(): number
	return #workspace:GetDescendants() - #character:GetDescendants()
end

try("files that come with Roblox", function()
	local bad = {}
	-- A sound is asked for through a Sound: as plain text Roblox takes it for a picture.
	local slash = Instance.new("Sound")
	slash.SoundId = "rbxasset://sounds/swordslash.wav"
	ContentProvider:PreloadAsync({ slash :: any, "rbxasset://textures/particles/smoke_main.dds", "rbxasset://textures/particles/sparkles_main.dds" }, function(id, status)
		if status ~= Enum.AssetFetchStatus.Success then
			table.insert(bad, id .. " " .. tostring(status))
		end
	end)
	return #bad == 0, #bad > 0 and table.concat(bad, ", ") or "3 of 3"
end)
try("messages: only valid ones, only so many", function()
	local Net = require(Blocks:WaitForChild("Net"))
	for i = 1, 40 do
		Net.fire("RtkxFlood", i % 2 == 0 and 3 or 99)
	end
	task.wait(1)
	local good, bad = ask:InvokeServer("flood")
	return good >= 1 and good <= 6 and bad >= 34, good .. " in, " .. bad .. " out"
end)
try("saves in a place that is not published", function()
	local first, after, shown = ask:InvokeServer("data")
	return first == 3 and after == 7 and shown == 7, tostring(first) .. " " .. tostring(after) .. " " .. tostring(shown)
end)

-- The sword
go(HOME)
require(Blocks:WaitForChild("Combat")).play()
local tool = me.Backpack:WaitForChild("RtkxSword", 15) :: Tool
humanoid:EquipTool(tool)
task.wait(0.4)
local blade = tool:WaitForChild("Blade", 5) :: BasePart
local function health(): number
	return ask:InvokeServer("health")
end
try("one swing takes 25", function()
	ask:InvokeServer("dummy")
	go(HOME, HOME + Vector3.new(0, 0, -5))
	local trail, slash
	tool:Activate()
	local animator = humanoid:FindFirstChildOfClass("Animator")
	-- The Animate script of Roblox looks for the slash every 0.1 s, so this waits by the clock and not by frames.
	local start, frame = os.clock(), 0
	while os.clock() - start < 0.6 do
		task.wait()
		frame += 1
		-- Events arrive at the end of the frame, so the first look is one frame later.
		if frame <= 2 then
			trail = trail or blade:FindFirstChildWhichIsA("Trail", true)
		end
		for _, t in animator and animator:GetPlayingAnimationTracks() or {} do
			if string.find(string.lower(t.Name .. " " .. (t.Animation and t.Animation.Name .. " " .. t.Animation.AnimationId or "")), "slash") or string.find(t.Animation and t.Animation.AnimationId or "", "522635514") then
				slash = true
			end
		end
	end
	say(trail, "the trail shows at once")
	say(slash, "the arm swings")
	task.wait(0.4)
	local left = health()
	return left == 975, left
end)
try("clicking without stop does not cheat", function()
	local before = health()
	local Net = require(Blocks.Net)
	for _ = 1, 60 do
		Net.fire("CombatSwing", tool)
		task.wait(1 / 60)
	end
	task.wait(0.8)
	local lost = before - health()
	return lost <= 90, "60 messages in a second took " .. lost
end)
try("a wall stops the blow", function()
	ask:InvokeServer("dummy")
	ask:InvokeServer("wall", true)
	go(HOME, HOME + Vector3.new(0, 0, -5))
	tool:Activate()
	task.wait(1)
	local left = health()
	ask:InvokeServer("wall", false)
	return left == 1000, left
end)
humanoid:UnequipTools()

-- Effects: they start, show, and leave nothing behind.
local eye, spot = HOME + Vector3.new(0, 9, 22), HOME + Vector3.new(0, 6, 0)
go(HOME + Vector3.new(30, 0, 20))
local function effect(name: string, fn: () -> (() -> ())?)
	try("effect " .. name, function()
		local before = count()
		local stop = fn()
		if stop then
			stop()
		end
		local t = os.clock()
		repeat
			task.wait(0.25)
		until count() <= before or os.clock() - t > 9
		local left = count() - before
		return left <= 0, left > 0 and left .. " things stayed" or "nothing left"
	end)
end
local function mover(name: string): Part
	local p = Instance.new("Part")
	p.Name, p.Size, p.Anchored, p.CanCollide, p.CFrame = name, Vector3.new(0.3, 4, 0.3), true, false, CFrame.new(spot)
	p.Parent = workspace
	return p
end
effect("trails", function()
	local Trail = require(Blocks:WaitForChild("Trail"))
	local list, a = {}, 0
	for i, style in { "silk", "fire", "electric", "wind", "star" } do
		local p = mover("Mover" .. i)
		table.insert(list, { p = p, t = Trail.on(p, { style = style, color = Color3.fromHSV(i / 5, 0.7, 1), life = 0.7 }) })
	end
	local link = RunService.PreRender:Connect(function(dt)
		a += dt * 3
		for i, x in list do
			x.p.CFrame = CFrame.new(spot + Vector3.new((i - 3) * 6 + math.cos(a + i) * 2.4, math.sin((a + i) * 2) * 2, math.sin(a + i) * 2.4))
		end
	end)
	show("rastros", eye, spot)
	return function()
		link:Disconnect()
		for _, x in list do
			x.t:destroy()
			x.p:Destroy()
		end
	end
end)
effect("tear in the air", function()
	local tear = require(Blocks:WaitForChild("Tear")).open(CFrame.new(spot), { height = 10, color = Color3.fromRGB(170, 90, 255) })
	task.wait(1)
	show("rasgo", eye - Vector3.new(0, 0, 4), spot)
	return function()
		tear:close()
	end
end)
effect("hits", function()
	local Burst = require(Blocks:WaitForChild("Burst"))
	local n = 0
	show("impactos", eye, spot, function()
		n += 1
		for i, kind in { "magic", "fire", "ground", "light" } do
			if n % 2 == 1 then
				Burst.at(HOME + Vector3.new((i - 2.5) * 7, 3, 0), { kind = kind, size = 5, color = Color3.fromHSV(i / 4, 0.7, 1) })
			end
		end
	end)
	return nil
end)
effect("water that answers", function()
	local pool = require(Blocks:WaitForChild("Water")).on({ at = spot - Vector3.new(0, 3, 0), size = Vector2.new(22, 16) })
	local p, a = mover("Hand"), 0
	p.Size = Vector3.new(1, 1.4, 1)
	pool:watch(p)
	local link = RunService.PreRender:Connect(function(dt)
		a += dt * 2.2
		p.CFrame = CFrame.new(spot + Vector3.new(math.cos(a) * 7, -3, math.sin(a) * 4))
	end)
	task.wait(1)
	local moving = pool.mesh ~= nil
	show("agua", eye, spot - Vector3.new(0, 3, 0))
	say(moving, "the surface of the water moves (Allow Mesh / Image APIs)", not moving and "off in this place, so only foam and drops show" or nil)
	return function()
		link:Disconnect()
		pool:destroy()
		p:Destroy()
	end
end)
effect("wind", function()
	local flag = mover("Flag")
	flag:AddTag("Sway")
	local from, most = flag.CFrame, 0
	local wind = require(Blocks:WaitForChild("Wind")).start({ power = 2 })
	for _ = 1, 40 do
		task.wait(0.05)
		most = math.max(most, (flag.CFrame.Position - from.Position).Magnitude + (flag.CFrame.UpVector - from.UpVector).Magnitude)
	end
	say(most > 0.01, "the wind moves things", string.format("%.2f", most))
	return function()
		wind:stop()
		flag:Destroy()
	end
end)

-- Places
try("lava hurts", function()
	humanoid.Health = humanoid.MaxHealth
	go(HOME + Vector3.new(-40, 1, 0))
	task.wait(1.2)
	local h = humanoid.Health
	go(HOME)
	return h < 90 and h > 20, math.floor(h)
end)
try("rounds go on by themselves", function()
	local text = ask:InvokeServer("rounds")
	return string.find(text, "start 1") and string.find(text, "time 1"), text
end)
try("a new life starts at the checkpoint", function()
	go(HOME + Vector3.new(40, 1, 0))
	task.wait(0.6)
	local n = me:GetAttribute("Checkpoint")
	local new
	local link = me.CharacterAdded:Connect(function(c)
		new = c
	end)
	ask:InvokeServer("again")
	local t = os.clock()
	repeat
		task.wait(0.1)
	until new or os.clock() - t > 10
	link:Disconnect()
	task.wait(1.5)
	local at = new and new:GetPivot().Position or Vector3.zero
	return n == 1 and (at - (HOME + Vector3.new(40, 4, 0))).Magnitude < 9, string.format("%s, %.0f %.0f %.0f", tostring(n), at.X, at.Y, at.Z)
end)
say(errors == 0, "no error on the player's side", errors)
ask:InvokeServer("done")
