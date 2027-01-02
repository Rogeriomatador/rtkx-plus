-- Require this ModuleScript beside Aura, Impact and LightRibbon from a LocalScript.
return function(root)
	local aura = require(script.Parent.Aura)
	local impact = require(script.Parent.Impact)
	local folder = Instance.new("Folder")
	folder.Parent = workspace
	local ok, result = pcall(function()
		local report = {}
		for _, low in {true,false} do
			local stop = assert(aura.start(root,folder,nil,{low=low}))
			local times = {}
			for i=1,90 do
				if i==10 then impact.play(folder,root.Position,root.Position-Vector3.yAxis*3,{low=low}) end
				times[i] = game:GetService("RunService").RenderStepped:Wait()*1000
			end
			table.sort(times)
			table.insert(report,{low=low,frameMsP95=times[86],objects=#folder:GetDescendants()})
			stop()
			stop()
			task.wait(.5)
			assert(#folder:GetChildren()==0,"effect left behind")
		end
		return report
	end)
	folder:Destroy()
	assert(ok,tostring(result))
	return result
end