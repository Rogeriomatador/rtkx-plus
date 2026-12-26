-- A tiny stand-in for Roblox, only for the tests: it runs a build script and prints the parts that it made.
local Vector3 = {}
Vector3.__index = function(v, k)
	if k == "Magnitude" then
		return math.sqrt(v.X * v.X + v.Y * v.Y + v.Z * v.Z)
	end
	return nil
end
Vector3.__add = function(a, b)
	return Vector3.new(a.X + b.X, a.Y + b.Y, a.Z + b.Z)
end
function Vector3.new(x, y, z)
	return setmetatable({ X = x or 0, Y = y or 0, Z = z or 0 }, Vector3)
end
local CFrame = {}
function CFrame.new(x, y, z, qx, qy, qz, qw)
	return { x, y, z, qx, qy, qz, qw }
end
local Color3 = {}
function Color3.new(r, g, b)
	return { R = r, G = g, B = b }
end
function Color3.fromRGB(r, g, b)
	return Color3.new(r / 255, g / 255, b / 255)
end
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
function methods:Destroy()
	self.Parent = nil
end
function Instance.new(class)
	local data = { ClassName = class, Name = class, _children = {}, _attributes = {} }
	local object
	object = setmetatable({}, {
		__index = function(_, k)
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
local terrain = setmetatable({}, {
	__index = {
		CountCells = function()
			return OLD_TERRAIN and 5 or 0
		end,
		WriteVoxels = function(_, region, _, material, occupancy)
			voxels.blocks += 1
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
		SetMaterialColor = function() end,
	},
})
workspace.Terrain = terrain
local services = {
	ChangeHistoryService = {
		TryBeginRecording = function()
			return "id"
		end,
		FinishRecording = function() end,
	},
	Lighting = Instance.new("Lighting"),
}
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
	print("TERRAIN", voxels.blocks, voxels.cells)
	local function walk(o)
		for _, c in o._children do
			if c.Size then
				local f = c.CFrame
				local ball = c:FindFirstChildOfClass("SpecialMesh")
				print(
					"PART",
					c.ClassName .. (c.Shape and ":" .. c.Shape or "") .. (ball and ":mesh" or ""),
					c.Size.X, c.Size.Y, c.Size.Z,
					f[1], f[2], f[3], f[4], f[5], f[6], f[7],
					string.format("%d,%d,%d", c.Color.R * 255 + 0.5, c.Color.G * 255 + 0.5, c.Color.B * 255 + 0.5),
					c.Material, c.Transparency, path(c)
				)
			end
			walk(c)
		end
	end
	walk(workspace)
end
