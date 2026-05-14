import type { Transition } from "framer-motion";

export type Flag =
	| "green"
	| "yellow"
	| "red"
	| "safety_car_end"
	| "safety_car"
	| "vsc"
	| "vsc_end";
export type TimingMode =
	| "gap"
	| "interval"
	| "tyres"
	| "positions"
	| "pitStops"
	| "names"
	| "top3"
	| "hidden";
export type LowerThirdType = "driver" | "fastest_lap" | "battle" | "multi";
export type SessionType =
	| "race"
	| "qualifying"
	| "practice"
	| "stage"
	| "rally";

export interface Driver {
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
	tyreCompound?: string;
	tyreLaps?: number;
	tyreNew?: boolean;
	positionsGained?: number;
	pitStopCount?: number;
	penalty?: string;
}

export interface Battle {
	driver1: Driver;
	driver2: Driver;
	type: "interval" | "sector" | "lap_time";
}

export interface NotificationItem {
	id: string;
	type: "overtake" | "pit_stop" | "fastest_lap" | "radio" | "pit_delta";
	gainDriver?: string;
	lostDriver?: string;
	driver?: string;
	location?: string;
	tyreCompound?: string;
	tyreNew?: boolean;
	stopTime?: string;
	lapTime?: string;
	prevLapTime?: string;
	radioText?: string;
	deltaText?: string;
	timestamp: number;
}

export interface AppState {
	lap: number;
	totalLaps: number;
	sessionName: string;
	sessionType: SessionType;
	sessionTimeRemaining: string;
	flag: Flag;
	yellowSectors: number[];
	timingMode: TimingMode;
	fight: { drivers: string[]; label: string } | null;
	notifications: NotificationItem[];
	lowerThird: {
		visible: boolean;
		type: LowerThirdType;
		primaryDriver: string;
		secondaryDriver: string;
		drivers: string[];
		title: string;
		battleType?: "interval" | "sector" | "lap_time";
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
		sender: string;
	};
	drivers: Driver[];
	replayActive: boolean;
	replayOverlay: boolean;
	replayOverlayPip: boolean;
	classFilter: string | null;
	timingTowerLayout: "overall" | "split";
	classDriverLimit: number;
	classStatsVisible: boolean;
	classes: { name: string; color: string }[];
}

// ── Constants ──────────────────────────────────────────────────────────────

export const SPRING_SNAPPY = {
	type: "spring" as const,
	stiffness: 350,
	damping: 35,
};
export const SPRING_ROW = {
	type: "spring" as const,
	stiffness: 180,
	damping: 28,
};
export const TIMING_FADE: Transition = { duration: 0.2, ease: "easeInOut" };

export const TYRE_COLORS: Record<string, string> = {
	Soft: "#E8002D",
	Medium: "#FFD700",
	Hard: "#fff",
	Inter: "#39B54A",
	Wet: "#0067FF",
};

export const MODE_LABELS: Partial<Record<TimingMode, string>> = {
	tyres: "TYRE",
	positions: "POSITIONS",
	pitStops: "PIT STOPS",
	names: "NAMES",
};

// Qualifying sessions show lap times; race sessions show gaps
export const QUAL_SESSIONS = new Set<SessionType>(["qualifying", "practice"]);
// Stage/rally sessions
export const STAGE_SESSIONS = new Set<SessionType>(["stage", "rally"]);
// Cutoff position (last advancing position) per session
export const QUAL_CUTOFFS: Partial<Record<SessionType, number>> = {
	qualifying: 15,
};
