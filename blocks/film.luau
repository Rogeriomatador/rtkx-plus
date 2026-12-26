-- Goes after stage.luau: turns what is on the stage into lines, one frame after another, for scripts/film.cjs to draw.
local rnd = Random.new(7)
local out = {}
local function put(...)
	table.insert(out, table.concat({ ... }, "\t"))
end
local function n3(v)
	return string.format("%.3f,%.3f,%.3f", v.X, v.Y, v.Z)
end
local function col(c)
	return string.format("%.3f,%.3f,%.3f", c.R, c.G, c.B)
end
-- Particles are lived here, as Roblox would: born on the shape, pushed by speed, drag, wind and acceleration.
local function birth(e, q)
	local host = data(data(e).parent)
	local f = worldOf(data(e).parent)
	local size = host.class ~= "Attachment" and host.props.Size or nil
	local dir = f.UpVector
	local at = f.Position
	local ea = q.EmissionDirection.Name
	if ea == "Front" then
		dir = f.LookVector
	elseif ea == "Back" then
		dir = -f.LookVector
	elseif ea == "Bottom" then
		dir = -f.UpVector
	elseif ea == "Right" then
		dir = f.RightVector
	elseif ea == "Left" then
		dir = -f.RightVector
	end
	if size then
		if q.Shape.Name == "Sphere" then
			local u = rnd:NextUnitVector()
			local r = math.min(size.X, size.Y, size.Z) / 2 * (q.ShapeStyle.Name == "Surface" and 1 or rnd:NextNumber() ^ (1 / 3))
			at += u * r
			dir = q.ShapeInOut.Name == "Inward" and -u or u
		elseif q.Shape.Name == "Cylinder" or q.Shape.Name == "Disc" then
			local a = rnd:NextNumber(0, 6.283)
			local r = size.X / 2 * (q.ShapeStyle.Name == "Surface" and 1 or math.sqrt(rnd:NextNumber()))
			at = f * V3(math.cos(a) * r, rnd:NextNumber(-0.5, 0.5) * size.Y, math.sin(a) * r)
			if q.Shape.Name == "Cylinder" then
				dir = f.Rotation * V3(math.cos(a), 0, math.sin(a)) * (q.ShapeInOut.Name == "Inward" and -1 or 1)
			end
		else
			at = f * V3(rnd:NextNumber(-0.5, 0.5) * size.X, rnd:NextNumber(-0.5, 0.5) * size.Y, rnd:NextNumber(-0.5, 0.5) * size.Z)
		end
	end
	local sx, sy = math.rad(rnd:NextNumber(-1, 1) * q.SpreadAngle.X), math.rad(rnd:NextNumber(-1, 1) * q.SpreadAngle.Y)
	if q.SpreadAngle.X >= 180 and q.SpreadAngle.Y >= 180 then
		dir = rnd:NextUnitVector()
	else
		dir = (CFrame.lookAlong(V3(0, 0, 0), dir) * CFrame.Angles(sy, sx, 0)).LookVector
	end
	local base = host.class == "Attachment" and host.parent and data(host.parent).props.AssemblyLinearVelocity or host.props.AssemblyLinearVelocity or V3(0, 0, 0)
	return { p = at, v = dir * rnd:NextNumber(q.Speed.Min, q.Speed.Max) + base * q.VelocityInheritance, t = 0, life = rnd:NextNumber(q.Lifetime.Min, q.Lifetime.Max), rot = rnd:NextNumber(q.Rotation.Min, q.Rotation.Max), spin = rnd:NextNumber(q.RotSpeed.Min, q.RotSpeed.Max), seed = rnd:NextInteger(0, 999), from = f }
end
local lost = {}
local function live(dt)
	for o in all do
		local d = data(o)
		local q = d.props
		if d.class == "ParticleEmitter" and d.parent and under(o, workspace) then
			local w = dt * q.TimeScale
			d.owed = (d.owed or 0) + (q.Enabled and q.Rate * w or 0)
			local n = math.floor(d.owed)
			d.owed -= n
			n += d.burst or 0
			d.burst = 0
			for _ = 1, n do
				table.insert(d.parts, birth(o, q))
			end
			local now2, keep = nil, {}
			if q.LockedToPart then
				now2 = worldOf(d.parent)
			end
			for _, x in d.parts do
				x.t += w
				if x.t < x.life then
					local drag = 0.5 ^ (q.Drag * w)
					local wind = q.WindAffectsDrag and workspace.GlobalWind or V3(0, 0, 0)
					x.v = (x.v - wind) * drag + wind + q.Acceleration * w
					x.p += x.v * w
					if now2 then
						x.p = now2 * x.from:PointToObjectSpace(x.p)
						x.from = now2
					end
					x.rot += x.spin * w
					table.insert(keep, x)
				end
			end
			d.parts = keep
		elseif d.class == "Trail" then
			local a, b = q.Attachment0, q.Attachment1
			if a and b and q.Enabled and d.parent and under(a, workspace) then
				local pa, pb = worldOf(a).Position, worldOf(b).Position
				local last = d.path[#d.path]
				if not last or (last.a - pa).Magnitude + (last.b - pb).Magnitude > q.MinLength then
					table.insert(d.path, { a = pa, b = pb, t = now, cut = last == nil or d.off })
				else
					last.live = now
				end
				d.off = false
				d.head = { a = pa, b = pb, t = now }
			else
				d.off = true
				d.head = nil
			end
			while d.path[1] and now - d.path[1].t > q.Lifetime do
				table.remove(d.path, 1)
			end
		end
	end
end
local function bez(a, b, c, d, t)
	local s = 1 - t
	return a * (s * s * s) + b * (3 * s * s * t) + c * (3 * s * t * t) + d * (t * t * t)
end
local function light(q)
	return string.format("%.2f", q.LightEmission) .. "\t" .. string.format("%.2f", q.Brightness) .. "\t" .. string.format("%.2f", q.ZOffset or 0)
end
local function frame()
	put("FRAME", string.format("%.4f", now))
	for o in all do
		local d = data(o)
		local q = d.props
		if d.parent and under(o, workspace) then
			if d.mesh then
				local f = q.CFrame
				local v, t = {}, {}
				for _, p in d.mesh.v do
					local w = f * p
					table.insert(v, n3(w))
				end
				for _, x in d.mesh.f do
					table.insert(t, x[1] .. "," .. x[2] .. "," .. x[3])
				end
				put("MESH", col(q.Color), q.Material.Name, string.format("%.2f", q.Transparency), table.concat(v, ";"), table.concat(t, ";"))
			elseif q.CFrame and q.Size and d.class ~= "Attachment" and q.Transparency < 0.995 then
				local m = q.CFrame.m
				put("PART", d.class == "Part" and q.Shape.Name or d.class, n3(q.Size), n3(q.CFrame.p), string.format("%.4f,%.4f,%.4f,%.4f,%.4f,%.4f,%.4f,%.4f,%.4f", table.unpack(m)), col(q.Color), q.Material.Name, string.format("%.2f", q.Transparency), d.source or "")
			elseif d.class == "Beam" and q.Enabled and q.Attachment0 and q.Attachment1 then
				local a, b = worldOf(q.Attachment0), worldOf(q.Attachment1)
				local p0, p3 = a.Position, b.Position
				local p1, p2 = p0 + a.RightVector * q.CurveSize0, p3 - b.RightVector * q.CurveSize1
				local s, k = {}, (q.CurveSize0 == 0 and q.CurveSize1 == 0) and math.min(3, q.Segments) or q.Segments
				for i = 0, k do
					local t = i / k
					local w = q.Width0 + (q.Width1 - q.Width0) * t
					table.insert(s, n3(bez(p0, p1, p2, p3, t)) .. "," .. string.format("%.3f", w) .. "," .. col(along(q.Color, t)) .. "," .. string.format("%.3f", 1 - along(q.Transparency, t)))
				end
				put("RIBBON", light(q), table.concat(s, ";"))
			elseif d.class == "Trail" and #d.path > 0 then
				local pts = table.clone(d.path)
				if d.head then
					table.insert(pts, d.head)
				end
				local s = {}
				for _, x in pts do
					local t = math.clamp((now - x.t) / q.Lifetime, 0, 1)
					local w = along(q.WidthScale, t)
					local c, h = (x.a + x.b) / 2, (x.b - x.a) / 2 * w
					table.insert(s, n3(c - h) .. "," .. n3(c + h) .. "," .. col(along(q.Color, t)) .. "," .. string.format("%.3f", 1 - along(q.Transparency, t)) .. "," .. (x.cut and 1 or 0))
				end
				put(q.FaceCamera and "TRAILF" or "TRAIL", light(q), table.concat(s, ";"))
			elseif d.class == "ParticleEmitter" and #d.parts > 0 then
				local s = {}
				for _, x in d.parts do
					local t = x.t / x.life
					table.insert(s, n3(x.p) .. "," .. n3(x.v) .. "," .. string.format("%.3f,%.3f", along(q.Size, t), along(q.Squash, t)) .. "," .. col(along(q.Color, t)) .. "," .. string.format("%.3f", 1 - along(q.Transparency, t)) .. "," .. string.format("%.1f", x.rot) .. "," .. x.seed)
				end
				put("DOTS", light(q), q.Texture, q.Orientation.Name, table.concat(s, ";"))
			elseif d.class == "PointLight" and q.Enabled and q.Brightness > 0.01 then
				put("LAMP", n3(worldOf(d.parent).Position), string.format("%.2f\t%.2f", q.Range, q.Brightness), col(q.Color))
			end
		end
	end
end
