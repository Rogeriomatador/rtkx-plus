-- Part of scripts/studio-test.cjs: does the ground of Studio leave the path of the map in sight? A ray meets new ground
-- only some moments after it was written, so this runs in a call of its own.
local map = workspace:FindFirstChild("RTKX teste")
local path = map and map:FindFirstChild("path")
if not path then
	return "FAIL the path is in the map"
end
local params = RaycastParams.new()
params.FilterType, params.FilterDescendantsInstances, params.IgnoreWater = Enum.RaycastFilterType.Include, { workspace.Terrain }, true
local seen, all, off = 0, 0, 0
for _, p in path:GetDescendants() do
	if p:IsA("BasePart") then
		local top = p.Position.Y + p.Size.Y / 2
		local hit = workspace:Raycast(Vector3.new(p.Position.X, top + 60, p.Position.Z), Vector3.new(0, -120, 0), params)
		all += 1
		if hit then
			off += top - hit.Position.Y
			if hit.Position.Y < top then
				seen += 1
			end
		end
	end
end
local plate = workspace:FindFirstChild("Baseplate") :: BasePart?
local high = plate and string.format(", Baseplate top at %.1f", plate.Position.Y + plate.Size.Y / 2) or ""
return (all > 0 and seen / all > 0.9 and "ok " or "FAIL ") .. "path over the ground: " .. seen .. " of " .. all .. string.format(" in sight, %.2f studs over it", off / math.max(all, 1)) .. high
