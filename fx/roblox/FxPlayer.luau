--!strict
-- Plays effects made by RTKX Plus on the client. Visual only: the server decides hits and damage.
--
--   local FxPlayer = require(ReplicatedStorage.Fx.FxPlayer)
--   local AzureOrb = require(ReplicatedStorage.Fx.AzureOrb)
--   FxPlayer.preload(AzureOrb)                       -- while loading
--   FxPlayer.play(AzureOrb, {
--       from = hand.Position, to = floorPosition, height = 5,
--       startedAt = startedAt,                       -- workspace:GetServerTimeNow() on the server
--       onCue = function(name, shake) end,           -- sounds, camera shake
--       onDone = function(ended) end,                -- always once. ended is false when stopped or replaced:
--                                                    -- a looping effect must play again only when it is true
--   })
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")
local ContentProvider = game:GetService("ContentProvider")

export type Key = { any }
export type Actor = {
	piece: string, at: { number }, anchor: string, along: number?, face: string,
	pos: Vector3, shift: Vector3, rot: Vector3, spin: Vector3, vel: Vector3,
	gravity: number, land: number?, bias: number, drag: number?, stretch: boolean?, slide: { Key }?, roll: { Key }?,
	scale: { Key }, alpha: { Key }, tint: { Key }, wipe: { Key }?, erase: { Key }?,
}
export type Part = { name: string, u0: number, u1: number, center: Vector3, size: Vector3 }
export type Piece = { solid: boolean, add: boolean, parts: { Part } }
export type Effect = {
	name: string, duration: number, model: Instance?,
	path: { cast: Vector3, hit: Vector3, time: { number }, arc: number },
	pieces: { [string]: Piece }, actors: { Actor }, cues: { { at: number, name: string, shake: number } },
}
export type Options = {
	from: Vector3, to: Vector3, height: number?, startedAt: number?,
	onCue: ((string, number) -> ())?, onDone: ((ended: boolean) -> ())?,
}
type Running = {
	effect: Effect, root: CFrame, unit: number, hit: Vector3, start: number, cue: number,
	live: { [number]: { MeshPart } }, options: Options, stopped: boolean, done: boolean,
}

local FxPlayer = {}

local BIAS = 0.004 -- One layer step toward the camera.
local SOFT = 0.08
local MAX_RUNNING = 12 -- Older effects end first. Tune on a phone.
local MAX_SPARE = 40 -- Hidden parts kept for each mesh.
local SEE_THROUGH = 0.02 -- Below this, a MeshPart ignores the transparency in its vertices.

local spare: { [Instance]: { MeshPart } } = {}
local running: { Running } = {}
local connection: RBXScriptConnection? = nil
local folder: Folder? = nil
local warned: { [string]: boolean } = {}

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

local function anchor(effect: Effect, hit: Vector3, a: Actor, t: number): Vector3
	if a.anchor == "cast" then
		return Vector3.zero
	elseif a.anchor == "hit" then
		return hit
	end
	local span = effect.path.time
	local k = 0
	if a.anchor == "path" then
		k = a.along or 0
	elseif t >= span[2] then
		k = 1
	elseif t > span[1] then
		k = (t - span[1]) / (span[2] - span[1])
	end
	local p = hit * k
	return Vector3.new(p.X, if a.anchor == "ground" then hit.Y else p.Y + effect.path.arc * 4 * k * (1 - k), p.Z)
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

-- Where an actor is at time t, in the space of the effect (1 = height of the character).
function FxPlayer.pose(effect: Effect, hit: Vector3, a: Actor, t: number, eye: Vector3): (CFrame, Vector3)
	local age = t - a.at[1]
	local moved = if a.land then math.min(age, a.land) else age
	local drag = a.drag or 0
	local far = if drag > 0 then (1 - math.exp(-drag * moved)) / drag else moved
	local place: Vector3 = if a.slide then sample(a.slide, t) else a.pos
	local p = anchor(effect, hit, a, math.min(t, a.at[1] + moved)) + place + a.vel * far - Vector3.new(0, 0.5 * a.gravity * moved * moved, 0)
	local to = eye - p
	local frame = facing(a.face, to)
	local scale: Vector3 = sample(a.scale, t)
	if a.stretch then -- The recipe has one distance; the game has another.
		local plan = effect.path.hit - effect.path.cast
		if plan.Magnitude > 1e-3 and hit.Magnitude > 1e-3 then
			scale *= Vector3.new(hit.Magnitude / plan.Magnitude, 1, 1)
			frame = CFrame.Angles(0, 0, math.atan2(hit.Y, hit.X) - math.atan2(plan.Y, plan.X)) * frame
		end
	end
	p += frame * a.shift
	if to.Magnitude > 1e-4 then
		p += to.Unit * a.bias * BIAS
	end
	local base: Vector3 = if a.roll then sample(a.roll, t) else a.rot
	local turn = base + a.spin * moved
	return CFrame.new(p) * frame * CFrame.Angles(math.rad(turn.X), math.rad(turn.Y), math.rad(turn.Z)), scale
end

local function template(effect: Effect, name: string): MeshPart?
	local model = effect.model
	local found = if model then model:FindFirstChild(name, true) else nil
	if found and not found:IsA("MeshPart") then
		found = found:FindFirstChildWhichIsA("MeshPart", true)
	end
	if not found and not warned[effect.name .. name] then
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
	local new = source:Clone()
	new.Anchored = true
	new.CanCollide, new.CanTouch, new.CanQuery = false, false, false
	new.CastShadow = false
	new.DoubleSided = true
	new.Material = if piece.solid and not piece.add then Enum.Material.SmoothPlastic else Enum.Material.Neon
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
		local frame, scale = FxPlayer.pose(effect, run.hit, a, t, eye)
		local alpha: number, c: Vector3 = sample(a.alpha, t), sample(a.tint, t)
		local tint = Color3.new(c.X, c.Y, c.Z)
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
			part.Transparency = if piece.solid then 1 - shown else math.max(1 - shown, SEE_THROUGH)
			table.insert(moving, part)
			local offset = info.center * scale
			table.insert(frames, run.root * (CFrame.new(frame.Position * unit) * frame.Rotation * CFrame.new(offset * unit)))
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
		while not run.stopped and run.effect.cues[run.cue] and t >= run.effect.cues[run.cue].at do
			local cue = run.effect.cues[run.cue]
			run.cue += 1
			local onCue = run.options.onCue
			if onCue then
				task.defer(function()
					if not run.stopped then -- An earlier cue may have stopped the effect.
						onCue(cue.name, cue.shake)
					end
				end)
			end
		end
		if run.stopped or t >= run.effect.duration then
			table.remove(running, i)
			finish(run, not run.stopped)
			continue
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

-- Starts an effect and returns a function that stops it.
function FxPlayer.play(effect: Effect, options: Options): () -> ()
	local unit = options.height or 5
	local flat = (options.to - options.from) * Vector3.new(1, 0, 1)
	local x = if flat.Magnitude > 1e-3 then flat.Unit else Vector3.xAxis
	-- An effect made in one place stands at the target.
	local origin = if (effect.path.hit - effect.path.cast).Magnitude < 1e-3 then options.to else options.from
	local root = CFrame.fromMatrix(origin, x, Vector3.yAxis, x:Cross(Vector3.yAxis))
	local run: Running = {
		effect = effect, root = root, unit = unit, hit = root:PointToObjectSpace(options.to) / unit,
		start = options.startedAt or Workspace:GetServerTimeNow(), cue = 1, live = {}, options = options, stopped = false, done = false,
	}
	if #running >= MAX_RUNNING then
		finish(table.remove(running, 1) :: Running, false)
	end
	table.insert(running, run)
	if not connection then
		connection = RunService.PreRender:Connect(step)
	end
	return function()
		run.stopped = true
	end
end

-- Loads the meshes before the first cast. Yields.
function FxPlayer.preload(effect: Effect)
	local list: { Instance } = {}
	for _, piece in effect.pieces do
		for _, info in piece.parts do
			local source = template(effect, info.name)
			if source then
				table.insert(list, source)
			end
		end
	end
	ContentProvider:PreloadAsync(list)
end

return FxPlayer
