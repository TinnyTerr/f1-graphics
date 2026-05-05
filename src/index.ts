import type { ServerWebSocket } from "bun";
import { Logger } from "tslog";
import control from "./control.html";
import index from "./index.html";

// ── Types ──────────────────────────────────────────────────────────────────

type Flag =
	| "green"
	| "yellow"
	| "red"
	| "safety_car_end"
	| "safety_car"
	| "vsc";
type TimingMode = "full" | "lapOnly" | "names" | "top 3" | "hidden";
type LowerThirdType = "driver" | "fastest_lap" | "battle" | "multi";
type SessionType =
	| "race"
	| "qualifying"
	| "practice"
	| "stage"
	| "rally";

interface Driver {
	position: number;
	number: number;
	code: string;
	firstName: string;
	lastName: string;
	team: string;
	teamColor: string;
	gap: string;
	interval: string;
	bestLapTime: string;
	fastestLap: boolean;
	inPit: boolean;
	retired: boolean;
	class?: string;
	classColor?: string;
	stageTime?: string;
	penaltyTime?: string;
}

interface AppState {
	lap: number;
	totalLaps: number;
	sessionName: string;
	sessionType: SessionType;
	sessionTimeRemaining: string;
	flag: Flag;
	yellowSectors: number[];
	timingMode: TimingMode;
	lowerThird: {
		visible: boolean;
		type: LowerThirdType;
		primaryDriver: string;
		secondaryDriver: string;
		drivers: string[];
		title: string;
	};
	fastestLap: {
		visible: boolean;
		driverCode: string;
		time: string;
		lap: number;
	};
	raceControlMessage: {
		visible: boolean;
		text: string;
	};
	drivers: Driver[];
	replayActive: boolean;
	replayOverlay: boolean;
	replayOverlayPip: boolean;
}

// ── Initial data ───────────────────────────────────────────────────────────

const INITIAL_DRIVERS: Driver[] = [
	{
		position: 1,
		number: 1,
		code: "VER",
		firstName: "Max",
		lastName: "Verstappen",
		team: "Red Bull Racing",
		teamColor: "#3671C6",
		gap: "LEADER",
		interval: "---",
		bestLapTime: "1:29.456",
		fastestLap: false,
		inPit: false,
		retired: false,
	},
	{
		position: 2,
		number: 4,
		code: "NOR",
		firstName: "Lando",
		lastName: "Norris",
		team: "McLaren",
		teamColor: "#FF8000",
		gap: "+2.145",
		interval: "+2.145",
		bestLapTime: "1:29.567",
		fastestLap: true,
		inPit: false,
		retired: false,
	},
	{
		position: 3,
		number: 16,
		code: "LEC",
		firstName: "Charles",
		lastName: "Leclerc",
		team: "Ferrari",
		teamColor: "#E8002D",
		gap: "+5.891",
		interval: "+3.746",
		bestLapTime: "1:29.891",
		fastestLap: false,
		inPit: false,
		retired: false,
	},
	{
		position: 4,
		number: 44,
		code: "HAM",
		firstName: "Lewis",
		lastName: "Hamilton",
		team: "Ferrari",
		teamColor: "#E8002D",
		gap: "+12.345",
		interval: "+6.454",
		bestLapTime: "1:30.123",
		fastestLap: false,
		inPit: false,
		retired: false,
	},
	{
		position: 5,
		number: 63,
		code: "RUS",
		firstName: "George",
		lastName: "Russell",
		team: "Mercedes",
		teamColor: "#27F4D2",
		gap: "+15.678",
		interval: "+3.333",
		bestLapTime: "1:30.234",
		fastestLap: false,
		inPit: false,
		retired: false,
	},
	{
		position: 6,
		number: 55,
		code: "SAI",
		firstName: "Carlos",
		lastName: "Sainz",
		team: "Williams",
		teamColor: "#64C4FF",
		gap: "+20.123",
		interval: "+4.445",
		bestLapTime: "1:30.456",
		fastestLap: false,
		inPit: false,
		retired: false,
	},
	{
		position: 7,
		number: 14,
		code: "ALO",
		firstName: "Fernando",
		lastName: "Alonso",
		team: "Aston Martin",
		teamColor: "#358C75",
		gap: "+25.456",
		interval: "+5.333",
		bestLapTime: "1:30.567",
		fastestLap: false,
		inPit: false,
		retired: false,
	},
	{
		position: 8,
		number: 81,
		code: "PIA",
		firstName: "Oscar",
		lastName: "Piastri",
		team: "McLaren",
		teamColor: "#FF8000",
		gap: "+30.789",
		interval: "+5.333",
		bestLapTime: "1:30.678",
		fastestLap: false,
		inPit: false,
		retired: false,
	},
	{
		position: 9,
		number: 23,
		code: "ALB",
		firstName: "Alexander",
		lastName: "Albon",
		team: "Williams",
		teamColor: "#64C4FF",
		gap: "+35.123",
		interval: "+4.334",
		bestLapTime: "1:30.789",
		fastestLap: false,
		inPit: false,
		retired: false,
	},
	{
		position: 10,
		number: 10,
		code: "GAS",
		firstName: "Pierre",
		lastName: "Gasly",
		team: "Alpine",
		teamColor: "#FF87BC",
		gap: "+40.456",
		interval: "+5.333",
		bestLapTime: "1:30.900",
		fastestLap: false,
		inPit: false,
		retired: false,
	},
	{
		position: 11,
		number: 18,
		code: "STR",
		firstName: "Lance",
		lastName: "Stroll",
		team: "Aston Martin",
		teamColor: "#358C75",
		gap: "+45.789",
		interval: "+5.333",
		bestLapTime: "1:31.012",
		fastestLap: false,
		inPit: true,
		retired: false,
	},
	{
		position: 12,
		number: 31,
		code: "OCO",
		firstName: "Esteban",
		lastName: "Ocon",
		team: "Haas",
		teamColor: "#B6BABD",
		gap: "+50.123",
		interval: "+4.334",
		bestLapTime: "1:31.123",
		fastestLap: false,
		inPit: false,
		retired: false,
	},
	{
		position: 13,
		number: 27,
		code: "HUL",
		firstName: "Nico",
		lastName: "Hulkenberg",
		team: "Haas",
		teamColor: "#B6BABD",
		gap: "+55.456",
		interval: "+5.333",
		bestLapTime: "1:31.234",
		fastestLap: false,
		inPit: false,
		retired: false,
	},
	{
		position: 14,
		number: 22,
		code: "TSU",
		firstName: "Yuki",
		lastName: "Tsunoda",
		team: "RB",
		teamColor: "#6692FF",
		gap: "+1 LAP",
		interval: "+15.234",
		bestLapTime: "1:31.345",
		fastestLap: false,
		inPit: false,
		retired: false,
	},
	{
		position: 15,
		number: 3,
		code: "RIC",
		firstName: "Daniel",
		lastName: "Ricciardo",
		team: "RB",
		teamColor: "#6692FF",
		gap: "+1 LAP",
		interval: "+0.789",
		bestLapTime: "1:31.456",
		fastestLap: false,
		inPit: false,
		retired: false,
	},
	{
		position: 16,
		number: 77,
		code: "BOT",
		firstName: "Valtteri",
		lastName: "Bottas",
		team: "Kick Sauber",
		teamColor: "#52E252",
		gap: "+1 LAP",
		interval: "+12.345",
		bestLapTime: "1:31.567",
		fastestLap: false,
		inPit: false,
		retired: false,
	},
	{
		position: 17,
		number: 24,
		code: "ZHO",
		firstName: "Guanyu",
		lastName: "Zhou",
		team: "Kick Sauber",
		teamColor: "#52E252",
		gap: "+1 LAP",
		interval: "+3.456",
		bestLapTime: "1:31.678",
		fastestLap: false,
		inPit: false,
		retired: false,
	},
	{
		position: 18,
		number: 20,
		code: "MAG",
		firstName: "Kevin",
		lastName: "Magnussen",
		team: "Haas",
		teamColor: "#B6BABD",
		gap: "+2 LAPS",
		interval: "+45.678",
		bestLapTime: "1:31.789",
		fastestLap: false,
		inPit: false,
		retired: false,
	},
	{
		position: 19,
		number: 11,
		code: "PER",
		firstName: "Sergio",
		lastName: "Perez",
		team: "Red Bull Racing",
		teamColor: "#3671C6",
		gap: "+2 LAPS",
		interval: "+12.345",
		bestLapTime: "1:31.900",
		fastestLap: false,
		inPit: false,
		retired: false,
	},
	{
		position: 20,
		number: 2,
		code: "SAR",
		firstName: "Logan",
		lastName: "Sargeant",
		team: "Williams",
		teamColor: "#64C4FF",
		gap: "DNF",
		interval: "---",
		bestLapTime: "",
		fastestLap: false,
		inPit: false,
		retired: true,
	},
];

const INITIAL_STATE: AppState = {
	lap: 23,
	totalLaps: 58,
	sessionName: "BAHRAIN GRAND PRIX",
	sessionType: "race",
	sessionTimeRemaining: "",
	flag: "green",
	yellowSectors: [],
	timingMode: "full",
	lowerThird: {
		visible: false,
		type: "driver",
		primaryDriver: "VER",
		secondaryDriver: "NOR",
		drivers: [],
		title: "",
	},
	fastestLap: {
		visible: false,
		driverCode: "NOR",
		time: "1:29.456",
		lap: 18,
	},
	raceControlMessage: { visible: false, text: "" },
	drivers: INITIAL_DRIVERS,
	replayActive: false,
	replayOverlay: false,
	replayOverlayPip: false,
};

// ── Logger ─────────────────────────────────────────────────────────────────

const log = new Logger({
	name: "F1Graphics",
	type: process.env.LOG_FORMAT === "json" ? "json" : "pretty",
	minLevel: process.env.NODE_ENV === "production" ? 3 : 2,
});

// ── StateManager ───────────────────────────────────────────────────────────

class StateManager {
	private _state: AppState;
	private _listeners = new Set<(patch: Partial<AppState>) => void>();

	constructor(initial: AppState) {
		this._state = structuredClone(initial);
	}

	get state(): AppState {
		return this._state;
	}

	patch(update: Partial<AppState>): void {
		this._state = { ...this._state, ...update };
		log.debug("State patched", { keys: Object.keys(update).join(", ") });
		for (const fn of this._listeners) fn(update);
	}

	onChange(fn: (patch: Partial<AppState>) => void): () => void {
		this._listeners.add(fn);
		return () => this._listeners.delete(fn);
	}
}

// ── ClientManager ──────────────────────────────────────────────────────────

class ClientManager {
	private _clients = new Set<ServerWebSocket<unknown>>();

	connect(ws: ServerWebSocket<unknown>, fullState: AppState): void {
		this._clients.add(ws);
		ws.send(JSON.stringify({ type: "state", data: fullState }));
		log.info("WebSocket client connected", { total: this._clients.size });
	}

	disconnect(ws: ServerWebSocket<unknown>): void {
		this._clients.delete(ws);
		log.info("WebSocket client disconnected", {
			total: this._clients.size,
		});
	}

	broadcastPatch(patch: Partial<AppState>): void {
		if (this._clients.size === 0) return;
		const json = JSON.stringify({ type: "patch", data: patch });
		for (const client of this._clients) client.send(json);
		log.debug("Patch broadcast", {
			clients: this._clients.size,
			keys: Object.keys(patch).join(", "),
		});
	}

	get size(): number {
		return this._clients.size;
	}
}

// ── PersistenceManager ─────────────────────────────────────────────────────

class PersistenceManager {
	private _timer: ReturnType<typeof setTimeout> | null = null;

	constructor(private readonly filePath: string) {}

	async load(): Promise<AppState | null> {
		try {
			const file = Bun.file(this.filePath);
			if (!(await file.exists())) return null;
			const saved = (await file.json()) as AppState;
			log.info("State restored from disk", { path: this.filePath });
			return saved;
		} catch (err) {
			log.warn("Could not load saved state — using defaults", { err });
			return null;
		}
	}

	scheduleWrite(state: AppState): void {
		if (this._timer) clearTimeout(this._timer);
		this._timer = setTimeout(async () => {
			try {
				await Bun.write(this.filePath, JSON.stringify(state, null, 2));
				log.debug("State persisted to disk");
			} catch (err) {
				log.error("Failed to persist state", { err });
			}
		}, 500);
	}
}

// ── Replay ─────────────────────────────────────────────────────────────────

interface ReplayCar {
	number: number;
	code: string;
	firstName: string;
	lastName: string;
	team: string;
	teamColor: string;
	checkpoints: string[];
}

type ReplayEvent =
	| { time: string; flag: Flag }
	| { time: string; car: string; retired: boolean }
	| { time: string; car: string; inPit: boolean }
	| { time: string; replayOverlay: boolean }
	| { time: string; state: Partial<AppState> };

interface ReplaySchema {
	sessionName?: string;
	speedMultiplier?: number;
	cars: ReplayCar[];
	events?: ReplayEvent[];
}

function parseReplayTime(t: string): number {
	const [m, rest] = t.split(":");
	const [s, cs] = rest.split(".");
	return parseInt(m) * 60_000 + parseInt(s) * 1_000 + parseInt(cs) * 10;
}

function formatGapMs(ms: number): string {
	return `+${(ms / 1_000).toFixed(3)}`;
}

class ReplayManager {
	private _schema: ReplaySchema | null = null;
	private _timers: ReturnType<typeof setTimeout>[] = [];
	private _running = false;
	private _stateManager: StateManager | null = null;

	get stored(): boolean {
		return this._schema !== null;
	}

	get running(): boolean {
		return this._running;
	}

	store(schema: ReplaySchema): void {
		this._schema = schema;
		log.info("Replay schema stored", { cars: schema.cars.length });
	}

	start(stateManager: StateManager): void {
		if (!this._schema) throw new Error("No replay stored");
		this.stop();
		this._running = true;
		this._stateManager = stateManager;

		const schema = this._schema;
		const speed = schema.speedMultiplier ?? 1;

		const initialDrivers: Driver[] = schema.cars.map((car, i) => ({
			position: i + 1,
			number: car.number,
			code: car.code,
			firstName: car.firstName,
			lastName: car.lastName,
			team: car.team,
			teamColor: car.teamColor,
			gap: i === 0 ? "LEADER" : "---",
			interval: "---",
			bestLapTime: "",
			fastestLap: false,
			inPit: false,
			retired: false,
		}));

		stateManager.patch({
			sessionName: schema.sessionName ?? "REPLAY",
			flag: "green",
			drivers: initialDrivers,
		});
		stateManager.patch({ replayActive: true });

		type TLEvent =
			| { timeMs: number; type: "checkpoint"; carIdx: number; cpIdx: number }
			| { timeMs: number; type: "flag"; flag: Flag }
			| { timeMs: number; type: "car"; carIdx: number; patch: Partial<Pick<Driver, "retired" | "inPit">> }
			| { timeMs: number; type: "replayOverlay"; visible: boolean }
			| { timeMs: number; type: "state"; patch: Partial<AppState> };

		const timeline: TLEvent[] = [];

		for (let i = 0; i < schema.cars.length; i++) {
			for (let j = 0; j < schema.cars[i].checkpoints.length; j++) {
				timeline.push({
					timeMs: parseReplayTime(schema.cars[i].checkpoints[j]),
					type: "checkpoint",
					carIdx: i,
					cpIdx: j,
				});
			}
		}

		for (const ev of schema.events ?? []) {
			const timeMs = parseReplayTime(ev.time);
			if ("flag" in ev) {
				timeline.push({ timeMs, type: "flag", flag: ev.flag });
			} else if ("replayOverlay" in ev) {
				timeline.push({ timeMs, type: "replayOverlay", visible: ev.replayOverlay });
			} else if ("state" in ev) {
				timeline.push({ timeMs, type: "state", patch: ev.state });
			} else {
				const carIdx = schema.cars.findIndex((c) => c.code === ev.car);
				if (carIdx === -1) {
					log.warn("Replay event references unknown car code", { code: ev.car });
					continue;
				}
				const patch: Partial<Pick<Driver, "retired" | "inPit">> = {};
				if ("retired" in ev) patch.retired = ev.retired;
				if ("inPit" in ev) patch.inPit = ev.inPit;
				timeline.push({ timeMs, type: "car", carIdx, patch });
			}
		}

		timeline.sort((a, b) => a.timeMs - b.timeMs);

		const progress = schema.cars.map(() => ({ cpIdx: -1, timeMs: 0 }));
		const carOverrides: Partial<Pick<Driver, "retired" | "inPit">>[] = schema.cars.map(() => ({}));

		function gapBetween(behindIdx: number, aheadIdx: number): string {
			const b = progress[behindIdx];
			const a = progress[aheadIdx];
			if (b.cpIdx < 0) return "---";
			// Use the last checkpoint both cars have crossed
			const commonCp = Math.min(b.cpIdx, a.cpIdx);
			const aheadTime = parseReplayTime(schema.cars[aheadIdx].checkpoints[commonCp]);
			const behindTime = parseReplayTime(schema.cars[behindIdx].checkpoints[commonCp]);
			return formatGapMs(behindTime - aheadTime);
		}

		function buildDrivers(): Driver[] {
			const ranked = schema.cars
				.map((_, i) => i)
				.filter((i) => !carOverrides[i].retired)
				.sort((a, b) => {
					if (progress[b].cpIdx !== progress[a].cpIdx)
						return progress[b].cpIdx - progress[a].cpIdx;
					return progress[a].timeMs - progress[b].timeMs;
				});

			const retiredIdxs = schema.cars
				.map((_, i) => i)
				.filter((i) => carOverrides[i].retired);

			const leaderIdx = ranked[0];

			const activeDrivers = ranked.map((carIdx, pos) => {
				const p = progress[carIdx];
				let gap = "---";
				let interval = "---";

				if (p.cpIdx >= 0 && leaderIdx !== undefined) {
					gap = carIdx === leaderIdx ? "LEADER" : gapBetween(carIdx, leaderIdx);
					if (pos > 0) interval = gapBetween(carIdx, ranked[pos - 1]);
				}

				return {
					...initialDrivers[carIdx],
					...carOverrides[carIdx],
					position: pos + 1,
					gap,
					interval,
				};
			});

			const retiredDrivers = retiredIdxs.map((carIdx, i) => ({
				...initialDrivers[carIdx],
				...carOverrides[carIdx],
				position: ranked.length + i + 1,
				gap: "DNF",
				interval: "---",
			}));

			return [...activeDrivers, ...retiredDrivers];
		}

		for (const ev of timeline) {
			const timer = setTimeout(() => {
				if (!this._running) return;

				if (ev.type === "flag") {
					stateManager.patch({ flag: ev.flag });
					return;
				}

				if (ev.type === "replayOverlay") {
					stateManager.patch({ replayOverlay: ev.visible });
					return;
				}

				if (ev.type === "state") {
					stateManager.patch(ev.patch);
					return;
				}

				if (ev.type === "car") {
					Object.assign(carOverrides[ev.carIdx], ev.patch);
					stateManager.patch({ drivers: buildDrivers() });
					return;
				}

				progress[ev.carIdx] = { cpIdx: ev.cpIdx, timeMs: ev.timeMs };
				stateManager.patch({ drivers: buildDrivers() });
			}, ev.timeMs / speed);

			this._timers.push(timer);
		}

		if (timeline.length > 0) {
			const maxMs = timeline[timeline.length - 1].timeMs;
			this._timers.push(
				setTimeout(() => {
					this._running = false;
					if (this._stateManager) this._stateManager.patch({ replayActive: false });
					log.info("Replay complete");
				}, maxMs / speed + 500),
			);
		}

		log.info("Replay started", { events: timeline.length, speed });
	}

	stop(): void {
		for (const t of this._timers) clearTimeout(t);
		this._timers = [];
		this._running = false;
		if (this._stateManager) this._stateManager.patch({ replayActive: false });
	}
}

// ── Replay JSON Schema ─────────────────────────────────────────────────────

const REPLAY_JSON_SCHEMA = {
	$schema: "https://json-schema.org/draft/2020-12/schema",
	$id: "/api/replay/schema",
	title: "ReplaySchema",
	description: "F1 Graphics replay session definition",
	type: "object",
	required: ["cars"],
	additionalProperties: false,
	properties: {
		sessionName: {
			type: "string",
			description: "Displayed in the timing tower header",
			examples: ["F1 REPLAY"],
		},
		speedMultiplier: {
			type: "number",
			exclusiveMinimum: 0,
			default: 1,
			description: "Playback speed multiplier (e.g. 2 = twice real-time)",
		},
		cars: {
			type: "array",
			minItems: 1,
			description: "Cars in starting order (index 0 = initial P1)",
			items: {
				type: "object",
				required: ["number", "code", "firstName", "lastName", "team", "teamColor", "checkpoints"],
				additionalProperties: false,
				properties: {
					number: {
						type: "integer",
						minimum: 0,
						description: "Car number shown on the timing tower",
					},
					code: {
						type: "string",
						description: "Short identifier used to reference this car in events",
						examples: ["RB1", "MCL1"],
					},
					firstName: {
						type: "string",
						examples: ["Max", "Lando"],
					},
					lastName: {
						type: "string",
						examples: ["Verstappen", "Norris"],
					},
					team: {
						type: "string",
						examples: ["Red Bull Racing", "McLaren"],
					},
					teamColor: {
						type: "string",
						pattern: "^#[0-9A-Fa-f]{6}$",
						description: "Hex team colour for the timing bar",
						examples: ["#3671C6"],
					},
					checkpoints: {
						type: "array",
						description: "Absolute times from race start when this car crosses each timing point",
						items: {
							type: "string",
							pattern: "^\\d{2}:\\d{2}\\.\\d{2}$",
							description: "MM:SS.cs (centiseconds)",
							examples: ["00:20.07", "01:13.61"],
						},
					},
				},
			},
		},
		events: {
			type: "array",
			default: [],
			description: "Timed events that fire during playback",
			items: {
				oneOf: [
					{
						title: "FlagEvent",
						type: "object",
						required: ["time", "flag"],
						additionalProperties: false,
						properties: {
							time: {
								type: "string",
								pattern: "^\\d{2}:\\d{2}\\.\\d{2}$",
								description: "Absolute time from race start — MM:SS.cs",
							},
							flag: {
								type: "string",
								enum: ["green", "yellow", "red", "safety_car", "safety_car_end", "vsc", "vsc_end"],
							},
						},
					},
					{
						title: "RetiredEvent",
						type: "object",
						required: ["time", "car", "retired"],
						additionalProperties: false,
						properties: {
							time: {
								type: "string",
								pattern: "^\\d{2}:\\d{2}\\.\\d{2}$",
							},
							car: {
								type: "string",
								description: "Must match a cars[].code value",
							},
							retired: {
								type: "boolean",
								description: "true = DNF the car and move it to the bottom of the tower",
							},
						},
					},
					{
						title: "PitEvent",
						type: "object",
						required: ["time", "car", "inPit"],
						additionalProperties: false,
						properties: {
							time: {
								type: "string",
								pattern: "^\\d{2}:\\d{2}\\.\\d{2}$",
							},
							car: {
								type: "string",
								description: "Must match a cars[].code value",
							},
							inPit: {
								type: "boolean",
								description: "true = show PIT indicator; false = car has exited",
							},
						},
					},
					{
						title: "ReplayOverlayEvent",
						description: "Show or hide the REPLAY bug on the broadcast output",
						type: "object",
						required: ["time", "replayOverlay"],
						additionalProperties: false,
						properties: {
							time: {
								type: "string",
								pattern: "^\\d{2}:\\d{2}\\.\\d{2}$",
							},
							replayOverlay: {
								type: "boolean",
								description: "true = show the overlay; false = hide it",
							},
						},
					},
					{
						title: "StateEvent",
						description: "Apply any partial AppState patch — lap, totalLaps, timingMode, lowerThird, fastestLap, raceControlMessage, sessionName, flag, yellowSectors, etc.",
						type: "object",
						required: ["time", "state"],
						additionalProperties: false,
						properties: {
							time: {
								type: "string",
								pattern: "^\\d{2}:\\d{2}\\.\\d{2}$",
							},
							state: {
								type: "object",
								description: "Any subset of AppState fields to merge into the live state",
								properties: {
									lap: { type: "integer", minimum: 0 },
									totalLaps: { type: "integer", minimum: 0 },
									sessionName: { type: "string" },
									sessionType: { type: "string", enum: ["race", "qualifying", "practice", "stage", "rally"] },
							replayActive: { type: "boolean", description: "True while a race replay is playing back" },
									replayOverlay: { type: "boolean", description: "True while the REPLAY overlay bug is shown on screen" },
									sessionTimeRemaining: { type: "string" },
									flag: { type: "string", enum: ["green", "yellow", "red", "safety_car", "safety_car_end", "vsc", "vsc_end"] },
									yellowSectors: { type: "array", items: { type: "integer", enum: [1, 2, 3] } },
									timingMode: { type: "string", enum: ["full", "lapOnly", "names", "top 3", "hidden"] },
									lowerThird: {
										type: "object",
										properties: {
											visible: { type: "boolean" },
											type: { type: "string", enum: ["driver", "fastest_lap", "battle", "multi"] },
											primaryDriver: { type: "string" },
											secondaryDriver: { type: "string" },
											drivers: { type: "array", items: { type: "string" } },
											title: { type: "string" },
										},
									},
									fastestLap: {
										type: "object",
										properties: {
											visible: { type: "boolean" },
											driverCode: { type: "string" },
											time: { type: "string" },
											lap: { type: "integer" },
										},
									},
									raceControlMessage: {
										type: "object",
										properties: {
											visible: { type: "boolean" },
											text: { type: "string" },
										},
									},
								},
							},
						},
					},
				],
			},
		},
	},
} as const;

// ── ApiRouter ──────────────────────────────────────────────────────────────

const API_KEY = "f1graphics";

function jsonRes(data: unknown, status = 200): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}

class ApiRouter {
	constructor(
		private stateManager: StateManager,
		private clientManager: ClientManager,
		private replayManager: ReplayManager,
	) {}

	async handle(req: Request): Promise<Response> {
		if (req.headers.get("X-API-Key") !== API_KEY) {
			log.warn("Unauthorized API request", {
				path: new URL(req.url).pathname,
				ip: req.headers.get("x-forwarded-for") ?? "unknown",
			});
			return jsonRes({ error: "Unauthorized" }, 401);
		}

		const url = new URL(req.url);
		const path = url.pathname.slice("/api".length);
		const method = req.method;

		log.debug("API request", { method, path });

		try {
			return await this._route(req, path, method);
		} catch (err) {
			log.error("API handler error", { method, path, err });
			return jsonRes({ error: "Internal server error" }, 500);
		}
	}

	private async _route(
		req: Request,
		path: string,
		method: string,
	): Promise<Response> {
		// GET /api/health
		if (path === "/health" && method === "GET") {
			return jsonRes({
				ok: true,
				clients: this.clientManager.size,
				session: this.stateManager.state.sessionName,
				sessionType: this.stateManager.state.sessionType,
				lap: this.stateManager.state.lap,
				flag: this.stateManager.state.flag,
			});
		}

		// GET /api/state
		if (path === "/state" && method === "GET") {
			return jsonRes(this.stateManager.state);
		}

		// PATCH /api/state  { ...Partial<AppState> }
		if (path === "/state" && method === "PATCH") {
			const body = (await req.json()) as Partial<AppState>;
			this.stateManager.patch(body);
			log.info("API state update", {
				keys: Object.keys(body).join(", "),
			});
			return jsonRes({ ok: true });
		}

		// GET /api/drivers
		if (path === "/drivers" && method === "GET") {
			return jsonRes(this.stateManager.state.drivers);
		}

		// PATCH /api/drivers/:code  { ...Partial<Driver> }
		const driverCodeMatch = path.match(/^\/drivers\/([A-Z0-9]{2,4})$/);
		if (driverCodeMatch && method === "PATCH") {
			const code = driverCodeMatch[1];
			const patch = (await req.json()) as Partial<Driver>;
			const found = this.stateManager.state.drivers.some(
				(d) => d.code === code,
			);
			if (!found) return jsonRes({ error: "Driver not found" }, 404);
			const drivers = this.stateManager.state.drivers.map((d) =>
				d.code === code ? { ...d, ...patch } : d,
			);
			this.stateManager.patch({ drivers });
			log.info("API driver update", {
				code,
				keys: Object.keys(patch).join(", "),
			});
			return jsonRes({ ok: true });
		}

		// POST /api/drivers/swap  { posA: number, posB: number }
		if (path === "/drivers/swap" && method === "POST") {
			const { posA, posB } = (await req.json()) as {
				posA: number;
				posB: number;
			};
			const drivers = this.stateManager.state.drivers.map((d) => {
				if (d.position === posA) return { ...d, position: posB };
				if (d.position === posB) return { ...d, position: posA };
				return d;
			});
			this.stateManager.patch({ drivers });
			log.info("API position swap", { posA, posB });
			return jsonRes({ ok: true });
		}

		// POST /api/state/reset
		if (path === "/state/reset" && method === "POST") {
			this.stateManager.patch(INITIAL_STATE);
			log.info("State reset to defaults via API");
			return jsonRes({ ok: true });
		}

		// GET /api/replay/schema
		if (path === "/replay/schema" && method === "GET") {
			return jsonRes(REPLAY_JSON_SCHEMA);
		}

		// POST /api/replay  { ...ReplaySchema }
		if (path === "/replay" && method === "POST") {
			const schema = (await req.json()) as ReplaySchema;
			this.replayManager.store(schema);
			return jsonRes({ ok: true });
		}

		// POST /api/replay/start
		if (path === "/replay/start" && method === "POST") {
			if (!this.replayManager.stored)
				return jsonRes({ error: "No replay stored" }, 400);
			this.replayManager.start(this.stateManager);
			return jsonRes({ ok: true });
		}

		// POST /api/replay/stop
		if (path === "/replay/stop" && method === "POST") {
			this.replayManager.stop();
			return jsonRes({ ok: true });
		}

		// GET /api/replay/status
		if (path === "/replay/status" && method === "GET") {
			return jsonRes({
				stored: this.replayManager.stored,
				running: this.replayManager.running,
			});
		}

		return jsonRes({ error: "Not found" }, 404);
	}
}

// ── Bootstrap ──────────────────────────────────────────────────────────────

const persistence = new PersistenceManager(".cache/state.json");
const saved = await persistence.load();

const stateManager = new StateManager(saved ?? INITIAL_STATE);
const clientManager = new ClientManager();
const replayManager = new ReplayManager();
const apiRouter = new ApiRouter(stateManager, clientManager, replayManager);

stateManager.onChange((patch) => {
	clientManager.broadcastPatch(patch);
	persistence.scheduleWrite(stateManager.state);
});

const PORT = Number(process.env.PORT ?? 3000);

const server = Bun.serve({
	port: PORT,
	routes: {
		"/": index,
		"/control": control,
	},
	async fetch(req, server) {
		const url = new URL(req.url);

		if (url.pathname === "/ws") {
			if (server.upgrade(req)) return;
			return new Response("WebSocket upgrade failed", { status: 400 });
		}

		if (url.pathname.startsWith("/api/")) {
			return apiRouter.handle(req);
		}
	},
	websocket: {
		open(ws) {
			clientManager.connect(ws, stateManager.state);
		},
		message(_ws, message) {
			try {
				const msg = JSON.parse(message as string);
				if (msg.type === "update") {
					stateManager.patch(msg.data as Partial<AppState>);
				}
			} catch (err) {
				log.warn("Invalid WebSocket message", { err });
			}
		},
		close(ws) {
			clientManager.disconnect(ws);
		},
	},
	development: process.env.NODE_ENV !== "production" && {
		hmr: true,
		console: true,
		chromeDevToolsAutomaticWorkspaceFolders: true
	},
});

log.info("F1 Graphics server started", {
	overlay: server.url.toString(),
	control: `${server.url}control`,
	api: `${server.url}api/state`,
	apiKey: API_KEY,
});
