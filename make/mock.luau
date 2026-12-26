-- A tiny stand-in for Roblox, only for the tests: it runs a build script and prints the parts that it made.
local Vector3 = {}
Vector3.__index = function(v, k)
	if k == "Magnitude" then
		return math.sqrt(v.X * v.X + v.Y * v.Y + v.Z * v.Z)
	elseif k == "Unit" then
		return v * (1 / math.max(1e-9, v.Magnitude))
	end
	return nil
end
Vector3.__add = function(a, b)
	return Vector3.new(a.X + b.X, a.Y + b.Y, a.Z + b.Z)
end
function Vector3.new(x, y, z)
	return setmetatable({ X = x or 0, Y = y or 0, Z = z or 0 }, Vector3)
end
Vector3.__sub = function(a, b)
	return Vector3.new(a.X - b.X, a.Y - b.Y, a.Z - b.Z)
end
Vector3.__mul = function(a, k)
	return Vector3.new(a.X * k, a.Y * k, a.Z * k)
end
Vector3.zero = Vector3.new()
local CFrame = {}
local function frame(p, m)
	return setmetatable({ p = p, m = m }, CFrame)
end
CFrame.__index = function(f, k)
	local m = f.m
	if k == "Position" then
		return f.p
	elseif k == "Rotation" then
		return frame(Vector3.new(), m)
	elseif k == "XVector" then
		return Vector3.new(m[1], m[4], m[7])
	elseif k == "YVector" then
		return Vector3.new(m[2], m[5], m[8])
	elseif k == "ZVector" then
		return Vector3.new(m[3], m[6], m[9])
	elseif k == "Inverse" then
		return function()
			local t = { m[1], m[4], m[7], m[2], m[5], m[8], m[3], m[6], m[9] }
			local p = f.p
			return frame(Vector3.new(-(t[1] * p.X + t[2] * p.Y + t[3] * p.Z), -(t[4] * p.X + t[5] * p.Y + t[6] * p.Z), -(t[7] * p.X + t[8] * p.Y + t[9] * p.Z)), t)
		end
	end
	return nil
end
CFrame.__add = function(a, v)
	return frame(a.p + v, a.m)
end
CFrame.__mul = function(a, b)
	local m, n, o = a.m, b.m, {}
	for i = 0, 2 do
		for j = 1, 3 do
			o[i * 3 + j] = m[i * 3 + 1] * n[j] + m[i * 3 + 2] * n[3 + j] + m[i * 3 + 3] * n[6 + j]
		end
	end
	local p = b.p
	return frame(a.p + Vector3.new(m[1] * p.X + m[2] * p.Y + m[3] * p.Z, m[4] * p.X + m[5] * p.Y + m[6] * p.Z, m[7] * p.X + m[8] * p.Y + m[9] * p.Z), o)
end
function CFrame.new(x, y, z, a, b, c, w)
	if type(x) == "table" then
		return frame(x, { 1, 0, 0, 0, 1, 0, 0, 0, 1 })
	end
	a, b, c, w = a or 0, b or 0, c or 0, w or 1
	return frame(Vector3.new(x, y, z), {
		1 - 2 * (b * b + c * c), 2 * (a * b - c * w), 2 * (a * c + b * w),
		2 * (a * b + c * w), 1 - 2 * (a * a + c * c), 2 * (b * c - a * w),
		2 * (a * c - b * w), 2 * (b * c + a * w), 1 - 2 * (a * a + b * b),
	})
end
function CFrame.Angles(_, y, _)
	return CFrame.new(0, 0, 0, 0, math.sin(y / 2), 0, math.cos(y / 2))
end
function CFrame.fromMatrix(p, x, y, z)
	return frame(p, { x.X, y.X, z.X, x.Y, y.Y, z.Y, x.Z, y.Z, z.Z })
end
local Color3 = {}
function Color3.new(r, g, b)
	return { R = r, G = g, B = b }
end
function Color3.fromRGB(r, g, b)
	return Color3.new(r / 255, g / 255, b / 255)
end
function Color3.__lerp(a, b, t)
	return Color3.new(a.R + (b.R - a.R) * t, a.G + (b.G - a.G) * t, a.B + (b.B - a.B) * t)
end
local plainColor = Color3.new
function Color3.new(r, g, b)
	local c = plainColor(r, g, b)
	c.Lerp = Color3.__lerp
	return c
end
local function record(...)
	return { ... }
end
local NumberSequence, ColorSequence, NumberSequenceKeypoint, NumberRange = { new = record }, { new = record }, { new = record }, { new = record }
local Region3 = {}
function Region3.new(a, b)
	return { a = a, b = b }
end
local Enum = setmetatable({}, {
	__index = function(_, group)
		return setmetatable({}, {
			__index = function(_, name)
				return group .. "." .. name
			end,
		})
	end,
})
local made, warned = {}, {}
local Instance = {}
local methods = {}
function methods:FindFirstChild(name)
	for _, c in self._children do
		if c.Name == name then
			return c
		end
	end
	return nil
end
function methods:FindFirstChildOfClass(name)
	for _, c in self._children do
		if c.ClassName == name then
			return c
		end
	end
	return nil
end
function methods:SetAttribute(k, v)
	self._attributes[k] = v
end
function methods:GetAttribute(k)
	return self._attributes[k]
end
function methods:IsA(class)
	return self.ClassName == class or (class == "BasePart" and (self.ClassName == "Terrain" or self.ClassName == "SpawnLocation" or string.match(self.ClassName, "Part$") ~= nil))
end
function methods:GetChildren()
	return table.clone(self._children)
end
function methods:GetDescendants()
	local out = {}
	local function walk(o)
		for _, c in o._children do
			table.insert(out, c)
			walk(c)
		end
	end
	walk(self)
	return out
end
function methods:Destroy()
	self.Parent = nil
end
function Instance.new(class)
	local data = { ClassName = class, Name = class, _children = {}, _attributes = {} }
	local object
	object = setmetatable({}, {
		__index = function(_, k)
			if k == "Position" and data.CFrame then
				return data.CFrame.Position
			elseif k == "Clone" then
				return function()
					local copy = Instance.new(class)
					for key, value in data do
						if key ~= "Parent" and key ~= "_children" and key ~= "_attributes" then
							copy[key] = value
						end
					end
					for key, value in data._attributes do
						copy:SetAttribute(key, value)
					end
					return copy
				end
			end
			return methods[k] or data[k]
		end,
		__newindex = function(_, k, v)
			if k == "Parent" then
				local old = data.Parent
				if old then
					table.remove(old._children, table.find(old._children, object))
				end
				if v then
					table.insert(v._children, object)
				end
			end
			data[k] = v
		end,
	})
	table.insert(made, object)
	return object
end
local workspace = Instance.new("Workspace")
local voxels = { cells = 0, blocks = 0, first = nil }
local terrain = Instance.new("Terrain")
local water = 0
local surface = {}
do
	local own = {}
	own = {
		CountCells = function()
			return OLD_TERRAIN and 5 or 0
		end,
		WriteVoxels = function(_, region, _, material, occupancy)
			voxels.blocks += 1
			-- Where a ray meets the ground in Studio: 2 studs over the end of the highest filled cell.
			for i, column in occupancy do
				for k = 1, #column[1] do
					for y = #column, 1, -1 do
						if column[y][k] > 0 and material[i][y][k] ~= Enum.Material.Water then
							table.insert(surface, { region.a.X + i * 4 - 2, region.a.Z + k * 4 - 2, region.a.Y + (y - 1 + column[y][k]) * 4 + 2 })
							break
						end
					end
				end
			end
			for _, column in occupancy do
				for _, row in column do
					for _, v in row do
						if v > 0 then
							voxels.cells += 1
						end
					end
				end
			end
		end,
		WriteVoxelChannels = function(_, region, size, channels)
			assert(not NO_CHANNELS, "no channels here")
			own.WriteVoxels(nil, region, size, channels.SolidMaterial, channels.SolidOccupancy)
			for _, column in channels.LiquidOccupancy do
				for _, row in column do
					for _, v in row do
						if v > 0 then
							water += 1
						end
					end
				end
			end
		end,
		FillBlock = function(_, _, size)
			water += size.X * size.Y * size.Z / 64
		end,
		FillCylinder = function(_, _, height, radius)
			water += height * radius * radius * math.pi / 64
		end,
		SetMaterialColor = function() end,
	}
	for k, v in own do
		terrain[k] = v
	end
end
workspace.Terrain = terrain
local services = {
	ChangeHistoryService = {
		TryBeginRecording = function()
			return "id"
		end,
		FinishRecording = function() end,
	},
	Lighting = Instance.new("Lighting"),
	ServerStorage = Instance.new("ServerStorage"),
	AssetService = {
		CreateEditableMesh = function()
			local n = { v = 0, f = 0, c = 0 }
			return {
				n = n,
				AddVertex = function(_, p)
					assert(p.X == p.X)
					n.v += 1
					return n.v
				end,
				AddNormal = function()
					return 1
				end,
				AddColor = function()
					n.c += 1
					return n.c
				end,
				AddTriangle = function(_, a, b, c)
					assert(a and b and c, "a face without a point")
					n.f += 1
					return n.f
				end,
				SetFaceNormals = function() end,
				SetFaceColors = function() end,
			}
		end,
		CreateDataModelContentAsync = function(_, content)
			return "CreateContentResult.Success", content
		end,
		CreateMeshPartAsync = function(_, content)
			local part = Instance.new("MeshPart")
			part.CFrame = CFrame.new(0, 0, 0)
			part.Faces = content.n.f
			return part
		end,
	},
}
local Content = {
	fromObject = function(mesh)
		return mesh
	end,
}
workspace.Terrain = terrain
local game = {
	GetService = function(_, name)
		return services[name]
	end,
}
local function warn(...)
	table.insert(warned, table.concat({ ... }, " "))
end
local function path(o)
	local names = {}
	local p = o.Parent
	while p and p ~= workspace do
		table.insert(names, 1, p.Name)
		p = p.Parent
	end
	return table.concat(names, "/")
end
local function report(results)
	for _, r in results do
		print("RESULT", r)
	end
	for _, w in warned do
		print("WARN", w)
	end
	for _, c in surface do
		print("GROUND", c[1], c[2], c[3])
	end
	print("TERRAIN", voxels.blocks, voxels.cells, math.floor(water))
	local function walk(o)
		for _, c in o._children do
			if c.Size and c.CFrame then
				local f = c.CFrame
				local ball = c:FindFirstChildOfClass("SpecialMesh")
				print(
					"PART",
					c.ClassName .. (c.Shape and ":" .. c.Shape or "") .. (ball and ":mesh" or "") .. (c.Model and ":" .. c.Model or ""),
					c.Size.X, c.Size.Y, c.Size.Z,
					f.p.X .. "," .. f.p.Y .. "," .. f.p.Z,
					table.concat(f.m, ","),
					string.format("%d,%d,%d", c.Color.R * 255 + 0.5, c.Color.G * 255 + 0.5, c.Color.B * 255 + 0.5),
					c.Material, c.Transparency, path(c)
				)
			end
			walk(c)
		end
	end
	walk(workspace)
end
