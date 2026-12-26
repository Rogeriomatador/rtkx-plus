-- Data: what a player owns, saved without losses. Server side.
-- Data.start({name = "Save1", default = {coins = 0, items = {}}, show = {"coins"}})   -- once; show puts it on the player list
-- local d = Data.get(player)  (waits; nil if they left)   Data.add(player, "coins", 10)
-- Data.change(player, function(d) table.insert(d.items, "sword") end)   Data.onChange(function(player, d) end)
-- It tries again when Roblox fails, saves every 90 s, on leaving and on shutdown, never writes over a save it could not read,
-- and never lets two servers own the same save.
local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

local Data = {}
local LOCK, EVERY = 180, 90 -- seconds until the lock of a server that died is ignored; seconds between saves
local store: any, settings: any
local held: { [Player]: any } = {}
local listeners = {}
local writing = 0 -- saves on their way; a server that closes waits for them

local function copy(v: any): any
	if type(v) ~= "table" then
		return v
	end
	local o = {}
	for k, x in v do
		o[k] = copy(x)
	end
	return o
end
-- What a newer version of the game added goes into old saves.
local function fill(have: any, default: any)
	for k, v in default do
		if have[k] == nil then
			have[k] = copy(v)
		elseif type(v) == "table" and type(have[k]) == "table" then
			fill(have[k], v)
		end
	end
	return have
end
local function try(times: number, fn: () -> any): (boolean, any)
	local ok, r
	for i = 1, times do
		ok, r = pcall(fn)
		if ok then
			return true, r
		end
		if i < times then
			task.wait(2 ^ (i - 1))
		end
	end
	return false, r
end
local function tell(player: Player, h: any)
	for key, value in h.shown do
		local v = h.data[key]
		value.Value = type(v) == "number" and v or 0
	end
	for _, fn in listeners do
		task.spawn(fn, player, h.data)
	end
end

local function save(player: Player, h: any, leave: boolean)
	if h.saving then
		-- One at a time, in order.
		while h.saving do
			task.wait()
		end
	end
	h.saving = true
	writing += 1
	local data = copy(h.data)
	local ok, why = try(leave and 5 or 2, function()
		return store:UpdateAsync(h.key, function(old)
			if old and old.lock and old.lock.id ~= h.id and os.time() - old.lock.at < LOCK then
				-- Another server owns it now. What is there is newer.
				h.lost = true
				return nil
			end
			return { data = data, lock = not leave and { id = h.id, at = os.time() } or nil, at = os.time() }
		end)
	end)
	h.saving = false
	writing -= 1
	if not ok then
		warn("Data: could not save " .. player.Name .. ": " .. tostring(why))
	end
	return ok
end

local function load(player: Player)
	local h = { key = "player_" .. player.UserId, id = game.JobId .. "_" .. player.UserId .. "_" .. math.random(1, 1e9), shown = {}, waiting = {} }
	held[player] = h
	local found
	local ok = false
	for i = 1, 6 do
		local busy = false
		ok = try(4, function()
			return store:UpdateAsync(h.key, function(old)
				busy = false
				if old and old.lock and old.lock.id ~= h.id and os.time() - old.lock.at < LOCK then
					busy = true
					return nil
				end
				found = old and old.data or {}
				return { data = found, lock = { id = h.id, at = os.time() }, at = os.time() }
			end)
		end)
		if not busy or not player.Parent then
			ok = ok and not busy
			break
		end
		ok = false
		-- They just came from another server, that is still saving.
		if i < 6 then
			task.wait(3)
		end
	end
	if not ok or not found then
		held[player] = nil
		if player.Parent then
			player:Kick("Your save could not be opened, so nothing was lost. Please join again.")
		end
		return
	end
	h.data = fill(copy(found), settings.default)
	if settings.show then
		local folder = Instance.new("Folder")
		folder.Name = "leaderstats"
		for _, key in settings.show do
			local v = Instance.new("NumberValue")
			v.Name = string.upper(string.sub(key, 1, 1)) .. string.sub(key, 2)
			v.Parent = folder
			h.shown[key] = v
		end
		folder.Parent = player
	end
	h.ready = true
	tell(player, h)
	if not player.Parent then
		-- They left while it opened.
		held[player] = nil
		save(player, h, true)
	end
end

-- A Studio that cannot save (the place is not published, or its access to saves is off) still plays, and keeps nothing.
local function memory()
	local all = {}
	return { UpdateAsync = function(_, key: string, fn: (any) -> any)
		local v = fn(copy(all[key]))
		if v ~= nil then
			all[key] = copy(v)
		end
		return v
	end }
end

function Data.start(options: any)
	assert(options and options.name and options.default, "Data.start needs {name, default}")
	settings = options
	if RunService:IsStudio() then
		local ok, why = pcall(function()
			store = DataStoreService:GetDataStore(options.name)
			store:GetAsync("test")
		end)
		if not ok then
			warn("Data: this Studio cannot save, so nothing is kept. Publish the place and turn on Studio access to API services. " .. tostring(why))
			store = memory()
		end
	else
		store = DataStoreService:GetDataStore(options.name)
	end
	Players.PlayerAdded:Connect(load)
	for _, p in Players:GetPlayers() do
		task.spawn(load, p)
	end
	Players.PlayerRemoving:Connect(function(player)
		local h = held[player]
		held[player] = nil
		if h and h.ready then
			save(player, h, true)
		end
	end)
	task.spawn(function()
		while true do
			task.wait(EVERY)
			for player, h in table.clone(held) do
				if h.ready then
					task.spawn(function()
						save(player, h, false)
						if h.lost and player.Parent then
							player:Kick("You joined from another place, so this one was closed.")
						end
					end)
					-- Spread over time, so that the budget of Roblox is never hit at once.
					task.wait(0.2)
				end
			end
		end
	end)
	game:BindToClose(function()
		for player, h in table.clone(held) do
			held[player] = nil
			if h.ready then
				task.spawn(save, player, h, true)
			end
		end
		-- Also the saves of who left a moment ago.
		while writing > 0 do
			task.wait()
		end
	end)
end

function Data.get(player: Player): any
	while player.Parent do
		local h = held[player]
		if h and h.ready then
			return h.data
		end
		task.wait()
	end
	return nil
end

function Data.change(player: Player, fn: (any) -> ()): boolean
	if not Data.get(player) then
		return false
	end
	local h = held[player]
	fn(h.data)
	tell(player, h)
	return true
end

-- Adds or takes. False, and nothing changes, when it would go below zero.
function Data.add(player: Player, key: string, amount: number): boolean
	assert(amount == amount and math.abs(amount) < 1e15, "Data.add needs a real number")
	local d = Data.get(player)
	if not d or (d[key] or 0) + amount < 0 then
		return false
	end
	return Data.change(player, function(x)
		x[key] = (x[key] or 0) + amount
	end)
end

function Data.onChange(fn: (Player, any) -> ())
	table.insert(listeners, fn)
end

return Data
