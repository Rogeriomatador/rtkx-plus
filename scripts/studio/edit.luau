-- Edit side of scripts/studio-test.cjs. Runs only in an empty, unpublished place.
local mine = { Blocks = true, RtkxTest = true, RtkxTestClient = true, ["RTKX teste"] = true, ["RTKX models"] = true }
local function own(o: Instance?): boolean
	while o and o ~= game do
		if mine[o.Name] and o:GetAttribute("RtkxTest") or o:GetAttribute("RTKX") or o.Name == "RTKX models" then
			return true
		end
		o = o.Parent
	end
	return false
end
if game.PlaceId ~= 0 or game.GameId ~= 0 then
	return "STOP this place is published (PlaceId " .. game.PlaceId .. "). Open a new Baseplate"
end
local parts = 0
for _, name in { "Workspace", "ServerScriptService", "ServerStorage", "ReplicatedStorage", "ReplicatedFirst", "StarterGui", "StarterPack", "StarterPlayer" } do
	for _, o in game:GetService(name):GetDescendants() do
		if o:IsA("LuaSourceContainer") and not own(o) then
			return "STOP there is a script that is not of this test: " .. o:GetFullName() .. ". Open a new Baseplate"
		elseif o:IsA("BasePart") and not o:IsA("Terrain") and not own(o) then
			parts += 1
		end
	end
end
if parts > 12 then
	return "STOP this place has " .. parts .. " parts. Open a new Baseplate"
end
if ONLY_LOOK then
	return "EMPTY"
end
-- What an earlier run of this test left.
for _, o in { game.ReplicatedStorage:FindFirstChild("Blocks"), game.ServerScriptService:FindFirstChild("RtkxTest"), game.StarterPlayer.StarterPlayerScripts:FindFirstChild("RtkxTestClient"), workspace:FindFirstChild("RTKX teste"), game.ServerStorage:FindFirstChild("RTKX models") } :: { Instance } do
	o:Destroy()
end

local lines = {}
local function try(name: string, fn: () -> any)
	local ok, a, b = pcall(fn)
	table.insert(lines, (ok and a ~= false and "ok " or "FAIL ") .. name .. (ok and (b ~= nil and ": " .. tostring(b) or "") or ": " .. tostring(a)))
end
try("Studio", function()
	return true, version()
end)
try("ground and water in the same cell", function()
	local terrain = workspace.Terrain
	local region = Region3.new(Vector3.new(-808, -208, -808), Vector3.new(-792, -192, -792))
	local function grid(v)
		local t = {}
		for x = 1, 4 do
			t[x] = {}
			for y = 1, 4 do
				t[x][y] = table.create(4, v)
			end
		end
		return t
	end
	local loose: any = terrain
	loose:WriteVoxelChannels(region, 4, { SolidMaterial = grid(Enum.Material.Sand), SolidOccupancy = grid(0.5), LiquidOccupancy = grid(0.5) })
	local back = loose:ReadVoxelChannels(region, 4, { "SolidMaterial", "SolidOccupancy", "LiquidOccupancy" })
	local solid, liquid = back.SolidOccupancy[2][2][2], back.LiquidOccupancy[2][2][2]
	terrain:FillRegion(region, 4, Enum.Material.Air)
	return math.abs(solid - 0.5) < 0.02 and liquid > 0.4, string.format("%.2f %.2f", solid, liquid)
end)
try("length of the grass", function()
	local terrain: any = workspace.Terrain
	local a, b = terrain.Decoration, terrain.GrassLength
	terrain.Decoration, terrain.GrassLength = true, 0.45
	local done = terrain.Decoration and math.abs(terrain.GrassLength - 0.45) < 0.01
	terrain.Decoration, terrain.GrassLength = a, b
	return done
end)
try("a new copy of a mesh without upload", function()
	local assets: any = game:GetService("AssetService")
	local mesh = assets:CreateEditableMesh()
	local v = {}
	for _, p in { Vector3.new(0, 0, 0), Vector3.new(2, 0, 0), Vector3.new(0, 2, 0), Vector3.new(0, 0, 2) } do
		table.insert(v, mesh:AddVertex(p))
	end
	for _, f in { { 1, 3, 2 }, { 1, 2, 4 }, { 1, 4, 3 }, { 2, 3, 4 } } do
		mesh:AddTriangle(v[f[1]], v[f[2]], v[f[3]])
	end
	local content = (Content :: any).fromObject(mesh)
	local how = "only the editable one"
	pcall(function()
		local result, fixed = assets:CreateDataModelContentAsync(content)
		how = tostring(result)
		if fixed then
			content = fixed
		end
	end)
	local part = assets:CreateMeshPartAsync(content, { CollisionFidelity = Enum.CollisionFidelity.Hull })
	local size = part.MeshSize
	part:Destroy()
	return math.abs(size.X - 2) < 0.1, how .. ", " .. tostring(size)
end)
return table.concat(lines, "\n")
