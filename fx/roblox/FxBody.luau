--!strict
-- Moves the whole character with an effect made by RTKX Plus. Runs on each client, needs no uploaded animation.
-- Works with R15 (Motor6D or AnimationConstraint) and R6.
--
--   local body = FxBody.play(effect, character, { to = target, startedAt = startedAt })
--   FxPlayer.play(effect, { from = body.feet, to = target, point = body.point, startedAt = startedAt })
--
-- It writes Transform in PreSimulation, after the Animator, so walking and idle come back by themselves.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

export type Options = { to: Vector3, startedAt: number?, hold: boolean? }
export type Body = { feet: Vector3, point: (string) -> Vector3?, stop: () -> () }
type Joint = { any } -- Motor6D or AnimationConstraint: both have Part0, Part1, C0, C1 and Transform.
type Bone = { joint: any, keys: { { number } }, leg: boolean, part: BasePart, base: CFrame, last: CFrame? }

local FADE_IN, FADE_OUT = 0.1, 0.3 -- seconds
local TURN = 0.12 -- seconds to face the target
local LEG = 0.519 -- length of the legs in the recipe, in heights

local R15 = {
	LowerTorso = "hips", UpperTorso = "waist", Head = "neck",
	RightUpperArm = "shoulderR", RightLowerArm = "elbowR", RightHand = "wristR",
	LeftUpperArm = "shoulderL", LeftLowerArm = "elbowL", LeftHand = "wristL",
	RightUpperLeg = "hipR", RightLowerLeg = "kneeR", RightFoot = "ankleR",
	LeftUpperLeg = "hipL", LeftLowerLeg = "kneeL", LeftFoot = "ankleL",
}
local R6 = { Torso = "torso", Head = "neck", ["Right Arm"] = "armR", ["Left Arm"] = "armL", ["Right Leg"] = "legR", ["Left Leg"] = "legL" }
-- Where each anchor is: a part, and how far up it, in sizes of the part.
local PLACES: { [string]: { any } } = {
	hips = { "LowerTorso", 0 }, chest = { "UpperTorso", 0.1 }, head = { "Head", 0 },
	shoulderR = { "RightUpperArm", 0.3 }, elbowR = { "RightLowerArm", 0.45 }, handR = { "RightHand", 0 },
	shoulderL = { "LeftUpperArm", 0.3 }, elbowL = { "LeftLowerArm", 0.45 }, handL = { "LeftHand", 0 },
	kneeR = { "RightLowerLeg", 0.45 }, footR = { "RightFoot", -0.5 }, kneeL = { "LeftLowerLeg", 0.45 }, footL = { "LeftFoot", -0.5 },
}
local PLACES6: { [string]: { any } } = {
	hips = { "Torso", -0.45 }, chest = { "Torso", 0.15 }, head = { "Head", 0 },
	shoulderR = { "Right Arm", 0.35 }, elbowR = { "Right Arm", 0 }, handR = { "Right Arm", -0.45 },
	shoulderL = { "Left Arm", 0.35 }, elbowL = { "Left Arm", 0 }, handL = { "Left Arm", -0.45 },
	kneeR = { "Right Leg", 0 }, footR = { "Right Leg", -0.5 }, kneeL = { "Left Leg", 0 }, footL = { "Left Leg", -0.5 },
}

local FxBody = {}
local active: { [Model]: () -> () } = {}

-- The turn at time t. Keys are {time, x, y, z, w}, straight between them.
-- The recipe has x forward and z to the right; a Roblox character has -Z forward and X to the right.
local function turn(keys: { { number } }, t: number): CFrame
	local a, b, k = keys[1], keys[1], 0
	if t >= keys[#keys][1] then
		a, b = keys[#keys], keys[#keys]
	elseif t > keys[1][1] then
		local low, high = 1, #keys
		while high - low > 1 do
			local middle = (low + high) // 2
			if keys[middle][1] <= t then
				low = middle
			else
				high = middle
			end
		end
		a, b = keys[low], keys[high]
		k = (t - a[1]) / (b[1] - a[1])
	end
	local x, y, z, w = a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k, a[4] + (b[4] - a[4]) * k, a[5] + (b[5] - a[5]) * k
	local size = math.sqrt(x * x + y * y + z * z + w * w)
	return CFrame.new(0, 0, 0, z / size, y / size, -x / size, w / size)
end
FxBody.turn = turn

local function between(keys: { { any } }, t: number): any
	for i = 2, #keys do
		if t < keys[i][1] then
			local a, b = keys[i - 1], keys[i]
			return a[2] + (b[2] - a[2]) * math.clamp((t - a[1]) / (b[1] - a[1]), 0, 1)
		end
	end
	return keys[#keys][2]
end

-- Transform that turns the part by r, in the space of the part it hangs from.
local function around(joint: any, r: CFrame): CFrame
	local rest = joint.C0.Rotation
	return rest:Inverse() * r * rest
end

local function joints(character: Model): ({ [string]: any }, boolean)
	local six = character:FindFirstChild("Torso") ~= nil and character:FindFirstChild("LowerTorso") == nil
	local names: { [string]: string } = if six then R6 else R15
	local found: { [string]: any } = {}
	for _, item: any in character:GetDescendants() do
		if (item:IsA("Motor6D") or item:IsA("AnimationConstraint")) and item.Part0 and item.Part1 then
			local key = names[item.Part1.Name]
			if key and item.Part1.Parent == character and item.Part0.Parent == character then
				found[key] = item
			end
		end
	end
	return found, six
end

function FxBody.play(effect: any, character: Model, options: Options): Body
	local before = active[character]
	if before then
		before()
	end
	local data = effect.body
	local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	local nothing: Body = {
		feet = character:GetPivot().Position - Vector3.new(0, 3, 0),
		point = function(): Vector3?
			return nil
		end,
		stop = function() end,
	}
	if not (data and root and humanoid) then
		return nothing
	end
	local found, six = joints(character)
	local trunk = found[if six then "torso" else "hips"]
	if not trunk then
		return nothing
	end
	local bones: { [string]: Bone } = {}
	for key, joint in found do
		local keys = (if six then data.six else data.joints)[key]
		if keys then
			bones[key] = { joint = joint, keys = keys, leg = string.find(key, "^hip[RL]") ~= nil or string.find(key, "^knee") ~= nil or string.find(key, "^ankle") ~= nil or string.find(key, "^leg") ~= nil, part = joint.Part1, base = joint.Transform }
		end
	end

	local height = humanoid.HipHeight + root.Size.Y / 2 -- From the floor to the middle of the root.
	local long = 0 -- Length of a leg, from its joint to the floor.
	if six then
		local leg = found.legR and found.legR.Part1
		long = if leg then leg.Size.Y else 2
		height += long
	elseif found.kneeR and found.ankleR then
		local foot = found.ankleR.Part1
		long = found.kneeR.C0.Position.Magnitude + found.hipR.C1.Position.Magnitude + found.ankleR.C0.Position.Magnitude + found.kneeR.C1.Position.Magnitude + found.ankleR.C1.Position.Y + foot.Size.Y / 2
	end
	local scale = (if long > 0 then long else height * 0.7) / LEG
	local flat = (options.to - root.Position) * Vector3.new(1, 0, 1)
	local ahead = if flat.Magnitude > 0.1 then flat.Unit else (root.CFrame.LookVector * Vector3.new(1, 0, 1)).Unit
	local heading = CFrame.lookAlong(Vector3.zero, ahead) -- Of the character, when it faces the target.
	local start = options.startedAt or Workspace:GetServerTimeNow()
	local own = Players.LocalPlayer ~= nil and Players.LocalPlayer.Character == character
	local hold = own and options.hold ~= false
	local speed = humanoid.WalkSpeed
	local rotate = humanoid.AutoRotate
	if hold then
		humanoid.WalkSpeed = 0
		humanoid.AutoRotate = false
	end
	local first = root.CFrame.Rotation
	local walking = 0
	local done = false
	local connection: RBXScriptConnection? = nil

	local function stop()
		if done then
			return
		end
		done = true
		if connection then
			connection:Disconnect()
		end
		if active[character] == stop then
			active[character] = nil
		end
		for _, bone in bones do
			if bone.last and bone.joint.Parent then
				bone.joint.Transform = bone.base
			end
		end
		if hold then
			if humanoid.WalkSpeed == 0 then -- Another script may have changed it.
				humanoid.WalkSpeed = speed
			end
			humanoid.AutoRotate = rotate
		end
	end

	-- Height of the lowest point of the feet below the root, with these turns.
	local function lowest(trunkFrame: CFrame, turns: { [string]: CFrame }): number
		local low = math.huge
		for _, side in { "R", "L" } do
			local frame = trunkFrame
			for _, key in if six then { "leg" } else { "hip", "knee", "ankle" } do
				local bone = bones[key .. side]
				if not bone then
					return 0
				end
				frame = frame * bone.joint.C0 * turns[key .. side] * bone.joint.C1:Inverse()
			end
			local half = (bones[(if six then "leg" else "ankle") .. side].part.Size) / 2
			for _, x in { -half.X, half.X } do
				for _, z in { -half.Z, half.Z } do
					low = math.min(low, (frame * Vector3.new(x, -half.Y, z)).Y)
				end
			end
		end
		return low
	end

	local function step(delta: number)
		local t = Workspace:GetServerTimeNow() - start
		if t >= data.ends + FADE_OUT or not root.Parent or humanoid.Health <= 0 then
			stop()
			return
		end
		if hold and t < data.ends then
			local k = math.clamp(t / TURN, 0, 1)
			root.CFrame = CFrame.new(root.Position) * first:Lerp(heading, k * k * (3 - 2 * k))
		end
		local fade = math.clamp(t / FADE_IN, 0, 1) * math.clamp((data.ends + FADE_OUT - t) / FADE_OUT, 0, 1)
		fade = fade * fade * (3 - 2 * fade)
		-- Someone who walks or falls keeps the legs of the walk; the upper body still plays.
		local velocity = root.AssemblyLinearVelocity * Vector3.new(1, 0, 1)
		local moves = velocity.Magnitude > 3 or humanoid.FloorMaterial == Enum.Material.Air and humanoid:GetState() == Enum.HumanoidStateType.Freefall
		walking = math.clamp(walking + (if moves then delta else -delta) * 6, 0, 1)
		local legs = fade * (1 - walking)

		local turns: { [string]: CFrame } = {}
		for key, bone in bones do
			if bone.joint ~= trunk then
				turns[key] = around(bone.joint, turn(bone.keys, t))
			end
		end
		-- The trunk: its turn and its place. Its height comes last, where the feet touch the floor.
		local yaw = root.CFrame.Rotation:Inverse() * heading
		local r = yaw * turn((if six then data.six.torso else data.joints.hips), t)
		local move: Vector3 = between(data.move, t)
		local offset = yaw * Vector3.new(move.Z, 0, -move.X) * scale
		if six then -- Its torso turns round the hips.
			local half = Vector3.new(0, trunk.Part1.Size.Y / 2, 0)
			offset += r * half - half
		end
		local rest = trunk.C0.Rotation:Inverse()
		local mine = CFrame.new(rest * offset * (1 - walking)) * around(trunk, r)
		local lift: number = if data.lift then between(data.lift, t) else 0

		for key, bone in bones do
			local joint = bone.joint
			if bone.last == nil or joint.Transform ~= bone.last then
				bone.base = joint.Transform -- The Animator wrote a new pose.
			end
			turns[key] = bone.base:Lerp(turns[key] or mine, if bone.leg then legs else fade)
		end
		local key = if six then "torso" else "hips"
		local low = lowest(trunk.C0 * turns[key] * trunk.C1:Inverse(), turns)
		if low < 0 then
			local up = (lift * scale * fade - height - low) * math.min(fade * 4, 1) * (1 - walking)
			turns[key] = CFrame.new(rest * Vector3.new(0, up, 0)) * turns[key]
		end
		for name, bone in bones do
			bone.joint.Transform = turns[name]
			bone.last = bone.joint.Transform
		end
	end

	active[character] = stop
	connection = RunService.PreSimulation:Connect(step)

	local places = if six then PLACES6 else PLACES
	local kept: { [string]: BasePart } = {}
	return {
		feet = root.Position - Vector3.new(0, height, 0),
		-- The real place of a part of the body in the world.
		point = function(name: string): Vector3?
			local place = places[name]
			if not place then
				return nil
			end
			local part = kept[name] or character:FindFirstChild(place[1]) :: BasePart?
			if not (part and part.Parent) then
				return nil
			end
			kept[name] = part
			return part.CFrame * Vector3.new(0, part.Size.Y * place[2], 0)
		end,
		stop = stop,
	}
end

return FxBody
