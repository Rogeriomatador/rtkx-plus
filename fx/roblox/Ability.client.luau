--!strict
-- __NAME__: client side. Put in StarterPlayer > StarterPlayerScripts. Asks the server and draws the effect.
local ContextActionService = game:GetService("ContextActionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local KEY = Enum.KeyCode.Q
local PAD = Enum.KeyCode.ButtonX
local AIM = 30 -- studs ahead of the character on touch screens and gamepads
local SHAKE_TIME = 0.25

local player = Players.LocalPlayer
local Fx = ReplicatedStorage:WaitForChild("Fx")
local remote = Fx:WaitForChild("__NAME__Cast") :: RemoteEvent
local FxPlayer = require(Fx:WaitForChild("FxPlayer")) :: any
local effect = require(Fx:WaitForChild("__NAME__")) :: any
task.spawn(FxPlayer.preload, effect)

local function aim(): Vector3?
	local character = player.Character
	local root = character and character:FindFirstChild("HumanoidRootPart")
	local camera = Workspace.CurrentCamera
	if not (character and root and root:IsA("BasePart") and camera) then
		return nil
	end
	if UserInputService:GetLastInputType() == Enum.UserInputType.Touch or UserInputService.GamepadEnabled and not UserInputService.MouseEnabled then
		return root.Position + root.CFrame.LookVector * AIM - Vector3.new(0, 3, 0)
	end
	local at = UserInputService:GetMouseLocation()
	local ray = camera:ViewportPointToRay(at.X, at.Y)
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.IgnoreWater = true
	local ignored: { Instance } = { character }
	for _ = 1, 50 do
		params.FilterDescendantsInstances = ignored
		local hit = Workspace:Raycast(ray.Origin, ray.Direction * 500, params)
		if not hit then
			break
		end
		local model = hit.Instance:FindFirstAncestorOfClass("Model")
		if hit.Instance.CanCollide or model and model:FindFirstChildOfClass("Humanoid") then
			return hit.Position
		end
		table.insert(ignored, hit.Instance) -- An invisible zone or decoration.
	end
	return ray.Origin + ray.Direction * 100
end

local function shake(power: number)
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if not humanoid then
		return
	end
	local start = os.clock()
	while os.clock() - start < SHAKE_TIME do
		local left = (1 - (os.clock() - start) / SHAKE_TIME) * power
		humanoid.CameraOffset = Vector3.new(math.random() - 0.5, math.random() - 0.5, 0) * left
		task.wait()
	end
	humanoid.CameraOffset = Vector3.zero
end

ContextActionService:BindAction("__NAME__", function(_, state: Enum.UserInputState): Enum.ContextActionResult?
	if state == Enum.UserInputState.Begin then
		local target = aim()
		if target then
			remote:FireServer(target)
		end
	end
	return Enum.ContextActionResult.Pass
end, true, KEY, PAD) -- true adds a button on touch screens.

remote.OnClientEvent:Connect(function(from: Vector3, to: Vector3, startedAt: number)
	FxPlayer.play(effect, {
		from = from,
		to = to,
		height = 5,
		startedAt = startedAt,
		onCue = function(name: string, power: number)
			-- Play the sound of each cue here: __CUES__.
			local camera = Workspace.CurrentCamera
			if power > 0 and camera and (camera.CFrame.Position - to).Magnitude < 120 then
				task.spawn(shake, power)
			end
		end,
	})
end)
