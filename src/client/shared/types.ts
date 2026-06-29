// Shared types used by both overlay and control panel

// Connector status payloads — pure type files, safe in the browser bundle
import type { AcStatus } from "../../server/external/ac-types";
import type { LmuStatus } from "../../server/external/lmu-types";
import type { OpenF1Status } from "../../server/external/openf1-types";
import type { UdpStatus } from "../../server/external/udp-types";

export interface AppState {
	session: SessionInfo;
	drivers: Driver[];
	trackStatus: TrackStatus;
	safetyCar: SafetyCarState;
	pitLane: Record<string, PitEntry>;
	championship: ChampionshipState;
	graphics: GraphicsFlags;
	replay: ReplayStatus;
	raceControl: RaceControlMessage[];
	// Multi-class racing
	classes: RaceClass[];
	classFilter: string | null; // null = show all; string = only this class
	// Track map mini-sector flags — indexed 0-based, values match TrackStatus keys
	miniSectorFlags: string[];
	// Track map driver positions — code → 0–1 fraction along the path
	driverTrackPositions: Record<string, number>;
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

export interface GraphicsFlags {
	series: Series;
	timingTowerMode: TowerMode;
	// Manual override for the session-type label in the tower header
	// (e.g. "HYPERPOLE"). null/undefined = auto-derive from the session name.
	sessionLabel?: string | null;
	lowerThird: LowerThirdConfig | null;
	popoutsEnabled: boolean;
	trackMap: boolean;
	trackMapSvg: string | null;
	trackMapSize: number;
	trackMapDriverDots: boolean;
	trackMapShowCodes: boolean;
	trackMapSectorOffset: number; // rotate which sector index is physically "first"
	tyreOverlay: boolean;
	replayMode: boolean;
	livePiP: boolean;
	// Layout / class
	timingTowerLayout: "mixed" | "per_class";
	// Scroll
	timingTowerScroll: boolean;
	timingTowerScrollInterval: number; // ms between auto-advances
	timingTowerScrollWindowSize: number; // rows per page (0 = fill visible area)
	timingTowerPinnedRows: number; // always-visible top rows
	timingTowerScrollPage: number; // current manual page (used when scroll=false)
	// Timed session sort
	timedSortMode: "position" | "laptime" | "gap";
	// On Board — manually selected driver codes; escActive highlights these in the tower
	escDrivers: string[];
	escActive: boolean;
	// Which driver's onboard PiP to extend from the tower (null = no PiP)
	escPiPDriver: string | null;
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

export interface ReplayStatus {
	active: boolean;
	label: string;
	subLabel: string | null;
	speedMultiplier: number;
	currentTimeMs: number;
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
	| { type: "replay"; data: ReplayStatus }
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

// Source styles for race control messages
export const RC_SOURCE_STYLES: Record<
	RaceControlMessage["source"],
	{ bg: string; border: string; colour: string; label: string }
> = {
	race_control: {
		bg: "rgba(4,8,30,0.96)",
		border: "rgba(80,120,255,0.25)",
		colour: "#4477ff",
		label: "RACE CONTROL",
	},
	stewards: {
		bg: "rgba(30,12,4,0.96)",
		border: "rgba(255,120,40,0.25)",
		colour: "#FF8800",
		label: "STEWARDS",
	},
	race_director: {
		bg: "rgba(4,20,4,0.96)",
		border: "rgba(40,200,60,0.25)",
		colour: "#22CC44",
		label: "RACE DIRECTOR",
	},
	fia: {
		bg: "rgba(20,4,30,0.96)",
		border: "rgba(150,60,255,0.25)",
		colour: "#9944ff",
		label: "FIA",
	},
};
