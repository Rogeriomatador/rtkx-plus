-- Zone: who is inside a place. No Touched, so nobody is missed or counted twice. Server or client.
-- local z = Zone.on(part or "Tag", {enter = function(player) end, leave = function(player) end, inside = function(player, dt) end})
-- z:players()  z:stop()    inside is called 5 times a second for each player there.
-- Ready ones for the server: Zone.damage("Lava", 20) per second   Zone.checkpoints("Checkpoint") (parts with a number as name)
local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")

local Zone = {}
Zone.__index = Zone
local EVERY = 0.2

local function within(p: BasePart, at: Vector3, feet: number): boolean
	local q, s = p.CFrame:PointToObjectSpace(at), p.Size / 2
	if p:IsA("Part") and p.Shape == Enum.PartType.Ball then
		return q.Magnitude <= math.min(s.X, s.Y, s.Z)
	end
	-- Feet count: someone who stands on a flat plate is in it.
	return math.abs(q.X) <= s.X and math.abs(q.Z) <= s.Z and math.abs(q.Y) <= s.Y + feet
end

function Zone.on(where: any, options: any)
	local self = setmetatable({ here = {}, on = true }, Zone)
	local function parts(): { any }
		return type(where) == "string" and CollectionService:GetTagged(where) or { where }
	end
	task.spawn(function()
		while self.on do
			local dt = task.wait(EVERY)
			local list, now2 = parts(), {}
			for _, player in Players:GetPlayers() do
				local c = player.Character
				local h, root = c and c:FindFirstChildOfClass("Humanoid"), c and c:FindFirstChild("HumanoidRootPart")
				if h and root and h.Health > 0 then
					-- From the middle of the body to the ground, for tall and short avatars.
					local feet = math.max(3, h.HipHeight + root.Size.Y / 2) + 0.4
					for _, p in list do
						if p.Parent and within(p, root.Position, feet) then
							now2[player] = p
							break
						end
					end
				end
			end
			for player, p in now2 do
				if self.here[player] ~= p then
					self.here[player] = p
					if options.enter then
						task.spawn(options.enter, player, p)
					end
				end
				if options.inside then
					task.spawn(options.inside, player, dt, p)
				end
			end
			for player in table.clone(self.here) do
				if not now2[player] then
					self.here[player] = nil
					if options.leave then
						task.spawn(options.leave, player)
					end
				end
			end
		end
	end)
	return self
end

function Zone:players(): { Player }
	local list = {}
	for p in self.here do
		table.insert(list, p)
	end
	return list
end

function Zone:stop()
	self.on = false
	table.clear(self.here)
end

function Zone.damage(where: any, perSecond: number)
	return Zone.on(where, { inside = function(player, dt)
		local h = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
		if h then
			h:TakeDamage(perSecond * dt)
		end
	end })
end

-- Parts named 1, 2, 3...: only the next one counts, so nobody skips half of the course. The place is kept as attribute Checkpoint.
function Zone.checkpoints(tag: string, reached: any?)
	local function back(player: Player, character: Model)
		local n = player:GetAttribute("Checkpoint")
		if not n then
			return
		end
		for _, p in CollectionService:GetTagged(tag) do
			if tonumber(p.Name) == n then
				character:WaitForChild("HumanoidRootPart", 5)
				task.wait()
				character:PivotTo(p.CFrame + Vector3.new(0, p.Size.Y / 2 + 4, 0))
			end
		end
	end
	local function join(player: Player)
		player.CharacterAdded:Connect(function(c)
			back(player, c)
		end)
	end
	Players.PlayerAdded:Connect(join)
	for _, p in Players:GetPlayers() do
		join(p)
	end
	return Zone.on(tag, { enter = function(player, part)
		local n, have = tonumber(part.Name), player:GetAttribute("Checkpoint") or 0
		if n and n == have + 1 then
			player:SetAttribute("Checkpoint", n)
			if reached then
				reached(player, n)
			end
		end
	end })
end

return Zone
