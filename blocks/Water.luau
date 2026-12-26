-- Water: a surface that answers. A hand, a foot or a boat pushes it: waves run out and come back from the edge, the wake
-- opens behind, foam, drops and bubbles come where the water breaks. Client side.
-- local pool = Water.on({at = Vector3.new(0, 4, 0), size = Vector2.new(40, 30)})  pool:watch(character)  pool:drop(position, 1)
-- Options: color, foam, mesh true|false (false: over Terrain water, only foam, rings, drops and bubbles), cell, power 1.
-- The moving surface is an EditableMesh: it needs "Allow Mesh / Image APIs" in the settings of the game. Without it, or on a
-- weak device, the rest still plays.
local AssetService = game:GetService("AssetService")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")

local Water = {}
Water.__index = Water

local STEP = 1 / 60
local BODY = { "RightHand", "LeftHand", "Right Arm", "Left Arm", "RightFoot", "LeftFoot", "Right Leg", "Left Leg" }

local function new(class: string, parent: Instance, props: { [string]: any }): any
	local o = Instance.new(class) :: any
	for k, v in props do
		o[k] = v
	end
	o.Parent = parent
	return o
end

local function soft(a: number, b: number, c: number)
	return NumberSequence.new({ NumberSequenceKeypoint.new(0, a), NumberSequenceKeypoint.new(0.3, b), NumberSequenceKeypoint.new(1, c) })
end

function Water.on(place: any, options: any?)
	local o = options or {}
	local at: Vector3, size: Vector2 = place.at, place.size
	if typeof(place) == "Instance" then
		at, size = place.Position + Vector3.new(0, place.Size.Y / 2, 0), Vector2.new(place.Size.X, place.Size.Z)
	end
	local most = UserInputService.TouchEnabled and 28 or 56
	local cell = math.max(o.cell or 0.5, math.max(size.X, size.Y) / most)
	local nx, nz = math.max(4, math.floor(size.X / cell)), math.max(4, math.floor(size.Y / cell))
	local self = setmetatable({ at = at, size = size, nx = nx, nz = nz, dx = size.X / nx, dz = size.Y / nz, h = {}, v = {}, bodies = {}, rings = {}, owed = 0, clock = 0, awake = 0, power = o.power or 1, color = o.color or Color3.fromRGB(40, 130, 150), foam = o.foam or Color3.fromRGB(235, 248, 255) }, Water)
	for i = 1, (nx + 1) * (nz + 1) do
		self.h[i], self.v[i] = 0, 0
	end
	-- As fast as the grid can carry it without breaking up.
	self.speed = math.min(7, 0.5 * math.min(self.dx, self.dz) / STEP)
	self.root = new("Part", workspace, { Name = "Water", Anchored = true, CanCollide = false, CanQuery = false, CanTouch = false, CastShadow = false, Transparency = 1, Size = Vector3.new(0.2, 0.2, 0.2), CFrame = CFrame.new(at) })

	if o.mesh ~= false then
		local ok = pcall(function()
			local mesh = AssetService:CreateEditableMesh()
			local ids = {}
			for j = 0, nz do
				for i = 0, nx do
					table.insert(ids, mesh:AddVertex(Vector3.new(i * self.dx - size.X / 2, 0, j * self.dz - size.Y / 2)))
				end
			end
			for j = 0, nz - 1 do
				for i = 0, nx - 1 do
					local a = j * (nx + 1) + i + 1
					mesh:AddTriangle(ids[a], ids[a + nx + 1], ids[a + nx + 2])
					mesh:AddTriangle(ids[a], ids[a + nx + 2], ids[a + 1])
				end
			end
			local part = AssetService:CreateMeshPartAsync(Content.fromObject(mesh))
			part.Name, part.Anchored, part.CanCollide, part.CanQuery, part.CastShadow = "Surface", true, false, false, false
			part.Material, part.Color, part.Transparency, part.Reflectance = Enum.Material.Glass, self.color, 0.35, 0.12
			part.CFrame, part.Parent = CFrame.new(at), self.root
			self.mesh, self.ids, self.part = mesh, ids, part
		end)
		if not ok then
			self.mesh = nil
		end
	end

	self.link = RunService.PreRender:Connect(function(dt)
		self:_step(dt)
	end)
	return self
end

-- What a body carries: drops, bubbles and foam that follow it.
function Water:_dress(b: any)
	local w = b.r
	local spot = new("Attachment", self.root, {})
	b.spot = spot
	b.drops = new("ParticleEmitter", spot, { Enabled = false, Lifetime = NumberRange.new(0.35, 0.8), Speed = NumberRange.new(4, 10), SpreadAngle = Vector2.new(38, 38), Acceleration = Vector3.new(0, -34, 0), Orientation = Enum.ParticleOrientation.VelocityParallel, Size = NumberSequence.new(w * 0.3, w * 0.1), Squash = NumberSequence.new(0.7), Color = ColorSequence.new(self.foam), Transparency = soft(0.1, 0.2, 1), LightEmission = 0.35, Brightness = 1.5 })
	b.mist = new("ParticleEmitter", spot, { Enabled = false, Texture = "rbxasset://textures/particles/smoke_main.dds", Lifetime = NumberRange.new(0.5, 1.1), Speed = NumberRange.new(0.6, 2.2), SpreadAngle = Vector2.new(80, 80), Drag = 3, Size = NumberSequence.new(w * 0.7, w * 2.4), Rotation = NumberRange.new(0, 360), RotSpeed = NumberRange.new(-60, 60), Color = ColorSequence.new(self.foam), Transparency = soft(0.75, 0.8, 1), LightEmission = 0.2 })
	local deep = new("Attachment", self.root, {})
	b.deep = deep
	b.bubbles = new("ParticleEmitter", deep, { Rate = 0, Lifetime = NumberRange.new(0.4, 1), Speed = NumberRange.new(0.3, 1.4), SpreadAngle = Vector2.new(180, 180), Acceleration = Vector3.new(0, 3.2, 0), Drag = 2, Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, w * 0.06), NumberSequenceKeypoint.new(0.8, w * 0.2), NumberSequenceKeypoint.new(1, w * 0.26) }), Color = ColorSequence.new(self.foam), Transparency = soft(0.5, 0.25, 0.7), LightEmission = 0.5, Brightness = 2 })
	-- Two arms of foam that open behind, and the line between them.
	b.arms = {}
	for i, k in { -1, 1, 0 } do
		local p, q = new("Attachment", self.root, {}), new("Attachment", self.root, {})
		local t = new("Trail", self.root, { Attachment0 = p, Attachment1 = q, Enabled = false, Lifetime = k == 0 and 0.9 or 1.3, MinLength = 0.12, Color = ColorSequence.new(self.foam), Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, k == 0 and 0.72 or 0.35), NumberSequenceKeypoint.new(0.5, k == 0 and 0.86 or 0.7), NumberSequenceKeypoint.new(1, 1) }), WidthScale = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.5), NumberSequenceKeypoint.new(1, k == 0 and 2.4 or 1.6) }), LightEmission = 0.25, LightInfluence = 0.6 })
		b.arms[i] = { p = p, q = q, trail = t, k = k }
	end
end

-- A part, or a character (its hands and feet).
function Water:watch(thing: Instance)
	local list = {}
	if thing:IsA("BasePart") then
		list = { thing }
	else
		for _, n in BODY do
			local p = thing:FindFirstChild(n)
			if p then
				table.insert(list, p)
			end
		end
	end
	for _, p in list do
		local s = (p :: BasePart).Size
		local b = { part = p, r = math.max(0.35, (s.X + s.Z) / 2 * 0.62), last = p.Position, wet = 0, ring = 0, moved = 0 }
		self:_dress(b)
		table.insert(self.bodies, b)
	end
end

-- The water goes down where something enters and comes up where it leaves.
function Water:_push(x: number, z: number, r: number, amount: number)
	local nx, nz, h = self.nx, self.nz, self.h
	local u, w = (x - self.at.X + self.size.X / 2) / self.dx, (z - self.at.Z + self.size.Y / 2) / self.dz
	local ru, rw = math.max(1.2, r / self.dx), math.max(1.2, r / self.dz)
	for j = math.max(1, math.floor(w - rw)), math.min(nz - 1, math.ceil(w + rw)) do
		for i = math.max(1, math.floor(u - ru)), math.min(nx - 1, math.ceil(u + ru)) do
			local d = ((i - u) / ru) ^ 2 + ((j - w) / rw) ^ 2
			if d < 1 then
				local k = j * (nx + 1) + i + 1
				h[k] += amount * (1 - d) ^ 2
			end
		end
	end
	self.awake = 6
end

-- A ring that runs out over the surface: four arcs that make a circle.
function Water:_ring(x: number, z: number, r: number, strength: number)
	if #self.rings > 14 then
		return
	end
	local c = { t = 0, r = r, strength = strength, points = {}, beams = {}, life = 1.1 + strength * 0.5 }
	for i = 0, 3 do
		local a = i * math.pi / 2
		c.points[i + 1] = new("Attachment", self.root, { CFrame = CFrame.new(x - self.at.X, 0.04, z - self.at.Z) * CFrame.Angles(0, -a, 0) })
	end
	for i = 1, 4 do
		c.beams[i] = new("Beam", self.root, { Attachment0 = c.points[i], Attachment1 = c.points[i % 4 + 1], FaceCamera = true, Segments = 10, Color = ColorSequence.new(self.foam), LightEmission = 0.3, LightInfluence = 0.6 })
	end
	c.middle = Vector3.new(x - self.at.X, 0.04, z - self.at.Z)
	table.insert(self.rings, c)
end

function Water:drop(position: Vector3, strength: number?)
	local s = strength or 1
	self:_push(position.X, position.Z, 0.6 + s * 0.6, -0.55 * s * self.power)
	self:_ring(position.X, position.Z, 0.3, s)
end

function Water:_body(b: any, dt: number)
	local p: BasePart = b.part
	if not p.Parent then
		return false
	end
	local now2, last = p.Position, b.last
	b.last = now2
	local half = p.CFrame
	local s = p.Size / 2
	local tall = math.abs(half.RightVector.Y) * s.X + math.abs(half.UpVector.Y) * s.Y + math.abs(half.LookVector.Y) * s.Z
	local low, y = now2.Y - tall, self.at.Y
	local inside = math.abs(now2.X - self.at.X) < self.size.X / 2 and math.abs(now2.Z - self.at.Z) < self.size.Y / 2
	local wet = inside and math.clamp((y - low) / (2 * tall), 0, 1) or 0
	local move = (now2 - last) / math.max(dt, 1e-3)
	local flat = Vector3.new(move.X, 0, move.Z)
	local speed = flat.Magnitude
	local depth = math.min(1, wet * 2.2) * self.power * math.clamp(b.r, 0.5, 1.2) * (0.7 + math.min(0.6, speed * 0.06))
	if b.wet > 0 then
		self:_push(last.X, last.Z, b.r * 1.5, b.deepness)
	end
	if wet > 0 then
		self:_push(now2.X, now2.Z, b.r * 1.5, -depth)
		b.deepness = depth
	end
	local force = move.Magnitude
	-- It went in or came out: a crown of drops and a ring.
	if (wet > 0) ~= (b.wet > 0) and force > 2 then
		local k = math.clamp(force / 14, 0.25, 1.6)
		b.spot.Position = Vector3.new(now2.X - self.at.X, 0.05, now2.Z - self.at.Z)
		b.drops.Speed = NumberRange.new(3 + force * 0.25, 5 + force * 0.6)
		b.drops:Emit(math.floor(10 + 26 * k))
		b.mist:Emit(math.floor(3 + 5 * k))
		self:_ring(now2.X, now2.Z, b.r * 0.7, k)
	end
	b.wet = wet
	local cut = wet > 0 and wet < 1 and speed > 2.5
	if wet > 0 then
		b.moved += speed * dt
		-- The wake turns slowly: a hand that shakes does not draw a comb.
		if speed > 0.5 then
			b.dir = b.dir and (b.dir:Lerp(flat / speed, math.min(1, dt * 7))) or flat / speed
			b.dir = b.dir.Magnitude > 0.05 and b.dir.Unit or flat / speed
		end
		local dir = b.dir or Vector3.xAxis
		local side = Vector3.new(-dir.Z, 0, dir.X)
		local here = Vector3.new(now2.X - self.at.X, 0, now2.Z - self.at.Z)
		for _, a in b.arms do
			local w = a.k == 0 and b.r * 0.55 or b.r * 0.16
			local up = math.max(0, self:height(now2.X + side.X * a.k * b.r * 1.4, now2.Z + side.Z * a.k * b.r * 1.4))
			a.up = (a.up or 0) + (up - (a.up or 0)) * math.min(1, dt * 6)
			local c = here + side * (a.k * b.r * (0.75 + 0.1 * math.sin(self.clock * 6 + a.k))) + dir * (a.k == 0 and -b.r * 0.5 or b.r * 0.2) + Vector3.new(0, 0.05 + a.up, 0)
			a.p.Position, a.q.Position = c - side * w, c + side * w
		end
		b.spot.Position = here + dir * b.r * 0.8 + Vector3.new(0, 0.1, 0)
		b.deep.Position = here + Vector3.new(0, -math.min(1.6, tall), 0) - dir * b.r * 0.6
		b.bubbles.Rate = math.min(70, 8 + speed * 5)
		if cut and speed > 5 then
			b.sprayed = (b.sprayed or 0) + speed * dt * 1.6
			if b.sprayed > 1 then
				b.drops.Speed = NumberRange.new(2 + speed * 0.2, 3 + speed * 0.45)
				b.drops:Emit(math.floor(b.sprayed))
				b.sprayed %= 1
			end
		end
		if b.moved > 3.2 then
			b.moved = 0
			self:_ring(now2.X, now2.Z, b.r * 0.8, 0.35)
		end
	else
		b.bubbles.Rate = 0
	end
	for _, a in b.arms do
		a.trail.Enabled = cut
	end
	return true
end

function Water:height(x: number, z: number): number
	local i, j = math.floor((x - self.at.X + self.size.X / 2) / self.dx + 0.5), math.floor((z - self.at.Z + self.size.Y / 2) / self.dz + 0.5)
	return self.h[math.clamp(j, 0, self.nz) * (self.nx + 1) + math.clamp(i, 0, self.nx) + 1]
end

function Water:_wave()
	local nx, nz, h, v = self.nx, self.nz, self.h, self.v
	local W = nx + 1
	local a, b = (self.speed / self.dx) ^ 2 * STEP, (self.speed / self.dz) ^ 2 * STEP
	local sum = 0
	for j = 0, nz do
		for i = 0, nx do
			local k = j * W + i + 1
			local c = h[k]
			-- At the edge the wave meets itself, so it comes back.
			local l, r = i > 0 and h[k - 1] or c, i < nx and h[k + 1] or c
			local u, d = j > 0 and h[k - W] or c, j < nz and h[k + W] or c
			v[k] = (v[k] + (l + r - 2 * c) * a + (u + d - 2 * c) * b) * 0.988
			sum += c
		end
	end
	sum /= #h
	for k = 1, #h do
		h[k] = math.clamp((h[k] + v[k] * STEP - sum) * 0.9985, -0.75, 0.75)
	end
end

function Water:_step(dt: number)
	self.clock += dt
	for i = #self.bodies, 1, -1 do
		if not self:_body(self.bodies[i], dt) then
			self:_undress(table.remove(self.bodies, i))
		end
	end
	for i = #self.rings, 1, -1 do
		local c = self.rings[i]
		c.t += dt
		local u = c.t / c.life
		if u >= 1 then
			for _, x in c.beams do
				x:Destroy()
			end
			for _, x in c.points do
				x:Destroy()
			end
			table.remove(self.rings, i)
		else
			local r = c.r + self.speed * 0.8 * c.t * (1 - u * 0.35)
			for q, p in c.points do
				local a = (q - 1) * math.pi / 2
				p.CFrame = CFrame.new(c.middle + Vector3.new(math.sin(a) * r, 0, -math.cos(a) * r)) * CFrame.Angles(0, -a, 0)
			end
			for _, x in c.beams do
				x.CurveSize0, x.CurveSize1 = r * 0.5523, r * 0.5523
				x.Width0 = (0.03 + 0.06 * c.strength) * (1 - u * 0.5)
				x.Width1 = x.Width0
				x.Transparency = NumberSequence.new(math.clamp(0.45 + u * 0.6, 0, 1))
			end
		end
	end
	if not self.mesh or self.awake <= 0 then
		return
	end
	-- Still water costs nothing: the grid sleeps some seconds after the last touch.
	self.awake -= dt
	self.owed = math.min(self.owed + dt, 4 * STEP)
	while self.owed >= STEP do
		self.owed -= STEP
		self:_wave()
	end
	local W = self.nx + 1
	for j = 0, self.nz do
		for i = 0, self.nx do
			local k = j * W + i + 1
			self.mesh:SetPosition(self.ids[k], Vector3.new(i * self.dx - self.size.X / 2, self.h[k], j * self.dz - self.size.Y / 2))
		end
	end
end

function Water:_undress(b: any)
	b.spot:Destroy()
	b.deep:Destroy()
	for _, a in b.arms do
		a.trail:Destroy()
		a.p:Destroy()
		a.q:Destroy()
	end
end

function Water:destroy()
	if self.link then
		self.link:Disconnect()
		self.link = nil
	end
	self.root:Destroy()
	if self.mesh then
		self.mesh:Destroy()
	end
end

return Water
