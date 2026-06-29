-- F1 Graphics Bridge — Assetto Corsa CSP Lua app.
--
-- Reads session + leaderboard + timing data from AC each tick and streams a JSON
-- snapshot over a WebSocket to the f1-graphics server, which transforms it into
-- live overlay state and (optionally) records it to a replay file.
--
-- A persistent WebSocket avoids the per-frame HTTP request limit (CSP only allows
-- two concurrent web requests) and lets the server own driver identity.
--
-- Configure SERVER_WS below to match your f1-graphics deployment.

local SERVER_WS = "ws://localhost:3000/ac-ws"
local SEND_INTERVAL = 0.33 -- seconds between snapshots (~3 Hz)

-- ── Flag mapping (ac.FlagType → overlay colour) ──────────────────────────────
local FLAG_COLOR = {
	[ac.FlagType.None] = "green",
	[ac.FlagType.Start] = "green",
	[ac.FlagType.Caution] = "yellow",
	[ac.FlagType.Stop] = "red",
	[ac.FlagType.Finished] = "checkered",
}

local function flagColor(flag)
	return FLAG_COLOR[flag] or "green"
end

-- ── State ────────────────────────────────────────────────────────────────────
local timeSinceSend = 0
local socket = nil -- web.Socket handle (callable to send, .close to shut down)
local socketOpen = false
local lastStatus = "starting…"
local lastError = nil
local sentCount = 0

-- Build the per-car gap lookup from the session leaderboard. In a race gaps are
-- time-behind-leader; in practice/qualify they are best-lap deltas.
local function buildGaps(session, isRace)
	local gaps = {} -- carIndex -> gapToLeaderMs
	local leaderTotal, leaderBest = nil, nil
	if session and session.leaderboard then
		for i = 0, #session.leaderboard - 1 do
			local entry = session.leaderboard[i]
			if entry and entry.car then
				local idx = entry.car.index
				if i == 0 then
					leaderTotal = entry.totalTimeMs
					leaderBest = entry.bestLapTimeMs
					gaps[idx] = 0
				elseif isRace and leaderTotal and entry.totalTimeMs and entry.totalTimeMs > 0 then
					gaps[idx] = entry.totalTimeMs - leaderTotal
				elseif not isRace and leaderBest and entry.bestLapTimeMs and entry.bestLapTimeMs > 0 then
					gaps[idx] = entry.bestLapTimeMs - leaderBest
				else
					gaps[idx] = -1
				end
			end
		end
	end
	return gaps
end

local function collectSnapshot()
	local sim = ac.getSim()
	local session = ac.getSession(sim.currentSessionIndex)
	local sessionType = sim.raceSessionType -- 1 Practice, 2 Qualify, 3 Race
	local isRace = sessionType == 3
	local isTimed = session and session.isTimedRace or false
	local totalLaps = (session and not isTimed) and (session.laps or 0) or 0

	local gaps = buildGaps(session, isRace)

	local cars = {}
	local leaderLap = 0
	for i = 0, sim.carsCount - 1 do
		local car = ac.getCar(i)
		if car then
			if car.lapCount > leaderLap then
				leaderLap = car.lapCount
			end
			local compound = ac.getTyresName(i, car.compoundIndex) or ""
			cars[#cars + 1] = {
				index = car.index,
				position = car.racePosition,
				number = ac.getDriverNumber(i),
				driverName = ac.getDriverName(i) or ("Car " .. tostring(car.index)),
				carName = ac.getCarName(i) or "",
				teamName = ac.getCarBrand(i) or "",
				bestLapMs = car.bestLapTimeMs or 0,
				lastLapMs = car.previousLapTimeMs or 0,
				lapCount = car.lapCount or 0,
				splinePosition = car.splinePosition or 0,
				totalTimeMs = 0,
				gapToLeaderMs = gaps[car.index] ~= nil and gaps[car.index] or -1,
				isInPit = car.isInPit or false,
				isInPitlane = car.isInPitlane or false,
				isRetired = not car.isConnected,
				compoundIndex = car.compoundIndex or 0,
				compound = compound,
				connected = car.isConnected,
			}
		end
	end

	return {
		session = {
			trackName = ac.getTrackName() or "",
			trackId = ac.getTrackID() or "",
			sessionType = sessionType,
			sessionName = ac.getSessionName(sim.currentSessionIndex) or "",
			isTimedRace = isTimed,
			totalLaps = totalLaps,
			leaderLap = leaderLap,
			timeLeftMs = isTimed and math.max(0, sim.sessionTimeLeft or -1) or -1,
			eventTimeMs = sim.time,
			flagColor = flagColor(sim.raceFlagType),
		},
		cars = cars,
	}
end

-- Open the persistent WebSocket (CSP reconnects automatically via `reconnect`).
local function ensureSocket()
	if socket then
		return
	end
	lastStatus = "connecting…"
	socket = web.socket(SERVER_WS, {}, function(_data)
		-- Server stream is one-way; nothing to read back.
	end, {
		encoding = "utf8",
		reconnect = true,
		onError = function(err)
			socketOpen = false
			lastError = tostring(err)
			lastStatus = "ws error"
		end,
		onClose = function(_reason)
			socketOpen = false
			lastStatus = "ws closed — reconnecting"
		end,
	})
	socketOpen = true
end

local function send()
	local ok, snapshot = pcall(collectSnapshot)
	if not ok then
		lastError = tostring(snapshot)
		lastStatus = "collect error"
		return
	end

	local sent = pcall(function()
		socket(JSON.stringify(snapshot))
	end)
	if sent then
		lastError = nil
		sentCount = sentCount + 1
		lastStatus = string.format("streaming (%d sent)", sentCount)
	end
end

-- ── App lifecycle ────────────────────────────────────────────────────────────
function script.update(dt)
	ensureSocket()
	timeSinceSend = timeSinceSend + dt
	if timeSinceSend >= SEND_INTERVAL then
		timeSinceSend = 0
		send()
	end
end

-- Small status window so the operator can confirm the bridge is alive.
function script.windowMain(dt)
	ui.text("F1 Graphics Bridge")
	ui.text("Target: " .. SERVER_WS)
	ui.text("Status: " .. lastStatus)
	if lastError then
		ui.textColored("Error: " .. lastError, rgbm(1, 0.4, 0.4, 1))
	end
end
