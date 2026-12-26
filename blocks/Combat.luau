-- Combat: a weapon that feels good and cannot be cheated. The server decides who was hit; the player sees the trail at once.
-- Server: Combat.weapon(tool, {damage = 25, cooldown = 0.55, reach = 7, trail = {style = "fire", color = Color3.new(1, 0.4, 0.1)}})
-- Player: Combat.play()   -- once, in any LocalScript: trail, hit effect and sound for every weapon
-- Options: angle 120 (degrees in front), wind 0.12 (time before the blade cuts), swing 0.22 (time it cuts), push 26,
-- heavy 1.6 (damage of the third hit of a row, 1 = off), animations {id, id} (else the common slash), sounds {swing = id, hit = id}, teams true,
-- hit = function(attacker, humanoid, damage) return damage end.
local CollectionService = game:GetService("CollectionService")
local Debris = game:GetService("Debris")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Net = require(script.Parent:WaitForChild("Net"))

local Combat = {}
local TAG = "RtkxWeapon"
local kinds: { [string]: any } = {}
-- The rest of each weapon in the world: when it may cut again, and the row of hits. Copies share the kind, not this.
local states: { [Instance]: any } = {}
local ready = false

local function alive(character: Model?): (Humanoid?, BasePart?)
	local h = character and character:FindFirstChildOfClass("Humanoid")
	local root = character and character:FindFirstChild("HumanoidRootPart") :: BasePart?
	if h and root and h.Health > 0 then
		return h, root
	end
	return nil, nil
end

-- A wall between the two stops the blow. Bodies do not.
local function covered(from: Vector3, to: Vector3, attacker: Model, target: Model): boolean
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	local skip: { Instance } = { attacker, target }
	for _ = 1, 6 do
		params.FilterDescendantsInstances = skip
		local hit = workspace:Raycast(from, to - from, params)
		if not hit then
			return false
		end
		local body = hit.Instance:FindFirstAncestorOfClass("Model")
		if hit.Instance.CanCollide and not (body and body:FindFirstChildOfClass("Humanoid")) then
			return true
		end
		table.insert(skip, hit.Instance)
	end
	return false
end

-- Everyone in front of the attacker, once per swing.
local function cut(player: Player, character: Model, root: BasePart, tool: Instance, w: any, done: { [Humanoid]: boolean }, damage: number)
	local params = OverlapParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = { character }
	local cos = math.cos(math.rad(w.angle / 2))
	for _, p in workspace:GetPartBoundsInRadius(root.Position, w.reach + 2, params) do
		local other = p:FindFirstAncestorOfClass("Model")
		local h, r = alive(other)
		if not h or not r or done[h] then
			continue
		end
		local away = (r.Position - root.Position) * Vector3.new(1, 0.6, 1)
		local near = away.Magnitude
		if near > w.reach + 1.5 or near > 2 and away.Unit:Dot(root.CFrame.LookVector) < cos then
			continue
		end
		local victim = Players:GetPlayerFromCharacter(other)
		if victim and w.teams and player.Team and victim.Team == player.Team then
			continue
		end
		if covered(root.Position, r.Position, character, other :: Model) then
			continue
		end
		done[h] = true
		local amount = damage
		if w.hit then
			amount = w.hit(player, h, damage) or 0
		end
		if amount <= 0 then
			continue
		end
		h:SetAttribute("LastHitBy", player.UserId)
		h:TakeDamage(amount)
		if w.push > 0 then
			local flat = Vector3.new(away.X, 0, away.Z)
			local dir = flat.Magnitude > 0.1 and flat.Unit or root.CFrame.LookVector
			local push = (dir * w.push + Vector3.new(0, w.push * 0.35, 0)) * r.AssemblyMass
			-- A player moves their own body, so the push goes to them.
			if victim then
				Net.send(victim, "CombatPush", push)
			else
				-- Someone near may be moving this body. The server takes it back, or the push would do nothing.
				if r:CanSetNetworkOwnership() then
					r:SetNetworkOwner(nil)
				end
				r:ApplyImpulse(push)
			end
		end
		Net.all("CombatHit", tool, r.Position:Lerp(root.Position, 0.25), h.Health <= 0)
	end
end

local function listen()
	ready = true
	Net.open("CombatHit", "CombatPush")
	Net.on("CombatSwing", { function(x)
		return typeof(x) == "Instance" and x:IsA("Tool")
	end }, function(player, tool)
		local w = kinds[tool:GetAttribute("Weapon")]
		local character = player.Character
		local h, root = alive(character)
		-- The weapon must be in the hand of who asks, and rested.
		if not w or not h or not root or tool.Parent ~= character then
			return
		end
		local t = os.clock()
		local s = states[tool]
		if not s then
			s = { free = 0, last = 0, row = 0 }
			states[tool] = s
			tool.Destroying:Once(function()
				states[tool] = nil
			end)
		end
		if t < s.free then
			return
		end
		s.free = t + w.cooldown
		s.row = t - s.last < w.cooldown + 0.7 and s.row % 3 + 1 or 1
		s.last = t
		local damage = w.damage * (s.row == 3 and w.heavy or 1)
		Net.all("CombatSwing", tool, s.row, w.wind, w.swing)
		task.wait(w.wind)
		local done = {}
		for _ = 1, 4 do
			local still, now2 = alive(character)
			if not still or not now2 or tool.Parent ~= character then
				return
			end
			cut(player, character :: Model, now2, tool, w, done, damage)
			task.wait(w.swing / 4)
		end
	end, { rate = 8 })
end

function Combat.weapon(tool: Tool, options: any?)
	assert(RunService:IsServer(), "Combat.weapon is for the server. The player only needs Combat.play()")
	local w = { damage = 20, cooldown = 0.55, reach = 7, angle = 120, wind = 0.12, swing = 0.22, push = 26, heavy = 1.6, teams = true }
	for k, v in options or {} do
		w[k] = v
	end
	-- The kind is an attribute, so that copies (from StarterPack, a chest, a shop) are weapons too.
	kinds[tool.Name] = w
	tool:SetAttribute("Weapon", tool.Name)
	if not ready then
		listen()
	end
	-- What the player needs to draw it travels as attributes of the tool.
	local t = w.trail or {}
	tool:SetAttribute("Style", t.style or "silk")
	tool:SetAttribute("Color", t.color or Color3.fromRGB(120, 200, 255))
	tool:SetAttribute("Cooldown", w.cooldown)
	for i, id in w.animations or {} do
		tool:SetAttribute("Animation" .. i, id)
	end
	for k, id in w.sounds or {} do
		tool:SetAttribute("Sound" .. k, id)
	end
	tool:SetAttribute("Wind", w.wind)
	tool:SetAttribute("Swing", w.swing)
	tool:AddTag(TAG)
	return tool
end

function Combat.play()
	local Trail = require(script.Parent:WaitForChild("Trail"))
	local Burst = require(script.Parent:WaitForChild("Burst"))
	local me = Players.LocalPlayer
	local trails: { [Instance]: any } = {}

	local function blade(tool: Instance): BasePart?
		local best: BasePart?, long = nil, 0
		for _, p in tool:GetDescendants() do
			if p:IsA("BasePart") then
				local s = math.max(p.Size.X, p.Size.Y, p.Size.Z)
				if p.Name == "Blade" then
					return p
				elseif s > long then
					best, long = p, s
				end
			end
		end
		return best
	end
	local function sound(tool: Instance, which: string, at: BasePart?)
		local id = tool:GetAttribute("Sound" .. which) or which == "swing" and "rbxasset://sounds/swordslash.wav"
		if id and at then
			local s = Instance.new("Sound")
			s.SoundId, s.PlaybackSpeed, s.RollOffMaxDistance = id, 0.92 + math.random() * 0.16, 90
			s.Parent = at
			s:Play()
			s.Ended:Once(function()
				s:Destroy()
			end)
		end
	end
	local function show(tool: Instance, row: number, wind: number, swing: number)
		local part = blade(tool)
		if not part then
			return
		end
		local t = trails[tool]
		if not t then
			t = Trail.on(part, { style = tool:GetAttribute("Style"), color = tool:GetAttribute("Color"), width = 1 })
			t:set(false)
			trails[tool] = t
			tool.Destroying:Once(function()
				t:destroy()
				trails[tool] = nil
			end)
		end
		t.turn = (t.turn or 0) + 1
		local turn = t.turn
		sound(tool, "swing", part)
		task.delay(wind * 0.5, function()
			t:set(true)
			task.wait(wind * 0.5 + swing)
			if t.turn == turn then
				t:set(false)
			end
		end)
	end

	local function arm(tool: Instance)
		if not tool:IsA("Tool") then
			return
		end
		local free, row, tracks = 0, 0, {}
		tool.Activated:Connect(function()
			local character = me.Character
			local h = alive(character)
			local t = os.clock()
			if not h or tool.Parent ~= character or t < free then
				return
			end
			local cooldown = tool:GetAttribute("Cooldown") or 0.5
			row = t - free < 0.7 and row % 3 + 1 or 1
			free = t + cooldown
			-- Your own swing does not wait for the server.
			local id = tool:GetAttribute("Animation" .. row) or tool:GetAttribute("Animation1")
			local animator = h:FindFirstChildOfClass("Animator")
			if id and animator then
				if not tracks[id] then
					local a = Instance.new("Animation")
					a.AnimationId = id
					tracks[id] = animator:LoadAnimation(a)
				end
				tracks[id]:Play(0.05)
			else
				-- No animation of the game yet: the slash that every Roblox character already knows (its Animate script reads this).
				local slash = Instance.new("StringValue")
				slash.Name, slash.Value = "toolanim", "Slash"
				slash.Parent = tool
				Debris:AddItem(slash, 0.5)
			end
			show(tool, row, tool:GetAttribute("Wind") or 0.12, tool:GetAttribute("Swing") or 0.22)
			Net.fire("CombatSwing", tool)
		end)
	end
	for _, t in CollectionService:GetTagged(TAG) do
		arm(t)
	end
	CollectionService:GetInstanceAddedSignal(TAG):Connect(arm)
	Net.on("CombatSwing", function(tool, row, wind, swing)
		if tool and tool.Parent and tool.Parent ~= me.Character then
			show(tool, row, wind, swing)
		end
	end)
	Net.on("CombatPush", function(push)
		local _, root = alive(me.Character)
		if root then
			root:ApplyImpulse(push)
		end
	end)
	Net.on("CombatHit", function(tool, position, last)
		local color = tool and tool:GetAttribute("Color") or Color3.new(1, 1, 1)
		Burst.at(position, { color = color, size = last and 7 or 3.6, kind = "light" })
		if tool then
			sound(tool, "hit", blade(tool))
		end
	end)
end

return Combat
