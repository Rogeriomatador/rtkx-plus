--!strict
-- __NAME__: server side. Put in ServerScriptService. It checks every request and decides the damage.
-- The effect itself is drawn by each client.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

-- Change these for your game.
local COOLDOWN = 5 -- seconds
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

-- A ray that only solid things stop. through: characters do not stop it either.
local function ray(from: Vector3, offset: Vector3, own: Instance, through: boolean): RaycastResult?
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.RespectCanCollide = true
	params.IgnoreWater = true
	local ignored: { Instance } = { own }
	for _ = 1, 20 do
		params.FilterDescendantsInstances = ignored
		local result = Workspace:Raycast(from, offset, params)
		local model = result and result.Instance:FindFirstAncestorOfClass("Model")
		if not (through and model and model:FindFirstChildOfClass("Humanoid")) then
			return result
		end
		table.insert(ignored, model :: Model)
	end
	return nil
end

-- The point on the floor below, raised by LIFT.
local function onFloor(point: Vector3, depth: number, own: Instance): Vector3?
	local floor = ray(point + Vector3.yAxis, -Vector3.yAxis * (depth + 1), own, true)
	return if floor then floor.Position + Vector3.yAxis * LIFT else nil
end

local function strike(own: Model, target: Vector3)
	local eye = target + Vector3.yAxis * 1.5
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
	point = onFloor(point, if far or IN_PLACE then RANGE else 1, character) or point

	-- A wall in the way takes the hit. The first ray finds a wall between the body and the hand.
	local from = root.Position + root.CFrame.LookVector * 2
	local wall = ray(root.Position, from - root.Position, character, true)
	if wall then
		from = root.Position
	else
		wall = ray(from, point - from, character, IN_PLACE)
	end
	if wall then
		point = wall.Position + wall.Normal * 0.2
		if IN_PLACE then
			point = onFloor(point, RANGE, character) or point
		end
	end

	remote:FireAllClients(from, point, Workspace:GetServerTimeNow())
	task.delay(HIT_TIME, strike, character, point)
end)

Players.PlayerRemoving:Connect(function(player)
	readyAt[player] = nil
end)
