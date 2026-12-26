-- Round: lobby, start, game, winner, again, for as long as the server lives. Server side.
-- Round.run({min = 2, lobby = 20, time = 120, start = function(players) end, finish = function(winners, reason) end})
-- Round.out(player) takes someone out; dying and leaving do it alone. Options: last 1 (it ends when this many are left),
-- over = function(alive, seconds) return winners end (asked every second), rest 6 (seconds that show the winner).
-- Screens read it with no remote: ReplicatedStorage attributes RoundState (Waiting, Lobby, Playing, Finished) and RoundTime.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Round = {}
local alive: { Player } = {}
local links: { any } = {}

local function state(name: string, seconds: number)
	ReplicatedStorage:SetAttribute("RoundState", name)
	ReplicatedStorage:SetAttribute("RoundTime", seconds)
end

function Round.out(player: Player)
	local i = table.find(alive, player)
	if i then
		table.remove(alive, i)
	end
end

function Round.alive(): { Player }
	return table.clone(alive)
end

local function able(): { Player }
	local list = {}
	for _, p in Players:GetPlayers() do
		local h = p.Character and p.Character:FindFirstChildOfClass("Humanoid")
		if h and h.Health > 0 then
			table.insert(list, p)
		end
	end
	return list
end

local function play(o: any)
	alive = able()
	for _, p in alive do
		local h = (p.Character :: Model):FindFirstChildOfClass("Humanoid") :: Humanoid
		table.insert(links, h.Died:Once(function()
			Round.out(p)
		end))
	end
	table.insert(links, Players.PlayerRemoving:Connect(Round.out))
	local last = math.min(o.last or 1, #alive - 1)
	-- An error in the code of the game must not stop the rounds for ever.
	local ok, why = pcall(o.start or function() end, table.clone(alive))
	if not ok then
		warn("Round start: " .. tostring(why))
	end
	local winners, reason = nil, "time"
	for left = o.time or 120, 1, -1 do
		state("Playing", left)
		task.wait(1)
		if o.over then
			local good, w = pcall(o.over, table.clone(alive), (o.time or 120) - left + 1)
			if good and w then
				winners, reason = w, "goal"
				break
			end
		end
		if #alive <= last then
			reason = "last"
			break
		end
	end
	winners = winners or table.clone(alive)
	for _, l in links do
		l:Disconnect()
	end
	table.clear(links)
	alive = {}
	state("Finished", o.rest or 6)
	local fine, e = pcall(o.finish or function() end, winners, reason)
	if not fine then
		warn("Round finish: " .. tostring(e))
	end
	task.wait(o.rest or 6)
end

function Round.run(options: any)
	local min = options.min or 2
	task.spawn(function()
		while true do
			state("Waiting", 0)
			while #able() < min do
				task.wait(0.5)
			end
			local enough = true
			for left = options.lobby or 20, 1, -1 do
				state("Lobby", left)
				task.wait(1)
				if #able() < min then
					enough = false
					break
				end
			end
			if enough then
				play(options)
			end
		end
	end)
end

return Round
