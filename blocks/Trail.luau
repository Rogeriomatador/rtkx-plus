-- Trail: a layered trail for a blade, a hand or anything that flies. Client side.
-- local t = Trail.on(part, {color = Color3.fromRGB(90, 190, 255), style = "silk"})  t:set(false)  t:destroy()
-- style: silk (threads that braid), fire, electric, wind, star. Options: second, width 1, life 0.35, from and to (where it
-- starts and ends along the longest side of the part, 0 to 1), sparks 1 (0 = none).
local RunService = game:GetService("RunService")

local Trail = {}
Trail.__index = Trail

local STYLES = {
	silk = { threads = 4, wave = 0.16, speed = 9, jitter = 0, rate = 26, lift = 0, body = 0.42 },
	fire = { threads = 5, wave = 0.24, speed = 15, jitter = 0.05, rate = 70, lift = 9, body = 0.3 },
	electric = { threads = 5, wave = 0.05, speed = 30, jitter = 0.34, rate = 40, lift = 0, body = 0.62 },
	wind = { threads = 6, wave = 0.12, speed = 7, jitter = 0, rate = 0, lift = 0, body = 0.8 },
	star = { threads = 3, wave = 0.2, speed = 6, jitter = 0, rate = 60, lift = -5, body = 0.5 },
}
local WHITE = Color3.new(1, 1, 1)
local CORE = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(0.35, 0.8), NumberSequenceKeypoint.new(1, 0) })

local function fade(from: number, middle: number)
	return NumberSequence.new({ NumberSequenceKeypoint.new(0, from), NumberSequenceKeypoint.new(0.45, middle), NumberSequenceKeypoint.new(1, 1) })
end

local function new(class: string, parent: Instance, props: { [string]: any }): any
	local o = Instance.new(class) :: any
	for k, v in props do
		o[k] = v
	end
	o.Parent = parent
	return o
end

function Trail.on(part: BasePart, options: any?)
	local o = options or {}
	local style = STYLES[o.style or "silk"] or STYLES.silk
	local color: Color3 = o.color or Color3.fromRGB(110, 190, 255)
	local h, s, v = color:ToHSV()
	local second: Color3 = o.second or Color3.fromHSV((h + (o.style == "fire" and -0.06 or 0.09)) % 1, math.min(1, s * 1.15 + 0.1), v * 0.7)
	local life, width = o.life or 0.35, o.width or 1
	local size = part.Size
	local long = math.max(size.X, size.Y, size.Z)
	local axis = long == size.Y and Vector3.yAxis or long == size.X and Vector3.xAxis or Vector3.zAxis
	local side = axis == Vector3.xAxis and Vector3.yAxis or Vector3.xAxis
	local a, b = o.from or 0.35, o.to or 1
	local self = setmetatable({ parts = {}, trails = {}, threads = {}, on = true, clock = 0, seed = math.random(1, 1000) }, Trail)

	-- A place along the blade: 0 is one end, 1 the other.
	local function at(u: number)
		local x = new("Attachment", part, { Position = axis * ((u - 0.5) * long) })
		table.insert(self.parts, x)
		return x
	end
	local function ribbon(p: Attachment, q: Attachment, props: any)
		props.Attachment0, props.Attachment1, props.LightEmission, props.MinLength = p, q, props.LightEmission or 1, 0.05
		local t = new("Trail", part, props)
		table.insert(self.trails, t)
		table.insert(self.parts, t)
		return t
	end

	local base, tip = at(a), at(b)
	-- The body: soft, wide, from white to the color to the second color.
	ribbon(base, tip, { Lifetime = life, Color = ColorSequence.new({ ColorSequenceKeypoint.new(0, color:Lerp(WHITE, 0.55)), ColorSequenceKeypoint.new(0.25, color), ColorSequenceKeypoint.new(1, second) }), Transparency = fade(style.body, style.body + (1 - style.body) * 0.45), WidthScale = CORE, Brightness = 1.6 })
	-- The outer third again, longer and fainter, so that the end is not cut off.
	ribbon(at(a + (b - a) * 0.6), tip, { Lifetime = life * 1.6, Color = ColorSequence.new(color, second), Transparency = fade(0.72, 0.86), WidthScale = CORE, Brightness = 1.3 })
	-- The hot line that the tip draws.
	local edge = 0.05 * width * math.min(1, long / 4)
	ribbon(at(b - edge * 1.6 / long), at(b + edge * 0.4 / long), { Lifetime = life * 1.25, Color = ColorSequence.new(WHITE, color), Transparency = fade(0, 0.25), WidthScale = CORE, Brightness = 3 })
	-- Threads between the base and the tip that move along the blade while it flies.
	for i = 1, style.threads do
		local u = a + (b - a) * (0.12 + 0.8 * (i - 0.5) / style.threads)
		local p, q = at(u), at(u)
		local thin = (0.02 + 0.03 * ((i * 7) % 5) / 5) * width * math.max(0.4, long / 5)
		ribbon(p, q, { Lifetime = life * (0.7 + 0.25 * ((i * 3) % 4)), Color = ColorSequence.new(color:Lerp(WHITE, 0.7), i % 2 == 0 and second or color), Transparency = fade(0.1, 0.45), WidthScale = CORE, Brightness = 2.2 })
		table.insert(self.threads, { p = p, q = q, u = u, thin = thin, phase = i * 1.7 })
	end
	if style.rate > 0 and o.sparks ~= 0 then
		local spark = new("ParticleEmitter", tip, {
			Rate = style.rate * (o.sparks or 1), Lifetime = NumberRange.new(life * 0.8, life * 2.2), Speed = NumberRange.new(0.5, 3), SpreadAngle = Vector2.new(180, 180), Drag = 2.5,
			Acceleration = Vector3.new(0, style.lift, 0), VelocityInheritance = 0.12, LightEmission = 1, Brightness = 3, Rotation = NumberRange.new(0, 360), RotSpeed = NumberRange.new(-180, 180),
			Color = ColorSequence.new(color:Lerp(WHITE, 0.6), second), Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.05 * long * width), NumberSequenceKeypoint.new(0.2, 0.07 * long * width), NumberSequenceKeypoint.new(1, 0) }),
		})
		self.sparks = spark
	end
	self.link = RunService.PreRender:Connect(function(dt)
		if not part.Parent then
			self:destroy()
			return
		elseif not self.on then
			return
		end
		self.clock += dt
		for _, t in self.threads do
			local w = math.sin(self.clock * style.speed + t.phase) * style.wave * (b - a) * 0.5
			if style.jitter > 0 then
				w += (math.noise(self.clock * 23, t.phase, self.seed) * 2) * style.jitter * (b - a) * 0.6
			end
			local u = math.clamp(t.u + w, a, b)
			local across = side * math.cos(self.clock * style.speed + t.phase) * long * 0.02
			t.p.Position = axis * ((u - 0.5) * long - t.thin) + across
			t.q.Position = axis * ((u - 0.5) * long + t.thin) + across
		end
	end)
	return self
end

function Trail:set(on: boolean)
	self.on = on
	for _, t in self.trails do
		t.Enabled = on
	end
	if self.sparks then
		self.sparks.Enabled = on
	end
end

function Trail:destroy()
	if self.link then
		self.link:Disconnect()
		self.link = nil
	end
	for _, x in self.parts do
		x:Destroy()
	end
	table.clear(self.parts)
	table.clear(self.trails)
end

return Trail
