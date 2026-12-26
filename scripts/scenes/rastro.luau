-- set: pedra.js
-- A blade that cuts twice, the way an animation of an attack moves it.
camera.CFrame = CFrame.lookAt(Vector3.new(0, 7.5, 21), Vector3.new(0, 5, 0))
camera.FieldOfView = 50
local STYLE, COLOR = "silk", Color3.fromRGB(70, 170, 255)
local function sword(x)
	local blade = Instance.new("Part")
	blade.Size, blade.Anchored, blade.Color, blade.Material = Vector3.new(0.34, 4.6, 0.12), true, Color3.fromRGB(214, 222, 232), Enum.Material.Metal
	blade.Parent = workspace
	return blade
end

local function swing(X, dress)
local b = sword(0)
b.CFrame = CFrame.new(X, 6, 0)
dress(b)
local t0 = now


services.RunService.PreSimulation:Connect(function()
	local t = (now - t0) % 1.15
	local cut = math.floor((now - t0) / 1.15) % 2
	local u = math.clamp((t - 0.12) / 0.34, 0, 1)
	u = u * u * (3 - 2 * u)
	local a = -2.35 + 4.5 * u
	local tilt = cut == 0 and 0.55 or -0.45
	local dir = cut == 0 and 1 or -1
	local hand = CFrame.new(X, 4.6, 0) * CFrame.Angles(1.05, 0, 0) * CFrame.Angles(0, 0, tilt) * CFrame.Angles(0, -a * dir, 0) * CFrame.new(0, 0, -0.9) * CFrame.Angles(-math.pi / 2, 0, 0)
	b.CFrame = hand * CFrame.new(0, 2.3, 0)
end)
end
swing(-5.6, function(b)
	local p, q = Instance.new("Attachment"), Instance.new("Attachment")
	p.Position, q.Position = Vector3.new(0, -0.6, 0), Vector3.new(0, 2.3, 0)
	p.Parent, q.Parent = b, b
	local t = Instance.new("Trail")
	t.Attachment0, t.Attachment1, t.Color, t.Lifetime, t.Parent = p, q, ColorSequence.new(COLOR), 0.35, b
end)
swing(5.6, function(b)
	Block.Trail.on(b, { style = STYLE, color = COLOR })
end)
run(0.1)
film(2.3)
