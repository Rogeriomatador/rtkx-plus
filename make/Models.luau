--!strict
-- RTKX Plus: makes the smooth models of __TITLE__ inside Studio, with no import and no upload. Made by `rtkx make build --mesh`.
-- They stay in ServerStorage, in "RTKX models", and the build script copies them. Needs a Studio with editable meshes.
-- Roblox says that this kind of model lives only while the place is open. To keep the map, import the .gltf file in the 3D
-- Importer. This way is good to look at it now.
local ITEMS: { { any } } = {
	__ITEMS__
}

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

local assets: any = game:GetService("AssetService")
local storage = game:GetService("ServerStorage")
local shelf = storage:FindFirstChild("RTKX models")
if not shelf then
	shelf = Instance.new("Folder")
	assert(shelf)
	shelf.Name = "RTKX models"
	shelf.Parent = storage
end
assert(shelf)

local made, kept = 0, 0
for _, item in ITEMS do
	local name = item[1]
	if shelf:FindFirstChild(name) then
		kept += 1
		continue
	end
	local half = Vector3.new(item[2], item[3], item[4])
	local bytes = decode(item[6])
	local points, faces = buffer.readu32(bytes, 0), buffer.readu32(bytes, 4)
	local mesh = assets:CreateEditableMesh()
	local vertex, normal, shade = table.create(points), table.create(points), {}
	for i = 0, points - 1 do
		local at = 8 + i * 9
		vertex[i] = mesh:AddVertex(Vector3.new(
			buffer.readi16(bytes, at) / 32767 * half.X,
			buffer.readi16(bytes, at + 2) / 32767 * half.Y,
			buffer.readi16(bytes, at + 4) / 32767 * half.Z
		))
		normal[i] = mesh:AddNormal(Vector3.new(buffer.readi8(bytes, at + 6), buffer.readi8(bytes, at + 7), buffer.readi8(bytes, at + 8)).Unit)
	end
	for i = 0, faces - 1 do
		local at = 8 + points * 9 + i * 7
		local a, b, c = buffer.readu16(bytes, at), buffer.readu16(bytes, at + 2), buffer.readu16(bytes, at + 4)
		local light = math.min(1, buffer.readu8(bytes, at + 6) / 128 * 0.86)
		local face = mesh:AddTriangle(vertex[a], vertex[b], vertex[c])
		mesh:SetFaceNormals(face, { normal[a], normal[b], normal[c] })
		local color = shade[light]
		if not color then
			color = mesh:AddColor(Color3.new(light, light, light), 1)
			shade[light] = color
		end
		mesh:SetFaceColors(face, { color, color, color })
	end
	local content = (Content :: any).fromObject(mesh)
	-- A fixed copy of the mesh, lighter than the editable one. Older versions of Studio only have the editable one.
	pcall(function()
		local result, fixed = assets:CreateDataModelContentAsync(content)
		if fixed and result == (Enum :: any).CreateContentResult.Success then
			content = fixed
		end
	end)
	local part = assets:CreateMeshPartAsync(content, { CollisionFidelity = Enum.CollisionFidelity.Hull })
	part.Name = name
	part.Anchored = true
	part.Color = item[5]
	part.Parent = shelf
	made += 1
end
return "RTKX models __PART__ of __OF__: " .. made .. " made, " .. kept .. " already there"
