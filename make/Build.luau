--!strict
-- RTKX Plus: builds __TITLE__ in the open place. Made by `rtkx make build`, from a recipe.
-- Paste it in the Command Bar, or let `rtkx make studio` send it. Ctrl+Z takes it back.
-- It only replaces a model that it made before with this same name.
local NAME, VERSION = "__NAME__", "__VERSION__"
local ORIGIN = Vector3.new(__ORIGIN__)
local GROUPS: { string } = { __GROUPS__ }
-- color, material, reflectance
local MATERIALS: { { any } } = { __MATERIALS__ }
local DATA = "__DATA__"
local PART, OF = __PART__, __OF__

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
local shapes = { [1] = Enum.PartType.Cylinder, [2] = Enum.PartType.Ball }
for i = 0, count - 1 do
	local at = i * __SIZE__
	local head = buffer.readu8(bytes, at)
	local kind, soft, big, light = head % 8, head // 8 % 2 == 1, head // 16 % 2 == 1, head // 32 % 2 == 1
	local material = MATERIALS[buffer.readu8(bytes, at + 1) + 1]
	local tone = buffer.readi8(bytes, at + 2) / 100
	local clear = buffer.readu8(bytes, at + 3) / 100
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
	part.Transparency = clear
	if soft then
		part.CanCollide = false
		part.CanTouch = false
		part.CanQuery = false
		part.CastShadow = size.Magnitude > 1.5
	end
	if kind == 4 then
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
	part.Name = if kind == 3 then "Wedge" else "Part"
	part.Parent = folder(group)
end
root.Parent = workspace
__EXTRA__
if recording then
	history:FinishRecording(recording, Enum.FinishRecordingOperation.Commit)
end
return NAME .. ": " .. count .. " parts" .. (if OF > 1 then ", piece " .. PART .. " of " .. OF else "")
