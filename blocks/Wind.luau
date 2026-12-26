-- Wind: gusts that cross the map. Trees bend one after the other as a gust passes, leaves shake, grass, smoke and clouds follow
-- (GlobalWind), some leaves fly by. Client side.
-- local wind = Wind.start({power = 1, direction = Vector3.new(1, 0, 0.3)})  wind.power = 2  wind:stop()
-- It moves parts of LeafyGrass and whatever has the tag "Sway" (a flag, a sign, a lamp on a chain). Options: root workspace,
-- radius 150 (farther than this from the camera nothing moves), leaves 1 (0 = none fly).
local CollectionService = game:GetService("CollectionService")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")

local Wind = {}
Wind.__index = Wind

local MOST = 500

-- How strong the wind is at a place and moment, 0 to 1. It travels with the wind.
function Wind:at(x: number, z: number, t: number): number
	local d = self.direction
	local n = math.noise((x - d.X * t * 26) * 0.011, (z - d.Z * t * 26) * 0.011, t * 0.06) + 0.5 * math.noise((x - d.X * t * 34) * 0.034, (z - d.Z * t * 34) * 0.034, 7)
	return math.clamp(0.42 + n * 0.95, 0, 1)
end

function Wind:_add(o: Instance)
	if not o:IsA("BasePart") or self.seen[o] or #self.list >= MOST or not o.Anchored then
		return
	end
	self.seen[o] = true
	local f, s = o.CFrame, o.Size
	-- It hangs from its top or stands on its foot. The bigger it is, the slower it moves.
	local hang = o:GetAttribute("Hang") and 1 or -1
	local up = math.abs(f.UpVector.Y) * s.Y + math.abs(f.RightVector.Y) * s.X + math.abs(f.LookVector.Y) * s.Z
	table.insert(self.list, { part = o, rest = f, foot = f.Position + Vector3.new(0, hang * up / 2, 0), hang = hang, slow = 1 / math.clamp(up / 6, 0.6, 2.4), phase = (f.X * 0.37 + f.Z * 0.61) % 6.28, bend = 0, moved = false })
end

function Wind.start(options: any?)
	local o = options or {}
	local d = o.direction or Vector3.new(1, 0, 0.35)
	local self = setmetatable({ power = o.power or 1, direction = Vector3.new(d.X, 0, d.Z).Unit, radius = o.radius or (UserInputService.TouchEnabled and 90 or 150), list = {}, seen = {}, links = {}, clock = 0, turn = 0 }, Wind)
	local root: Instance = o.root or workspace
	local function leafy(x: Instance)
		if x:IsA("BasePart") and x.Material == Enum.Material.LeafyGrass and x.Size.Y > 1.2 then
			self:_add(x)
		end
	end
	for _, x in root:GetDescendants() do
		leafy(x)
	end
	-- With streaming, the trees far away arrive later.
	table.insert(self.links, root.DescendantAdded:Connect(leafy))
	for _, x in CollectionService:GetTagged("Sway") do
		self:_add(x)
	end
	table.insert(self.links, CollectionService:GetInstanceAddedSignal("Sway"):Connect(function(x)
		self:_add(x)
	end))
	self.calm = workspace.GlobalWind
	if o.leaves ~= 0 then
		local box = Instance.new("Part")
		box.Name, box.Anchored, box.CanCollide, box.CanQuery, box.CanTouch, box.CastShadow, box.Transparency, box.Size = "WindLeaves", true, false, false, false, false, 1, Vector3.new(70, 24, 70)
		local e = Instance.new("ParticleEmitter")
		e.Rate, e.Lifetime, e.Speed, e.SpreadAngle = 5 * (o.leaves or 1), NumberRange.new(4, 7), NumberRange.new(0, 2), Vector2.new(180, 180)
		e.Size, e.Squash = NumberSequence.new(0.28), NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.6), NumberSequenceKeypoint.new(0.5, -0.4), NumberSequenceKeypoint.new(1, 0.7) })
		e.Color = ColorSequence.new(o.leaf or Color3.fromRGB(124, 156, 66), Color3.fromRGB(176, 142, 60))
		e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.1, 0), NumberSequenceKeypoint.new(0.85, 0), NumberSequenceKeypoint.new(1, 1) })
		e.Rotation, e.RotSpeed, e.Acceleration, e.Drag, e.WindAffectsDrag, e.LightInfluence = NumberRange.new(0, 360), NumberRange.new(-220, 220), Vector3.new(0, -2.2, 0), 1.1, true, 1
		e.Parent, box.Parent = box, workspace
		self.box = box
	end
	table.insert(self.links, RunService.PreRender:Connect(function(dt)
		self:_step(dt)
	end))
	return self
end

function Wind:_step(dt: number)
	self.clock += dt
	self.turn += 1
	local camera = workspace.CurrentCamera
	local t, eye, d, power = self.clock, camera.CFrame.Position, self.direction, self.power
	if self.turn % 6 == 1 then
		workspace.GlobalWind = d * power * (6 + 22 * self:at(eye.X, eye.Z, t))
		if self.box then
			self.box.CFrame = CFrame.new(eye + Vector3.new(0, 4, 0) - d * 20)
		end
	end
	local parts, frames = {}, {}
	local axis = Vector3.new(d.Z, 0, -d.X)
	for i = #self.list, 1, -1 do
		local x = self.list[i]
		if not x.part.Parent then
			self.seen[x.part] = nil
			table.remove(self.list, i)
			continue
		end
		local far = (x.foot - eye).Magnitude
		if far > self.radius then
			if x.moved then
				x.moved = false
				table.insert(parts, x.part)
				table.insert(frames, x.rest)
			end
		elseif far < self.radius * 0.4 or (self.turn + i) % 2 == 0 then
			-- It leans while the gust pushes and swings back when the gust has passed.
			local g = self:at(x.foot.X, x.foot.Z, t) * power
			x.bend += (g - x.bend) * math.min(1, dt * 2.4 * x.slow)
			local lean = x.bend ^ 1.5 * 0.13 + math.sin(t * 2.1 * x.slow + x.phase) * 0.022 * (0.3 + g) + math.sin(t * 9 * x.slow + x.phase * 3) * 0.006 * g
			local side = math.sin(t * 1.4 * x.slow + x.phase * 2) * 0.02 * (0.3 + g)
			local turn = CFrame.fromAxisAngle(axis, -lean * x.hang * (x.hang > 0 and 2.2 or 1)) * CFrame.fromAxisAngle(d, side) * CFrame.Angles(0, math.sin(t * 1.1 + x.phase) * 0.025 * g, 0)
			x.moved = true
			table.insert(parts, x.part)
			table.insert(frames, CFrame.new(x.foot) * turn * CFrame.new(-x.foot) * x.rest)
		end
	end
	if #parts > 0 then
		workspace:BulkMoveTo(parts, frames, Enum.BulkMoveMode.FireCFrameChanged)
	end
end

function Wind:stop()
	for _, l in self.links do
		l:Disconnect()
	end
	table.clear(self.links)
	for _, x in self.list do
		if x.part.Parent then
			x.part.CFrame = x.rest
		end
	end
	table.clear(self.list)
	workspace.GlobalWind = self.calm
	if self.box then
		self.box:Destroy()
	end
end

return Wind
