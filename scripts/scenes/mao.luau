-- set: lago.js
camera.CFrame = CFrame.lookAt(Vector3.new(3.2, 3.9, 9.6), Vector3.new(0, -0.3, -1))
camera.FieldOfView = 52
local SKIN = Color3.fromRGB(222, 170, 132)
local arm = I.new("Model")
arm.Name = "Arm"
arm.Parent = workspace
local bits = {}
local function bit(shape, size, f)
	local p = Instance.new("Part")
	p.Shape, p.Size, p.Color, p.Material, p.Anchored, p.Parent = Enum.PartType[shape], size, SKIN, Enum.Material.SmoothPlastic, true, arm
	table.insert(bits, { p = p, f = f })
	return p
end
-- A hand that points down and forward: fingers, palm, wrist.
local palm = bit("Ball", Vector3.new(1.5, 1.7, 0.75), CFrame.new(0, 0, 0))
bit("Ball", Vector3.new(1.35, 1.2, 0.7), CFrame.new(0, 0.55, 0))
for i = 0, 3 do
	local x, l = -0.51 + i * 0.34, ({ 1.05, 1.25, 1.2, 0.95 })[i + 1]
	bit("Cylinder", Vector3.new(l, 0.34, 0.34), CFrame.new(x, -0.62 - l / 2, 0.05) * CFrame.Angles(0, 0, math.pi / 2))
	bit("Ball", Vector3.new(0.34, 0.34, 0.34), CFrame.new(x, -0.62 - l, 0.05))
end
bit("Cylinder", Vector3.new(0.9, 0.36, 0.36), CFrame.new(0.82, -0.1, 0.1) * CFrame.Angles(0, 0, math.pi / 2 + 0.55))
bit("Ball", Vector3.new(0.36, 0.36, 0.36), CFrame.new(1.05, -0.48, 0.1))
bit("Cylinder", Vector3.new(4.4, 0.95, 0.85), CFrame.new(0, 3, 0) * CFrame.Angles(0, 0, math.pi / 2))
local pool = Block.Water.on({ at = Vector3.new(0, 0, 0), size = Vector2.new(26, 19.4) }, { cell = 0.36 })
local probe = Instance.new("Part")
probe.Size, probe.Transparency, probe.Anchored, probe.Parent = Vector3.new(1.4, 3.2, 0.9), 1, true, workspace
probe.CFrame = CFrame.new(-8, 6, -1)
pool:watch(probe)
local t0 = now
local function pose()
	local t = now - t0
	local x = -8 + 15 * math.clamp((t - 0.35) / 2.1, 0, 1) ^ 1.15
	local y = 4.6 - 4.4 * math.clamp((t - 0.12) / 0.45, 0, 1) + 5 * math.clamp((t - 2.35) / 0.55, 0, 1) ^ 1.5
	local z = 1.2 * math.sin(t * 2.1) - 0.8
	local f = CFrame.new(x, y, z) * CFrame.Angles(0, -math.pi / 2, 0) * CFrame.Angles(0.5, 0, 0)
	probe.CFrame = f * CFrame.new(0, -0.6, 0)
	for _, b in bits do
		b.p.CFrame = f * b.f
	end
end
services.RunService.PreSimulation:Connect(pose)
film(4)
