--!strict
-- RTKX Plus: the lakes and rivers of this map move, and people swim in them, with no water of Roblox. It runs on each
-- player's side. The moving surface needs "Allow Mesh / Image APIs" in the settings of the game: without it the still water
-- of the model stays, and swimming works the same. To turn all of it off, delete this script.
local AssetService = game:GetService("AssetService")
local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")

-- x, z, side of a cell, cells along x and z, height, color, and the depth at each corner (0: no water there)
local SHEETS: { { any } } = { __SHEETS__ }
local mark = script.Parent :: BasePart
local model = script:FindFirstAncestorOfClass("Model") :: Model
while model.Parent and model.Parent:IsA("Model") do
	model = model.Parent :: Model
end
local me = Players.LocalPlayer
local PACE = if UserInputService.TouchEnabled then 1 / 15 else 1 / 30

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

type Sheet = { x: number, z: number, cell: number, nx: number, nz: number, y: number, color: Color3, deep: buffer, points: { { any } }, mesh: any, ripples: { { number } }, part: BasePart? }
local sheets: { Sheet } = {}
for _, s in SHEETS do
	table.insert(sheets, { x = s[1], z = s[2], cell = s[3], nx = s[4], nz = s[5], y = s[6], color = s[7], deep = decode(s[8]), points = {}, mesh = nil, ripples = {}, part = nil })
end

-- Depth of the water under a point of the map, and its height, or nothing.
local function water(p: Vector3): (Sheet?, number, number)
	local q = mark.CFrame:PointToObjectSpace(p)
	for _, s in sheets do
		local i, j = math.floor((q.X - s.x) / s.cell), math.floor((q.Z - s.z) / s.cell)
		if i >= 0 and j >= 0 and i < s.nx and j < s.nz then
			local k = j * (s.nx + 1) + i
			local a, b = buffer.readu8(s.deep, k), buffer.readu8(s.deep, k + 1)
			local c, d = buffer.readu8(s.deep, k + s.nx + 1), buffer.readu8(s.deep, k + s.nx + 2)
			if a > 0 and b > 0 and c > 0 and d > 0 then
				return s, (a + b + c + d - 4) / 40, mark.Position.Y + s.y
			end
		end
	end
	return nil, 0, 0
end

local function build(s: Sheet)
	local mesh = (AssetService :: any):CreateEditableMesh()
	local W, ids, shade = s.nx + 1, {}, {}
	local middle = Vector3.new(s.x + s.nx * s.cell / 2, s.y, s.z + s.nz * s.cell / 2)
	for j = 0, s.nz do
		for i = 0, s.nx do
			local v = buffer.readu8(s.deep, j * W + i)
			if v > 0 then
				local x, z, depth = (i - s.nx / 2) * s.cell, (j - s.nz / 2) * s.cell, (v - 1) / 10
				local id = mesh:AddVertex(Vector3.new(x, 0, z))
				ids[j * W + i] = id
				table.insert(s.points, { id, x, z, math.min(1, 0.15 + depth / 2.5) })
				-- Light where it is shallow, full color where it is deep.
				local step = math.min(6, math.floor(depth * 1.4))
				shade[id] = step
			end
		end
	end
	local colors = {}
	for step = 0, 6 do
		colors[step] = mesh:AddColor(s.color:Lerp(Color3.fromRGB(150, 226, 222), (1 - step / 6) * 0.62), 1)
	end
	for j = 0, s.nz - 1 do
		for i = 0, s.nx - 1 do
			local a, b, c, d = ids[j * W + i], ids[j * W + i + 1], ids[(j + 1) * W + i], ids[(j + 1) * W + i + 1]
			if a and b and c and d then
				for _, t in { { a, c, d }, { a, d, b } } do
					local face = mesh:AddTriangle(t[1], t[2], t[3])
					mesh:SetFaceColors(face, { colors[shade[t[1]]], colors[shade[t[2]]], colors[shade[t[3]]] })
				end
			end
		end
	end
	local part = (AssetService :: any):CreateMeshPartAsync((Content :: any).fromObject(mesh))
	-- Its box is not always around the middle of the grid, so the part goes where the mesh says.
	part.Name, part.Anchored, part.CanCollide, part.CanQuery, part.CanTouch, part.CastShadow = "Living water", true, false, false, false, false
	part.Material, part.Color, part.Transparency, part.Reflectance = Enum.Material.Glass, Color3.new(1, 1, 1), 0.22, 0.08
	part.CFrame = mark.CFrame * CFrame.new(middle)
	part.Parent = workspace
	s.mesh, s.part = mesh, part
end

local living = pcall(function()
	for _, s in sheets do
		build(s)
	end
end)
if living then
	-- The still water of the model rests while the living one shows. Only on this player's side.
	local function rest(it: Instance)
		if it:IsA("BasePart") and it:GetAttribute("RTKXWater") then
			it.LocalTransparencyModifier = 1
		end
	end
	for _, it in model:GetDescendants() do
		rest(it)
	end
	model.DescendantAdded:Connect(rest)
else
	for _, s in sheets do
		if s.part then
			s.part:Destroy()
		end
		s.mesh, s.part = nil, nil
	end
end

local clock, owed = 0, 0
local function waves(s: Sheet)
	local t = clock
	for i = #s.ripples, 1, -1 do
		if t - s.ripples[i][3] > 2.6 then
			table.remove(s.ripples, i)
		end
	end
	local mesh = s.mesh
	for _, p in s.points do
		local x, z = p[2], p[3]
		local h = math.sin(x * 0.42 + t * 1.5) * 0.07 + math.sin(z * 0.55 - t * 1.15 + x * 0.17) * 0.06 + math.sin((x + z) * 0.95 + t * 2.3) * 0.025
		for _, r in s.ripples do
			local age = t - r[3]
			local d = math.sqrt((x - r[1]) ^ 2 + (z - r[2]) ^ 2)
			local front = age * 9
			if d < front + 1 then
				h += math.sin((d - front) * 1.5) * r[4] * math.exp(-age * 1.5 - (front - d) * 0.28)
			end
		end
		mesh:SetPosition(p[1], Vector3.new(x, h * p[4], z))
	end
end
local function ripple(s: Sheet, at: Vector3, strength: number)
	local q = mark.CFrame:PointToObjectSpace(at)
	if #s.ripples > 5 then
		table.remove(s.ripples, 1)
	end
	table.insert(s.ripples, { q.X - s.x - s.nx * s.cell / 2, q.Z - s.z - s.nz * s.cell / 2, clock, strength })
end

-- Swimming.
local swimming, body, last, resting = false, nil :: Humanoid?, 0, 0
local HELD = { Enum.HumanoidStateType.GettingUp, Enum.HumanoidStateType.FallingDown, Enum.HumanoidStateType.Freefall, Enum.HumanoidStateType.Running, Enum.HumanoidStateType.RunningNoPhysics, Enum.HumanoidStateType.Landed }
local function float(h: Humanoid, on: boolean)
	swimming, body = on, if on then h else nil
	for _, state in HELD do
		h:SetStateEnabled(state, not on)
	end
	h:ChangeState(if on then Enum.HumanoidStateType.Swimming else Enum.HumanoidStateType.Freefall)
end
local tint = Instance.new("ColorCorrectionEffect")
tint.Name, tint.Enabled, tint.TintColor, tint.Contrast = "RTKX under water", false, Color3.fromRGB(120, 190, 215), -0.05
tint.Parent = Lighting

UserInputService.JumpRequest:Connect(function()
	local h = body
	local root = h and h.RootPart
	if swimming and h and root and os.clock() > resting then
		local s, _, top = water(root.Position)
		if s and root.Position.Y > top - 1.8 then
			resting = os.clock() + 0.7
			float(h, false)
			h:ChangeState(Enum.HumanoidStateType.Jumping)
			root.AssemblyLinearVelocity = Vector3.new(root.AssemblyLinearVelocity.X, 44, root.AssemblyLinearVelocity.Z)
			ripple(s, root.Position, 0.35)
		end
	end
end)

local link: RBXScriptConnection
link = RunService.Heartbeat:Connect(function(dt)
	if not mark:IsDescendantOf(workspace) then
		link:Disconnect()
		tint:Destroy()
		if swimming and body then
			float(body, false)
		end
		for _, s in sheets do
			if s.part then
				s.part:Destroy()
			end
		end
		return
	end
	clock += dt
	local camera = workspace.CurrentCamera
	if living and camera then
		owed += dt
		if owed >= PACE then
			owed %= PACE
			for _, s in sheets do
				local part = s.part
				-- Far away nobody sees the waves, so they cost nothing.
				if part and (camera.CFrame.Position - part.Position).Magnitude < 180 + part.Size.Magnitude / 2 then
					waves(s)
				end
			end
		end
	end
	if camera then
		local s, _, top = water(camera.CFrame.Position)
		tint.Enabled = s ~= nil and camera.CFrame.Position.Y < top - 0.05 and camera.CFrame.Position.Y > top - 60
	end

	local character = me.Character
	local h = character and character:FindFirstChildOfClass("Humanoid")
	local root = h and h.RootPart
	if swimming and body ~= h then
		swimming, body = false, nil
	end
	if not h or not root or h.Health <= 0 or h.Sit then
		return
	end
	local s, depth, top = water(root.Position)
	local y = root.Position.Y
	if not swimming then
		if s and depth > 3.2 and y < top - 0.2 and y > top - depth - 4 and os.clock() > resting then
			local fall = math.abs(root.AssemblyLinearVelocity.Y)
			float(h, true)
			ripple(s, root.Position, math.clamp(fall / 60, 0.15, 0.6))
		end
		return
	elseif not s or depth < 2.7 or y > top + 1.5 then
		float(h, false)
		return
	end
	if h:GetState() ~= Enum.HumanoidStateType.Swimming then
		h:ChangeState(Enum.HumanoidStateType.Swimming)
	end
	-- The body rises to the surface by itself, unless the person swims up or down.
	local v, way = root.AssemblyLinearVelocity, h.MoveDirection
	local rise = math.clamp((top - 0.75 - y) * 3, -8, 6)
	if way.Y < -0.25 then
		rise = math.min(rise, way.Y * h.WalkSpeed * 0.8)
	end
	root.AssemblyLinearVelocity = Vector3.new(v.X, v.Y + (rise - v.Y) * math.min(1, dt * 9), v.Z)
	if way.Magnitude > 0.1 and y > top - 2.5 and clock - last > 0.4 then
		last = clock
		ripple(s, root.Position, 0.13)
	end
end)
