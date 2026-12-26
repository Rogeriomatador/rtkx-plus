-- The scripts that scripts/studio-test.cjs puts in the real Studio, first tried here. Only what they ask for and the
-- stand-in does not have yet is added.
service("LogService", { MessageOut = signal() })
service("ContentProvider", { PreloadAsync = function(_, list, done)
	for _, id in list do
		done(id, Enum.AssetFetchStatus.Success)
	end
end })
CLASS.Humanoid.RequiresNeck, CLASS.Humanoid.HipHeight = true, 2
data(camera).props.CameraType = Enum.CameraType.Custom
STUDIO, NOSTORE = true, true
function methods:EquipTool(tool)
	tool.Parent = data(self).parent
end
function methods:UnequipTools()
	for _, t in data(self).parent:GetChildren() do
		if t:IsA("Tool") then
			t.Parent = ctx.player.Backpack
		end
	end
end
function methods:Activate()
	fire(self, "Activated")
	local v = self:FindFirstChildWhichIsA("StringValue")
	playing = v and v.Value
end
function methods:GetPlayingAnimationTracks()
	return playing and { { Name = playing } } or {}
end
function methods:LoadCharacter()
	self.Character:Destroy()
	local c = character(self.Name, V3(0, 0, 0))
	c.Parent = workspace
	self.Character = c
	fire(self, "CharacterAdded", c)
end
as(nil, Scripts.server)
run(0.2)
local me = join("Ana", V3(0, 0, 0))
for _, t in services.StarterPack:GetChildren() do
	t:Clone().Parent = me.Backpack
end
as(me, Scripts.client)
local shots = {}
for _ = 1, 240 do
	run(0.25)
	local s = workspace:GetAttribute("RtkxShow")
	if s and s ~= workspace:GetAttribute("RtkxTaken") then
		table.insert(shots, s)
		workspace:SetAttribute("RtkxTaken", s)
	end
	if services.ReplicatedStorage:GetAttribute("RtkxDone") then
		break
	end
end
real_print(services.ReplicatedStorage:GetAttribute("RtkxResult"))
real_print("done", services.ReplicatedStorage:GetAttribute("RtkxDone"), table.concat(shots, " "))
