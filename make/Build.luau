--!strict
-- RTKX Plus: builds __TITLE__ in the open place. Made by `rtkx make build`, from a recipe.
-- Paste it in the Command Bar, or let `rtkx make studio` send it. Ctrl+Z takes it back.
-- It only replaces a model that it made before with this same name.
-- If the smooth models of this recipe are in the place (from __TITLE__.models.gltf in the 3D Importer, or made by the
-- scripts of --mesh), they are copied. If not, the same things are built with parts.
local NAME, VERSION = "__NAME__", "__VERSION__"
local ORIGIN = Vector3.new(__ORIGIN__)
local GROUPS: { string } = { __GROUPS__ }
-- color, material, reflectance, transparency
local MATERIALS: { { any } } = { __MATERIALS__ }
local DATA = "__DATA__"
local PART, OF = __PART__, __OF__
-- name, centre and size of each smooth model, and where its copies go
local MODELS: { { any } } = { __MODELS__ }
local COPIES = "__COPIES__"

local function decode(text: string): buffer
	local value = {}
	for i = 1, 64 do
		value[string.byte("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", i)] = i - 1
	end
	local out, at = buffer.create(#text // 4 * 3), 0
	for i = 1, #text, 4 do
		local a, b, c, d = string.byte(text, i, i + 3)
		local n = value[a] * 262144 + value[b] * 4096 + value[c] * 64 + value[d]
		buffer.writeu8(out, at, n // 65536)
		buffer.writeu8(out, at + 1, n // 256 % 256)
		buffer.writeu8(out, at + 2, n % 256)
		at += 3
	end
	return out
end

-- The ground and the water are pieces of this model. Only --terrain asks for the Terrain of Roblox instead.
local WET = __LAND__
-- The Baseplate of a new place would cover lakes and low ground, so the whole map stands on it, unless a place was asked for.
local lift = 0
if __LIFT__ then
	local plate = workspace:FindFirstChild("Baseplate")
	if PART > 1 then
		lift = (workspace:GetAttribute("RTKXLift") :: any) or 0
	elseif plate and plate:IsA("BasePart") then
		lift = math.max(0, plate.Position.Y + plate.Size.Y / 2 + 0.2 - (__LOWEST__) - ORIGIN.Y)
	end
	workspace:SetAttribute("RTKXLift", if PART == OF then nil else lift)
	ORIGIN += Vector3.new(0, lift, 0)
end

-- The smooth models, by name, and how each one was turned by the import.
local meshes: { [string]: MeshPart } = {}
local frame = CFrame.new()
local ready = #MODELS > 0
do
	for _, place in { game:GetService("ServerStorage"), workspace } :: { Instance } do
		for _, it in place:GetDescendants() do
			if it:IsA("MeshPart") then
				local key = if string.match(it.Name, "^rtkx_%w+$") then it.Name elseif it.Parent then it.Parent.Name else ""
				if string.match(key, "^rtkx_%w+$") and not meshes[key] and it:GetAttribute("RTKXCopy") == nil then
					meshes[key] = it
				end
			end
		end
	end
	local missing = 0
	for _, model in MODELS do
		if not meshes[model[1]] then
			missing += 1
		end
	end
	if missing > 0 then
		if missing < #MODELS and PART == 1 then
			warn("RTKX: " .. missing .. " smooth models are missing, so parts were used. Import the new models file")
		end
		ready = false
	end
	local o, x, y, z = meshes.rtkx_o, meshes.rtkx_x, meshes.rtkx_y, meshes.rtkx_z
	if o and x and y and z then
		frame = CFrame.fromMatrix(Vector3.zero, (x.Position - o.Position).Unit, (y.Position - o.Position).Unit, (z.Position - o.Position).Unit)
	end
end

local history = game:GetService("ChangeHistoryService")
local recording = history:TryBeginRecording("RTKX " .. NAME)

local root = workspace:FindFirstChild(NAME)
if root and root:GetAttribute("RTKX") == nil then
	-- Something of the person has this name. It stays as it is.
	NAME ..= " RTKX"
	root = workspace:FindFirstChild(NAME)
end
if root and PART == 1 then
	root:Destroy()
	root = nil
end
if not root then
	root = Instance.new("Model")
	root.Name = NAME
	root:SetAttribute("RTKX", VERSION)
end
assert(root)

local folders: { [string]: Instance } = { [""] = root }
local function folder(path: string): Instance
	local found = folders[path]
	if found then
		return found
	end
	local up, own = string.match(path, "^(.*)/([^/]+)$")
	local parent = folder(up or "")
	local name = own or path
	local new = parent:FindFirstChild(name)
	if not new then
		new = Instance.new("Model")
		new.Name = name
		new.Parent = parent
	end
	folders[path] = new
	return new
end

local bytes = decode(DATA)
local count = buffer.len(bytes) // __SIZE__
local built = 0
local shapes = { [1] = Enum.PartType.Cylinder, [2] = Enum.PartType.Ball }
for i = 0, count - 1 do
	local at = i * __SIZE__
	local head = buffer.readu8(bytes, at)
	-- Some parts belong only to the build without smooth models, others only to the one with them.
	if (if ready then head // 64 % 2 == 1 else buffer.readu8(bytes, at + 3) // 128 == 1) or (WET and head // 128 % 2 == 1) then
		continue
	end
	local kind, soft, big, light = head % 8, head // 8 % 2 == 1, head // 16 % 2 == 1, head // 32 % 2 == 1
	local material = MATERIALS[buffer.readu8(bytes, at + 1) + 1]
	local tone = buffer.readi8(bytes, at + 2) / 100
	local clear = buffer.readu8(bytes, at + 3) % 128 / 100
	local group = GROUPS[buffer.readu16(bytes, at + 4) + 1]
	local unit = if big then 0.04 else 0.002
	local size = Vector3.new(
		buffer.readu16(bytes, at + 6) * unit,
		buffer.readu16(bytes, at + 8) * unit,
		buffer.readu16(bytes, at + 10) * unit
	)
	local p = Vector3.new(
		buffer.readi32(bytes, at + 12) / 1000,
		buffer.readi32(bytes, at + 16) / 1000,
		buffer.readi32(bytes, at + 20) / 1000
	)
	local x, y, z =
		buffer.readi16(bytes, at + 24) / 32767, buffer.readi16(bytes, at + 26) / 32767, buffer.readi16(bytes, at + 28) / 32767
	local w = math.sqrt(math.max(0, 1 - x * x - y * y - z * z))

	local part: BasePart
	if kind == 3 then
		part = Instance.new("WedgePart")
	else
		local block = Instance.new("Part")
		if shapes[kind] then
			block.Shape = shapes[kind]
		end
		part = block
	end
	part.Anchored = true
	part.TopSurface = Enum.SurfaceType.Smooth
	part.BottomSurface = Enum.SurfaceType.Smooth
	part.Size = size
	part.CFrame = CFrame.new(ORIGIN.X + p.X, ORIGIN.Y + p.Y, ORIGIN.Z + p.Z, x, y, z, w)
	part.Material = material[2]
	local color: Color3 = material[1]
	if tone ~= 0 then
		local k = 1 + tone
		color = Color3.new(math.clamp(color.R * k, 0, 1), math.clamp(color.G * k, 0, 1), math.clamp(color.B * k, 0, 1))
	end
	part.Color = color
	part.Reflectance = material[3]
	part.Transparency = math.max(clear, material[4])
	if soft then
		part.CanCollide = false
		part.CanTouch = false
		part.CanQuery = false
		part.CastShadow = size.Magnitude > 1.5
	end
	if kind == 5 then
		-- A shaft of light: thin ribbons, one inside the other, that always face the camera, so the edge fades. Dust rises in it.
		part.Transparency, part.CastShadow = 1, false
		local low, high = Instance.new("Attachment"), Instance.new("Attachment")
		low.Position, high.Position = Vector3.new(0, -size.Y / 2, 0), Vector3.new(0, size.Y / 2, 0)
		low.Parent, high.Parent = part, part
		local top = buffer.readu8(bytes, at + 31) / 100
		for step = 1, 9 do
			local ray = Instance.new("Beam")
			local wide = size.X * (1 - (step - 1) / 9.5)
			ray.Attachment0, ray.Attachment1 = low, high
			ray.Width0, ray.Width1 = wide, wide * top
			-- Roblox reads the transparency only where segments meet: with one segment, the clear ends hid the whole ray.
			ray.FaceCamera, ray.Segments, ray.LightEmission, ray.LightInfluence, ray.Brightness = true, 24, 1, 0, 1.2
			ray.Color = ColorSequence.new(color)
			ray.Transparency = NumberSequence.new({
				NumberSequenceKeypoint.new(0, 1),
				NumberSequenceKeypoint.new(0.1, 0.89),
				NumberSequenceKeypoint.new(0.5, 0.93),
				NumberSequenceKeypoint.new(1, 0.97),
			})
			ray.Parent = part
		end
		local dust = Instance.new("ParticleEmitter")
		dust.Rate, dust.Lifetime, dust.Speed = 14, NumberRange.new(3, 6), NumberRange.new(1, 3)
		dust.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0), NumberSequenceKeypoint.new(0.3, 0.22), NumberSequenceKeypoint.new(1, 0) })
		dust.LightEmission, dust.Color, dust.Rotation = 1, ColorSequence.new(color), NumberRange.new(0, 360)
		dust.Parent = part
	elseif kind == 4 then
		local ball = Instance.new("SpecialMesh")
		ball.MeshType = Enum.MeshType.Sphere
		ball.Parent = part
	end
	if light then
		local lamp = Instance.new("PointLight")
		lamp.Color = color
		lamp.Range = buffer.readu8(bytes, at + 30)
		lamp.Brightness = buffer.readu8(bytes, at + 31) / 20
		lamp.Shadows = false
		lamp.Parent = part
	end
	if head // 128 % 2 == 1 then
		part:SetAttribute("RTKXWater", true)
	end
	part.Name = if kind == 3 then "Wedge" else "Part"
	part.Parent = folder(group)
	built += 1
end

if ready then
	local rows = decode(COPIES)
	local first: { [number]: MeshPart } = {}
	for i = 0, buffer.len(rows) // __COPY__ - 1 do
		local at = i * __COPY__
		local head = buffer.readu8(rows, at)
		local material = MATERIALS[buffer.readu8(rows, at + 1) + 1]
		local tone = buffer.readi8(rows, at + 2) / 100
		local group = GROUPS[buffer.readu16(rows, at + 4) + 1]
		local index = buffer.readu16(rows, at + 6) + 1
		local model = MODELS[index]
		local scale = Vector3.new(buffer.readf32(rows, at + 8), buffer.readf32(rows, at + 12), buffer.readf32(rows, at + 16))
		local p = Vector3.new(buffer.readf32(rows, at + 20), buffer.readf32(rows, at + 24), buffer.readf32(rows, at + 28))
		local x, y, z =
			buffer.readi16(rows, at + 32) / 32767, buffer.readi16(rows, at + 34) / 32767, buffer.readi16(rows, at + 36) / 32767
		local w = math.sqrt(math.max(0, 1 - x * x - y * y - z * z))
		-- All copies come from one part, so Roblox draws them together.
		local origin = first[index]
		if not origin then
			origin = meshes[model[1]]:Clone()
			for _, child in origin:GetChildren() do
				child:Destroy()
			end
			origin.Anchored = true
			local loose: any = origin
			pcall(function()
				loose.CollisionFidelity = if head // 16 % 2 == 1 and math.max(model[5], model[6], model[7]) > 6 then Enum.CollisionFidelity.Default else Enum.CollisionFidelity.Hull
				loose.DoubleSided = head // 8 % 2 == 1
			end)
			first[index] = origin
		end
		local turned = frame:Inverse() * meshes[model[1]].CFrame.Rotation
		local centre = Vector3.new(model[2] * scale.X, model[3] * scale.Y, model[4] * scale.Z)
		local size = Vector3.new(model[5] * scale.X, model[6] * scale.Y, model[7] * scale.Z)
		local function along(axis: Vector3): number
			return math.max(0.001, math.abs(axis.X) * size.X + math.abs(axis.Y) * size.Y + math.abs(axis.Z) * size.Z)
		end
		local copy = origin:Clone()
		copy:SetAttribute("RTKXCopy", true)
		copy.Name = "Mesh"
		copy.Size = Vector3.new(along(turned.XVector), along(turned.YVector), along(turned.ZVector))
		copy.CFrame = CFrame.new(ORIGIN.X + p.X, ORIGIN.Y + p.Y, ORIGIN.Z + p.Z, x, y, z, w) * CFrame.new(centre) * turned
		copy.Material = material[2]
		local color: Color3 = material[1]
		local k = 1 + tone
		copy.Color = Color3.new(math.clamp(color.R * k, 0, 1), math.clamp(color.G * k, 0, 1), math.clamp(color.B * k, 0, 1))
		copy.Reflectance = material[3]
		copy.Transparency = math.max(material[4], buffer.readu8(rows, at + 3) / 100)
		if head // 8 % 2 == 1 then
			copy.CanCollide, copy.CanTouch, copy.CanQuery = false, false, false
			copy.CastShadow = size.Magnitude > 2
		end
		copy.Parent = folder(group)
		built += 1
	end
end
root:SetAttribute("RTKXOrigin", ORIGIN)
root.Parent = workspace
__EXTRA__
if recording then
	history:FinishRecording(recording, Enum.FinishRecordingOperation.Commit)
end
-- What the whole model has, whatever the number of scripts that made it.
built = 0
for _, it in root:GetDescendants() do
	if it:IsA("BasePart") and it.Name ~= "Water mark" then
		built += 1
	end
end
return NAME .. ": " .. built .. (if ready then " pieces, with smooth models" else " parts") .. (if PART < OF then ", piece " .. PART .. " of " .. OF else "") .. (if lift > 0.5 then string.format(". Raised %.1f studs to stand on the Baseplate. To keep it at height 0, delete the Baseplate and build again", lift) else "")
