--!strict
-- __NAME__: server side. Put in ServerScriptService. It checks every request and decides the damage.
-- The effect itself is drawn by each client.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

-- Change these for your game.
local COOLDOWN = __WAIT__ -- seconds
local RANGE = 60 -- studs
local RADIUS = 8 -- studs around the target
local DAMAGE = 25
local HIT_TIME = __HIT__ -- seconds after the cast__CUE__
local IN_PLACE = __PLACE__ -- true: stands on the floor at the target. false: leaves the hand and flies there
local LIFT = __LIFT__ -- studs above the floor, the height where the effect hits

local remote = Instance.new("RemoteEvent")
remote.Name = "__NAME__Cast"
remote.Parent = ReplicatedStorage:WaitForChild("Fx")

local readyAt: { [Player]: number } = {}

-- A ray that solid things and characters stop. through: characters do not stop it either.
local function ray(from: Vector3, offset: Vector3, own: Instance, through: boolean): RaycastResult?
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.IgnoreWater = true
	local ignored: { Instance } = { own }
	for _ = 1, 50 do
		params.FilterDescendantsInstances = ignored
		local result = Workspace:Raycast(from, offset, params)
		if not result then
			return nil
		end
		local model = result.Instance:FindFirstAncestorOfClass("Model")
		if model and model:FindFirstChildOfClass("Humanoid") then
			-- Arms and legs do not collide in Roblox, but they count as the character.
			if not through then
				return result
			end
			table.insert(ignored, model)
		elseif result.Instance.CanCollide then
			return result
		else
			table.insert(ignored, result.Instance) -- An invisible zone or decoration.
		end
	end
	return nil
end

-- The point higher by up to height, below any ceiling.
local function raised(point: Vector3, height: number, own: Instance): Vector3
	local ceiling = ray(point, Vector3.yAxis * (height + 0.1), own, true)
	return point + Vector3.yAxis * (if ceiling then math.max(ceiling.Distance - 0.1, 0) else height)
end

-- The point on the floor below, raised by LIFT.
local function onFloor(point: Vector3, depth: number, own: Instance): Vector3?
	local floor = ray(raised(point, 1, own), -Vector3.yAxis * (depth + 1), own, true)
	return if floor then raised(floor.Position + Vector3.yAxis * 0.05, LIFT, own) else nil
end

local function strike(own: Model, target: Vector3)
	local eye = raised(target, 1.5, own)
	local done: { [Humanoid]: boolean } = {}
	for _, part in Workspace:GetPartBoundsInRadius(target, RADIUS) do
		local model = part:FindFirstAncestorOfClass("Model")
		local humanoid = model and model:FindFirstChildOfClass("Humanoid")
		if model and humanoid and model ~= own and not done[humanoid] and humanoid.Health > 0 then
			done[humanoid] = true
			local body = model:FindFirstChild("HumanoidRootPart")
			local place = if body and body:IsA("BasePart") then body.Position else part.Position
			-- Whoever is behind a wall is safe. Check teams or safe zones here too. TakeDamage respects ForceField.
			if not ray(eye, place - eye, own, true) then
				humanoid:TakeDamage(DAMAGE)
			end
		end
	end
end

remote.OnServerEvent:Connect(function(player: Player, target: any)
	-- Never trust the client: this also rejects NaN and infinite positions.
	if typeof(target) ~= "Vector3" or not (target.Magnitude < 1e6) then
		return
	end
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	local root = character and character:FindFirstChild("HumanoidRootPart")
	if not (character and humanoid and root and root:IsA("BasePart")) or humanoid.Health <= 0 then
		return
	end
	local now = os.clock()
	if now < (readyAt[player] or 0) then
		return
	end
	readyAt[player] = now + COOLDOWN

	local reach = target - root.Position
	local far = reach.Magnitude > RANGE
	local point = if far then root.Position + reach.Unit * RANGE else target
	if not (far or IN_PLACE) then
		point = onFloor(point, 1, character) or point
	end

	-- The hand may be past a thin wall. Then the line starts at the body.
	local from = root.Position + root.CFrame.LookVector * 2
	if ray(root.Position, from - root.Position, character, true) then
		from = root.Position
	end
	-- A wall in the way takes the hit. The line goes a little further, to find the surface that was aimed at.
	local line = point - from
	local wall = if line.Magnitude > 0.01 then ray(from, line + line.Unit * 0.3, character, IN_PLACE) else nil
	if wall then
		point = wall.Position + wall.Normal * 0.2
	end
	if IN_PLACE or far and not wall then
		point = onFloor(point, RANGE, character) or point
	end

--[[BODY]]	-- The effect of a whole body starts at the feet. The legs of R6 are not in HipHeight.
--[[BODY]]	local legs = if humanoid.RigType == Enum.HumanoidRigType.R6 then 2 else 0
--[[BODY]]	from = root.Position - Vector3.yAxis * (humanoid.HipHeight + root.Size.Y / 2 + legs)
	remote:FireAllClients(character, from, point, Workspace:GetServerTimeNow())
	task.delay(HIT_TIME, strike, character, point)
end)

Players.PlayerRemoving:Connect(function(player)
	readyAt[player] = nil
end)
