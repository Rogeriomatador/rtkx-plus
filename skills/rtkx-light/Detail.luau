-- Use a prepared SurfaceAppearance with an emissive mask and an optional chain of bones.
local Run = game:GetService("RunService")
return function(surface, bones, tint)
	local oldTint, oldStrength = surface.EmissiveTint, surface.EmissiveStrength
	local rest = {}
	for i,bone in bones do rest[i]=bone.Transform end
	local link,elapsed = nil,0
	local function stop()
		if not link then return end
		link:Disconnect()
		link=nil
		if surface.Parent then
			surface.EmissiveTint=oldTint
			surface.EmissiveStrength=oldStrength
		end
		for i,bone in bones do
			if bone.Parent then bone.Transform=rest[i] end
		end
	end
	surface.EmissiveTint=tint
	link=Run.RenderStepped:Connect(function(dt)
		if not surface.Parent then stop() return end
		elapsed+=dt
		surface.EmissiveStrength=1+.38*math.sin(3*elapsed)
		for i,bone in bones do
			if bone.Parent then
				bone.Transform=rest[i]*CFrame.Angles(0,0,.09*math.sin(4*elapsed-i*.7))
			end
		end
	end)
	return stop
end