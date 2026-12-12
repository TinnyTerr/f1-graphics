// Shared types used by both overlay and control panel

// Connector status payloads — pure type files, safe in the browser bundle
import type { AcStatus } from "../../server/external/ac-types";
import type { LmuStatus } from "../../server/external/lmu-types";
import type { OpenF1Status } from "../../server/external/openf1-types";
import type { UdpStatus } from "../../server/external/udp-types";

/**
 * Bumped whenever the shape of AppState changes incompatibly. Persisted state
 * and recorded replay files both carry it, and are migrated forward on load —
 * see src/server/state/migrate.ts.
 */
export const APP_STATE_VERSION = 6;

export interface AppState {
	schemaVersion: number;

	// ── Race data (fed by connectors or the operator) ───────────────────────
	session: SessionInfo;
	drivers: Driver[];
	trackStatus: TrackStatus;
	safetyCar: SafetyCarState;
	pitLane: Record<string, PitEntry>;
	championship: ChampionshipState;
	raceControl: RaceControlMessage[];
	classes: ClassState;
	/** Live track-map telemetry. Presentation options live in graphics.trackMap. */
	trackMap: TrackMapData;

	// ── Broadcast-visible overlay state (operator-owned) ────────────────────
	graphics: GraphicsFlags;

	// ── Replay playback engine status (server-owned, not a graphic) ─────────
	replay: ReplayPlayback;
}

export interface ClassState {
	list: RaceClass[];
	/** null = show all classes; string = only this class. */
	filter: string | null;
	/**
	 * Driver rating tiers (Bronze/Silver/Gold/Platinum in most GT categories).
	 * Orthogonal to `list`: a class is what the car is, a level is who may
	 * drive it, so the same class is routinely split across several levels.
	 */
	levels: DriverLevel[];
	/** null = show all levels; string = only drivers of this level. */
	levelFilter: string | null;
}

export interface DriverLevel {
	name: string;
	/** 1–3 character badge shown on tower rows, e.g. "BRZ". */
	short: string;
	color: string;
}

/** Seed tiers offered by the control panel — the FIA/SRO driver categories. */
export const DEFAULT_DRIVER_LEVELS: DriverLevel[] = [
	{ name: "Platinum", short: "PLT", color: "#D6E4F0" },
	{ name: "Gold", short: "GLD", color: "#E8B923" },
	{ name: "Silver", short: "SLV", color: "#A8A9AD" },
	{ name: "Bronze", short: "BRZ", color: "#C87533" },
];

export interface TrackMapData {
	/** Mini-sector flags, 0-based; values match TrackStatus keys. */
	miniSectorFlags: string[];
	/** Driver code → 0–1 fraction along the track path. */
	driverPositions: Record<string, number>;
}

export interface RaceClass {
	name: string;
	color: string;
	driverLimit: number; // 0 = unlimited
}

export interface SessionInfo {
	name: string;
	type: "laps" | "timed";
	round: number;
	lap: number | null;
	totalLaps: number | null;
	timeRemaining: string | null;
	clockStartedAt: number | null;
	clockTotalMs: number | null;
	circuitKey: string;
	sessionSegment: "Q1" | "Q2" | "Q3" | null;
	isFinalLap: boolean;
}

export interface Driver {
	position: number;
	code: string;
	number: number;
	firstName: string;
	lastName: string;
	teamName: string;
	teamColour: string;
	tyre: TyreCompound;
	tyreAge: number;
	tyreIsNew: boolean;
	gap: string;
	interval: string;
	lastLap: string | null;
	fastestLap: string | null;
	isFastestLap: boolean;
	sectors: SectorTime[];
	drs: "available" | "active" | "off";
	status: DriverStatus;
	pitStops: number;
	positionChange: number;
	penalties: Penalty[];
	inFight: string | null;
	// Multi-class fields (optional — only populated when class data is available)
	class?: string;
	classColor?: string;
	classPosition?: number; // rank within class
	classGap?: string; // gap to class leader
	classInterval?: string; // gap to car ahead in same class
	// Driver rating tier (see ClassState.levels) — optional for the same reason.
	level?: string; // level name, matched against ClassState.levels
	levelColor?: string; // resolved colour; falls back to the level definition
	levelPosition?: number; // rank within class + level
}

export type DriverStatus =
	| "racing"
	| "pit_in"
	| "pit_out"
	| "out"
	| "dnf"
	| "dns"
	| "dsq";
export type TyreCompound = "soft" | "medium" | "hard" | "inter" | "wet";

export interface SectorTime {
	time: string | null;
	status: "purple" | "green" | "yellow" | "white" | "grey";
}

export interface Penalty {
	type: string;
	active: boolean;
}

export interface PitEntry {
	driverCode: string;
	entryTime: number;
	exitTime: number | null;
	stopTime: number | null;
	tyreChange: TyreCompound;
	tyreIsNew: boolean;
}

export type TrackStatus =
	| "green"
	| "yellow"
	| "fcy"
	| "vsc"
	| "vsc_ending"
	| "safety_car"
	| "safety_car_ending"
	| "red"
	| "chequered";

export interface SafetyCarState {
	deployed: boolean;
	type: "sc" | "vsc" | null;
	ending: boolean;
}

export interface ChampionshipState {
	visible: boolean;
	wdc: ChampionshipEntry[];
	wcc: ChampionshipEntry[];
}

export interface ChampionshipEntry {
	name: string;
	colour: string;
	points: number;
}

/**
 * Everything broadcast-visible. Each overlay owns a named sub-object rather
 * than a prefixed slice of one flat bag, so a control-panel tab and the overlay
 * component it drives read the same subtree.
 */
export type GraphicsTheme = "f1-2021" | "apex";

export const GRAPHICS_THEMES: {
	id: GraphicsTheme;
	label: string;
	desc: string;
}[] = [
	{
		id: "f1-2021",
		label: "2021 F1 ERA",
		desc: "Classic 2018–2021 F1 World Feed broadcast tower (white rank chips, curved top-right corner, F1 red accents)",
	},
	{
		id: "apex",
		label: "APEX MODERN",
		desc: "High-contrast carbon-obsidian broadcast graphics with condensed telemetry typography",
	},
];

export interface GraphicsFlags {
	theme: GraphicsTheme;
	series: Series;
	// Manual override for the session-type label in the tower header
	// (e.g. "HYPERPOLE"). null/undefined = auto-derive from the session name.
	sessionLabel?: string | null;
	lowerThird: LowerThirdConfig | null;
	popoutsEnabled: boolean;
	livePiP: boolean;
	tower: TowerConfig;
	trackMap: TrackMapConfig;
	onboard: OnboardConfig;
	/**
	 * The on-air REPLAY bug — an operator-triggered graphic shown while replay
	 * footage is on the programme feed. Deliberately independent of whether the
	 * replay *engine* is playing a recording back (see AppState.replay): the two
	 * were previously one flag, so playing back a recording blanked every other
	 * overlay.
	 */
	replayBug: ReplayBugConfig;
}

export interface TowerConfig {
	mode: TowerMode;
	layout: TowerLayout;
	scroll: boolean;
	scrollInterval: number; // ms between auto-advances
	scrollWindowSize: number; // rows per page (0 = fill visible area)
	pinnedRows: number; // always-visible top rows
	scrollPage: number; // current manual page (used when scroll=false)
	/**
	 * How the timing tower orders rows and chooses the value column,
	 * independent of whether the session ends on laps or a countdown clock
	 * (`SessionInfo.type`):
	 * - `distance` — track position decides the order (races, including timed
	 *   endurance races), so rows sort by `position` and the value column
	 *   follows `mode` (gap/interval/…).
	 * - `laptime` — best lap decides the order (practice/qualifying), so rows
	 *   sort by fastest lap and the value column shows lap times.
	 */
	ranking: TowerRanking;
	/** How a row identifies its driver: three-letter code, car number, or both. */
	driverIdent: DriverIdent;
	/** Show the driver's rating-tier badge on each row. */
	showLevels: boolean;
	/**
	 * Show a single (local/sector) yellow on the tower header. Course-wide
	 * statuses — FCY, SC, VSC, red — always show; only the local yellow is
	 * optional, because on some feeds it flickers.
	 */
	showLocalYellow: boolean;
}

export type TowerLayout = "mixed" | "per_class" | "per_level";
export type TowerRanking = "distance" | "laptime";
export type DriverIdent = "code" | "number" | "both";

export interface TrackMapConfig {
	visible: boolean;
	svg: string | null;
	size: number;
	driverDots: boolean;
	showCodes: boolean;
	sectorOffset: number; // rotate which sector index is physically "first"
}

export interface OnboardConfig {
	/** Manually selected driver codes; `active` highlights them in the tower. */
	drivers: string[];
	active: boolean;
	/** Which driver's onboard PiP extends from the tower (null = none). */
	pipDriver: string | null;
}

export interface ReplayBugConfig {
	visible: boolean;
	label: string;
	subLabel: string | null;
}

export type TowerMode =
	| "gap"
	| "interval"
	| "tyres"
	| "positions"
	| "pitStops"
	| "names"
	| "mini_header"
	| "mini_tower"
	| "header"
	| "hidden";

export interface LowerThirdConfig {
	type: "simple" | "battle" | "sector" | "lap" | "history" | "podium";
	drivers: string[];
}

export interface RaceControlMessage {
	id: string;
	source: "race_control" | "stewards" | "race_director" | "fia";
	message: string;
	priority: "info" | "warning" | "critical";
	timestamp: number;
}

/**
 * Replay *engine* status — owned by the server, reported to the control panel.
 * Not a graphic: showing the on-air REPLAY bug is graphics.replayBug.
 */
export interface ReplayPlayback {
	/** A recording is loaded and currently playing back. */
	playing: boolean;
	/** A replay file has been uploaded and is ready to start. */
	loaded: boolean;
	/** The recorder is capturing state changes right now. */
	recording: boolean;
	/** Events captured so far by the recorder. */
	recordedEvents: number;
	speedMultiplier: number;
	currentTimeMs: number;
	durationMs: number;
}

// External connector statuses, pushed over the main WebSocket whenever they
// change (replaces per-panel HTTP polling)
export interface ExternalStatusData {
	lmu: LmuStatus;
	openf1: OpenF1Status;
	udp: UdpStatus[];
	ac: AcStatus;
}

// Typed wire protocol
export type ServerMessage =
	| { type: "state"; data: AppState }
	| { type: "patch"; data: DeepPartial<AppState> }
	| { type: "event"; data: GraphicEvent }
	| { type: "external"; data: ExternalStatusData };

export type ClientMessage =
	| { type: "update"; data: DeepPartial<AppState> }
	| { type: "action"; data: GraphicAction };

// Fire-and-forget events — do not mutate AppState
export type GraphicEvent =
	| { kind: "fastest_lap"; driver: string; time: string; prev: string }
	| {
			kind: "overtake";
			driver: string;
			newPosition: number;
			turn?: string;
			overtaken?: string;
	  }
	| { kind: "pit_in"; driver: string }
	| {
			kind: "pit_out";
			driver: string;
			stopTime: string;
			tyre: TyreCompound;
			isNew: boolean;
	  }
	| { kind: "dnf"; driver: string; reason: string }
	| { kind: "penalty"; driver: string; penalty: string }
	| { kind: "sector_purple"; driver: string; sector: 1 | 2 | 3 }
	| { kind: "radio"; driver: string; duration: number; text?: string };

export type GraphicAction = { type: "dismiss_notification"; id: string };

export type DeepPartial<T> = T extends object
	? { [K in keyof T]?: DeepPartial<T[K]> }
	: T;

// ── Series branding ──────────────────────────────────────────────────────────

export type Series = "F1" | "F2" | "F3";

export const SERIES_ACCENT: Record<Series, string> = {
	F1: "#E8002D",
	F2: "#0067FF",
	F3: "#C0C0C0",
};

export const SERIES_LABEL: Record<Series, string> = {
	F1: "FORMULA 1",
	F2: "FORMULA 2",
	F3: "FORMULA 3",
};

// ── Tower accent colour by track status ──────────────────────────────────────

export const TRACK_STATUS_ACCENT: Record<TrackStatus, string> = {
	green: "#00cd00",
	yellow: "#ffd700",
	fcy: "#ffd700",
	vsc: "#ffd700",
	vsc_ending: "#ffd700",
	safety_car: "#ffd700",
	safety_car_ending: "#ffd700",
	red: "#e8002d",
	chequered: "#ffffff",
};

export const TRACK_STATUS_LABEL: Record<TrackStatus, string> = {
	green: "GREEN FLAG",
	yellow: "YELLOW FLAG",
	fcy: "FULL COURSE YELLOW",
	vsc: "VSC",
	vsc_ending: "VSC ENDING",
	safety_car: "SAFETY CAR",
	safety_car_ending: "SAFETY CAR IN THIS LAP",
	red: "RED FLAG",
	chequered: "CHEQUERED FLAG",
};

/**
 * Short forms for the 135px-wide mini tower, where the full labels either wrap
 * or run past the panel edge ("SAFETY CAR IN THIS LAP" is nearly three times
 * the available width).
 */
export const TRACK_STATUS_LABEL_SHORT: Record<TrackStatus, string> = {
	green: "GREEN",
	yellow: "YELLOW",
	fcy: "FCY",
	vsc: "VSC",
	vsc_ending: "VSC ENDING",
	safety_car: "SAFETY CAR",
	safety_car_ending: "SC ENDING",
	red: "RED FLAG",
	chequered: "CHEQUERED",
};

// Source styles for race control messages
export const RC_SOURCE_STYLES: Record<
	RaceControlMessage["source"],
	{ bg: string; border: string; colour: string; label: string }
> = {
	race_control: {
		bg: "#04081E",
		border: "#17264F",
		colour: "#4477ff",
		label: "RACE CONTROL",
	},
	stewards: {
		bg: "#1E0C04",
		border: "#44230F",
		colour: "#FF8800",
		label: "STEWARDS",
	},
	race_director: {
		bg: "#041404",
		border: "#0D3A13",
		colour: "#22CC44",
		label: "RACE DIRECTOR",
	},
	fia: {
		bg: "#14041E",
		border: "#2C1349",
		colour: "#9944ff",
		label: "FIA",
	},
};
