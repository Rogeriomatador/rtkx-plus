-- Client only. Parent previews to a WorldModel with the subject near the origin.
local Light = require(script.Parent.LightRibbon)
local Run = game:GetService("RunService")
local Aura = {}

function Aura.start(root, parent, camera, options)
	local o = options or {}
	local view = parent:FindFirstAncestorWhichIsA("ViewportFrame")
	local color = o.color or Color3.fromRGB(68, 230, 255)
	local fx, link, lost, closed
	local function stop()
		if closed then return end
		closed = true
		if link then link:Disconnect() end
		if lost then lost:Disconnect() end
		if fx then fx.Destroy() end
	end
	local ok, err = pcall(function()
		fx = Light.new(parent, {Still = o.still})
		local streams = {}
		for i = 1, (o.low and 1 or 2) do
			local sign = i == 1 and 1 or -1
			local ribbon = fx.Ribbon(11, Light.Comet(color, Color3.fromRGB(85,45,225), i == 1 and .44 or .25))
			local orbit = Light.Orbit(i == 1 and 2.15 or 1.8, -1.7, i == 1 and 1.6 or .65)
			streams[i] = function(t, eye)
				local function path(a)
					return root.CFrame:PointToWorldSpace(orbit(a) + Vector3.yAxis * (.14 * math.sin(3*a+t)))
				end
				ribbon.Put(Light.Along(path, sign*t*(1.6+i*.45)+i, sign*3.7, 11), eye)
			end
		end
		local elapsed, pending = 0, 0
		local function draw(dt)
			if not root.Parent or not parent.Parent then stop() return end
			elapsed += dt
			pending += dt
			if dt > 0 and pending < (o.low and 1/24 or 1/60) then return end
			pending = 0
			local cam = camera or (view and view.CurrentCamera) or workspace.CurrentCamera
			if not cam then return end
			local eye = cam.CFrame.Position
			for _, update in streams do update(elapsed,eye) end
		end
		lost = root.Destroying:Connect(stop)
		draw(0)
		if closed then return end
		fx.Show()
		if not closed and not o.still then link = Run.RenderStepped:Connect(draw) end
	end)
	if not ok then
		stop()
		if view and o.fallback then o.fallback(err) end
		return nil, tostring(err)
	end
	return stop
end

return Aura