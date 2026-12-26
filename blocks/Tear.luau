-- Tear: a tear in the air. It opens as a thin line, spreads with a jagged edge, breathes, pulls dust in and closes. Client side.
-- local t = Tear.open(CFrame.new(0, 8, 0), {height = 12, color = Color3.fromRGB(170, 90, 255), life = 6})  t:close()
-- Options: inside (color of the other side), width (of height, 0.22), cracks 7, pull 1 (0 = no dust), life (nil = until close), seed.
local RunService = game:GetService("RunService")

local Tear = {}
Tear.__index = Tear

local WHITE = Color3.new(1, 1, 1)

local function new(class: string, parent: Instance, props: { [string]: any }): any
	local o = Instance.new(class) :: any
	for k, v in props do
		o[k] = v
	end
	o.Parent = parent
	return o
end

function Tear.open(cframe: CFrame, options: any?)
	local o = options or {}
	local H, color: Color3 = o.height or 10, o.color or Color3.fromRGB(165, 95, 255)
	local inside: Color3 = o.inside or color:Lerp(Color3.new(0, 0, 0.02), 0.93)
	local rng = Random.new(o.seed or math.random(1, 1e6))
	local n, wide = 13, H * (o.width or 0.22)
	local self = setmetatable({ clock = 0, closing = nil, chains = {}, life = o.life }, Tear)
	-- One still part holds everything.
	local root = new("Part", workspace, { Name = "Tear", Anchored = true, CanCollide = false, CanQuery = false, CanTouch = false, CastShadow = false, Transparency = 1, Size = Vector3.new(H * 0.9, H * 0.9, H * 0.9), CFrame = cframe })
	self.root = root

	-- The line down the middle: short steps that go left and right, never the same length.
	local spine, lean = {}, 0
	for i = 0, n do
		local u = i / n
		lean = lean * 0.45 + rng:NextNumber(-1, 1) * H * 0.05 * (i % 2 == 0 and 1 or -1)
		local y = (u - 0.5) * H + (i > 0 and i < n and rng:NextNumber(-0.25, 0.25) * H / n or 0)
		local open = math.max(0, math.sin(math.pi * u)) ^ 0.75
		spine[i] = { at = Vector3.new(lean * open, y, 0), open = open * rng:NextNumber(0.62, 1.15), tip = math.min(1, open * 2.2), phase = rng:NextNumber(0, 6), point = new("Attachment", root, {}) }
	end
	-- A calmer line for the glow, so that wide ribbons do not break at each corner.
	local calm = {}
	for i = 0, n do
		calm[i] = { u = i / n, point = new("Attachment", root, {}) }
	end
	-- One line over the other: three soft glows, the hot edge, the dark other side and its haze.
	local function chain(points: any, first: number, last: number, grow: number, more: number, props: any)
		local c = { list = {}, grow = grow, more = more, points = points, first = first }
		for i = first, last - 1 do
			local p = table.clone(props)
			p.Attachment0, p.Attachment1, p.FaceCamera, p.Segments = points[i].point, points[i + 1].point, true, 1
			table.insert(c.list, new("Beam", root, p))
		end
		table.insert(self.chains, c)
		return c
	end
	local function flat(t: number)
		return NumberSequence.new(t)
	end
	for i, w in { 0.24, 0.17, 0.11, 0.06, 0.03 } do
		chain(calm, 0, n, 1.1, w, { Color = ColorSequence.new(color), Transparency = flat(0.955 - i * 0.02), LightEmission = 1, Brightness = 1.5, ZOffset = -0.4 + i * 0.05 })
	end
	chain(spine, 0, n, 1.06, 0.013, { Color = ColorSequence.new(color:Lerp(WHITE, 0.75)), Transparency = flat(0), LightEmission = 1, Brightness = 3, ZOffset = -0.1 })
	chain(spine, 0, n, 0.94, 0, { Color = ColorSequence.new(inside), Transparency = flat(0), LightEmission = 0, Brightness = 1, ZOffset = 0.05 })
	chain(calm, 1, n - 1, 0.74, 0, { Color = ColorSequence.new(inside), Transparency = flat(0), LightEmission = 0, Brightness = 1, ZOffset = 0.08 })
	chain(spine, 1, n - 1, 0.42, 0, { Color = ColorSequence.new(inside:Lerp(color, 0.35)), Transparency = flat(0.55), LightEmission = 0.6, Brightness = 1, ZOffset = 0.12 })

	-- Cracks that leave the edge and split once.
	self.cracks = {}
	local function crack(from: Vector3, angle: number, len: number, w: number, depth: number, delay: number)
		local steps, p = depth == 0 and 5 or 3, from
		local pts = { [0] = { at = from, w = w } }
		for i = 1, steps do
			angle += rng:NextNumber(-0.7, 0.7)
			p += Vector3.new(math.cos(angle), math.sin(angle), 0) * len / steps * rng:NextNumber(0.7, 1.3)
			pts[i] = { at = p, w = w * (1 - i / steps) }
			if depth == 0 and i == 2 then
				crack(p, angle + (rng:NextNumber() < 0.5 and -0.9 or 0.9), len * 0.5, w * 0.6, 1, delay + 0.08)
			end
		end
		local beams = {}
		for i = 0, steps do
			pts[i].point = new("Attachment", root, { Position = pts[i].at })
		end
		for i = 0, steps - 1 do
			for k, x in { { 3.2, 0.7, color, -0.15 }, { 1, 0, color:Lerp(WHITE, 0.7), 0 } } do
				table.insert(beams, { beam = new("Beam", root, { Attachment0 = pts[i].point, Attachment1 = pts[i + 1].point, FaceCamera = true, Segments = 1, Color = ColorSequence.new(x[3]), Transparency = flat(x[2]), LightEmission = 1, Brightness = 3, ZOffset = x[4], Width0 = 0, Width1 = 0 }), a = pts[i].w * x[1], b = pts[i + 1].w * x[1], step = i, hot = k == 2 })
			end
		end
		table.insert(self.cracks, { beams = beams, delay = delay, steps = steps, phase = rng:NextNumber(0, 6) })
	end
	local many = o.cracks or 7
	for i = 1, many do
		local k = math.clamp(math.floor(1 + (i - 0.5) / many * (n - 1)), 1, n - 1)
		local s, dir = spine[k], i % 2 == 0 and 1 or -1
		crack(s.at + Vector3.new(dir * s.open * wide * 0.5, 0, 0), dir > 0 and rng:NextNumber(-0.6, 0.6) or math.pi + rng:NextNumber(-0.6, 0.6), H * rng:NextNumber(0.16, 0.34), H * 0.011, 0, 0.12 + i * 0.03)
	end

	if o.pull ~= 0 then
		-- Dust and thin lines of light that the tear pulls in from all around.
		local k = o.pull or 1
		self.dust = new("ParticleEmitter", root, { Shape = Enum.ParticleEmitterShape.Sphere, ShapeStyle = Enum.ParticleEmitterShapeStyle.Surface, ShapeInOut = Enum.ParticleEmitterShapeInOut.Inward, Rate = 34 * k, Speed = NumberRange.new(H * 0.35, H * 0.6), Lifetime = NumberRange.new(0.7, 0.95), Acceleration = Vector3.zero, LightEmission = 1, Brightness = 3, Orientation = Enum.ParticleOrientation.VelocityParallel, Color = ColorSequence.new(color, WHITE), Size = NumberSequence.new(H * 0.03, H * 0.008), Squash = NumberSequence.new(1.6, 2.6), Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.4, 0.3), NumberSequenceKeypoint.new(1, 0) }) })
	end
	-- Small stars on the other side.
	local window = new("Attachment", root, {})
	self.stars = new("ParticleEmitter", window, { Rate = 16, Speed = NumberRange.new(0, H * 0.03), SpreadAngle = Vector2.new(180, 180), Lifetime = NumberRange.new(0.6, 1.4), LightEmission = 1, Brightness = 3, ZOffset = 0.3, Color = ColorSequence.new(WHITE, color), Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0), NumberSequenceKeypoint.new(0.5, H * 0.014), NumberSequenceKeypoint.new(1, 0) }) })
	self.window = window
	self.lamp = new("PointLight", root, { Color = color, Range = math.min(60, H * 2.6), Brightness = 0 })

	local flash = 1
	local function draw(dt: number)
		self.clock += dt
		local t, shut = self.clock, self.closing and self.clock - self.closing or nil
		-- First a line as tall as the tear, then the width, a little too far and back.
		local tall = math.clamp(t / 0.14, 0, 1)
		local w = math.clamp((t - 0.1) / 0.32, 0, 1)
		local spread = w <= 0 and 0.03 or 1 + 0.28 * math.sin(w * math.pi) * (1 - w) - (1 - w) ^ 3 * 0.97
		if shut then
			spread *= math.max(0, 1 - (shut / 0.28) ^ 2)
			tall = shut < 0.28 and 1 or math.max(0, 1 - (shut - 0.28) / 0.14)
			if shut > 0.5 then
				self:destroy()
				return
			end
		end
		flash = math.max(0, 1 - t / 0.35) + (shut and math.max(0, 1 - math.abs(shut - 0.26) / 0.1) or 0)
		for i = 0, n do
			local s = spine[i]
			local beat = 1 + 0.12 * math.sin(t * 3.1 + s.phase) + 0.1 * math.noise(t * 2.3, s.phase, 1)
			s.now = s.open * spread * beat * wide
			s.point.Position = Vector3.new(s.at.X + math.noise(t * 1.4, s.phase, 9) * wide * 0.14 * s.open, s.at.Y * tall, 0)
		end
		for i = 0, n do
			local c, k = calm[i], math.max(0, math.sin(math.pi * i / n))
			local a, z = spine[math.max(0, i - 1)], spine[math.min(n, i + 1)]
			c.now, c.tip = (a.now + spine[i].now + z.now) / 3, k ^ 0.6 * (0.3 + 0.7 * math.min(1, spread))
			c.point.Position = Vector3.new((a.at.X + spine[i].at.X + z.at.X) * 0.2, (i / n - 0.5) * H * (1 + 0.05 * tall) * tall, 0)
		end
		for _, c in self.chains do
			for k, b in c.list do
				local p, q = c.points[c.first + k - 1], c.points[c.first + k]
				b.Width0, b.Width1 = p.now * c.grow + c.more * H * tall * (1 + flash) * p.tip, q.now * c.grow + c.more * H * tall * (1 + flash) * q.tip
			end
		end
		for _, c in self.cracks do
			local grown = math.clamp((t - c.delay) / 0.22, 0, 1) * c.steps
			local flick = 0.75 + 0.5 * math.noise(t * 9, c.phase, 3)
			for _, b in c.beams do
				local k = math.clamp(grown - b.step, 0, 1) * flick * (shut and math.max(0, 1 - shut / 0.2) or 1)
				b.beam.Width0, b.beam.Width1 = b.a * k, b.b * k
			end
		end
		self.window.Position = Vector3.new(rng:NextNumber(-0.3, 0.3) * wide, rng:NextNumber(-0.32, 0.32) * H, 0)
		self.lamp.Brightness = (1.6 + flash * 5 + 0.5 * math.noise(t * 6, 2, 2)) * math.max(0.02, spread)
		if shut then
			if self.dust then
				self.dust.Enabled = false
			end
			self.stars.Enabled = false
		elseif self.life and t > self.life then
			self:close()
		end
	end
	draw(0)
	self.link = RunService.PreRender:Connect(draw)
	return self
end

function Tear:close()
	self.closing = self.closing or self.clock
end

function Tear:destroy()
	if self.link then
		self.link:Disconnect()
		self.link = nil
	end
	self.root:Destroy()
end

return Tear
