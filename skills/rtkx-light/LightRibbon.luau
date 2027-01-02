--!nonstrict
-- LightRibbon: continuous ribbons of light that turn, bend and go around a body. Client only, cosmetic only.
-- In the world each ribbon is a chain of Beams. Inside a ViewportFrame, where Beams and particles do not draw,
-- all the ribbons of one effect become a single EditableMesh with color and transparency at every point.
--
--   local fx = LightRibbon.new(parent)                  -- a Folder in workspace, or the WorldModel of a ViewportFrame
--   local comet = fx.Ribbon(11, LightRibbon.Comet(Color3.fromRGB(255, 64, 214)))
--   RunService.RenderStepped:Connect(function()
--       comet.Put(LightRibbon.Along(path, os.clock() * 2.5, 2.5, 11), camera.CFrame.Position)
--   end)
--   fx.Show()                                           -- once, after the first Put. In a ViewportFrame it yields
--   fx.Destroy()                                        -- on unequip, death and close
--
-- layer = { W = widths, C = colors, A = transparencies, Soft = fades to the edges, Z = studs toward the camera }.
-- W, C and A have one value per point, or a single value for the whole ribbon.
local AssetService = game:GetService("AssetService")
local LightRibbon = {}
local HALF = 12 -- HALF: the mesh fits effects of up to 12 studs to each side

---------------------------------------------------------------- shapes

-- Orbit around a body. low is the height in front (-Z) and high the height behind: a low front keeps the face free.
function LightRibbon.Orbit(radius: number, low: number, high: number): (number) -> Vector3
	local middle, reach = (low + high) / 2, (high - low) / 2
	return function(a) return Vector3.new(math.cos(a) * radius, middle + reach * math.sin(a), math.sin(a) * radius) end
end

-- n points of a path, from the tail to the head. Moving `head` moves the light: nothing is created again.
-- A negative length makes it travel the other way.
function LightRibbon.Along(path: (number) -> Vector3, head: number, length: number, n: number): { Vector3 }
	local p = table.create(n)
	for i = 1, n do p[i] = path(head - length * (n - i) / (n - 1)) end
	return p
end

-- Ready layers for a light with a strong head and a tail that fades: glow, color and white core.
function LightRibbon.Comet(color: Color3, tail: Color3?, width: number?)
	local w, n = width or 0.66, 11
	local function row(f) local t = table.create(n) for i = 1, n do t[i] = f((i - 1) / (n - 1)) end return t end
	local function body(u) return if u > 0.9 then math.sqrt(math.max(1 - ((u - 0.9) / 0.1) ^ 2, 0)) else (u / 0.9) ^ 0.8 end
	local tint = row(function(u) return (tail or color):Lerp(color, math.min(u * 1.6, 1)) end)
	return {
		{ W = row(function(u) return w * 2.8 * body(u) end), C = tint, A = row(function(u) return 1 - 0.3 * u end), Soft = true, Z = 0 },
		{ W = row(function(u) return w * body(u) end), C = tint, A = row(function(u) return 1 - 0.85 * u end), Z = 0.03 },
		{ W = row(function(u) return w * 0.3 * body(u) end), C = Color3.new(1, 1, 1), A = row(function(u) return 1 - u end), Z = 0.06 },
	}
end

---------------------------------------------------------------- drawing

-- Published games need "Allow Mesh / Image APIs" (Experience Settings > Security), which only the owner turns on.
-- Yields. Ask once and keep the answer; when false, show a simple icon instead of the live effect.
local allowed: boolean?
function LightRibbon.CanMesh(): boolean
	if allowed == nil then
		allowed = pcall(function()
			local m = AssetService:CreateEditableMesh()
			m:AddTriangle(m:AddVertex(Vector3.zero), m:AddVertex(Vector3.xAxis), m:AddVertex(Vector3.yAxis))
			AssetService:CreateMeshPartAsync(Content.fromObject(m)):Destroy()
			m:Destroy()
		end)
	end
	return allowed :: boolean
end

local function pick(v: any, i: number) return if type(v) == "table" then v[i] else v end

-- Direction at each point, from its neighbours
local function directions(p: { Vector3 }, closed: boolean?)
	local n, t = #p, table.create(#p)
	for i = 1, n do
		local d = (if i < n then p[i + 1] elseif closed then p[1] else p[n]) - (if i > 1 then p[i - 1] elseif closed then p[n] else p[1])
		t[i] = if d.Magnitude > 0.001 then d.Unit else Vector3.yAxis
	end
	return t
end

-- The side of the ribbon faces the eye at each point, and never flips from one point to the next
local function side(way: Vector3, toEye: Vector3, was: Vector3?): Vector3
	local s = way:Cross(toEye)
	if s.Magnitude < 0.02 then return was or way:Cross(if math.abs(way.Y) > 0.9 then Vector3.xAxis else Vector3.yAxis).Unit end
	s = s.Unit
	return if was and s:Dot(was) < 0 then -s else s
end

-- options.Still: a photo that never moves. It is stored without the editable copy, which frees the small memory budget.
function LightRibbon.new(parent: Instance, options: { Still: boolean? }?)
	local flat = parent:FindFirstAncestorWhichIsA("ViewportFrame") ~= nil
	local holder = Instance.new("Folder")
	holder.Name = "LightRibbon"
	local fx = { Holder = holder, Part = nil :: MeshPart? } :: any
	local mesh: any, normal: any, anchor: any
	if flat then
		mesh = AssetService:CreateEditableMesh() -- nil when the memory budget is over: about 6 at a time on a PC
		if not mesh then error("LightRibbon: no memory for another editable mesh. Build one at a time.") end
		normal = mesh:AddNormal(Vector3.yAxis)
		-- two invisible corners hold the size and the center, so points can move without moving the part
		local none = mesh:AddColor(Color3.new(), 0)
		for _, k in { -HALF, HALF } do
			local id = mesh:AddTriangle(mesh:AddVertex(Vector3.new(k, k, k)), mesh:AddVertex(Vector3.new(k, k, k * 0.99)), mesh:AddVertex(Vector3.new(k, k * 0.99, k)))
			mesh:SetFaceColors(id, { none, none, none })
		end
	else
		anchor = Instance.new("Part") -- holds the attachments. Points are in world space, so it stays at the origin
		anchor.Name, anchor.Anchored, anchor.Transparency, anchor.Size, anchor.CFrame = "Anchor", true, 1, Vector3.one, CFrame.identity
		anchor.CanCollide, anchor.CanQuery, anchor.CanTouch, anchor.CastShadow = false, false, false, false
		anchor.Parent = holder
	end
	holder.Parent = parent

	-- n points. closed joins the last one to the first (rings, runes, outlines)
	function fx.Ribbon(n: number, layers: { any }, closed: boolean?)
		local r, segs = {}, if closed then n else n - 1
		if not flat then
			local points, beams = table.create(n), {}
			for i = 1, n do points[i] = Instance.new("Attachment") points[i].Parent = anchor end
			for _, y in layers do
				-- a Beam has no soft edge: three bands, one inside the other, do the glow
				for k = 1, if y.Soft then 3 else 1 do
					local wide, clear = if y.Soft then 1.3 - k * 0.3 else 1, if y.Soft then 0.3 else 1
					for s = 1, segs do
						local e, b = s % n + 1, Instance.new("Beam")
						b.Attachment0, b.Attachment1, b.Segments, b.FaceCamera = points[s], points[e], 8, false
						b.Width0, b.Width1 = pick(y.W, s) * wide, pick(y.W, e) * wide
						b.Color = ColorSequence.new(pick(y.C, s), pick(y.C, e))
						b.Transparency = NumberSequence.new(1 - (1 - pick(y.A, s)) * clear, 1 - (1 - pick(y.A, e)) * clear)
						b.LightEmission, b.LightInfluence, b.ZOffset = 0.4, 0, (y.Z or 0) + k * 0.01
						b.Parent = anchor
						table.insert(beams, { b, s })
					end
				end
			end
			function r.Put(p: { Vector3 }, eye: Vector3)
				local t, was = directions(p, closed), nil
				for i = 1, n do
					was = side(t[i], eye - p[i], was)
					points[i].CFrame = CFrame.fromMatrix(p[i], t[i], was)
				end
				for _, q in beams do
					local curve = (p[q[2] % n + 1] - p[q[2]]).Magnitude / 3
					q[1].CurveSize0, q[1].CurveSize1 = curve, curve
				end
			end
			return r
		end

		local cuts = 4 -- steps between two points. More is smoother and slower
		local count, rows = if closed then segs * cuts else segs * cuts + 1, {}
		local function at(k) -- segment and fraction of row k
			local s = math.min((k - 1) // cuts + 1, segs)
			return s, s % n + 1, (k - 1) / cuts - (s - 1)
		end
		for l, y in layers do
			local row = { W = {}, V = {}, Z = y.Z or 0 }
			local colors = {}
			for k = 1, count do
				local s, e, f = at(k)
				row.W[k] = pick(y.W, s) + (pick(y.W, e) - pick(y.W, s)) * f
				row.V[k] = { mesh:AddVertex(Vector3.zero), mesh:AddVertex(Vector3.zero), mesh:AddVertex(Vector3.zero) }
				local color = pick(y.C, s):Lerp(pick(y.C, e), f)
				local middle = mesh:AddColor(color, 1 - (pick(y.A, s) + (pick(y.A, e) - pick(y.A, s)) * f))
				colors[k] = { if y.Soft then mesh:AddColor(color, 0) else middle, middle }
			end
			for k = 1, if closed then count else count - 1 do
				local j = k % count + 1
				local a, b, c, d = row.V[k], row.V[j], colors[k], colors[j]
				for h = 1, 2 do
					for _, q in { { a[h], a[h + 1], b[h], c[h], c[3 - h], d[h] }, { a[h + 1], b[h + 1], b[h], c[3 - h], d[3 - h], d[h] } } do
						for _, o in { { 1, 2, 3 }, { 1, 3, 2 } } do -- both faces
							local id = mesh:AddTriangle(q[o[1]], q[o[2]], q[o[3]])
							mesh:SetFaceColors(id, { q[3 + o[1]], q[3 + o[2]], q[3 + o[3]] })
							mesh:SetFaceNormals(id, { normal, normal, normal })
						end
					end
				end
			end
			rows[l] = row
		end
		function r.Put(p: { Vector3 }, eye: Vector3)
			local t, was = directions(p, closed), nil
			local spots, sides, looks = table.create(count), table.create(count), table.create(count)
			for k = 1, count do
				local s, e, f = at(k)
				local a, b, g = p[s], p[e], 1 - f
				local z = (b - a).Magnitude / 3
				local c, d = a + t[s] * z, b - t[e] * z -- the same curve that a Beam draws
				local spot = a * g ^ 3 + c * 3 * g * g * f + d * 3 * g * f * f + b * f ^ 3
				local look = (eye - spot).Unit
				was = side((c - a) * g * g + (d - c) * 2 * g * f + (b - d) * f * f, look, was)
				spots[k], sides[k], looks[k] = spot, was, look
			end
			for _, row in rows do
				for k, v in row.V do
					local mid, half = spots[k] + looks[k] * row.Z, sides[k] * row.W[k] / 2
					mesh:SetPosition(v[1], mid - half)
					mesh:SetPosition(v[2], mid)
					mesh:SetPosition(v[3], mid + half)
				end
			end
		end
		return r
	end

	-- Call once after every ribbon has its first Put. Yields in a ViewportFrame.
	function fx.Show()
		if not flat or fx.Part or not mesh then return end
		local from, baked = Content.fromObject(mesh), false
		if options and options.Still then
			local ok, _, content = pcall(function() return AssetService:CreateDataModelContentAsync(from) end)
			if ok and typeof(content) == "Content" then from, baked = content, true end
		end
		local part = AssetService:CreateMeshPartAsync(from)
		if not mesh then part:Destroy() return end -- destroyed while waiting
		part.Name, part.Anchored, part.CanCollide, part.CanQuery, part.CanTouch, part.CastShadow = "Light", true, false, false, false, false
		part.Material, part.Color, part.CFrame = Enum.Material.Neon, Color3.new(1, 1, 1), CFrame.identity
		part.Transparency = 0.02 -- at exactly 0 the see-through points erase what is behind them
		part.Parent = holder
		fx.Part = part
		if baked then mesh:Destroy() mesh = nil end
	end

	function fx.Destroy()
		holder:Destroy()
		if mesh then mesh:Destroy() mesh = nil end
	end
	return fx
end

return LightRibbon
