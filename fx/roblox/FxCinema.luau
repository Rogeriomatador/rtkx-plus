--!strict
-- The scene of an effect made by RTKX Plus: its camera, the light of the place and what happens on the screen.
-- FxPlayer opens it, only for the person who casts. Everything comes back as it was when it closes.
local AssetService = game:GetService("AssetService")
local GuiService = game:GetService("GuiService")
local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

type Place = (name: string, t: number, plan: boolean?) -> Vector3 -- plan: the place in the recipe, not the real hand.
export type Scene = {
	effect: any, sample: ({ any }, number) -> any, root: CFrame, unit: number, place: Place, moves: boolean, reduced: boolean,
	shot: any?, held: Vector3, home: { [string]: any }?, light: { [string]: any }?, gui: ScreenGui?, tools: { [string]: any },
	character: Model?, closed: boolean, stop: () -> (),
}

local FxCinema = {}

FxCinema.reduced = false -- true: the menu of the game may turn this on. Also on when the device asks for less motion.

local LIGHT = { "Brightness", "Ambient", "OutdoorAmbient", "EnvironmentDiffuseScale", "EnvironmentSpecularScale", "FogColor" }
local open: Scene? = nil -- One at a time.

local function tone(v: Vector3): Color3
	return Color3.new(v.X, v.Y, v.Z)
end

local function grey(v: Vector3): number
	return v.X * 0.299 + v.Y * 0.587 + v.Z * 0.114
end

local function wave(t: number, k: number): number
	return math.sin(97 * t + 1.7 * k) * 0.5 + math.sin(151 * t + 4.1 * k) * 0.3 + math.sin(61 * t + 2.3 * k) * 0.35
end

local function humanoidRoot(scene: Scene): BasePart?
	local character = scene.character
	local part = character and character:FindFirstChild("HumanoidRootPart")
	return if part and part:IsA("BasePart") then part else nil
end

local function giveCamera(scene: Scene)
	local home, camera = scene.home, Workspace.CurrentCamera
	scene.home = nil
	if home and camera then
		camera.FieldOfView = home.fov
		camera.CameraType = home.kind
		if home.subject and home.subject.Parent then
			camera.CameraSubject = home.subject
		end
	end
end

-- Where the camera of the game was, seen from the character, who may have walked.
local function homeFrame(scene: Scene): CFrame
	local home, part = scene.home :: any, humanoidRoot(scene)
	return if part and home.offset then CFrame.new(part.Position) * home.offset else home.frame
end

local function look(scene: Scene, t: number)
	local camera = Workspace.CurrentCamera
	if not camera then
		return
	end
	local now: any = nil
	for _, s in scene.effect.camera.shots do
		if t >= s.at[1] and t < s.at[2] then
			now = s
		end
	end
	if not now then
		if scene.shot and scene.home then
			camera.CFrame = homeFrame(scene)
			giveCamera(scene)
		end
		scene.shot = nil
		return
	end
	if not scene.home then
		local part = humanoidRoot(scene)
		scene.home = {
			kind = camera.CameraType, fov = camera.FieldOfView, subject = camera.CameraSubject, frame = camera.CFrame,
			offset = if part then CFrame.new(part.Position):Inverse() * camera.CFrame else nil,
		}
	end
	camera.CameraType = Enum.CameraType.Scriptable
	if scene.shot ~= now then
		scene.shot = now
		scene.held = scene.place(now.on, now.at[1], t - now.at[1] > 0.12) -- After a hitch the hand is no longer there.
	end
	local sample = scene.sample
	local p: Vector3 = (if now.follow then scene.place(now.on, t) else scene.held) + sample(now.aim, t)
	local jolt: number = now.shake
	for _, c in scene.effect.cues do
		if c.at <= t then
			jolt += c.shake * 1.2 * math.exp(-(t - c.at) * 9)
		end
	end
	local yaw = math.rad(sample(now.yaw, t) + jolt * wave(t, 1))
	local pitch = math.rad(sample(now.pitch, t) + jolt * wave(t, 2))
	local roll = math.rad(sample(now.roll, t) + jolt * wave(t, 3) * 0.6)
	local way = Vector3.new(math.sin(yaw) * math.cos(pitch), math.sin(pitch), math.cos(yaw) * math.cos(pitch))
	local from = scene.root:PointToWorldSpace(p * scene.unit)
	local eye = scene.root:PointToWorldSpace((p + way * sample(now.away, t)) * scene.unit)
	-- A wall in between: the camera comes closer. People and invisible parts do not count.
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.RespectCanCollide = true
	params.IgnoreWater = true
	local ignored: { Instance } = {}
	if scene.character then
		table.insert(ignored, scene.character)
	end
	for _ = 1, 8 do
		params.FilterDescendantsInstances = ignored
		local hit = Workspace:Raycast(from, eye - from, params)
		if not hit then
			break
		end
		local model = hit.Instance:FindFirstAncestorOfClass("Model")
		if hit.Instance.Transparency < 0.5 and not (model and model:FindFirstChildOfClass("Humanoid")) then
			eye = from + (hit.Position - from) * 0.92
			break
		end
		table.insert(ignored, if model and model:FindFirstChildOfClass("Humanoid") then model else hit.Instance)
	end
	camera.FieldOfView = sample(now.fov, t)
	camera.CFrame = CFrame.lookAt(eye, from) * CFrame.Angles(0, 0, roll)
end

local function tool(scene: Scene, key: string, make: () -> any): any
	local found = scene.tools[key]
	if not found then
		found = make()
		scene.tools[key] = found
	end
	return found
end

-- A soft wedge, for the speed lines. Without pictures in this game, plain thin lines.
local wedge: Content | false | nil = nil
local function wedgePicture(): Content | false
	if wedge == nil then
		local ok, made = pcall(function(): Content
			local w, h = 128, 32
			local size = Vector2.new(w, h)
			local image = AssetService:CreateEditableImage({ Size = size })
			local pixels = buffer.create(w * h * 4)
			for y = 0, h - 1 do
				for x = 0, w - 1 do
					local cover = math.clamp((x + 0.5) / w * (h / 2 - 1) - math.abs(y + 0.5 - h / 2) + 0.5, 0, 1)
					buffer.writeu32(pixels, (y * w + x) * 4, 0xFFFFFF + math.round(cover * 255) * 0x1000000)
				end
			end
			image:WritePixelsBuffer(Vector2.zero, size, pixels)
			return Content.fromObject(image)
		end)
		wedge = if ok then made else false
	end
	return wedge :: Content | false
end

local function frame(parent: Instance, order: number): Frame
	local new = Instance.new("Frame")
	new.BorderSizePixel = 0
	new.Size = UDim2.fromScale(1, 1)
	new.ZIndex = order
	new.Parent = parent
	return new
end

local function correction(name: string): ColorCorrectionEffect
	local new = Instance.new("ColorCorrectionEffect")
	new.Name = name
	new.Enabled = false
	new.Parent = Lighting
	return new
end

local function darken(scene: Scene, power: number, color: Vector3)
	if power <= 0 and not scene.light then
		return
	end
	local before = scene.light
	if not before then
		before = {}
		for _, key in LIGHT do
			(before :: any)[key] = (Lighting :: any)[key]
		end
		scene.light = before
	end
	for key, value in before :: any do
		(Lighting :: any)[key] = if typeof(value) == "Color3"
			then Color3.new(value.R * (1 - power) * color.X, value.G * (1 - power) * color.Y, value.B * (1 - power) * color.Z)
			else value * (1 - power)
	end
end

-- Speed lines: wedges that point to a place on the screen.
local function speedLines(scene: Scene, e: any, index: number, power: number, t: number, size: Vector2)
	local gui, camera, shape = scene.gui :: ScreenGui, Workspace.CurrentCamera, wedgePicture()
	local bars: { ImageLabel } = tool(scene, "lines" .. index, function()
		local new = {}
		for i = 1, e.count do
			local f = Instance.new("ImageLabel")
			f.BorderSizePixel = 0
			f.AnchorPoint = Vector2.new(0.5, 0.5)
			f.BackgroundColor3, f.ImageColor3 = tone(e.color), tone(e.color)
			f.BackgroundTransparency = 1
			f.ZIndex = 2
			if shape then
				f.ImageContent = shape
			end
			f.Parent = gui
			new[i] = f
		end
		return new
	end)
	local spot = size / 2
	if camera then
		local at = camera:WorldToViewportPoint(scene.root:PointToWorldSpace(scene.place(e.on, t) * scene.unit))
		if at.Z > 0 then -- Not far outside, or the lines only cross the screen.
			spot = Vector2.new(math.clamp(at.X, 0, size.X), math.clamp(at.Y, 0, size.Y))
		end
	end
	local drawing = math.floor((t - e.at[1]) / e.every + 1e-6)
	if scene.tools["drawing" .. index] ~= drawing or scene.tools["spot" .. index] ~= spot then
		scene.tools["drawing" .. index], scene.tools["spot" .. index] = drawing, spot
		local rng = Random.new(e.seed * 1000 + drawing)
		local far = size.Magnitude / 2 + (spot - size / 2).Magnitude
		for i, f in bars do
			local angle = (i - 1 + rng:NextNumber(0.2, 0.8)) / e.count * math.pi * 2
			local tip = e.inner * size.Y / 2 * rng:NextNumber(1, 1.6)
			local wide = rng:NextNumber(0.012, 0.042) * 2
			local long = math.max(far - tip, 1)
			local middle = spot + Vector2.new(math.cos(angle), math.sin(angle)) * (tip + long / 2)
			f.Position = UDim2.fromOffset(middle.X, middle.Y)
			f.Size = UDim2.fromOffset(long, if shape then math.max(2, long * wide) else 2)
			f.Rotation = math.deg(angle)
		end
	end
	for _, f in bars do
		f.Visible = power > 0
		if shape then
			f.ImageTransparency = 1 - power
		else
			f.BackgroundTransparency = 1 - power
		end
	end
end

local function screen(scene: Scene, t: number)
	local gui, camera = scene.gui, Workspace.CurrentCamera
	if not (gui and camera) then
		return
	end
	local size = camera.ViewportSize
	local dim, dimColor = 0, Vector3.one
	for index, e in scene.effect.screen do
		local on = t >= e.at[1] and t < e.at[2] and not (scene.reduced and (e.kind == "impact" or e.kind == "lines"))
		local power: number = if on then scene.sample(e.power, t) else 0
		if not on and not scene.tools[e.kind .. index] then
			continue
		end
		if e.kind == "dim" then
			if power > dim then
				dim, dimColor = power, e.color
			end
			scene.tools["dim" .. index] = true
			if e.rim and scene.character then
				local rim = tool(scene, "rim", function()
					local new = Instance.new("Highlight")
					new.FillTransparency = 1
					new.DepthMode = Enum.HighlightDepthMode.Occluded
					new.Adornee = scene.character
					new.Parent = gui
					return new
				end)
				rim.OutlineColor = tone(e.rim)
				rim.OutlineTransparency = 1 - power
				rim.Enabled = power > 0
			end
		elseif e.kind == "grade" then
			local c = tool(scene, "grade" .. index, function() return correction("FxGrade") end)
			c.Enabled = power > 0
			c.Saturation, c.Contrast, c.Brightness = e.saturation * power, e.contrast * power, e.brightness * power
			c.TintColor = Color3.new(1, 1, 1):Lerp(tone(e.color), power)
		elseif e.kind == "impact" then -- Two tones, like ink.
			local c = tool(scene, "impact" .. index, function() return correction("FxInk") end)
			local pair = e.looks[math.min(math.floor((t - e.at[1]) / e.every + 1e-6) + 1, #e.looks)]
			c.Enabled = power > 0.5
			if pair then
				local negative = grey(pair[1]) > grey(pair[2])
				c.Saturation = -1
				c.Contrast = if negative then -7 else 6
				c.Brightness = (0.5 - e.level) * (if negative then -6 else 7) * 0.8
				c.TintColor = tone(if negative then pair[1] else pair[2])
			end
		elseif e.kind == "lines" then
			speedLines(scene, e, index, power, t, size)
		elseif e.kind == "flash" then
			local f = tool(scene, "flash" .. index, function() return frame(gui, 3) end)
			f.BackgroundColor3 = tone(e.color)
			f.BackgroundTransparency = 1 - (if scene.reduced then math.min(power, 0.35) else power)
		elseif e.kind == "bars" then
			local pair = tool(scene, "bars" .. index, function() return { frame(gui, 4), frame(gui, 4) } end)
			for i, f in pair do
				f.BackgroundColor3 = tone(e.color)
				f.AnchorPoint = Vector2.new(0, i - 1)
				f.Position = UDim2.fromScale(0, i - 1)
				f.Size = UDim2.fromScale(1, power)
			end
		elseif e.kind == "title" then
			local label = tool(scene, "title" .. index, function()
				local new = Instance.new("TextLabel")
				new.BackgroundTransparency = 1
				new.AnchorPoint = Vector2.new(0.5, 0.5)
				new.Position = UDim2.fromScale(e.pos[1], e.pos[2])
				new.Size = UDim2.fromScale(1, 0.3)
				new.FontFace = Font.fromEnum(Enum.Font.GothamBold)
				local letters: { string } = {}
				for _, code in utf8.codes(e.text) do
					table.insert(letters, utf8.char(code))
				end
				new.Text = table.concat(letters, string.rep("\u{200A}", math.round(e.spacing / 0.08)))
				new.TextColor3 = tone(e.color)
				new.ZIndex = 5
				new.Parent = gui
				return new
			end)
			label.TextSize = math.min(e.size * size.Y * 1.38, 100)
			label.TextTransparency = 1 - power
		end
	end
	darken(scene, dim, dimColor)
end

-- Gives everything back. time: seconds for the camera to travel back, 0 for at once.
local function close(scene: Scene, time: number?)
	if scene.closed then
		return
	end
	scene.closed = true
	if open == scene then
		open = nil
	end
	for key, value in scene.light or {} :: any do
		(Lighting :: any)[key] = value
	end
	for _, made in scene.tools do
		if typeof(made) == "Instance" then
			made:Destroy()
		end
	end
	if scene.gui then
		scene.gui:Destroy()
	end
	local camera = Workspace.CurrentCamera
	local release: number = time or (scene.effect.camera and scene.effect.camera.release) or 0
	if not (scene.home and camera) then
		return
	end
	if release <= 0 then
		camera.CFrame = homeFrame(scene)
		giveCamera(scene)
		return
	end
	local from, fov, start = camera.CFrame, camera.FieldOfView, os.clock()
	local connection: RBXScriptConnection
	local function done()
		connection:Disconnect()
		if scene.home then
			camera.CFrame = homeFrame(scene)
			giveCamera(scene)
		end
	end
	scene.stop = done
	connection = RunService.PreRender:Connect(function()
		local k = math.clamp((os.clock() - start) / release, 0, 1)
		if k >= 1 or not scene.home then
			done()
			return
		end
		k = k * k * (3 - 2 * k)
		camera.CFrame = from:Lerp(homeFrame(scene), k)
		camera.FieldOfView = fov + ((scene.home :: any).fov - fov) * k
	end)
end

local last: Scene? = nil

function FxCinema.open(effect: any, sample: ({ any }, number) -> any, root: CFrame, unit: number, place: Place): Scene?
	local player = Players.LocalPlayer
	if not player then
		return nil
	end
	if open then
		close(open, 0)
	end
	if last then -- Its camera may still be on the way back.
		last.stop()
	end
	local reduced = FxCinema.reduced or GuiService.ReducedMotionEnabled
	local scene: Scene = {
		effect = effect, sample = sample, root = root, unit = unit, place = place, moves = effect.camera ~= nil and not reduced, reduced = reduced,
		held = Vector3.zero, tools = {}, character = player.Character, closed = false, stop = function() end,
	}
	if effect.screen then
		local gui = Instance.new("ScreenGui")
		gui.Name = "FxScreen"
		gui.IgnoreGuiInset = true
		gui.ResetOnSpawn = false
		gui.DisplayOrder = 50
		gui.Parent = player:FindFirstChildOfClass("PlayerGui")
		scene.gui = gui
	end
	open, last = scene, scene
	return scene
end

-- False when the scene has ended.
function FxCinema.update(scene: Scene, t: number): boolean
	if scene.closed then
		return false
	end
	local character = scene.character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if Players.LocalPlayer.Character ~= character or character and (not character.Parent or humanoid and humanoid.Health <= 0) then
		close(scene, 0) -- Died or came back to life in the middle.
		return false
	end
	local ok, problem = pcall(function()
		if scene.moves then
			look(scene, t)
		end
		if scene.effect.screen then
			screen(scene, t)
		end
	end)
	if not ok then
		close(scene, 0)
		warn("[FxCinema] " .. tostring(problem))
	end
	return ok
end

FxCinema.close = close

return FxCinema
