-- A stand-in for Roblox with a clock of its own, only for tests on this computer: it runs real modules, scripts, players
-- and effects for some seconds of pretend time. It proves the logic and the looks of the code, not the real Studio.
local real_print = print
local now, wake, threads, errors, logs = 0, {}, {}, {}, {}
-- Numbers of space -------------------------------------------------------------------------------------------------
local Vector3 = { __type = "Vector3" }
local V3 = function(x, y, z)
	return setmetatable({ X = x, Y = y, Z = z }, Vector3)
end
Vector3.new = function(x, y, z)
	return V3(x or 0, y or 0, z or 0)
end
local vm = {
	Dot = function(a, b)
		return a.X * b.X + a.Y * b.Y + a.Z * b.Z
	end,
	Cross = function(a, b)
		return V3(a.Y * b.Z - a.Z * b.Y, a.Z * b.X - a.X * b.Z, a.X * b.Y - a.Y * b.X)
	end,
	Lerp = function(a, b, t)
		return V3(a.X + (b.X - a.X) * t, a.Y + (b.Y - a.Y) * t, a.Z + (b.Z - a.Z) * t)
	end,
	FuzzyEq = function(a, b, e)
		return (a - b).Magnitude < (e or 1e-5)
	end,
}
Vector3.__index = function(v, k)
	if k == "Magnitude" then
		return math.sqrt(v.X * v.X + v.Y * v.Y + v.Z * v.Z)
	elseif k == "Unit" then
		return v * (1 / v.Magnitude)
	elseif vm[k] then
		return vm[k]
	end
	error("Vector3 has no " .. tostring(k), 2)
end
Vector3.__add = function(a, b)
	return V3(a.X + b.X, a.Y + b.Y, a.Z + b.Z)
end
Vector3.__sub = function(a, b)
	return V3(a.X - b.X, a.Y - b.Y, a.Z - b.Z)
end
Vector3.__mul = function(a, b)
	if type(a) == "number" then
		return V3(a * b.X, a * b.Y, a * b.Z)
	elseif type(b) == "number" then
		return V3(a.X * b, a.Y * b, a.Z * b)
	end
	return V3(a.X * b.X, a.Y * b.Y, a.Z * b.Z)
end
Vector3.__div = function(a, b)
	return type(b) == "number" and V3(a.X / b, a.Y / b, a.Z / b) or V3(a.X / b.X, a.Y / b.Y, a.Z / b.Z)
end
Vector3.__unm = function(a)
	return V3(-a.X, -a.Y, -a.Z)
end
Vector3.__eq = function(a, b)
	return a.X == b.X and a.Y == b.Y and a.Z == b.Z
end
Vector3.zero, Vector3.one, Vector3.xAxis, Vector3.yAxis, Vector3.zAxis = V3(0, 0, 0), V3(1, 1, 1), V3(1, 0, 0), V3(0, 1, 0), V3(0, 0, 1)
local Vector2 = { __type = "Vector2" }
Vector2.__index = Vector2
Vector2.new = function(x, y)
	return setmetatable({ X = x or 0, Y = y or 0 }, Vector2)
end
local CFrame = { __type = "CFrame" }
local function CF(p, m)
	return setmetatable({ p = p, m = m }, CFrame)
end
local ID = { 1, 0, 0, 0, 1, 0, 0, 0, 1 }
local function turn(m, v)
	return V3(m[1] * v.X + m[2] * v.Y + m[3] * v.Z, m[4] * v.X + m[5] * v.Y + m[6] * v.Z, m[7] * v.X + m[8] * v.Y + m[9] * v.Z)
end
local function times(m, n)
	local o = table.create(9)
	for i = 0, 2 do
		for j = 1, 3 do
			o[i * 3 + j] = m[i * 3 + 1] * n[j] + m[i * 3 + 2] * n[3 + j] + m[i * 3 + 3] * n[6 + j]
		end
	end
	return o
end
local cm = {
	Inverse = function(f)
		local m = f.m
		local t = { m[1], m[4], m[7], m[2], m[5], m[8], m[3], m[6], m[9] }
		return CF(-turn(t, f.p), t)
	end,
	PointToWorldSpace = function(f, v)
		return f.p + turn(f.m, v)
	end,
	VectorToWorldSpace = function(f, v)
		return turn(f.m, v)
	end,
	GetComponents = function(f)
		return f.p.X, f.p.Y, f.p.Z, table.unpack(f.m)
	end,
}
cm.PointToObjectSpace = function(f, v)
	return f:Inverse() * v
end
cm.ToObjectSpace = function(f, g)
	return f:Inverse() * g
end
cm.ToWorldSpace = function(f, g)
	return f * g
end
cm.Lerp = function(a, b, t)
	local m = {}
	for i = 1, 9 do
		m[i] = a.m[i] + (b.m[i] - a.m[i]) * t
	end
	local x, y = V3(m[1], m[4], m[7]).Unit, V3(m[2], m[5], m[8])
	local z = x:Cross(y).Unit
	y = z:Cross(x)
	return CF(a.p:Lerp(b.p, t), { x.X, y.X, z.X, x.Y, y.Y, z.Y, x.Z, y.Z, z.Z })
end
CFrame.__index = function(f, k)
	local m = f.m
	if k == "Position" then
		return f.p
	elseif k == "X" or k == "Y" or k == "Z" then
		return f.p[k]
	elseif k == "Rotation" then
		return CF(V3(0, 0, 0), m)
	elseif k == "XVector" or k == "RightVector" then
		return V3(m[1], m[4], m[7])
	elseif k == "YVector" or k == "UpVector" then
		return V3(m[2], m[5], m[8])
	elseif k == "ZVector" then
		return V3(m[3], m[6], m[9])
	elseif k == "LookVector" then
		return V3(-m[3], -m[6], -m[9])
	elseif cm[k] then
		return cm[k]
	end
	error("CFrame has no " .. tostring(k), 2)
end
CFrame.__mul = function(a, b)
	if getmetatable(b) == Vector3 then
		return a.p + turn(a.m, b)
	end
	return CF(a.p + turn(a.m, b.p), times(a.m, b.m))
end
CFrame.__add = function(a, v)
	return CF(a.p + v, a.m)
end
CFrame.__sub = function(a, v)
	return CF(a.p - v, a.m)
end
CFrame.new = function(x, y, z, a, b, c, w)
	if x == nil then
		return CF(V3(0, 0, 0), ID)
	elseif type(x) == "table" then
		return y and CFrame.lookAt(x, y) or CF(x, ID)
	end
	if not a then
		return CF(V3(x, y, z), ID)
	end
	return CF(V3(x, y, z), { 1 - 2 * (b * b + c * c), 2 * (a * b - c * w), 2 * (a * c + b * w), 2 * (a * b + c * w), 1 - 2 * (a * a + c * c), 2 * (b * c - a * w), 2 * (a * c - b * w), 2 * (b * c + a * w), 1 - 2 * (a * a + b * b) })
end
CFrame.identity = CF(V3(0, 0, 0), ID)
CFrame.fromMatrix = function(p, x, y, z)
	z = z or x:Cross(y).Unit
	return CF(p, { x.X, y.X, z.X, x.Y, y.Y, z.Y, x.Z, y.Z, z.Z })
end
CFrame.lookAt = function(p, q, up)
	local z = (p - q).Unit
	up = up or V3(0, 1, 0)
	if math.abs(up:Dot(z)) > 0.9999 then
		up = V3(1, 0, 0)
	end
	local x = up:Cross(z).Unit
	return CFrame.fromMatrix(p, x, z:Cross(x), z)
end
CFrame.lookAlong = function(p, d, up)
	return CFrame.lookAt(p, p + d, up)
end
CFrame.Angles = function(x, y, z)
	local cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
	return CF(V3(0, 0, 0), times(times({ 1, 0, 0, 0, cx, -sx, 0, sx, cx }, { cy, 0, sy, 0, 1, 0, -sy, 0, cy }), { cz, -sz, 0, sz, cz, 0, 0, 0, 1 }))
end
CFrame.fromEulerAnglesXYZ = CFrame.Angles
CFrame.fromAxisAngle = function(v, a)
	local c, s, t = math.cos(a), math.sin(a), 1 - math.cos(a)
	local x, y, z = v.Unit.X, v.Unit.Y, v.Unit.Z
	return CF(V3(0, 0, 0), { t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c })
end
local Color3 = { __type = "Color3" }
local function C3(r, g, b)
	return setmetatable({ R = r, G = g, B = b }, Color3)
end
Color3.__index = {
	Lerp = function(a, b, t)
		return C3(a.R + (b.R - a.R) * t, a.G + (b.G - a.G) * t, a.B + (b.B - a.B) * t)
	end,
	ToHSV = function(c)
		local hi, lo = math.max(c.R, c.G, c.B), math.min(c.R, c.G, c.B)
		local d = hi - lo
		local h = d == 0 and 0 or hi == c.R and ((c.G - c.B) / d) % 6 or hi == c.G and (c.B - c.R) / d + 2 or (c.R - c.G) / d + 4
		return h / 6, hi == 0 and 0 or d / hi, hi
	end,
}
Color3.new = function(r, g, b)
	return C3(r or 0, g or 0, b or 0)
end
Color3.fromRGB = function(r, g, b)
	return C3(r / 255, g / 255, b / 255)
end
Color3.fromHex = function(h)
	h = string.gsub(h, "#", "")
	return Color3.fromRGB(tonumber(string.sub(h, 1, 2), 16), tonumber(string.sub(h, 3, 4), 16), tonumber(string.sub(h, 5, 6), 16))
end
Color3.fromHSV = function(h, s, v)
	local function f(n)
		local k = (n + h * 6) % 6
		return v - v * s * math.max(0, math.min(k, 4 - k, 1))
	end
	return C3(f(5), f(3), f(1))
end
local function kind(name, fields)
	local mt = { __type = name }
	mt.__index = mt
	mt.new = function(...)
		local o, a = {}, { ... }
		for i, f in fields do
			o[f] = a[i]
		end
		return setmetatable(o, mt)
	end
	return mt
end
local NumberRange = kind("NumberRange", { "Min", "Max" })
local newRange = NumberRange.new
NumberRange.new = function(a, b)
	return newRange(a, b or a)
end
local NumberSequenceKeypoint, ColorSequenceKeypoint = kind("NumberSequenceKeypoint", { "Time", "Value", "Envelope" }), kind("ColorSequenceKeypoint", { "Time", "Value" })
local function sequence(name, point)
	local mt = { __type = name }
	mt.__index = mt
	mt.new = function(a, b)
		local k = a
		if b ~= nil then
			k = { point.new(0, a), point.new(1, b) }
		elseif typeof(a) ~= "table" or getmetatable(a) then
			k = { point.new(0, a), point.new(1, a) }
		end
		if k[1].Time ~= 0 or k[#k].Time ~= 1 then
			error(name .. " must start at 0 and end at 1", 2)
		end
		if #k > 20 then
			error(name .. " takes at most 20 points", 2)
		end
		for i = 2, #k do
			if k[i].Time < k[i - 1].Time then
				error(name .. " points must be in order", 2)
			end
		end
		return setmetatable({ Keypoints = k }, mt)
	end
	return mt
end
local NumberSequence, ColorSequence = sequence("NumberSequence", NumberSequenceKeypoint), sequence("ColorSequence", ColorSequenceKeypoint)
local function along(s, t)
	local k = s.Keypoints
	for i = 2, #k do
		if t <= k[i].Time then
			local a, b = k[i - 1], k[i]
			local u = (t - a.Time) / math.max(1e-6, b.Time - a.Time)
			return type(a.Value) == "number" and a.Value + (b.Value - a.Value) * u or a.Value:Lerp(b.Value, u)
		end
	end
	return k[#k].Value
end
local Random = {}
Random.__index = Random
Random.new = function(seed)
	return setmetatable({ s = (seed or 1) % 2147483647 + 1 }, Random)
end
function Random:NextNumber(a, b)
	self.s = self.s * 48271 % 2147483647
	local u = self.s / 2147483647
	return (a or 0) + ((b or 1) - (a or 0)) * u
end
function Random:NextInteger(a, b)
	return math.floor(self:NextNumber(a, b + 1 - 1e-9))
end
function Random:NextUnitVector()
	local z, a = self:NextNumber(-1, 1), self:NextNumber(0, 2 * math.pi)
	local r = math.sqrt(1 - z * z)
	return V3(math.cos(a) * r, z, math.sin(a) * r)
end
local Enum = setmetatable({}, {
	__index = function(self, group)
		local g = setmetatable({}, {
			__index = function(t, name)
				local e = { Name = name, EnumType = group }
				rawset(t, name, e)
				return e
			end,
		})
		rawset(self, group, g)
		return g
	end,
})
local TweenInfo = kind("TweenInfo", { "Time", "EasingStyle", "EasingDirection", "RepeatCount", "Reverses", "DelayTime" })
local function typeof(x)
	local mt = type(x) == "table" and getmetatable(x)
	return mt and type(mt) == "table" and mt.__type or type(x)
end
-- Time -------------------------------------------------------------------------------------------------------------
local task = {}
-- Who runs: the server or the computer of one player. Each has its own copy of the modules, and what a thread starts belongs
-- to the same one.
local ctx = { side = "server", loaded = {} }
local owner = setmetatable({}, { __mode = "k" })
local cancelled = setmetatable({}, { __mode = "k" })
local function step(th, ...)
	if cancelled[th] or coroutine.status(th) ~= "suspended" then
		return
	end
	local before = ctx
	ctx = owner[th] or ctx
	local ok, e = coroutine.resume(th, ...)
	ctx = before
	if not ok then
		table.insert(errors, tostring(e) .. "\n" .. debug.traceback(th))
	end
end
local function thread(f)
	if type(f) ~= "function" then
		return f
	end
	local th = coroutine.create(f)
	owner[th] = ctx
	return th
end
task.spawn = function(f, ...)
	local th = thread(f)
	step(th, ...)
	return th
end
local function later(t, th, ...)
	table.insert(wake, { t = t, th = th, args = { ... }, n = #wake })
end
task.defer = function(f, ...)
	local th = thread(f)
	later(now, th, ...)
	return th
end
task.delay = function(t, f, ...)
	local th = thread(f)
	later(now + (t or 0), th, ...)
	return th
end
task.wait = function(t)
	later(now + math.max(t or 0, 1 / 60), coroutine.running())
	local from = now
	coroutine.yield()
	return now - from
end
task.cancel = function(th)
	cancelled[th] = true
end
local function due()
	repeat
		local go, keep = {}, {}
		for _, w in wake do
			table.insert(w.t <= now + 1e-9 and go or keep, w)
		end
		wake = keep
		table.sort(go, function(a, b)
			return a.t < b.t or a.t == b.t and a.n < b.n
		end)
		for _, w in go do
			step(w.th, table.unpack(w.args))
		end
	until #go == 0
end
-- Events -----------------------------------------------------------------------------------------------------------
local Signal = {}
Signal.__index = Signal
local connections = 0
local function signal()
	return setmetatable({ list = {} }, Signal)
end
function Signal:Connect(f)
	assert(type(f) == "function", "Connect needs a function")
	connections += 1
	local c = { Connected = true, ctx = ctx }
	c.f = f
	c.Disconnect = function(me)
		if me.Connected then
			me.Connected = false
			connections -= 1
			local i = table.find(self.list, me)
			if i then
				table.remove(self.list, i)
			end
		end
	end
	table.insert(self.list, c)
	return c
end
function Signal:Once(f)
	local c
	c = self:Connect(function(...)
		c:Disconnect()
		f(...)
	end)
	return c
end
function Signal:Wait()
	local th = coroutine.running()
	self:Once(function(...)
		later(now, th, ...)
	end)
	return coroutine.yield()
end
function Signal:Fire(...)
	for _, c in table.clone(self.list) do
		if c.Connected then
			local before = ctx
			ctx = c.ctx
			task.spawn(c.f, ...)
			ctx = before
		end
	end
end
-- Only for one side: what a remote brings.
function Signal:FireIn(test, ...)
	for _, c in table.clone(self.list) do
		if c.Connected and test(c.ctx) then
			local before = ctx
			ctx = c.ctx
			task.spawn(c.f, ...)
			ctx = before
		end
	end
end
-- Things -----------------------------------------------------------------------------------------------------------
-- The properties that a class has, so that a wrong name is an error here too, with the value it starts with.
local PART = { Size = V3(4, 1, 2), CFrame = CFrame.identity, Color = C3(0.64, 0.64, 0.65), Material = Enum.Material.Plastic, Transparency = 0, LocalTransparencyModifier = 0, Reflectance = 0, Anchored = false, CanCollide = true, CanTouch = true, CanQuery = true, CastShadow = true, Massless = false, Shape = Enum.PartType.Block, AssemblyLinearVelocity = V3(0, 0, 0), AssemblyAngularVelocity = V3(0, 0, 0), CollisionGroup = "Default", TopSurface = false, BottomSurface = false }
local CLASS = {
	Part = PART, MeshPart = PART, WedgePart = PART, UnionOperation = PART,
	Attachment = { CFrame = CFrame.identity, Visible = false },
	Beam = { Attachment0 = false, Attachment1 = false, Color = ColorSequence.new(C3(1, 1, 1)), Transparency = NumberSequence.new(0.5), Width0 = 1, Width1 = 1, CurveSize0 = 0, CurveSize1 = 0, Segments = 10, FaceCamera = false, LightEmission = 0, LightInfluence = 0, Brightness = 1, ZOffset = 0, Texture = "", TextureLength = 1, TextureSpeed = 1, TextureMode = Enum.TextureMode.Stretch, Enabled = true },
	Trail = { Attachment0 = false, Attachment1 = false, Color = ColorSequence.new(C3(1, 1, 1)), Transparency = NumberSequence.new(0.5), WidthScale = NumberSequence.new(1), Lifetime = 2, MinLength = 0.1, MaxLength = 0, FaceCamera = false, LightEmission = 0, LightInfluence = 0, Brightness = 1, Texture = "", TextureLength = 1, TextureMode = Enum.TextureMode.Stretch, Enabled = true },
	ParticleEmitter = { Rate = 20, Lifetime = NumberRange.new(5, 10), Speed = NumberRange.new(5), SpreadAngle = Vector2.new(0, 0), Acceleration = V3(0, 0, 0), Drag = 0, Rotation = NumberRange.new(0), RotSpeed = NumberRange.new(0), Size = NumberSequence.new(1), Squash = NumberSequence.new(0), Transparency = NumberSequence.new(0), Color = ColorSequence.new(C3(1, 1, 1)), LightEmission = 0, LightInfluence = 0, Brightness = 1, ZOffset = 0, Texture = "rbxasset://textures/particles/sparkles_main.dds", Orientation = Enum.ParticleOrientation.FacingCamera, EmissionDirection = Enum.NormalId.Top, Shape = Enum.ParticleEmitterShape.Box, ShapeStyle = Enum.ParticleEmitterShapeStyle.Volume, ShapeInOut = Enum.ParticleEmitterShapeInOut.Outward, LockedToPart = false, VelocityInheritance = 0, WindAffectsDrag = false, TimeScale = 1, Enabled = true },
	PointLight = { Range = 8, Brightness = 1, Color = C3(1, 1, 1), Shadows = false, Enabled = true },
	Model = { PrimaryPart = false }, Folder = {}, Tool = { RequiresHandle = true, CanBeDropped = true, ToolTip = "", Grip = CFrame.identity, Enabled = true }, ModuleScript = {}, Script = {}, LocalScript = {}, Backpack = {}, PlayerGui = {}, StarterGear = {}, Configuration = {},
	Humanoid = { Health = 100, MaxHealth = 100, HipHeight = 0, WalkSpeed = 16, JumpPower = 50, DisplayName = "" }, Animator = {}, Animation = { AnimationId = "" },
	IntValue = { Value = 0 }, NumberValue = { Value = 0 }, StringValue = { Value = "" }, BoolValue = { Value = false }, ObjectValue = { Value = false },
	Sound = { SoundId = "", Volume = 0.5, PlaybackSpeed = 1, Looped = false, Playing = false, RollOffMaxDistance = 10000 },
	RemoteEvent = {}, UnreliableRemoteEvent = {}, RemoteFunction = { OnServerInvoke = false, OnClientInvoke = false }, BindableEvent = {},
	ProximityPrompt = { ActionText = "Interact", ObjectText = "", HoldDuration = 0, MaxActivationDistance = 10, RequiresLineOfSight = true, KeyboardKeyCode = Enum.KeyCode.E, Enabled = true },
	ScreenGui = { ResetOnSpawn = true, IgnoreGuiInset = false, DisplayOrder = 0, Enabled = true }, BillboardGui = { Adornee = false, Size = false, StudsOffset = V3(0, 0, 0), AlwaysOnTop = false, MaxDistance = 1e9, LightInfluence = 0, Enabled = true }, SurfaceGui = { Adornee = false, Face = false },
	Highlight = { FillColor = C3(1, 0, 0), FillTransparency = 0.5, OutlineColor = C3(1, 1, 1), OutlineTransparency = 0, Adornee = false, DepthMode = false, Enabled = true },
	Player = { Character = false, UserId = 0, DisplayName = "", Team = false }, Camera = { CFrame = CFrame.new(0, 10, 30), FieldOfView = 70, ViewportSize = Vector2.new(1280, 720) },
	Workspace = { Gravity = 196.2, GlobalWind = V3(0, 0, 0), CurrentCamera = false, DistributedGameTime = 0 }, Terrain = { WaterColor = C3(0.05, 0.33, 0.36), Decoration = false },
	WeldConstraint = { Part0 = false, Part1 = false, Enabled = true },
}
for _, c in { "Frame", "TextLabel", "TextButton", "ImageLabel" } do
	CLASS[c] = { Size = false, Position = false, AnchorPoint = Vector2.new(0, 0), BackgroundColor3 = C3(1, 1, 1), BackgroundTransparency = 0, BorderSizePixel = 1, Text = "", TextColor3 = C3(0, 0, 0), TextScaled = false, TextSize = 14, Font = false, FontFace = false, TextTransparency = 0, TextStrokeTransparency = 1, RichText = false, Visible = true, ZIndex = 1, LayoutOrder = 0, AutomaticSize = false, Image = "", ImageColor3 = C3(1, 1, 1), ImageTransparency = 0, TextXAlignment = false, ClipsDescendants = false }
end
CLASS.UICorner, CLASS.UIStroke, CLASS.UIScale = { CornerRadius = false }, { Color = C3(0, 0, 0), Thickness = 1, Transparency = 0 }, { Scale = 1 }
local EVENTS = { Touched = 1, TouchEnded = 1, Activated = 1, Equipped = 1, Unequipped = 1, Died = 1, HealthChanged = 1, CharacterAdded = 1, CharacterRemoving = 1, Triggered = 1, OnServerEvent = 1, OnClientEvent = 1, Event = 1, Ended = 1, Changed = 1, AncestryChanged = 1, ChildAdded = 1, ChildRemoved = 1, DescendantAdded = 1, DescendantRemoving = 1, Destroying = 1, PlayerAdded = 1, PlayerRemoving = 1, Heartbeat = 1, RenderStepped = 1, PreSimulation = 1, PostSimulation = 1, PreRender = 1, Stepped = 1, PreAnimation = 1, InputBegan = 1, InputEnded = 1, MouseButton1Click = 1, StateChanged = 1, Running = 1, Played = 1 }
local SUPER = { BasePart = { Part = 1, MeshPart = 1, WedgePart = 1, UnionOperation = 1 }, GuiObject = { Frame = 1, TextLabel = 1, TextButton = 1, ImageLabel = 1 }, PVInstance = { Part = 1, MeshPart = 1, WedgePart = 1, Model = 1, Tool = 1 }, BackpackItem = { Tool = 1 }, LuaSourceContainer = { Script = 1, LocalScript = 1, ModuleScript = 1 }, ValueBase = { IntValue = 1, NumberValue = 1, StringValue = 1 } }
local alive, tagged, tagSignals = 0, {}, {}
local I, methods, Inst = {}, {}, { __type = "Instance" }
local Instance = I
local all = setmetatable({}, { __mode = "k" })
local function data(o)
	return rawget(o, "_")
end
local function worldOf(o)
	local d = data(o)
	if d.class == "Attachment" then
		local p = d.parent
		return (p and data(p).props.CFrame or CFrame.identity) * d.props.CFrame
	end
	return d.props.CFrame
end
local function under(o, root)
	while o do
		if o == root then
			return true
		end
		o = data(o).parent
	end
	return false
end
local function each(o, f)
	for _, c in table.clone(data(o).children) do
		f(c)
		each(c, f)
	end
end
local function fire(o, name, ...)
	local s = data(o).events[name]
	if s then
		s:Fire(...)
	end
end
local function setParent(o, p)
	local d = data(o)
	if d.locked and p then
		error("The Parent property of " .. d.name .. " is locked", 3)
	end
	if d.parent == p then
		return
	end
	if d.parent then
		local l = data(d.parent).children
		table.remove(l, table.find(l, o))
		fire(d.parent, "ChildRemoved", o)
	end
	d.parent = p
	if p then
		table.insert(data(p).children, o)
		fire(p, "ChildAdded", o)
		local a = p
		while a do
			fire(a, "DescendantAdded", o)
			a = data(a).parent
		end
	end
	fire(o, "AncestryChanged", o, p)
	-- The tags of a copy count once it is in the game.
	local function arrive(x)
		local e = data(x)
		if e.wants then
			local top = x
			while data(top).parent do
				top = data(top).parent
			end
			if data(top).service then
				local tags = e.wants
				e.wants = nil
				for t in tags do
					x:AddTag(t)
				end
			end
		end
	end
	if p then
		arrive(o)
		each(o, arrive)
	end
end
Inst.__index = function(o, k)
	local d = data(o)
	if k == "LocalPlayer" and d.class == "Players" then
		return ctx.player
	end
	if k == "Parent" then
		return d.parent
	elseif k == "Name" then
		return d.name
	elseif k == "ClassName" then
		return d.class
	elseif d.service and type(d.own[k]) == "function" then
		return d.own[k]
	elseif methods[k] then
		return methods[k]
	end
	local v = d.props[k]
	if v ~= nil then
		return v or nil
	end
	if k == "Position" then
		return d.props.CFrame.Position
	elseif k == "WorldPosition" then
		return worldOf(o).Position
	elseif k == "WorldCFrame" then
		return worldOf(o)
	elseif k == "AssemblyMass" then
		return o:GetMass()
	elseif EVENTS[k] then
		d.events[k] = d.events[k] or signal()
		return d.events[k]
	elseif d.own[k] ~= nil then
		return d.own[k]
	end
	for _, c in d.children do
		if data(c).name == k then
			return c
		end
	end
	error(tostring(k) .. " is not a valid member of " .. d.class .. ' "' .. d.name .. '"', 2)
end
Inst.__newindex = function(o, k, v)
	local d = data(o)
	if k == "Parent" then
		setParent(o, v)
		return
	elseif k == "Name" then
		d.name = v
		return
	elseif d.props[k] == nil and k == "Position" and d.props.CFrame then
		d.props.CFrame = CF(v, d.props.CFrame.m)
		return
	elseif k == "WorldPosition" or k == "WorldCFrame" then
		local w = k == "WorldCFrame" and v or CF(v, worldOf(o).m)
		d.props.CFrame = (d.parent and data(d.parent).props.CFrame or CFrame.identity):Inverse() * w
		return
	elseif d.props[k] == nil and k == "Orientation" then
		d.props.CFrame = CF(d.props.CFrame.p, CFrame.Angles(math.rad(v.X), math.rad(v.Y), math.rad(v.Z)).m)
		return
	end
	local old = d.props[k]
	if old == nil then
		if d.own[k] ~= nil then
			d.own[k] = v
			return
		end
		error(tostring(k) .. " is not a valid member of " .. d.class .. ' "' .. d.name .. '"', 2)
	end
	if old and v ~= nil and typeof(old) ~= typeof(v) and not (type(old) == "table" and type(v) == "table" and getmetatable(old) == nil) then
		error("Unable to assign property " .. k .. " of " .. d.class .. ". " .. typeof(old) .. " expected, got " .. typeof(v), 2)
	end
	if type(v) == "number" and v ~= v then
		error(k .. " got a number that is not a number", 2)
	end
	if v == nil then
		v = false
	end
	if k == "Health" then
		v = math.clamp(v, 0, d.props.MaxHealth)
	end
	d.props[k] = v
	if old ~= v then
		if d.events["." .. k] then
			d.events["." .. k]:Fire()
		end
		if k == "Health" then
			fire(o, "HealthChanged", v)
			if v <= 0 and not d.dead then
				d.dead = true
				fire(o, "Died")
			end
		elseif string.sub(d.class, -5) == "Value" then
			fire(o, "Changed", v)
		end
	end
end
Inst.__tostring = function(o)
	return data(o).name
end
function I.new(class, parent)
	if not CLASS[class] then
		error("Unable to create an Instance of type " .. tostring(class), 2)
	end
	local o = setmetatable({}, Inst)
	rawset(o, "_", { class = class, name = class, props = table.clone(CLASS[class]), children = {}, events = {}, attributes = {}, own = {}, tags = {}, born = now, parts = {}, path = {} })
	all[o] = true
	alive += 1
	if parent then
		o.Parent = parent
	end
	return o
end
function methods:IsA(c)
	local k = data(self).class
	return k == c or c == "Instance" or SUPER[c] ~= nil and SUPER[c][k] ~= nil
end
function methods:Destroy()
	local d = data(self)
	if d.destroyed then
		return
	end
	fire(self, "Destroying")
	for _, c in table.clone(d.children) do
		c:Destroy()
	end
	setParent(self, nil)
	d.destroyed, d.locked = true, true
	alive -= 1
	all[self] = nil
	for t in d.tags do
		tagged[t][self] = nil
		if tagSignals[t] then
			tagSignals[t].removed:Fire(self)
		end
	end
	for _, s in d.events do
		for _, c in table.clone(s.list) do
			c:Disconnect()
		end
	end
end
function methods:ClearAllChildren()
	for _, c in table.clone(data(self).children) do
		c:Destroy()
	end
end
function methods:Clone()
	local d = data(self)
	local o = I.new(d.class)
	local e = data(o)
	e.name, e.props, e.attributes, e.source = d.name, table.clone(d.props), table.clone(d.attributes), d.source
	e.wants = next(d.tags) and table.clone(d.tags) or nil
	local map = { [self] = o }
	for _, c in d.children do
		local k = c:Clone()
		k.Parent = o
		map[c] = k
	end
	each(o, function(x)
		for k, v in data(x).props do
			if typeof(v) == "Instance" and map[v] then
				data(x).props[k] = map[v]
			end
		end
	end)
	return o
end
function methods:GetChildren()
	return table.clone(data(self).children)
end
function methods:GetDescendants()
	local out = {}
	each(self, function(c)
		table.insert(out, c)
	end)
	return out
end
function methods:FindFirstChild(name, deep)
	for _, c in deep and self:GetDescendants() or data(self).children do
		if data(c).name == name then
			return c
		end
	end
	return nil
end
function methods:FindFirstChildOfClass(c)
	for _, x in data(self).children do
		if data(x).class == c then
			return x
		end
	end
	return nil
end
function methods:FindFirstChildWhichIsA(c, deep)
	for _, x in deep and self:GetDescendants() or data(self).children do
		if x:IsA(c) then
			return x
		end
	end
	return nil
end
function methods:FindFirstAncestorOfClass(c)
	local p = data(self).parent
	while p and data(p).class ~= c do
		p = data(p).parent
	end
	return p
end
methods.FindFirstAncestorWhichIsA = methods.FindFirstAncestorOfClass
function methods:WaitForChild(name, limit)
	local from = now
	while true do
		local c = self:FindFirstChild(name)
		if c or limit and now - from >= limit then
			return c
		end
		if now - from > 30 then
			error("Infinite yield on WaitForChild(" .. name .. ") of " .. data(self).name)
		end
		task.wait()
	end
end
function methods:IsDescendantOf(o)
	return under(data(self).parent, o)
end
function methods:SetAttribute(k, v)
	data(self).attributes[k] = v
	local e = data(self).events["@" .. k]
	if e then
		e:Fire()
	end
end
function methods:GetAttribute(k)
	return data(self).attributes[k]
end
function methods:GetAttributes()
	return table.clone(data(self).attributes)
end
local function changed(prefix)
	return function(self, k)
		local e = data(self).events
		e[prefix .. k] = e[prefix .. k] or signal()
		return e[prefix .. k]
	end
end
methods.GetAttributeChangedSignal, methods.GetPropertyChangedSignal = changed("@"), changed(".")
function methods:AddTag(t)
	data(self).tags[t] = true
	tagged[t] = tagged[t] or {}
	tagged[t][self] = true
	if tagSignals[t] then
		tagSignals[t].added:Fire(self)
	end
end
function methods:HasTag(t)
	return data(self).tags[t] == true
end
function methods:GetPivot()
	local d = data(self)
	if d.props.CFrame then
		return d.props.CFrame
	end
	local p = d.props.PrimaryPart or self:FindFirstChildWhichIsA("BasePart", true)
	return p and data(p).props.CFrame or CFrame.identity
end
function methods:PivotTo(f)
	local d = data(self)
	local from = self:GetPivot():Inverse()
	local function move(o)
		local q = data(o).props
		if q.CFrame and data(o).class ~= "Attachment" then
			q.CFrame = f * (from * q.CFrame)
		end
	end
	if d.props.CFrame then
		move(self)
	end
	each(self, move)
end
function methods:GetExtentsSize()
	local lo, hi = V3(1e9, 1e9, 1e9), V3(-1e9, -1e9, -1e9)
	each(self, function(o)
		local q = data(o).props
		if q.Size and q.CFrame then
			local p, h = q.CFrame.Position, q.Size / 2
			lo = V3(math.min(lo.X, p.X - h.X), math.min(lo.Y, p.Y - h.Y), math.min(lo.Z, p.Z - h.Z))
			hi = V3(math.max(hi.X, p.X + h.X), math.max(hi.Y, p.Y + h.Y), math.max(hi.Z, p.Z + h.Z))
		end
	end)
	return hi - lo
end
function methods:GetMass()
	local s = data(self).props.Size
	return s.X * s.Y * s.Z * 0.7
end
function methods:CanSetNetworkOwnership()
	return not self.Anchored
end
function methods:SetNetworkOwner() end
function methods:ApplyImpulse(v)
	data(self).props.AssemblyLinearVelocity += v / self:GetMass()
end
function methods:TakeDamage(n)
	if not self:FindFirstAncestorOfClass("Model") or not data(self).parent:FindFirstChildOfClass("ForceField") then
		self.Health -= n
	end
end
CLASS.ForceField = { Visible = true }
function methods:GetState()
	return data(self).props.Health > 0 and Enum.HumanoidStateType.Running or Enum.HumanoidStateType.Dead
end
function methods:LoadAnimation(a)
	local t = { Length = 0.4, IsPlaying = false, Stopped = signal() }
	function t:Play()
		t.IsPlaying = true
	end
	function t:Stop()
		t.IsPlaying = false
	end
	function t:AdjustSpeed() end
	function t:Destroy() end
	function t:GetMarkerReachedSignal()
		return signal()
	end
	return t
end
function methods:Play() end
function methods:Stop() end
function methods:Clear() end
function methods:Emit(n)
	data(self).burst = (data(self).burst or 0) + (n or 16)
end
function methods:Kick(why)
	table.insert(logs, "KICK " .. data(self).name .. " " .. tostring(why))
	data(self).kicked = true
end
-- Remotes: what is sent crosses a fake network, copied, after a short time.
local LAG = 0.05
local function copy(v)
	if type(v) == "table" and getmetatable(v) == nil then
		local o = {}
		for k, x in v do
			o[k] = copy(x)
		end
		return o
	elseif type(v) == "function" then
		return nil
	end
	return v
end
local function send(remote, event, test, ...)
	local a = { n = select("#", ...), ... }
	for i = 1, a.n do
		a[i] = copy(a[i])
	end
	task.delay(LAG, function()
		local e = all[remote] and data(remote).events[event]
		if e then
			e:FireIn(test, table.unpack(a, 1, a.n))
		end
	end)
end
local sent = {}
function methods:FireServer(...)
	sent.server = (sent.server or 0) + 1
	assert(ctx.player, "FireServer can only be called from the client")
	send(self, "OnServerEvent", function(c)
		return c.side == "server"
	end, ctx.player, ...)
end
function methods:FireClient(p, ...)
	sent.client = (sent.client or 0) + 1
	assert(typeof(p) == "Instance" and data(p).class == "Player", "FireClient needs a Player")
	send(self, "OnClientEvent", function(c)
		return c.player == p
	end, ...)
end
function methods:FireAllClients(...)
	sent.client = (sent.client or 0) + 1
	send(self, "OnClientEvent", function(c)
		return c.side == "client"
	end, ...)
end
function methods:InvokeServer(...)
	task.wait(LAG)
	return data(self).props.OnServerInvoke(ctx.player, ...)
end
function methods:Fire(...)
	fire(self, "Event", ...)
end
-- The world --------------------------------------------------------------------------------------------------------
local workspace, terrain = I.new("Workspace"), I.new("Terrain")
workspace.Name = "Workspace"
data(workspace).service = true
terrain.Parent = workspace
data(workspace).own.Terrain = terrain
local camera = I.new("Camera")
camera.Parent = workspace
workspace.CurrentCamera = camera
local function solid(o)
	local q = data(o).props
	return q.Size and q.CFrame and data(o).class ~= "Attachment"
end
local function allowed(o, params)
	if not params or not params.FilterDescendantsInstances then
		return data(o).props.CanQuery
	end
	local hit = false
	for _, f in params.FilterDescendantsInstances do
		hit = hit or under(o, f)
	end
	return data(o).props.CanQuery and hit == (params.FilterType ~= nil and params.FilterType.Name == "Include")
end
function methods:GetPartBoundsInBox(f, size, params)
	local out = {}
	each(workspace, function(o)
		if solid(o) and allowed(o, params) then
			local p, h = f:PointToObjectSpace(data(o).props.CFrame.Position), data(o).props.Size.Magnitude * 0.29
			if math.abs(p.X) < size.X / 2 + h and math.abs(p.Y) < size.Y / 2 + h and math.abs(p.Z) < size.Z / 2 + h then
				table.insert(out, o)
			end
		end
	end)
	return out
end
function methods:GetPartBoundsInRadius(at, r, params)
	return self:GetPartBoundsInBox(CFrame.new(at), V3(r * 2, r * 2, r * 2), params)
end
function methods:GetPartsInPart(p, params)
	return self:GetPartBoundsInBox(data(p).props.CFrame, data(p).props.Size, params)
end
function methods:Raycast(from, dir, params)
	local best
	each(workspace, function(o)
		if not solid(o) or not allowed(o, params) then
			return
		end
		local f, h = data(o).props.CFrame, data(o).props.Size / 2
		local a, d = f:PointToObjectSpace(from), f:Inverse().Rotation * dir
		local t0, t1, n = 0, 1, nil
		for _, k in { "X", "Y", "Z" } do
			if math.abs(d[k]) < 1e-9 then
				if math.abs(a[k]) > h[k] then
					return
				end
			else
				local u, v = (-h[k] - a[k]) / d[k], (h[k] - a[k]) / d[k]
				if math.min(u, v) > t0 then
					t0 = math.min(u, v)
					n = V3(k == "X" and -math.sign(d.X) or 0, k == "Y" and -math.sign(d.Y) or 0, k == "Z" and -math.sign(d.Z) or 0)
				end
				t1 = math.min(t1, math.max(u, v))
			end
		end
		if n and t0 <= t1 and (not best or t0 < best.t) then
			best = { t = t0, Instance = o, Position = from + dir * t0, Normal = f.Rotation * n, Distance = dir.Magnitude * t0, Material = data(o).props.Material }
		end
	end)
	return best
end
function methods:BulkMoveTo(parts, frames)
	for i, p in parts do
		data(p).props.CFrame = frames[i]
	end
end
function methods:GetServerTimeNow()
	return 1.7e9 + now
end
local OverlapParams = {
	new = function()
		return { FilterDescendantsInstances = nil, FilterType = nil, MaxParts = 0 }
	end,
}
local RaycastParams = {
	new = function()
		return { FilterDescendantsInstances = nil, FilterType = nil, IgnoreWater = false }
	end,
}
-- Services ---------------------------------------------------------------------------------------------------------
local services = {}
local function service(name, members)
	CLASS[name] = {}
	local s = I.new(name)
	data(s).service = true
	for k, v in members or {} do
		data(s).own[k] = v
	end
	services[name] = s
	return s
end
for _, n in { "ReplicatedStorage", "ServerStorage", "ServerScriptService", "StarterGui", "StarterPack", "StarterPlayer", "SoundService", "Lighting", "ReplicatedFirst" } do
	service(n)
end
CLASS.StarterPlayerScripts, CLASS.BloomEffect, CLASS.Atmosphere = {}, { Intensity = 1, Size = 24, Threshold = 0.95, Enabled = true }, { Density = 0.3 }
local players = {}
service("Players", {
	GetPlayers = function()
		return table.clone(players)
	end,
	GetPlayerFromCharacter = function(_, c)
		for _, p in players do
			if c and data(p).props.Character == c then
				return p
			end
		end
		return nil
	end,
	GetPlayerByUserId = function(_, id)
		for _, p in players do
			if p.UserId == id then
				return p
			end
		end
		return nil
	end,
	RespawnTime = 5,
})
STUDIO = false
service("RunService", {
	IsClient = function()
		return ctx.side == "client"
	end,
	IsServer = function()
		return ctx.side == "server"
	end,
	IsStudio = function()
		return STUDIO
	end,
	IsRunning = function()
		return true
	end,
})
service("CollectionService", {
	GetTagged = function(_, t)
		local o = {}
		for x in tagged[t] or {} do
			table.insert(o, x)
		end
		return o
	end,
	AddTag = function(_, o, t)
		o:AddTag(t)
	end,
	HasTag = function(_, o, t)
		return o:HasTag(t)
	end,
	GetInstanceAddedSignal = function(_, t)
		tagSignals[t] = tagSignals[t] or { added = signal(), removed = signal() }
		return tagSignals[t].added
	end,
	GetInstanceRemovedSignal = function(_, t)
		tagSignals[t] = tagSignals[t] or { added = signal(), removed = signal() }
		return tagSignals[t].removed
	end,
})
local function lerpAny(a, b, t)
	return type(a) == "number" and a + (b - a) * t or a:Lerp(b, t)
end
service("TweenService", {
	Create = function(_, o, info, goal)
		for k in goal do
			local _ = o[k]
		end
		local t = { Completed = signal(), PlaybackState = "Begin" }
		function t:Play()
			local from, start = {}, now
			for k in goal do
				from[k] = o[k]
			end
			t.on = true
			task.spawn(function()
				while t.on do
					local u = math.min(1, (now - start) / math.max(1e-6, info.Time))
					local e = 1 - (1 - u) ^ 2
					if data(o).destroyed then
						return
					end
					for k, v in goal do
						o[k] = lerpAny(from[k], v, e)
					end
					if u >= 1 then
						break
					end
					task.wait()
				end
				if t.on then
					t.Completed:Fire()
				end
			end)
		end
		function t:Cancel()
			t.on = false
		end
		return t
	end,
	GetValue = function(_, a)
		return a
	end,
})
service("Debris", {
	AddItem = function(_, o, t)
		task.delay(t or 10, function()
			o:Destroy()
		end)
	end,
})
service("UserInputService", { TouchEnabled = false, KeyboardEnabled = true, GetFocusedTextBox = function() end })
service("ContextActionService", { BindAction = function() end, UnbindAction = function() end })
service("HttpService", {
	GenerateGUID = function()
		return tostring(math.random(1e9))
	end,
	JSONEncode = function(_, v)
		return tostring(v)
	end,
})
-- Saved data, with a budget and with failures on demand.
store, FAIL, NOSTORE = {}, 0, false
service("DataStoreService", {
	GetDataStore = function(_, name)
		if NOSTORE then
			error("You must publish this place to the web to access DataStore.")
		end
		store[name] = store[name] or {}
		local s, d = store[name], {}
		local function call()
			task.wait(0.05)
			if FAIL > 0 then
				FAIL -= 1
				error("502: API Services rejected request")
			end
		end
		function d:GetAsync(k)
			call()
			return copy(s[k])
		end
		function d:SetAsync(k, v)
			call()
			s[k] = copy(v)
		end
		function d:UpdateAsync(k, f)
			call()
			local v = f(copy(s[k]))
			if v ~= nil then
				s[k] = copy(v)
			end
			return v
		end
		function d:RemoveAsync(k)
			call()
			s[k] = nil
		end
		return d
	end,
})
-- Meshes that a script can change.
local MESH_OK = true
service("AssetService", {
	CreateEditableMesh = function()
		if not MESH_OK then
			error("Mesh / Image APIs are not enabled")
		end
		local m = { v = {}, f = {} }
		function m:AddVertex(p)
			table.insert(m.v, p)
			return #m.v
		end
		function m:AddTriangle(a, b, c)
			table.insert(m.f, { a, b, c })
			return #m.f
		end
		function m:SetPosition(i, p)
			m.v[i] = p
		end
		function m:AddColor(c, a)
			m.colors = m.colors or {}
			table.insert(m.colors, { c, a })
			return #m.colors
		end
		function m:SetColor(i, c)
			m.colors[i][1] = c
		end
		function m:SetColorAlpha(i, a)
			m.colors[i][2] = a
		end
		function m:SetFaceColors(f, ids)
			m.f[f].colors = ids
		end
		function m:Destroy()
			m.gone = true
		end
		return m
	end,
	CreateMeshPartAsync = function(_, content)
		local p = I.new("MeshPart")
		data(p).mesh = content.mesh
		local lo, hi = V3(1e9, 1e9, 1e9), V3(-1e9, -1e9, -1e9)
		for _, v in content.mesh.v do
			lo, hi = V3(math.min(lo.X, v.X), math.min(lo.Y, v.Y), math.min(lo.Z, v.Z)), V3(math.max(hi.X, v.X), math.max(hi.Y, v.Y), math.max(hi.Z, v.Z))
		end
		p.Size = hi - lo
		return p
	end,
})
local Content = {
	fromObject = function(m)
		return { mesh = m }
	end,
}
local closing = {}
local game = setmetatable({}, {
	__index = function(_, k)
		if k == "GetService" then
			return function(_, n)
				return n == "Workspace" and workspace or services[n] or error("'" .. tostring(n) .. "' is not a valid Service name", 2)
			end
		elseif k == "BindToClose" then
			return function(_, f)
				table.insert(closing, f)
			end
		elseif k == "Workspace" then
			return workspace
		elseif k == "JobId" then
			return "job-1"
		elseif k == "PlaceId" or k == "GameId" then
			return 1
		end
		return services[k]
	end,
})
local function UserSettings()
	return {
		GetService = function()
			return { SavedQualityLevel = Enum.SavedQualitySetting.Automatic }
		end,
	}
end
local time = function()
	return now
end
local os = { clock = time, time = function()
	return math.floor(1.7e9 + now)
end, date = os.date }
local tick, elapsedTime = time, time
local warn = function(...)
	local t = {}
	for _, v in { ... } do
		table.insert(t, tostring(v))
	end
	table.insert(logs, "WARN " .. table.concat(t, " "))
end
local print = function(...)
	local t = {}
	for _, v in { ... } do
		table.insert(t, tostring(v))
	end
	table.insert(logs, table.concat(t, " "))
end
-- Modules and scripts, given as functions of their own `script`.
local function require(m)
	assert(typeof(m) == "Instance" and data(m).class == "ModuleScript", "require needs a ModuleScript")
	local loaded = ctx.loaded
	if not loaded[m] then
		loaded[m] = { data(m).source(m) }
	end
	return loaded[m][1]
end
local function module(name, parent, source)
	local m = I.new("ModuleScript")
	m.Name = name
	data(m).source = source
	m.Parent = parent
	return m
end
-- People -----------------------------------------------------------------------------------------------------------
local function character(name, at)
	local c = I.new("Model")
	c.Name = name
	for _, q in { { "HumanoidRootPart", V3(2, 2, 1), V3(0, 3, 0) }, { "Torso", V3(2, 2, 1), V3(0, 3, 0) }, { "Head", V3(1.2, 1.2, 1.2), V3(0, 4.6, 0) }, { "Right Arm", V3(1, 2, 1), V3(1.5, 3, 0) }, { "Left Arm", V3(1, 2, 1), V3(-1.5, 3, 0) }, { "Right Leg", V3(1, 2, 1), V3(0.5, 1, 0) }, { "Left Leg", V3(1, 2, 1), V3(-0.5, 1, 0) } } do
		local p = I.new("Part")
		p.Name, p.Size, p.CFrame = q[1], q[2], CFrame.new(at + q[3])
		p.Transparency = q[1] == "HumanoidRootPart" and 1 or 0
		p.Parent = c
	end
	c.PrimaryPart = c:FindFirstChild("HumanoidRootPart")
	local h = I.new("Humanoid")
	I.new("Animator").Parent = h
	h.Parent = c
	return c
end
local function join(name, at)
	local p = I.new("Player")
	p.Name, p.DisplayName, p.UserId = name, name, 100 + #players
	for _, n in { "Backpack", "PlayerGui" } do
		I.new(n).Parent = p
	end
	table.insert(players, p)
	p.Parent = services.Players
	fire(services.Players, "PlayerAdded", p)
	local c = character(name, at or V3(0, 0, 0))
	c.Parent = workspace
	p.Character = c
	fire(p, "CharacterAdded", c)
	return p
end
local function leave(p)
	fire(services.Players, "PlayerRemoving", p)
	table.remove(players, table.find(players, p))
	if p.Character then
		p.Character:Destroy()
	end
	p:Destroy()
end
-- The server closes: everyone goes, then what was bound to the end runs, for 30 seconds at most. Gives the seconds it took.
local function shutdown()
	for _, p in table.clone(players) do
		leave(p)
	end
	local open, from = #closing, now
	for _, f in closing do
		task.spawn(function()
			f()
			open -= 1
		end)
	end
	while open > 0 and now - from < 30 do
		RUN(1 / 60)
	end
	return now - from
end
-- One tick of the world: scripts, then loose parts fall and move.
local frames, onFrame = 0, nil
local function tickWorld(dt)
	now += dt
	due()
	local r = services.RunService
	fire(r, "PreAnimation", dt)
	fire(r, "Stepped", now, dt)
	fire(r, "PreSimulation", dt)
	for o in all do
		local d = data(o)
		if d.parent and d.props.Anchored == false and d.free ~= nil and under(o, workspace) then
			local v = d.props.AssemblyLinearVelocity + V3(0, -workspace.Gravity * dt, 0)
			local p = d.props.CFrame.p + v * dt
			if p.Y < d.free then
				p, v = V3(p.X, d.free, p.Z), V3(v.X * 0.6, -v.Y * 0.35, v.Z * 0.6)
			end
			d.props.AssemblyLinearVelocity = v
			local w = d.props.AssemblyAngularVelocity * dt
			local m = w.Magnitude > 1e-6 and (CFrame.fromAxisAngle(w, w.Magnitude) * CF(V3(0, 0, 0), d.props.CFrame.m)).m or d.props.CFrame.m
			d.props.CFrame = CF(p, m)
		end
	end
	fire(r, "PostSimulation", dt)
	fire(r, "Heartbeat", dt)
	fire(r, "PreRender", dt)
	fire(r, "RenderStepped", dt)
	due()
	frames += 1
	if onFrame then
		onFrame(dt)
	end
end
local function run(seconds, dt)
	dt = dt or 1 / 60
	local n = math.floor(seconds / dt + 0.5)
	for _ = 1, n do
		tickWorld(dt)
	end
end

RUN = run
-- fn runs as a script of that player (nil: the server), with all that it starts.
local clients = {}
local function as(player, fn, ...)
	local before = ctx
	if player then
		clients[player] = clients[player] or { side = "client", player = player, loaded = {} }
		ctx = clients[player]
	else
		ctx = clients.server or ctx
		clients.server = ctx
	end
	task.spawn(fn, ...)
	ctx = before
end
