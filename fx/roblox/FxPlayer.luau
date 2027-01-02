--!strict
-- Plays effects made by RTKX Plus on the client. Visual only: the server decides hits and damage.
--
--   local FxPlayer = require(ReplicatedStorage.Fx.FxPlayer)
--   local AzureOrb = require(ReplicatedStorage.Fx.AzureOrb)
--   FxPlayer.preload(AzureOrb)                       -- while loading
--   FxPlayer.play(AzureOrb, {
--       from = hand.Position, to = floorPosition, height = 5,
--       startedAt = startedAt,                       -- workspace:GetServerTimeNow() on the server
--       onCue = function(name, shake, place) end,    -- sounds, camera shake
--       point = body.point,                          -- with a body: see FxBody. from is then the place of the feet
--       onDone = function(ended) end,                -- always once. ended is false when stopped or replaced:
--                                                    -- a looping effect must play again only when it is true
--       scene = character == player.Character,       -- camera and screen effects: only for the person who casts
--   })
-- play returns two functions: stop, and skip, which ends the scene and lets the effect go on.
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")
local ContentProvider = game:GetService("ContentProvider")
local TweenService = game:GetService("TweenService")
local AssetService = game:GetService("AssetService")

export type Key = { any }
export type Actor = {
	piece: string, at: { number }, anchor: string, to: string?, along: number?, face: string,
	pos: Vector3, shift: Vector3, rot: Vector3, spin: Vector3, vel: Vector3,
	gravity: number, land: number?, bias: number, drag: number?, stretch: boolean?, slide: { Key }?, roll: { Key }?,
	scale: { Key }, alpha: { Key }, tint: { Key }, wipe: { Key }?, erase: { Key }?, hold: boolean?,
}
export type Flow = { texture: string, tile: { number }, speed: { number }, strength: number, color: Vector3, cut: boolean }
export type Part = { name: string, u0: number, u1: number, soft: boolean?, layer: number?, center: Vector3, size: Vector3 }
export type Piece = { solid: boolean, add: boolean, matte: boolean?, back: boolean?, flow: Flow?, parts: { Part } }
export type Effect = {
	name: string, duration: number, model: Instance?,
	path: { cast: Vector3, hit: Vector3, time: { number }, arc: number, from: string? },
	glow: Vector3?, body: any?, camera: any?, screen: any?, exact: boolean?, textures: { [string]: string }?,
	pieces: { [string]: Piece }, actors: { Actor }, cues: { { at: number, name: string, shake: number } },
}
export type Options = {
	from: Vector3, to: Vector3, height: number?, startedAt: number?,
	point: ((string) -> Vector3?)?,
	follow: (() -> Vector3?)?,
	onCue: ((string, number, Vector3) -> ())?, onDone: ((ended: boolean) -> ())?, scene: boolean?,
}
-- The places that anchors use: from the hand to the target, and the parts of the body.
export type Space = { cast: Vector3, hit: Vector3, held: boolean?, point: ((string) -> Vector3?)? }
type Running = {
	effect: Effect, root: CFrame, unit: number, space: Space, start: number, cue: number,
	live: { [number]: { MeshPart } }, options: Options, stopped: boolean, done: boolean, scene: any?,
}

local FxPlayer = {}

local BIAS = 0.004 -- One layer step toward the camera.
local AROUND, OVER = 0.14, 0.3 -- How far toward the camera a piece at a real hand goes, and lightning that runs over the body.
local SOFT = 0.08
local MAX_RUNNING = 12 -- Older effects end first. Tune on a phone.
local MAX_SPARE = 40 -- Hidden parts kept for each mesh.
local SEE_THROUGH = 0.02 -- Below this, a MeshPart ignores the transparency in its vertices.

local NEON = 1 / 2.1 -- Neon shows about 3.9 * color ^ 2.1. The models carry the opposite, so the colors of the recipe come out, day and night.

local FULL = (1 / 3.9) ^ NEON

local spare: { [Instance]: { MeshPart } } = {}
local running: { Running } = {}
local connection: RBXScriptConnection? = nil
local folder: Folder? = nil
local warned: { [string]: boolean } = {}

-- Light that runs along a piece: the colors of its vertices change, so it keeps the exact colors and shines in the dark.
-- The pictures of the light are numbers in the module of the effect. Needs preload, and a game that may edit meshes
-- (Allow Mesh / Image APIs, in Experience Settings > Security). Without that the piece shows without the running light.
type Live = { mesh: EditableMesh, part: MeshPart, ids: { number }, u: { number }, v: { number }, color: { Color3 }, alpha: { number }, grid: { number }, last: number }
local lively: { [Instance]: Live | false } = {}
local grids: { [string]: { number } } = {}
local WIDE, HIGH = 128, 64
local FLOW_STEP = 1 / 30 -- Seconds between two changes. More is lighter.

local function gridOf(data: string): { number }
	local found = grids[data]
	if not found then
		local level = {}
		for i, code in { string.byte("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", 1, 64) } do
			level[code] = (i - 1) / 63
		end
		found = table.create(#data)
		for i = 1, #data do
			found[i] = level[data:byte(i)]
		end
		grids[data] = found
	end
	return found
end

-- Yields. Makes the copy of a mesh whose colors can change.
local function enliven(effect: Effect, piece: Piece, source: MeshPart)
	local flow = piece.flow
	local data = flow and effect.textures and effect.textures[flow.texture]
	if not data or lively[source] ~= nil then
		return
	end
	lively[source] = false
	local ok, problem = pcall(function()
		-- Corners that look the same may share one color. Here each needs its own, so the mesh is made again.
		local old = AssetService:CreateEditableMeshAsync(source.MeshContent, { FixedSize = true })
		local open = AssetService:CreateEditableMesh()
		local made: { [string]: { number } } = {}
		for _, face in old:GetFaces() do
			local corners, uvs, colors = old:GetFaceVertices(face), old:GetFaceUVs(face), old:GetFaceColors(face)
			local v, u, c = {}, {}, {}
			for k = 1, 3 do
				local key = `{corners[k]} {uvs[k]} {colors[k]}`
				local corner = made[key]
				if not corner then
					corner = {
						open:AddVertex(old:GetPosition(corners[k])),
						open:AddUV(old:GetUV(uvs[k]) or Vector2.zero),
						open:AddColor(old:GetColor(colors[k]) or Color3.new(1, 1, 1), old:GetColorAlpha(colors[k]) or 1),
					}
					made[key] = corner
				end
				v[k], u[k], c[k] = corner[1], corner[2], corner[3]
			end
			local new = open:AddTriangle(v[1], v[2], v[3])
			open:SetFaceUVs(new, u)
			open:SetFaceColors(new, c)
		end
		old:Destroy()
		local mesh = AssetService:CreateEditableMeshAsync(Content.fromObject(open), { FixedSize = true })
		open:Destroy()
		local live = { mesh = mesh, ids = {}, u = {}, v = {}, color = {}, alpha = {}, grid = gridOf(data), last = -1 } :: any
		local seen: { [number]: boolean } = {}
		for _, face in mesh:GetFaces() do
			local uvs = mesh:GetFaceUVs(face)
			for k, id in mesh:GetFaceColors(face) do
				if not seen[id] then
					seen[id] = true
					local uv = mesh:GetUV(uvs[k]) or Vector2.zero
					table.insert(live.ids, id)
					table.insert(live.u, uv.X)
					table.insert(live.v, 1 - uv.Y)
					table.insert(live.color, mesh:GetColor(id) or Color3.new(1, 1, 1))
					table.insert(live.alpha, mesh:GetColorAlpha(id) or 1)
				end
			end
		end
		live.part = AssetService:CreateMeshPartAsync(Content.fromObject(mesh))
		lively[source] = live
	end)
	if not ok and not warned.flow then
		warned.flow = true
		warn(`[FxPlayer] No running light, this game may not edit meshes: {problem}`)
	end
end

local function runLight(live: Live, flow: Flow, age: number)
	local now = os.clock()
	if now - live.last < FLOW_STEP and now >= live.last then
		return
	end
	live.last = now
	local mesh, grid, us, vs = live.mesh, live.grid, live.u, live.v
	local a, b, x, y = flow.tile[1], flow.tile[2], flow.speed[1] * age, flow.speed[2] * age
	local to = Color3.new(flow.color.X ^ NEON * FULL, flow.color.Y ^ NEON * FULL, flow.color.Z ^ NEON * FULL)
	for i, id in live.ids do
		local u, v = (us[i] * a - x) * WIDE, (1 - (vs[i] * b - y)) * HIGH - 0.5
		local x0, y0 = math.floor(u), math.floor(v)
		local fx, fy = u - x0, v - y0
		local x1 = (x0 + 1) % WIDE + 1
		x0 = x0 % WIDE + 1
		-- Cut pictures have soft sides and must not meet at the edges.
		local up = (if flow.cut then math.clamp(y0, 0, HIGH - 1) else y0 % HIGH) * WIDE
		local down = (if flow.cut then math.clamp(y0 + 1, 0, HIGH - 1) else (y0 + 1) % HIGH) * WIDE
		local g = (grid[up + x0] * (1 - fx) + grid[up + x1] * fx) * (1 - fy) + (grid[down + x0] * (1 - fx) + grid[down + x1] * fx) * fy
		g = math.min(g * flow.strength, 1)
		mesh:SetColor(id, live.color[i]:Lerp(to, g))
		if flow.cut then
			mesh:SetColorAlpha(id, live.alpha[i] * g)
		end
	end
end

local function container(): Folder
	local current = folder
	if current and current.Parent then
		return current
	end
	local new = Instance.new("Folder")
	new.Name = "FxParts"
	new.Parent = Workspace
	folder = new
	return new
end

local function ease(kind: string, x: number): number
	if kind == "in" then
		return x ^ 3
	elseif kind == "out" then
		return 1 - (1 - x) ^ 3
	elseif kind == "inout" then
		return x * x * (3 - 2 * x)
	elseif kind == "back" then
		return 1 + 2.70158 * (x - 1) ^ 3 + 1.70158 * (x - 1) ^ 2
	elseif kind == "step" then
		return 0
	end
	return x
end

function FxPlayer.sample(keys: { Key }, t: number): any
	if t <= keys[1][1] then
		return keys[1][2]
	end
	for i = 2, #keys do
		local b = keys[i]
		if t < b[1] then
			local a = keys[i - 1]
			return a[2] + (b[2] - a[2]) * ease(b[3], (t - a[1]) / (b[1] - a[1]))
		end
	end
	return keys[#keys][2]
end
local sample = FxPlayer.sample

local function smooth(x: number): number
	x = math.clamp(x / SOFT, 0, 1)
	return x * x * (3 - 2 * x)
end

local function anchor(effect: Effect, space: Space, name: string, along: number?, t: number): Vector3
	local cast, hit = space.cast, space.hit
	if name == "cast" then
		return cast
	elseif name == "hit" then
		return hit
	elseif name == "feet" then -- The floor where the character stands.
		return Vector3.zero
	end
	local keys = effect.body and effect.body.points[name]
	if keys then -- The real hand of this character, or the one of the recipe.
		return space.point and space.point(name) or sample(keys, t)
	end
	local span = effect.path.time
	local k = 0
	if along or name == "path" then
		k = along or 0
	elseif t >= span[2] then
		k = 1
	elseif t > span[1] then
		k = (t - span[1]) / (span[2] - span[1])
	end
	local p = cast + (hit - cast) * k
	return Vector3.new(p.X, if name == "ground" then hit.Y else p.Y + effect.path.arc * 4 * k * (1 - k), p.Z)
end

local function facing(kind: string, to: Vector3): CFrame
	local x, y, z = Vector3.xAxis, Vector3.yAxis, Vector3.zAxis
	if kind == "camera" then
		z = if to.Magnitude > 1e-4 then to.Unit else z
		local side = Vector3.yAxis:Cross(z)
		x = if side.Magnitude > 1e-4 then side.Unit else x
		y = z:Cross(x)
	elseif kind == "x" then
		local flat = Vector3.new(0, to.Y, to.Z)
		z = if flat.Magnitude > 1e-4 then flat.Unit else z
		y = z:Cross(x)
	elseif kind == "y" then
		local flat = Vector3.new(to.X, 0, to.Z)
		z = if flat.Magnitude > 1e-4 then flat.Unit else z
		x = y:Cross(z)
	else
		return CFrame.identity
	end
	return CFrame.fromMatrix(Vector3.zero, x, y, z)
end

-- How the part of the body that holds a piece is turned.
local function turned(keys: { { number } }, t: number): CFrame
	local i = 2
	while i < #keys and keys[i][1] < t do
		i += 1
	end
	local a, b = keys[i - 1], keys[math.min(i, #keys)]
	local k = math.clamp((t - a[1]) / math.max(b[1] - a[1], 1e-4), 0, 1)
	local q = {}
	for n = 2, 5 do
		q[n] = a[n] + (b[n] - a[n]) * k
	end
	return CFrame.new(0, 0, 0, q[2], q[3], q[4], q[5])
end

-- Where an actor is at time t, in the space of the effect (1 = height of the character).
function FxPlayer.pose(effect: Effect, space: Space, a: Actor, t: number, eye: Vector3): (CFrame, Vector3)
	local age = t - a.at[1]
	local moved = if a.land then math.min(age, a.land) else age
	local drag = a.drag or 0
	local far = if drag > 0 then (1 - math.exp(-drag * moved)) / drag else moved
	local place: Vector3 = if a.slide then sample(a.slide, t) else a.pos
	local p = anchor(effect, space, a.anchor, a.along, math.min(t, a.at[1] + moved)) + place + a.vel * far - Vector3.new(0, 0.5 * a.gravity * moved * moved, 0)
	local to = eye - p
	local frame = if a.hold then turned(effect.body.turns[a.anchor], t) else facing(a.face, to)
	local scale: Vector3 = sample(a.scale, t)
	if a.stretch then -- The recipe has one distance; the game has another.
		local plan = effect.path.hit - effect.path.cast
		local real = space.hit - space.cast
		if plan.Magnitude > 1e-3 and real.Magnitude > 1e-3 then
			scale *= Vector3.new(real.Magnitude / plan.Magnitude, 1, 1)
			frame = CFrame.Angles(0, 0, math.atan2(real.Y, real.X) - math.atan2(plan.Y, plan.X)) * frame
		end
	end
	if a.to then -- Stretched from one anchor to the other, turned to the camera.
		local span = anchor(effect, space, a.to, nil, t) - p
		if span.Magnitude > 1e-4 then
			local x = span.Unit
			local z = to - x * to:Dot(x)
			if z.Magnitude < 1e-4 then
				z = x:Cross(if math.abs(x.Y) < 0.99 then Vector3.yAxis else Vector3.xAxis)
			end
			z = z.Unit
			frame = CFrame.fromMatrix(Vector3.zero, x, z:Cross(x), z)
			scale *= Vector3.new(span.Magnitude, 1, 1)
		end
	end
	p += frame * a.shift
	if to.Magnitude > 1e-4 then
		local near = a.bias * BIAS
		if space.point and a.bias >= 0 and effect.body.points[a.anchor] then -- The body is thick. Do not hide inside it.
			near += if a.to and effect.body.points[a.to] then OVER else AROUND
		end
		p += to.Unit * math.min(near, to.Magnitude / 2)
	end
	local base: Vector3 = if a.roll then sample(a.roll, t) else a.rot
	local turn = base + a.spin * moved
	return CFrame.new(p) * frame * CFrame.Angles(math.rad(turn.X), math.rad(turn.Y), math.rad(turn.Z)), scale
end

local function template(effect: Effect, name: string, quiet: boolean?): MeshPart?
	local model = effect.model
	local found = if model then model:FindFirstChild(name, true) else nil
	if found and not found:IsA("MeshPart") then
		found = found:FindFirstChildWhichIsA("MeshPart", true)
	end
	if not found and not quiet and not warned[effect.name .. name] then
		warned[effect.name .. name] = true
		warn(`[FxPlayer] {effect.name}: mesh "{name}" is missing. Import its FBX file into the "Pieces" folder of the effect.`)
	end
	return found :: MeshPart?
end

local function take(effect: Effect, piece: Piece, info: Part): MeshPart?
	local source = template(effect, info.name)
	if not source then
		return nil
	end
	local kept = spare[source]
	while kept and #kept > 0 do
		local part = table.remove(kept) :: MeshPart
		if part.Parent then -- Something may have cleared the Workspace.
			return part
		end
	end
	local live = lively[source]
	local new = if live then live.part:Clone() else source:Clone()
	new.Anchored = true
	new.CanCollide, new.CanTouch, new.CanQuery = false, false, false
	new.CastShadow = false
	new.DoubleSided = true
	local lit = (piece.solid or piece.matte) and not piece.add and not effect.exact -- Older models, with plain colors.
	new.Material = if lit then Enum.Material.SmoothPlastic else Enum.Material.Neon
	new.Transparency = 1
	new:SetAttribute("FxSource", info.name)
	new.Parent = container()
	return new
end

local function give(effect: Effect, a: Actor, parts: { MeshPart })
	for i, part in parts do
		part.Transparency = 1 -- Not drawn at 1.
		local source = template(effect, effect.pieces[a.piece].parts[i].name)
		if source then
			local kept = spare[source] or {}
			spare[source] = kept
			if #kept < MAX_SPARE then
				table.insert(kept, part)
				continue
			end
		end
		part:Destroy()
	end
end

-- Ends an effect once. onDone runs after the current step, so it may start or stop effects.
local function finish(run: Running, ended: boolean)
	if run.done then
		return
	end
	run.done = true
	for index, parts in run.live do
		give(run.effect, run.effect.actors[index], parts)
	end
	table.clear(run.live)
	if run.scene then
		require(script.Parent.FxCinema).close(run.scene)
	end
	if run.options.onDone then
		task.defer(run.options.onDone, ended)
	end
end

local moving: { BasePart } = {}
local frames: { CFrame } = {}

local function draw(run: Running, t: number, eye: Vector3)
	local effect, unit = run.effect, run.unit
	for index, a in effect.actors do
		local parts = run.live[index]
		if t < a.at[1] or t >= a.at[2] then
			if parts then
				give(effect, a, parts)
				run.live[index] = nil
			end
			continue
		end
		local piece = effect.pieces[a.piece]
		if not parts then
			local new: { MeshPart } = {}
			for _, info in piece.parts do
				local part = take(effect, piece, info)
				if not part then
					break
				end
				table.insert(new, part)
			end
			parts = new
			run.live[index] = new
		end
		local frame, scale = FxPlayer.pose(effect, run.space, a, t, eye)
		local alpha: number, c: Vector3 = sample(a.alpha, t), sample(a.tint, t)
		local tint = if effect.exact then Color3.new(c.X ^ NEON, c.Y ^ NEON, c.Z ^ NEON) else Color3.new(c.X, c.Y, c.Z)
		local wipe: number = if a.wipe then sample(a.wipe, t) else 1
		local erase: number = if a.erase then sample(a.erase, t) else 0
		for i, part in parts :: { MeshPart } do
			local info = piece.parts[i]
			local u = (info.u0 + info.u1) / 2
			local shown = alpha
			if a.wipe or a.erase then
				shown *= smooth(wipe * (1 + SOFT) - u) * smooth(u - erase * (1 + SOFT) + SOFT)
			end
			part.Size = (info.size * scale * unit):Max(Vector3.one * 0.001)
			part.Color = tint
			part.Transparency = if info.soft then math.max(1 - shown, SEE_THROUGH) else 1 - shown
			local flow = piece.flow
			if flow and not info.soft and shown > SEE_THROUGH then
				local source = template(effect, info.name)
				local live = if source then lively[source] else nil
				if live then
					runLight(live, flow, t - a.at[1])
					if flow.cut then
						part.Transparency = math.max(part.Transparency, SEE_THROUGH)
					end
				end
			end
			table.insert(moving, part)
			local offset = info.center * scale
			local place = frame.Position
			if info.layer then -- The next tone goes a little closer to the camera, or Roblox may draw it first.
				place += (eye - place).Unit * info.layer * BIAS / 2
			end
			table.insert(frames, run.root * (CFrame.new(place * unit) * frame.Rotation * CFrame.new(offset * unit)))
		end
	end
end

local function step()
	local camera = Workspace.CurrentCamera
	local now = Workspace:GetServerTimeNow()
	table.clear(moving)
	table.clear(frames)
	for i = #running, 1, -1 do
		local run = running[i]
		local t = now - run.start
		if run.options.follow and not run.stopped then
			local ok, place = pcall(run.options.follow)
			if ok and typeof(place) == "Vector3" and place.Magnitude < math.huge then
				run.root = CFrame.new(place) * run.root.Rotation
			else
				run.stopped = true
			end
		end
		while not run.stopped and run.effect.cues[run.cue] and t >= run.effect.cues[run.cue].at do
			local cue = run.effect.cues[run.cue]
			run.cue += 1
			local onCue = run.options.onCue
			if onCue then
				task.defer(function()
					if not run.stopped then -- An earlier cue may have stopped the effect.
						local space = run.space
						local early = cue.at < run.effect.path.time[2]
						onCue(cue.name, cue.shake, run.root:PointToWorldSpace((if early then space.cast else space.hit) * run.unit))
					end
				end)
			end
		end
		if run.stopped or t >= run.effect.duration then
			table.remove(running, i)
			finish(run, not run.stopped)
			continue
		end
		local from, point = run.effect.path.from, run.space.point
		if from and point and not run.space.held then -- The shot leaves the real hand, and stays where it left.
			run.space.cast = point(from) or run.space.cast
			run.space.held = t >= run.effect.path.time[1]
		end
		if run.scene and not require(script.Parent.FxCinema).update(run.scene, t) then
			run.scene = nil
		end
		if camera then
			draw(run, t, run.root:PointToObjectSpace(camera.CFrame.Position) / run.unit)
		end
	end
	if #moving > 0 then
		Workspace:BulkMoveTo(moving, frames, Enum.BulkMoveMode.FireCFrameChanged)
	end
	if #running == 0 and connection then
		connection:Disconnect()
		connection = nil
	end
end

-- Starts an effect and returns the functions that stop it and that skip its scene.
function FxPlayer.play(effect: Effect, options: Options): (() -> (), () -> ())
	if options.follow then
		assert(not effect.body and not effect.camera and not effect.screen and not options.point and #effect.cues == 0 and (effect.path.hit - effect.path.cast).Magnitude < 1e-3 and (options.to - options.from).Magnitude < 1e-3, "follow requires an in-place cosmetic effect")
	end
	local unit = options.height or 5
	local flat = (options.to - options.from) * Vector3.new(1, 0, 1)
	local x = if flat.Magnitude > 1e-3 then flat.Unit else Vector3.xAxis
	-- An effect made in one place stands at the target.
	local origin = if not effect.body and (effect.path.hit - effect.path.cast).Magnitude < 1e-3 then options.to else options.from
	local root = CFrame.fromMatrix(origin, x, Vector3.yAxis, x:Cross(Vector3.yAxis))
	local point = options.point
	local space: Space = { cast = if effect.body then effect.path.cast else Vector3.zero, hit = root:PointToObjectSpace(options.to) / unit }
	if point then
		space.point = function(name: string): Vector3?
			local place = point(name)
			return if place then root:PointToObjectSpace(place) / unit else nil
		end
	end
	local run: Running = {
		effect = effect, root = root, unit = unit, space = space,
		start = options.startedAt or Workspace:GetServerTimeNow(), cue = 1, live = {}, options = options, stopped = false, done = false,
	}
	if options.scene and (effect.camera or effect.screen) then
		run.scene = require(script.Parent.FxCinema).open(effect, sample, root, unit, function(name: string, t: number, plan: boolean?): Vector3
			return anchor(effect, if plan then { cast = space.cast, hit = space.hit } else space, name, nil, t)
		end)
	end
	if #running >= MAX_RUNNING then
		finish(table.remove(running, 1) :: Running, false)
	end
	table.insert(running, run)
	if not connection then
		connection = RunService.PreRender:Connect(step)
	end
	return function()
		run.stopped = true
	end, function()
		if run.scene then
			require(script.Parent.FxCinema).close(run.scene)
			run.scene = nil
		end
	end
end

-- A short real light, because glowing parts do not light the world.
function FxPlayer.flash(effect: Effect, place: Vector3, power: number)
	local color = effect.glow or Vector3.one
	local part = Instance.new("Part")
	part.Anchored, part.Transparency, part.Size = true, 1, Vector3.one * 0.1
	part.CanCollide, part.CanTouch, part.CanQuery, part.CastShadow = false, false, false, false
	part.Position = place + Vector3.yAxis
	local light = Instance.new("PointLight")
	light.Color = Color3.new(color.X, color.Y, color.Z)
	light.Range = 14 + 26 * math.min(power, 1)
	light.Brightness = 3 + 9 * math.min(power, 1)
	light.Parent = part
	part.Parent = container()
	TweenService:Create(light, TweenInfo.new(0.35, Enum.EasingStyle.Quad), { Brightness = 0 }):Play()
	task.delay(0.4, part.Destroy, part)
end

-- Loads the meshes before the first cast. Yields.
function FxPlayer.preload(effect: Effect)
	local list: { Instance } = {}
	local missing: { string } = {}
	for _, piece in effect.pieces do
		for _, info in piece.parts do
			local source = template(effect, info.name, true)
			if source then
				if piece.flow and not info.soft then
					enliven(effect, piece, source)
				end
				table.insert(list, source)
			else
				warned[effect.name .. info.name] = true
				table.insert(missing, info.name)
			end
		end
	end
	if #missing > 0 then
		warn(`[FxPlayer] {effect.name}: {#missing} meshes are missing ({table.concat(missing, ", ", 1, math.min(#missing, 5))}). Import the FBX file into the "Pieces" folder of the effect.`)
	end
	ContentProvider:PreloadAsync(list)
end

return FxPlayer
