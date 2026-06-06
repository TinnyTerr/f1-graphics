import { useCallback, useEffect, useRef, useState } from "react";
import type {
	AppState,
	DeepPartial,
	Driver,
	DriverStatus,
	RaceControlMessage,
	TrackStatus,
} from "../../shared/types";

// ── LMU wire types ────────────────────────────────────────────────────────────

interface LmuStandingsBody {
	bestLapTime: number;
	carClass: string;
	carNumber: string;
	driverName: string;
	finishStatus: string;
	fullTeamName: string;
	gamePhase: string;
	inGarageStall: boolean;
	lapsBehindLeader: number;
	lapsCompleted: number;
	lastLapTime: number;
	penalties: number;
	pitstops: number;
	pitting: boolean;
	player: boolean;
	position: number;
	slotID: number;
	timeBehindLeader: number;
	timeBehindNext: number;
	vehicleFilename: string;
	vehicleName: string;
	[key: string]: unknown;
}

interface LmuSessionInfo {
	ambientTemp: number;
	currentEventTime: number;
	endEventTime: number;
	gameMode: string;
	gamePhase: number;
	inRealtime: boolean;
	lapDistance: number;
	numberOfVehicles: number;
	playerName: string;
	raceCompletion: { timeCompletion: number };
	raining: number;
	sectorFlag: string[];
	session: string;
	startEventTime: number;
	trackName: string;
	trackTemp: number;
	yellowFlagState: string;
	[key: string]: unknown;
}

interface LmuOverlayState {
	eventType: string;
	leagueName: string;
	leagueLogoType: string;
	primaryOverlays: {
		checkeredFlag: boolean;
		fullCourseYellow: boolean;
		greenFlag: boolean;
		redFlag: boolean;
		safetyCar: boolean;
		yellowFlag: boolean;
	} | null;
	uiFlagStatus: {
		checkered: boolean;
		green: boolean;
		red: boolean;
		yellow: boolean;
	} | null;
	raceControlMessage: string;
	selectedClassFilter: string;
	visibleClasses: string[];
	towerDataOverlays: Record<string, boolean>;
	[key: string]: unknown;
}

interface LmuVehicle {
	id: string;
	classes: string[];
	fullTeam: string;
	manufacturer: string;
	number: string;
	team: string;
	drivers: { name: string; nationality: string; skill: string }[];
	[key: string]: unknown;
}

// ── Mapping helpers ────────────────────────────────────────────────────────────

const CLASS_COLOURS: Record<string, string> = {
	Hyper: "#e10600",
	LMH: "#e10600",
	LMP2: "#0067ff",
	LMGT3: "#00c853",
	GT3: "#00c853",
	GTE: "#ffd700",
};

function driverCode(fullName: string): string {
	const parts = fullName.trim().split(/\s+/);
	const last = parts[parts.length - 1] ?? fullName;
	return last.slice(0, 3).toUpperCase().padEnd(3, "X");
}

function formatLapTime(seconds: number): string | null {
	if (seconds <= 0) return null;
	const m = Math.floor(seconds / 60);
	const s = seconds % 60;
	return `${m}:${s.toFixed(3).padStart(6, "0")}`;
}

function formatGap(seconds: number, isLeader: boolean): string {
	if (isLeader) return "LEADER";
	if (seconds < 0) return "---";
	return `+${seconds.toFixed(3)}`;
}

function formatTimeRemaining(current: number, end: number): string | null {
	const remaining = end - current;
	if (remaining <= 0) return null;
	const h = Math.floor(remaining / 3600);
	const m = Math.floor((remaining % 3600) / 60);
	const s = Math.floor(remaining % 60);
	if (h > 0)
		return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
	return `${m}:${s.toString().padStart(2, "0")}`;
}

function sessionType(lmuSession: string): AppState["session"]["type"] {
	const s = lmuSession.toLowerCase();
	if (s.includes("race") && !s.includes("timed")) return "laps";
	return "timed";
}

function overlayStateToTrackStatus(overlay: LmuOverlayState): TrackStatus {
	const p = overlay.primaryOverlays;
	const u = overlay.uiFlagStatus;
	if (!p && !u) return "green";
	if (p?.redFlag || u?.red) return "red";
	if (p?.safetyCar) return "safety_car";
	if (p?.fullCourseYellow || p?.yellowFlag || u?.yellow) return "yellow";
	if (p?.checkeredFlag || u?.checkered) return "chequered";
	return "green";
}

function sessionInfoToTrackStatus(info: LmuSessionInfo): TrackStatus {
	const yf = info.yellowFlagState;
	if (yf === "DOUBLE_YELLOW") return "double_yellow";
	// CAUTION / CAUTION_LAPS / CAUTION_VEL = active yellow; PENDING = imminent; YELLOW = local; RESUME = clearing
	if (
		yf === "PENDING" ||
		yf === "CAUTION" ||
		yf === "CAUTION_LAPS" ||
		yf === "CAUTION_VEL" ||
		yf === "YELLOW" ||
		yf === "RESUME"
	)
		return "yellow";
	// gamePhase 6 = FCY
	if (info.gamePhase === 6) return "yellow";
	// Sector flags are local (single-post) yellows — not a full-course condition
	return "green";
}

function classColor(carClass: string, teamName: string): string {
	if (CLASS_COLOURS[carClass]) return CLASS_COLOURS[carClass];
	let h = 0;
	for (let i = 0; i < teamName.length; i++)
		h = (h * 31 + teamName.charCodeAt(i)) | 0;
	return `hsl(${(h >>> 0) % 360}, 65%, 52%)`;
}

function standingsToDrivers(
	bodies: LmuStandingsBody[],
	vehicleMap: Map<string, LmuVehicle>,
): { drivers: Driver[]; classNames: string[] } {
	// Sort reliably: more laps = better; within same laps, smaller timeBehindLeader = better
	// LMU position field is often unreliable mid-session
	const seenSlots = new Set<number>();
	const valid = bodies.filter((b) => {
		if (!b.driverName?.trim()) return false;
		if (seenSlots.has(b.slotID)) return false;
		seenSlots.add(b.slotID);
		return true;
	});
	valid.sort((a, b) => {
		if (b.lapsCompleted !== a.lapsCompleted)
			return b.lapsCompleted - a.lapsCompleted;
		if (a.timeBehindLeader !== b.timeBehindLeader)
			return a.timeBehindLeader - b.timeBehindLeader;
		return a.position - b.position;
	});

	// Collect unique class names in order of first appearance
	const classNames: string[] = [];
	for (const b of valid) {
		if (b.carClass && !classNames.includes(b.carClass))
			classNames.push(b.carClass);
	}

	// Track per-class state for computing classGap/classInterval
	const classLeaderTime: Record<string, number> = {};
	const classPrevTime: Record<string, number> = {};
	const classPos: Record<string, number> = {};

	const drivers: Driver[] = valid.map((b, overallIdx) => {
		const vehicle = vehicleMap.get(b.vehicleFilename);
		const parts = b.driverName.trim().split(/\s+/);
		const firstName = parts.slice(0, -1).join(" ") || "";
		const lastName = parts[parts.length - 1] || b.driverName;
		const code = driverCode(b.driverName);
		const colour = classColor(b.carClass, b.fullTeamName);
		const isLeader = overallIdx === 0;
		const cls = b.carClass || "";

		// Class-relative stats
		const pos = (classPos[cls] ?? 0) + 1;
		classPos[cls] = pos;
		const isClassLeader = pos === 1;

		let cGap: string;
		let cInterval: string;
		if (isClassLeader) {
			classLeaderTime[cls] = b.timeBehindLeader;
			classPrevTime[cls] = b.timeBehindLeader;
			cGap = "LEADER";
			cInterval = "---";
		} else {
			const gapToClassLeader =
				b.timeBehindLeader - (classLeaderTime[cls] ?? 0);
			const gapToPrev = b.timeBehindLeader - (classPrevTime[cls] ?? 0);
			classPrevTime[cls] = b.timeBehindLeader;
			cGap = formatGap(Math.max(0, gapToClassLeader), false);
			cInterval = formatGap(Math.max(0, gapToPrev), false);
		}

		let status: DriverStatus = "racing";
		if (b.pitting || b.inGarageStall) status = "pit_in";
		if (b.finishStatus === "FSTAT_DNF") status = "dnf";
		if (b.finishStatus === "FSTAT_DQ") status = "dsq";

		return {
			position: overallIdx + 1,
			code,
			number: Number(b.carNumber) || b.slotID,
			firstName,
			lastName,
			teamName: vehicle?.fullTeam ?? b.fullTeamName,
			teamColour: colour,
			tyre: "medium" as const,
			tyreAge: 0,
			tyreIsNew: true,
			gap: formatGap(b.timeBehindLeader, isLeader),
			interval: isLeader ? "---" : formatGap(b.timeBehindNext, false),
			lastLap: formatLapTime(b.lastLapTime),
			fastestLap: formatLapTime(b.bestLapTime),
			isFastestLap: false,
			sectors: [
				{ time: null, status: "grey" as const },
				{ time: null, status: "grey" as const },
				{ time: null, status: "grey" as const },
			],
			drs: "off" as const,
			status,
			pitStops: b.pitstops,
			positionChange: 0,
			penalties: b.penalties > 0 ? [{ type: "S&G", active: true }] : [],
			inFight: null,
			class: cls || undefined,
			classColor: cls ? colour : undefined,
			classPosition: pos,
			classGap: cGap,
			classInterval: cInterval,
		};
	});

	return { drivers, classNames };
}

// ── Recording helpers ──────────────────────────────────────────────────────────

function formatCheckpointTime(totalSeconds: number): string {
	const m = Math.floor(totalSeconds / 60);
	const s = Math.floor(totalSeconds % 60);
	const cs = Math.floor((totalSeconds % 1) * 100);
	return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}.${cs.toString().padStart(2, "0")}`;
}

interface RecordingDriverInfo {
	code: string;
	number: number;
	firstName: string;
	lastName: string;
	teamName: string;
	teamColour: string;
	class?: string;
	classColor?: string;
}

interface RecordingState {
	sessionName: string;
	driverInfo: Map<number, RecordingDriverInfo>;
	driverCheckpoints: Map<number, string[]>;
	startEventTime: number;
	lastCheckpointEventTime: number;
}

// ── Log ────────────────────────────────────────────────────────────────────────

interface LmuLogEntry {
	id: number;
	ts: number;
	level: "debug" | "info" | "warn" | "error";
	source: string;
	summary: string;
	detail?: string;
}

let _counter = 0;

// ── Styles ─────────────────────────────────────────────────────────────────────

const inp: React.CSSProperties = {
	background: "#1e1e1e",
	border: "1px solid #333",
	borderRadius: 4,
	color: "#ddd",
	fontSize: 12,
	padding: "5px 8px",
	fontFamily: "Titillium Web, Arial, sans-serif",
	outline: "none",
	boxSizing: "border-box",
};

const btn = (
	active: boolean,
	bg = "#252525",
	activeBg = "#fff",
): React.CSSProperties => ({
	padding: "7px 13px",
	border: "none",
	borderRadius: 5,
	background: active ? activeBg : bg,
	color: active ? "#111" : "#bbb",
	fontFamily: "Titillium Web, Arial, sans-serif",
	fontSize: 12,
	fontWeight: 700,
	letterSpacing: "0.06em",
	cursor: "pointer",
});

const LEVEL_COLOUR: Record<LmuLogEntry["level"], string> = {
	debug: "#555",
	info: "#4477ff",
	warn: "#FF8800",
	error: "#CC0000",
};

function Panel({
	title,
	children,
}: {
	title: string;
	children: React.ReactNode;
}) {
	return (
		<div
			style={{
				background: "#181818",
				borderRadius: 8,
				padding: "12px 14px",
				border: "1px solid #272727",
			}}
		>
			<div
				style={{
					fontSize: 10,
					fontWeight: 700,
					letterSpacing: "0.12em",
					color: "#555",
					marginBottom: 10,
					textTransform: "uppercase",
				}}
			>
				{title}
			</div>
			{children}
		</div>
	);
}

// ── Track status priority (lower index = higher severity) ────────────────────

const TRACK_STATUS_PRIORITY: TrackStatus[] = [
	"red",
	"safety_car",
	"safety_car_ending",
	"vsc",
	"vsc_ending",
	"double_yellow",
	"yellow",
	"chequered",
	"green",
];

function mostSevereTrackStatus(...statuses: TrackStatus[]): TrackStatus {
	let best = TRACK_STATUS_PRIORITY.length - 1;
	for (const s of statuses) {
		const idx = TRACK_STATUS_PRIORITY.indexOf(s);
		if (idx !== -1 && idx < best) best = idx;
	}
	return TRACK_STATUS_PRIORITY[best] ?? "green";
}

// ── Component ─────────────────────────────────────────────────────────────────

const API_KEY = "f1graphics";
const DEFAULT_LMU_WS = "ws://localhost:6398/websocket/controlpanel";
const DEFAULT_LMU_HTTP = "http://localhost:6397";

async function apiGet(path: string, lmuBase?: string) {
	const suffix =
		lmuBase && lmuBase !== DEFAULT_LMU_HTTP
			? `?base=${encodeURIComponent(lmuBase)}`
			: "";
	return fetch(`/api${path}${suffix}`, {
		headers: { "X-API-Key": API_KEY },
	});
}

export function LmuPanel({
	state,
	send,
}: {
	state: AppState;
	send: (p: DeepPartial<AppState>) => void;
}) {
	const [connected, setConnected] = useState(false);
	const [autoApply, setAutoApply] = useState(true);
	const [logs, setLogs] = useState<LmuLogEntry[]>([]);
	const [paused, setPaused] = useState(false);
	const [overlayState, setOverlayState] = useState<LmuOverlayState | null>(
		null,
	);
	const [sessionInfo, setSessionInfo] = useState<LmuSessionInfo | null>(null);
	const sessionInfoRef = useRef<LmuSessionInfo | null>(null);
	sessionInfoRef.current = sessionInfo;
	const [driverCount, setDriverCount] = useState(0);

	// Proxy options
	const [lmuWsUrl, setLmuWsUrl] = useState(DEFAULT_LMU_WS);
	const [lmuHttpBase, setLmuHttpBase] = useState(DEFAULT_LMU_HTTP);
	const [pollIntervalMs, setPollIntervalMs] = useState(3000);
	const lmuWsUrlRef = useRef(lmuWsUrl);
	const lmuHttpBaseRef = useRef(lmuHttpBase);
	lmuWsUrlRef.current = lmuWsUrl;
	lmuHttpBaseRef.current = lmuHttpBase;

	// Rate limiting
	const [standingsMinIntervalMs, setStandingsMinIntervalMs] = useState(0);
	const [perDriverMinIntervalMs, setPerDriverMinIntervalMs] = useState(0);
	const standingsMinIntervalRef = useRef(0);
	const perDriverMinIntervalRef = useRef(0);
	const lastStandingsApply = useRef(0);
	const lastDriverApply = useRef<Map<number, number>>(new Map());
	standingsMinIntervalRef.current = standingsMinIntervalMs;
	perDriverMinIntervalRef.current = perDriverMinIntervalMs;

	// Recording
	const [isRecording, setIsRecording] = useState(false);
	const [recordingStats, setRecordingStats] = useState({
		drivers: 0,
		checkpoints: 0,
	});
	const isRecordingRef = useRef(false);
	const recordingRef = useRef<RecordingState | null>(null);

	const wsRef = useRef<WebSocket | null>(null);
	const vehicleMap = useRef<Map<string, LmuVehicle>>(new Map());
	const autoApplyRef = useRef(autoApply);
	const pausedRef = useRef(paused);
	// Track status per source — combined status is the most severe across all three
	const trackStatusSources = useRef<{
		standings: TrackStatus;
		sessionInfo: TrackStatus;
		overlay: TrackStatus;
	}>({
		standings: "green",
		sessionInfo: "green",
		overlay: "green",
	});
	autoApplyRef.current = autoApply;
	pausedRef.current = paused;
	const bottomRef = useRef<HTMLDivElement>(null);

	const addLog = useCallback(
		(
			level: LmuLogEntry["level"],
			source: string,
			summary: string,
			detail?: string,
		) => {
			if (pausedRef.current) return;
			const entry: LmuLogEntry = {
				id: ++_counter,
				ts: Date.now(),
				level,
				source,
				summary,
				detail,
			};
			if (level === "warn" || level === "error") {
				console.warn("[LMU]", source, summary, detail ?? "");
			} else {
				console.debug("[LMU]", source, summary);
			}
			setLogs((prev) => [...prev.slice(-299), entry]);
		},
		[],
	);

	const applyPatch = useCallback(
		(patch: DeepPartial<AppState>, description: string) => {
			if (!autoApplyRef.current) return;
			addLog("debug", "apply", description);
			send(patch);
		},
		[send, addLog],
	);

	// Fetch vehicle map for enriching standings data
	const fetchVehicles = useCallback(async () => {
		try {
			const res = await apiGet("/lmu/vehicles", lmuHttpBaseRef.current);
			if (!res.ok) {
				addLog("warn", "http", `getAllVehicles returned ${res.status}`);
				return;
			}
			const vehicles = (await res.json()) as LmuVehicle[];
			vehicleMap.current.clear();
			for (const v of vehicles) vehicleMap.current.set(v.id, v);
			addLog(
				"info",
				"http",
				`Vehicle map loaded`,
				`${vehicles.length} vehicles`,
			);
		} catch (err) {
			addLog("warn", "http", `getAllVehicles fetch failed: ${err}`);
		}
	}, [addLog]);

	// Poll overlay state for flags and session info
	const pollOverlayState = useCallback(async () => {
		try {
			const res = await apiGet(
				"/lmu/overlay-state",
				lmuHttpBaseRef.current,
			);
			if (!res.ok) {
				addLog("warn", "poll", `overlay-state returned ${res.status}`);
				return;
			}
			const data = (await res.json()) as LmuOverlayState | null;
			setOverlayState(data ?? null);

			trackStatusSources.current.overlay = data
				? overlayStateToTrackStatus(data)
				: "green";
			const trackStatus = mostSevereTrackStatus(
				...(Object.values(trackStatusSources.current) as TrackStatus[]),
			);
			const patch: DeepPartial<AppState> = { trackStatus };

			// Race control message
			if (data?.raceControlMessage) {
				const rcMsg: RaceControlMessage = {
					id: `lmu-rc-${Date.now()}`,
					source: "race_control",
					message: data.raceControlMessage,
					priority: "info",
					timestamp: Date.now(),
				};
				// Only patch if message differs
				patch.raceControl = [rcMsg];
				addLog(
					"info",
					"poll",
					`Race control: "${data.raceControlMessage}"`,
				);
			}

			patch.trackStatus = trackStatus;
			applyPatch(patch, `trackStatus=${trackStatus} from overlay flags`);
		} catch (err) {
			addLog("warn", "poll", `overlay-state poll failed: ${err}`);
		}
	}, [addLog, applyPatch]);

	// Handle incoming LMU WebSocket packets
	const handlePacket = useCallback(
		(msg: unknown) => {
			if (typeof msg !== "object" || msg === null || !("type" in msg)) {
				addLog(
					"warn",
					"ws",
					`Unrecognised message format`,
					JSON.stringify(msg).slice(0, 120),
				);
				return;
			}

			const packet = msg as { type: string; body: unknown };

			switch (packet.type) {
				case "standings": {
					const bodies = packet.body as LmuStandingsBody[];
					if (!Array.isArray(bodies)) {
						addLog("warn", "standings", "body is not an array");
						break;
					}

					// ── Recording: time-based checkpoints using timeBehindLeader ──
					if (isRecordingRef.current && recordingRef.current) {
						const rec = recordingRef.current;
						const currentEventTime =
							sessionInfoRef.current?.currentEventTime ?? -1;

						// Register new drivers
						for (const b of bodies) {
							if (!b.driverName?.trim()) continue;
							if (!rec.driverInfo.has(b.slotID)) {
								const vehicle = vehicleMap.current.get(
									b.vehicleFilename,
								);
								const parts = b.driverName.trim().split(/\s+/);
								const firstName =
									parts.slice(0, -1).join(" ") || "";
								const lastName =
									parts[parts.length - 1] || b.driverName;
								rec.driverInfo.set(b.slotID, {
									code: driverCode(b.driverName),
									number: Number(b.carNumber) || b.slotID,
									firstName,
									lastName,
									teamName:
										vehicle?.fullTeam ?? b.fullTeamName,
									teamColour: classColor(
										b.carClass,
										b.fullTeamName,
									),
									class: b.carClass || undefined,
									classColor: b.carClass
										? classColor(b.carClass, b.fullTeamName)
										: undefined,
								});
								rec.driverCheckpoints.set(b.slotID, []);
							}
						}

						// Record a checkpoint every 10 game-seconds
						const CHECKPOINT_INTERVAL = 10;
						const elapsed =
							currentEventTime >= 0
								? currentEventTime - rec.startEventTime
								: -1;
						if (
							elapsed >= 0 &&
							currentEventTime - rec.lastCheckpointEventTime >=
								CHECKPOINT_INTERVAL
						) {
							rec.lastCheckpointEventTime = currentEventTime;
							for (const b of bodies) {
								if (!b.driverName?.trim()) continue;
								const cpTime =
									elapsed + (b.timeBehindLeader ?? 0);
								rec.driverCheckpoints
									.get(b.slotID)
									?.push(formatCheckpointTime(cpTime));
							}
							const totalCps = Array.from(
								rec.driverCheckpoints.values(),
							).reduce((n, cps) => n + cps.length, 0);
							setRecordingStats({
								drivers: rec.driverInfo.size,
								checkpoints: totalCps,
							});
						} else {
							setRecordingStats((s) =>
								s.drivers === rec.driverInfo.size
									? s
									: { ...s, drivers: rec.driverInfo.size },
							);
						}
					}

					// ── Global rate limit ──
					const now = Date.now();
					if (
						standingsMinIntervalRef.current > 0 &&
						now - lastStandingsApply.current <
							standingsMinIntervalRef.current
					) {
						addLog(
							"debug",
							"ratelimit",
							`standings apply skipped (global ${standingsMinIntervalRef.current}ms)`,
						);
						break;
					}
					lastStandingsApply.current = now;

					// ── Per-driver rate limit ──
					let applyBodies = bodies;
					if (perDriverMinIntervalRef.current > 0) {
						applyBodies = bodies.filter((b) => {
							const last =
								lastDriverApply.current.get(b.slotID) ?? 0;
							if (now - last < perDriverMinIntervalRef.current)
								return false;
							lastDriverApply.current.set(b.slotID, now);
							return true;
						});
						const skipped = bodies.length - applyBodies.length;
						if (skipped > 0) {
							addLog(
								"debug",
								"ratelimit",
								`${skipped}/${bodies.length} driver(s) throttled (per-driver ${perDriverMinIntervalRef.current}ms)`,
							);
						}
					}

					if (applyBodies.length === 0) break;

					setDriverCount(bodies.length);
					const { drivers, classNames } = standingsToDrivers(
						applyBodies,
						vehicleMap.current,
					);
					addLog(
						"debug",
						"standings",
						`${drivers.length} drivers, ${classNames.length} classes, P1 gamePhase=${bodies[0]?.gamePhase ?? "?"}`,
					);

					// Derive track status from standings gamePhase string
					const gp = bodies[0]?.gamePhase ?? "";
					trackStatusSources.current.standings =
						gpStringToTrackStatus(gp);
					const trackFromStandings = mostSevereTrackStatus(
						...(Object.values(
							trackStatusSources.current,
						) as TrackStatus[]),
					);

					// Build updated classes array, preserving any existing driverLimit overrides
					const existingClasses = state.classes;
					const updatedClasses = classNames.map((name) => {
						const existing = existingClasses.find(
							(c) => c.name === name,
						);
						return {
							name,
							color:
								CLASS_COLOURS[name] ??
								existing?.color ??
								"#888",
							driverLimit: existing?.driverLimit ?? 0,
						};
					});

					applyPatch(
						{
							drivers,
							trackStatus: trackFromStandings,
							classes: updatedClasses,
						},
						`standings → ${drivers.length} drivers, trackStatus=${trackFromStandings} (src: standings=${trackStatusSources.current.standings}), classes=[${classNames.join(",")}]`,
					);
					break;
				}

				case "standingsHistory": {
					addLog(
						"debug",
						"standingsHistory",
						"Received — not applied to state",
					);
					break;
				}

				case "sessionInfo": {
					const info = packet.body as LmuSessionInfo;
					setSessionInfo(info);

					const type = sessionType(info.session ?? "");
					const timeRemaining = formatTimeRemaining(
						info.currentEventTime,
						info.endEventTime,
					);
					trackStatusSources.current.sessionInfo =
						sessionInfoToTrackStatus(info);
					const trackStatus = mostSevereTrackStatus(
						...(Object.values(
							trackStatusSources.current,
						) as TrackStatus[]),
					);

					const patch: DeepPartial<AppState> = {
						session: {
							name: info.trackName ?? "",
							type,
							timeRemaining,
							clockStartedAt: null,
							clockTotalMs: null,
							// LMU doesn't provide lap/totalLaps — null them so timed races
							// don't inherit stale values from the initial state.
							lap: null,
							totalLaps: null,
						},
						trackStatus,
					};

					addLog(
						"info",
						"sessionInfo",
						`session=${info.session} track=${info.trackName} yellowFlagState=${info.yellowFlagState} sectorFlags=${info.sectorFlag?.join(",") ?? "?"}`,
					);

					// Warn on unknown sectorFlag values
					for (const f of info.sectorFlag ?? []) {
						if (
							f !== "GREEN" &&
							f !== "YELLOW" &&
							f !== "DOUBLE_YELLOW" &&
							f !== "BLUE" &&
							f !== "RED" &&
							f !== "CHEQUERED" &&
							f !== "CHECKERED" &&
							f !== "UNKNOWN" &&
							f !== "NONE"
						) {
							addLog(
								"warn",
								"sessionInfo",
								`Unknown sectorFlag value: "${f}"`,
							);
						}
					}

					applyPatch(
						patch,
						`sessionInfo → session=${info.session}, trackStatus=${trackStatus}, remaining=${timeRemaining ?? "n/a"}`,
					);
					break;
				}

				default: {
					addLog(
						"warn",
						"ws",
						`Unknown LMU packet type: "${packet.type}"`,
						JSON.stringify(packet).slice(0, 200),
					);
					break;
				}
			}
		},
		[addLog, applyPatch, state.classes],
	);

	const connect = useCallback(() => {
		if (wsRef.current) {
			wsRef.current.close();
			wsRef.current = null;
		}
		const wsUrl = `ws://${location.host}/lmu-ws?url=${encodeURIComponent(lmuWsUrlRef.current)}&origin=${encodeURIComponent(lmuHttpBaseRef.current)}`;
		addLog("info", "ws", `Connecting via proxy → ${lmuWsUrlRef.current}`);

		const ws = new WebSocket(wsUrl);
		wsRef.current = ws;

		ws.onopen = () => {
			setConnected(true);
			addLog("info", "ws", "Connected to LMU telemetry");
			fetchVehicles();
		};

		ws.onmessage = (e) => {
			try {
				const msg = JSON.parse(e.data as string);
				handlePacket(msg);
			} catch (err) {
				addLog("error", "ws", `Parse error: ${err}`);
			}
		};

		ws.onclose = (ev) => {
			setConnected(false);
			addLog("warn", "ws", `Disconnected (code=${ev.code})`);
		};

		ws.onerror = () => {
			addLog("error", "ws", "WebSocket error");
		};
	}, [addLog, fetchVehicles, handlePacket]);

	const disconnect = useCallback(() => {
		wsRef.current?.close();
		wsRef.current = null;
		setConnected(false);
		addLog("info", "ws", "Disconnected by user");
	}, [addLog]);

	const startRecording = useCallback(() => {
		const startEventTime = sessionInfoRef.current?.currentEventTime ?? 0;
		recordingRef.current = {
			sessionName: sessionInfoRef.current?.trackName ?? "LMU Session",
			driverInfo: new Map(),
			driverCheckpoints: new Map(),
			startEventTime,
			lastCheckpointEventTime: startEventTime,
		};
		isRecordingRef.current = true;
		setIsRecording(true);
		setRecordingStats({ drivers: 0, checkpoints: 0 });
		addLog(
			"info",
			"record",
			`Recording started (session: ${sessionInfoRef.current?.trackName ?? "unknown"}, t=${startEventTime}s)`,
		);
	}, [addLog]);

	const stopRecording = useCallback(() => {
		isRecordingRef.current = false;
		setIsRecording(false);
		addLog("info", "record", "Recording stopped");
	}, [addLog]);

	const exportReplay = useCallback(() => {
		const rec = recordingRef.current;
		if (!rec || rec.driverInfo.size === 0) {
			addLog("warn", "record", "Nothing to export");
			return;
		}
		const parseTs = (t: string): number => {
			const [m, rest] = t.split(":");
			const [s, cs] = (rest ?? "0.0").split(".");
			return (
				parseInt(m ?? "0", 10) * 60 +
				parseInt(s ?? "0", 10) +
				parseInt(cs ?? "0", 10) / 100
			);
		};
		const cars = Array.from(rec.driverInfo.entries())
			.sort(([aId], [bId]) => {
				const aCps = rec.driverCheckpoints.get(aId) ?? [];
				const bCps = rec.driverCheckpoints.get(bId) ?? [];
				const aLast = aCps[aCps.length - 1];
				const bLast = bCps[bCps.length - 1];
				if (!aLast && !bLast) return 0;
				if (!aLast) return 1;
				if (!bLast) return -1;
				return parseTs(aLast) - parseTs(bLast);
			})
			.map(([slotID, info]) => ({
				number: info.number,
				code: info.code,
				firstName: info.firstName,
				lastName: info.lastName,
				teamName: info.teamName,
				teamColour: info.teamColour,
				...(info.class
					? { class: info.class, classColor: info.classColor }
					: {}),
				checkpoints: rec.driverCheckpoints.get(slotID) ?? [],
			}));
		const schema = { sessionName: rec.sessionName, cars };
		const blob = new Blob([JSON.stringify(schema, null, 2)], {
			type: "application/json",
		});
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = `lmu-replay-${rec.sessionName.replace(/\s+/g, "-").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.json`;
		a.click();
		URL.revokeObjectURL(url);
		const totalCps = cars.reduce((n, c) => n + c.checkpoints.length, 0);
		addLog(
			"info",
			"record",
			`Exported: ${cars.length} cars, ${totalCps} checkpoints`,
		);
	}, [addLog]);

	// Restart polling when connected state or interval changes
	useEffect(() => {
		if (!connected) return;
		pollOverlayState();
		const id = setInterval(pollOverlayState, pollIntervalMs);
		return () => clearInterval(id);
	}, [connected, pollIntervalMs, pollOverlayState]);

	// Auto-scroll log
	useEffect(() => {
		if (!paused) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
	}, [paused]);

	// Cleanup on unmount
	useEffect(() => {
		return () => {
			wsRef.current?.close();
		};
	}, []);

	function fmt(ts: number): string {
		const d = new Date(ts);
		return `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}:${d.getSeconds().toString().padStart(2, "0")}.${d.getMilliseconds().toString().padStart(3, "0")}`;
	}

	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				gap: 12,
				height: "calc(100vh - 120px)",
				overflowY: "auto",
			}}
		>
			{/* Row 1: Connection + State */}
			<div
				style={{
					display: "grid",
					gridTemplateColumns: "1fr 1fr",
					gap: 12,
				}}
			>
				<Panel title="LMU Connection">
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 8,
						}}
					>
						<div
							style={{
								display: "flex",
								gap: 6,
								alignItems: "center",
							}}
						>
							{!connected ? (
								<button
									type="button"
									style={btn(false, "#1e2a4a", "#4477ff")}
									onClick={connect}
								>
									CONNECT
								</button>
							) : (
								<button
									type="button"
									style={btn(false, "#2a1a1a", "#CC0000")}
									onClick={disconnect}
								>
									DISCONNECT
								</button>
							)}
							<div
								style={{
									width: 7,
									height: 7,
									borderRadius: "50%",
									background: connected ? "#00C853" : "#444",
									flexShrink: 0,
								}}
							/>
							<span
								style={{
									fontSize: 11,
									color: connected ? "#00C853" : "#555",
								}}
							>
								{connected ? "LIVE" : "OFFLINE"}
							</span>
						</div>
						<div
							style={{
								borderTop: "1px solid #1e1e1e",
								paddingTop: 8,
								display: "flex",
								flexDirection: "column",
								gap: 6,
							}}
						>
							<label style={{ fontSize: 10, color: "#555" }}>
								WS URL
								<input
									style={{
										...inp,
										width: "100%",
										marginTop: 3,
									}}
									value={lmuWsUrl}
									onChange={(e) =>
										setLmuWsUrl(e.target.value)
									}
									disabled={connected}
									spellCheck={false}
								/>
							</label>
							<label style={{ fontSize: 10, color: "#555" }}>
								HTTP BASE
								<input
									style={{
										...inp,
										width: "100%",
										marginTop: 3,
									}}
									value={lmuHttpBase}
									onChange={(e) =>
										setLmuHttpBase(e.target.value)
									}
									disabled={connected}
									spellCheck={false}
								/>
							</label>
							<label style={{ fontSize: 10, color: "#555" }}>
								POLL INTERVAL (ms)
								<input
									style={{
										...inp,
										width: "100%",
										marginTop: 3,
									}}
									type="number"
									min={500}
									max={30000}
									step={500}
									value={pollIntervalMs}
									onChange={(e) =>
										setPollIntervalMs(
											Math.max(
												500,
												Number(e.target.value),
											),
										)
									}
								/>
							</label>
						</div>
					</div>
				</Panel>

				<Panel title="LMU State">
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 6,
						}}
					>
						<div
							style={{
								display: "flex",
								justifyContent: "space-between",
								alignItems: "center",
							}}
						>
							<span style={{ fontSize: 11, color: "#555" }}>
								AUTO-APPLY TO STATE
							</span>
							<button
								type="button"
								style={btn(autoApply, "#1a1a1a", "#00C853")}
								onClick={() => setAutoApply((x) => !x)}
							>
								{autoApply ? "ON" : "OFF"}
							</button>
						</div>
						<div
							style={{
								fontSize: 11,
								color: "#444",
								borderTop: "1px solid #1e1e1e",
								paddingTop: 6,
							}}
						>
							<div>
								Track:{" "}
								<span style={{ color: "#aaa" }}>
									{overlayState
										? overlayStateToTrackStatus(
												overlayState,
											)
										: "—"}
								</span>
							</div>
							<div>
								Session:{" "}
								<span style={{ color: "#aaa" }}>
									{sessionInfo?.session ?? "—"}
								</span>
							</div>
							<div>
								Track name:{" "}
								<span style={{ color: "#aaa" }}>
									{sessionInfo?.trackName ?? "—"}
								</span>
							</div>
							<div>
								Drivers:{" "}
								<span style={{ color: "#aaa" }}>
									{driverCount || "—"}
								</span>
							</div>
							<div>
								Yellow state:{" "}
								<span style={{ color: "#FF8800" }}>
									{sessionInfo?.yellowFlagState ?? "—"}
								</span>
							</div>
							{sessionInfo?.sectorFlag && (
								<div>
									Sector flags:{" "}
									{sessionInfo.sectorFlag
										.map((f, i) => ({ f, i }))
										.map(({ f, i }) => (
											<span
												key={`sector-${i}`}
												style={{
													color:
														f === "YELLOW"
															? "#FFD700"
															: f ===
																	"DOUBLE_YELLOW"
																? "#FF8800"
																: "#444",
													marginRight: 4,
													fontSize: 10,
												}}
											>
												S{i + 1}:{f}
											</span>
										))}
								</div>
							)}
						</div>
					</div>
				</Panel>
			</div>

			{/* Row 2: Rate Limits + Recording */}
			<div
				style={{
					display: "grid",
					gridTemplateColumns: "1fr 1fr",
					gap: 12,
				}}
			>
				<Panel title="Rate Limits">
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 8,
						}}
					>
						<div
							style={{
								fontSize: 10,
								color: "#444",
								marginBottom: 2,
							}}
						>
							0 = disabled (pass through all updates)
						</div>
						<label style={{ fontSize: 10, color: "#555" }}>
							GLOBAL MIN INTERVAL (ms)
							<div
								style={{
									fontSize: 9,
									color: "#333",
									marginBottom: 3,
								}}
							>
								Min ms between full standings applies
							</div>
							<input
								style={{ ...inp, width: "100%", marginTop: 3 }}
								type="number"
								min={0}
								max={5000}
								step={50}
								value={standingsMinIntervalMs}
								onChange={(e) =>
									setStandingsMinIntervalMs(
										Math.max(0, Number(e.target.value)),
									)
								}
							/>
						</label>
						<label style={{ fontSize: 10, color: "#555" }}>
							PER-DRIVER MIN INTERVAL (ms)
							<div
								style={{
									fontSize: 9,
									color: "#333",
									marginBottom: 3,
								}}
							>
								Min ms before re-applying an individual driver's
								data
							</div>
							<input
								style={{ ...inp, width: "100%", marginTop: 3 }}
								type="number"
								min={0}
								max={10000}
								step={100}
								value={perDriverMinIntervalMs}
								onChange={(e) =>
									setPerDriverMinIntervalMs(
										Math.max(0, Number(e.target.value)),
									)
								}
							/>
						</label>
					</div>
				</Panel>

				<Panel title="Recording">
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 8,
						}}
					>
						<div style={{ fontSize: 10, color: "#444" }}>
							Records lap completions from live LMU data and
							exports a replay JSON file.
						</div>
						<div
							style={{
								display: "flex",
								gap: 6,
								alignItems: "center",
							}}
						>
							{!isRecording ? (
								<button
									type="button"
									style={btn(false, "#1a2a1a", "#00C853")}
									onClick={startRecording}
									disabled={!connected}
								>
									● REC
								</button>
							) : (
								<button
									type="button"
									style={btn(false, "#2a1a1a", "#CC0000")}
									onClick={stopRecording}
								>
									■ STOP
								</button>
							)}
							<div
								style={{
									width: 7,
									height: 7,
									borderRadius: "50%",
									background: isRecording
										? "#CC0000"
										: "#444",
									flexShrink: 0,
								}}
							/>
							<span
								style={{
									fontSize: 11,
									color: isRecording ? "#CC0000" : "#555",
								}}
							>
								{isRecording ? "RECORDING" : "IDLE"}
							</span>
						</div>
						{recordingRef.current && (
							<div
								style={{
									fontSize: 11,
									color: "#444",
									borderTop: "1px solid #1e1e1e",
									paddingTop: 6,
								}}
							>
								<div>
									Session:{" "}
									<span style={{ color: "#aaa" }}>
										{recordingRef.current.sessionName}
									</span>
								</div>
								<div>
									Drivers seen:{" "}
									<span style={{ color: "#aaa" }}>
										{recordingStats.drivers}
									</span>
								</div>
								<div>
									Checkpoints:{" "}
									<span style={{ color: "#aaa" }}>
										{recordingStats.checkpoints}
									</span>
								</div>
							</div>
						)}
						<button
							type="button"
							style={{
								...btn(false, "#1e2a3a", "#4477ff"),
								opacity:
									recordingStats.checkpoints === 0 ? 0.4 : 1,
							}}
							onClick={exportReplay}
							disabled={recordingStats.checkpoints === 0}
						>
							↓ EXPORT REPLAY JSON
						</button>
					</div>
				</Panel>
			</div>

			{/* Log */}
			<Panel title={`LMU Log (${logs.length})`}>
				<div
					style={{
						display: "flex",
						gap: 8,
						marginBottom: 8,
						alignItems: "center",
					}}
				>
					<button
						type="button"
						style={{
							padding: "4px 10px",
							border: "none",
							borderRadius: 4,
							background: paused ? "#2a1a1a" : "#1a2a1a",
							color: paused ? "#FF8800" : "#00C853",
							fontFamily: "Titillium Web, Arial, sans-serif",
							fontSize: 11,
							fontWeight: 700,
							cursor: "pointer",
						}}
						onClick={() => setPaused((x) => !x)}
					>
						{paused ? "▶ RESUME" : "⏸ PAUSE"}
					</button>
					<button
						type="button"
						style={{
							padding: "4px 10px",
							border: "none",
							borderRadius: 4,
							background: "#2a1a1a",
							color: "#ff6666",
							fontFamily: "Titillium Web, Arial, sans-serif",
							fontSize: 11,
							fontWeight: 700,
							cursor: "pointer",
						}}
						onClick={() => setLogs([])}
					>
						CLR
					</button>
					<button
						type="button"
						style={{
							padding: "4px 10px",
							border: "none",
							borderRadius: 4,
							background: "#1e2a1a",
							color: "#88bb88",
							fontFamily: "Titillium Web, Arial, sans-serif",
							fontSize: 11,
							fontWeight: 700,
							cursor: "pointer",
						}}
						onClick={fetchVehicles}
						disabled={!connected}
					>
						REFRESH VEHICLES
					</button>
				</div>
				<div
					style={{
						height: "calc(100vh - 560px)",
						minHeight: 120,
						overflowY: "auto",
						background: "#0f0f0f",
						borderRadius: 6,
						border: "1px solid #1a1a1a",
						fontFamily: "monospace",
					}}
				>
					{logs.map((e) => (
						<div
							key={e.id}
							style={{
								display: "flex",
								gap: 8,
								alignItems: "baseline",
								padding: "3px 10px",
								borderBottom: "1px solid #111",
								fontSize: 10,
							}}
						>
							<span style={{ color: "#444", flexShrink: 0 }}>
								{fmt(e.ts)}
							</span>
							<span
								style={{
									color: LEVEL_COLOUR[
										e.level as LmuLogEntry["level"]
									],
									fontWeight: 700,
									width: 36,
									flexShrink: 0,
								}}
							>
								{e.level.toUpperCase()}
							</span>
							<span
								style={{
									color: "#4477ff",
									width: 90,
									flexShrink: 0,
								}}
							>
								{e.source}
							</span>
							<span
								style={{
									color: "#bbb",
									overflow: "hidden",
									whiteSpace: "nowrap",
									textOverflow: "ellipsis",
								}}
							>
								{e.summary}
							</span>
							{e.detail && (
								<span
									style={{
										color: "#555",
										overflow: "hidden",
										whiteSpace: "nowrap",
										textOverflow: "ellipsis",
									}}
								>
									· {e.detail}
								</span>
							)}
						</div>
					))}
					<div ref={bottomRef} />
				</div>
			</Panel>
		</div>
	);
}

// Maps LMU standings gamePhase string to TrackStatus
function gpStringToTrackStatus(gp: string): TrackStatus {
	switch (gp) {
		case "GREEN":
			return "green";
		case "YELLOW":
		case "FULL_COURSE_YELLOW":
		case "FCY":
			return "yellow";
		case "RED":
			return "red";
		case "SAFETY_CAR":
			return "safety_car";
		case "SAFETY_CAR_ENDING":
		case "SAFETY_CAR_IN_THIS_LAP":
			return "safety_car_ending";
		case "VSC":
			return "vsc";
		case "VSC_ENDING":
			return "vsc_ending";
		case "CHECKERED":
		case "CHEQUERED":
			return "chequered";
		default:
			// Unknown gamePhase — treat as green but log
			if (gp && gp !== "") {
				console.warn("[LMU] Unknown gamePhase string:", gp);
			}
			return "green";
	}
}
