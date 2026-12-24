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

local remote = Instance.new("RemoteEvent")
remote.Name = "__NAME__Cast"
remote.Parent = ReplicatedStorage:WaitForChild("Fx")

local readyAt: { [Player]: number } = {}

local function strike(attacker: Player, own: Model, target: Vector3)
	local done: { [Humanoid]: boolean } = {}
	for _, part in Workspace:GetPartBoundsInRadius(target, RADIUS) do
		local model = part:FindFirstAncestorOfClass("Model")
		local humanoid = model and model:FindFirstChildOfClass("Humanoid")
		if model and humanoid and model ~= own and not done[humanoid] and humanoid.Health > 0 then
			done[humanoid] = true
			-- Check teams or safe zones here. TakeDamage respects ForceField.
			humanoid:TakeDamage(DAMAGE)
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

	local from = root.Position + root.CFrame.LookVector * 2
	local offset = target - from
	if offset.Magnitude > RANGE then
		offset = offset.Unit * RANGE
	end
	-- A wall in the way takes the hit.
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = { character }
	local wall = Workspace:Raycast(from, offset, params)
	local point = if wall then wall.Position else from + offset

	remote:FireAllClients(from, point, Workspace:GetServerTimeNow())
	task.delay(HIT_TIME, strike, player, character, point)
end)

Players.PlayerRemoving:Connect(function(player)
	readyAt[player] = nil
end)
