-- Cosmetic bursts. Supply world positions and an optional owned 4x4 texture.
local Light = require(script.Parent.LightRibbon)
local Run = game:GetService("RunService")
local Impact = {}

function Impact.play(parent, origin, target, o)
	o = o or {}
	local color = o.color or Color3.fromRGB(120,205,255)
	local fx = Light.new(parent)
	local ring = fx.Ribbon(o.low and 16 or 32, {{W=.12,C=color,A=.14,Z=0}}, true)
	local n = o.low and 16 or 32
	local bolts = {}
	local delta = target-origin
	local axis = delta.Magnitude > .01 and delta.Unit or Vector3.yAxis
	local side = axis:Cross(math.abs(axis.Y)>.9 and Vector3.xAxis or Vector3.yAxis).Unit
	local rng = Random.new(o.seed or 42)
	if delta.Magnitude > .01 then
		for i=1,(o.low and 1 or 3) do
			local a = i == 1 and origin or origin:Lerp(target,.25*i)
			local b = i == 1 and target or a+delta*.2+side*(i==2 and 1 or -1)
			local points = {}
			for j=0,10 do
				local u = j/10
				points[j+1] = a:Lerp(b,u)+side*(rng:NextNumber(-.45,.45)*math.sin(math.pi*u))
			end
			local bolt = fx.Ribbon(11,{{W=i==1 and .105 or .04,C=color,A=.1,Z=0}})
			table.insert(bolts,{bolt,points})
		end
	end
	local elapsed, link, finished = 0, nil, false
	local function stop()
		if finished then return end
		finished=true
		if link then link:Disconnect() end
		fx.Destroy()
	end
	local points = table.create(n)
	local function draw(dt)
		elapsed += dt
		if elapsed >= .42 or not fx.Holder.Parent then stop() return end
		local eye = workspace.CurrentCamera.CFrame.Position
		local radius = .1+4*(1-(1-elapsed/.42)^3)
		for j=1,n do
			local a = j*2*math.pi/n
			points[j] = target+Vector3.new(math.cos(a)*radius,.06,math.sin(a)*radius)
		end
		ring.Put(points,eye)
		for _,pair in bolts do pair[1].Put(pair[2],eye) end
	end
	draw(0)
	fx.Show()
	if o.texture then
		local at = Instance.new("Attachment")
		at.Parent = fx.Holder:FindFirstChild("Anchor")
		at.WorldPosition = target
		local p = Instance.new("ParticleEmitter")
		p.Rate=0
		p.Texture=o.texture
		p.Color=ColorSequence.new(color)
		p.LightEmission=1
		p.Lifetime=NumberRange.new(.36)
		p.Speed=NumberRange.new(2,7)
		p.SpreadAngle=Vector2.new(180,180)
		p.Transparency=NumberSequence.new(0,1)
		if not o.low then
			p.FlipbookLayout=Enum.ParticleFlipbookLayout.Grid4x4
			p.FlipbookMode=Enum.ParticleFlipbookMode.OneShot
		else
			p.Texture=o.staticTexture or "rbxasset://textures/particles/sparkles_main.dds"
		end
		p.Parent=at
		p:Emit(o.low and 3 or 9)
	end
	link=Run.RenderStepped:Connect(draw)
	return stop
end

function Impact.flash(camera,color)
	local cc=Instance.new("ColorCorrectionEffect")
	cc.TintColor=color
	cc.Parent=camera
	game:GetService("TweenService"):Create(cc,TweenInfo.new(.22),{TintColor=Color3.new(1,1,1)}):Play()
	game:GetService("Debris"):AddItem(cc,.25)
end
return Impact