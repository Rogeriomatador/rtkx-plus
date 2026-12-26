-- Burst: a hit with weight, in layers: flash, two rings, sparks, embers, smoke, pieces of the ground, light. Client side.
-- Burst.at(position, {color = Color3.fromRGB(120, 190, 255), size = 8, kind = "magic"})  -- magic, fire, ground, light
-- Options: normal (the side it leaves from, up), second (color).
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")

local Burst = {}
local WHITE = Color3.new(1, 1, 1)
local SMOKE = "rbxasset://textures/particles/smoke_main.dds"
local KINDS = {
	magic = { sparks = 46, embers = 30, smoke = 6, pieces = 0, rings = 2, fall = -8, flash = 1 },
	fire = { sparks = 40, embers = 44, smoke = 16, pieces = 0, rings = 1, fall = 5, flash = 1 },
	ground = { sparks = 14, embers = 0, smoke = 22, pieces = 12, rings = 1, fall = -60, flash = 0.5 },
	light = { sparks = 70, embers = 46, smoke = 0, pieces = 0, rings = 3, fall = 0, flash = 1.3 },
}

local function new(class: string, parent: Instance, props: { [string]: any }): any
	local o = Instance.new(class) :: any
	for k, v in props do
		o[k] = v
	end
	o.Parent = parent
	return o
end
local function points(...)
	local list = {}
	for _, p in { ... } do
		table.insert(list, NumberSequenceKeypoint.new(p[1], p[2]))
	end
	return NumberSequence.new(list)
end

function Burst.at(position: Vector3, options: any?)
	local o = options or {}
	local kind = KINDS[o.kind or "magic"] or KINDS.magic
	local S, color: Color3 = o.size or 8, o.color or Color3.fromRGB(120, 190, 255)
	local h, s, v = color:ToHSV()
	local second: Color3 = o.second or Color3.fromHSV((h + 0.07) % 1, math.min(1, s + 0.15), v * 0.75)
	local up: Vector3 = o.normal or Vector3.yAxis
	local less = UserInputService.TouchEnabled and 0.5 or 1
	local frame = CFrame.lookAlong(position, up) * CFrame.Angles(-math.pi / 2, 0, 0) -- its Y is the way out
	local root = new("Part", workspace, { Name = "Burst", Anchored = true, CanCollide = false, CanQuery = false, CanTouch = false, CastShadow = false, Transparency = 1, Size = Vector3.new(S * 0.16, S * 0.16, S * 0.16), CFrame = frame })
	local flash = new("Part", root, { Name = "Flash", Shape = Enum.PartType.Ball, Anchored = true, CanCollide = false, CanQuery = false, CanTouch = false, CastShadow = false, Material = Enum.Material.Neon, Color = color:Lerp(WHITE, 0.6), Size = Vector3.new(0.1, 0.1, 0.1), CFrame = frame })
	local lamp = new("PointLight", root, { Color = color, Range = math.min(60, S * 3.5), Brightness = 6 * kind.flash })
	local hot = color:Lerp(WHITE, 0.7)

	local function emit(n: number, props: any)
		props.Enabled = false
		local e = new("ParticleEmitter", root, props)
		if n > 0 then
			e:Emit(math.ceil(n * less))
		end
	end
	-- Lines of light that fly out and slow down.
	emit(kind.sparks, { Lifetime = NumberRange.new(0.25, 0.6), Speed = NumberRange.new(S * 2.5, S * 7), SpreadAngle = Vector2.new(o.kind == "ground" and 60 or 180, o.kind == "ground" and 60 or 180), Drag = 5, Acceleration = Vector3.new(0, kind.fall, 0), Orientation = Enum.ParticleOrientation.VelocityParallel, Size = points({ 0, S * 0.09 }, { 0.3, S * 0.06 }, { 1, 0 }), Squash = NumberSequence.new(3.2, 1.5), Color = ColorSequence.new(hot, color), LightEmission = 1, Brightness = 4 })
	-- Embers that stay longer and wander.
	emit(kind.embers, { Lifetime = NumberRange.new(0.6, 1.5), Speed = NumberRange.new(S * 0.6, S * 2.4), SpreadAngle = Vector2.new(180, 180), Drag = 3, Acceleration = Vector3.new(0, kind.fall * 0.4 + 2, 0), Size = points({ 0, 0 }, { 0.15, S * 0.045 }, { 1, 0 }), Color = ColorSequence.new(color, second), LightEmission = 1, Brightness = 3, WindAffectsDrag = true })
	emit(kind.smoke, { Texture = SMOKE, Lifetime = NumberRange.new(0.7, 1.6), Speed = NumberRange.new(S * 0.4, S * 1.5), SpreadAngle = Vector2.new(85, 85), Drag = 3.5, Rotation = NumberRange.new(0, 360), RotSpeed = NumberRange.new(-50, 50), Size = points({ 0, S * 0.18 }, { 1, S * 0.75 }), Color = ColorSequence.new(o.kind == "ground" and Color3.fromRGB(150, 132, 112) or second:Lerp(Color3.new(0.1, 0.1, 0.12), 0.6)), Transparency = points({ 0, 0.45 }, { 0.4, 0.7 }, { 1, 1 }), LightEmission = o.kind == "ground" and 0 or 0.35, WindAffectsDrag = true })

	-- Rings: four arcs each. The first lies flat, the others are tilted.
	local rings = {}
	for i = 1, kind.rings do
		local tilt = i == 1 and CFrame.identity or CFrame.Angles(1.1 * (i % 2 == 0 and 1 or -1), i * 0.9, 0.35)
		local ring = { tilt = tilt, points = {}, beams = {}, delay = (i - 1) * 0.05, far = S * (i == 1 and 1.15 or 0.8) }
		for q = 1, 4 do
			ring.points[q] = new("Attachment", root, {})
		end
		for q = 1, 4 do
			for _, x in { { 1, hot, 0.05 }, { 3.6, color, 0.72 } } do
				table.insert(ring.beams, { b = new("Beam", root, { Attachment0 = ring.points[q], Attachment1 = ring.points[q % 4 + 1], FaceCamera = true, Segments = 12, Color = ColorSequence.new(x[2]), LightEmission = 1, Brightness = 3, Width0 = 0, Width1 = 0, Transparency = NumberSequence.new(x[3]) }), w = x[1], a = x[3] })
			end
		end
		table.insert(rings, ring)
	end
	-- Pieces of the ground jump and fall. They are only for the eyes: no physics.
	local pieces = {}
	local under = kind.pieces > 0 and workspace:Raycast(position + up, -up * 6)
	for i = 1, math.ceil(kind.pieces * less) do
		local a, w = i * 2.4, S * (0.05 + 0.09 * math.random())
		local p = new("Part", root, { Anchored = true, CanCollide = false, CanQuery = false, CanTouch = false, Size = Vector3.new(w, w * 0.7, w * 1.2), Color = under and under.Instance.Color or Color3.fromRGB(120, 104, 90), Material = under and under.Material ~= Enum.Material.Water and under.Material or Enum.Material.Slate })
		table.insert(pieces, { p = p, v = (up * (1.5 + math.random() * 1.6) + Vector3.new(math.cos(a), 0, math.sin(a)) * (0.7 + math.random())) * S * 1.25, at = position, spin = Vector3.new(math.random() - 0.5, math.random() - 0.5, math.random() - 0.5) * 16, turn = CFrame.Angles(a, a * 2, 0) })
	end

	local t, link = 0, nil
	link = RunService.PreRender:Connect(function(dt)
		t += dt
		local f = math.clamp(t / 0.16, 0, 1)
		flash.Size = Vector3.one * S * 0.55 * kind.flash * (1 - (1 - f) ^ 3)
		flash.Transparency = math.clamp(0.15 + f * 0.95, 0, 1)
		lamp.Brightness = 6 * kind.flash * math.max(0, 1 - t / 0.5) ^ 2
		for _, r in rings do
			local u = math.clamp((t - r.delay) / 0.5, 0, 1)
			local e = 1 - (1 - u) ^ 3
			local R = r.far * e
			for q, p in r.points do
				local a = (q - 1) * math.pi / 2
				p.CFrame = r.tilt * CFrame.new(math.sin(a) * R, 0, -math.cos(a) * R) * CFrame.Angles(0, -a, 0)
			end
			for _, b in r.beams do
				b.b.CurveSize0, b.b.CurveSize1 = R * 0.5523, R * 0.5523
				local w = S * 0.05 * b.w * (1 - u) * math.min(1, u * 8)
				b.b.Width0, b.b.Width1 = w, w
				b.b.Transparency = NumberSequence.new(b.a + (1 - b.a) * u)
			end
		end
		for _, x in pieces do
			x.v += Vector3.new(0, -70, 0) * dt
			x.at += x.v * dt
			if x.at.Y < position.Y and x.v.Y < 0 then
				x.at, x.v, x.spin = Vector3.new(x.at.X, position.Y, x.at.Z), Vector3.new(x.v.X * 0.4, -x.v.Y * 0.25, x.v.Z * 0.4), x.spin * 0.4
			end
			x.turn *= CFrame.Angles(x.spin.X * dt, x.spin.Y * dt, x.spin.Z * dt)
			x.p.CFrame = CFrame.new(x.at) * x.turn
			x.p.Transparency = math.clamp((t - 1.1) / 0.5, 0, 1)
		end
		if t > 1.7 then
			link:Disconnect()
			root:Destroy()
		end
	end)
end

return Burst
