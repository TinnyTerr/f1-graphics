// Wire format for the Assetto Corsa telemetry bridge.
//
// The in-game CSP Lua app (see `tools/ac-app/`) collects sim/session/car state
// each tick and POSTs an `AcSnapshot` to `/api/external/ac/ingest`. `AcConnector`
// transforms each snapshot into AppState patches and, while recording, into
// replay checkpoints — mirroring `LmuConnector`.

/** One car as observed by the in-game script. */
export interface AcCarSnapshot {
	/** 0-based AC car index (stable identity for the session). */
	index: number;
	/** Race-leaderboard position, 1 = leader. */
	position: number;
	number: number;
	driverName: string;
	carName: string;
	teamName: string;
	/** Best lap of the session in ms, 0 if none set. */
	bestLapMs: number;
	/** Last completed lap in ms, 0 if none. */
	lastLapMs: number;
	lapCount: number;
	/** 0..1 position along the track spline (0 = S/F line). */
	splinePosition: number;
	/** Accumulated race time in ms (from AC leaderboard), 0 if n/a. */
	totalTimeMs: number;
	/** Gap to leader in ms (time in race, lap-delta in qual/practice), -1 if unknown. */
	gapToLeaderMs: number;
	isInPit: boolean;
	isInPitlane: boolean;
	isRetired: boolean;
	/** AC compound index for the current tyre. */
	compoundIndex: number;
	/** Short compound name from `ac.getTyresName` (e.g. "Soft", "H", "Wet"). */
	compound: string;
	connected: boolean;
}

/** Session-level fields from the in-game script. */
export interface AcSessionSnapshot {
	trackName: string;
	trackId: string;
	/** Numeric `ac.SessionType` (0 Undefined, 1 Practice, 2 Qualify, 3 Race, …). */
	sessionType: number;
	sessionName: string;
	isTimedRace: boolean;
	/** Scheduled laps, 0 when the session is timed. */
	totalLaps: number;
	/** Highest completed lap across all cars (leader lap). */
	leaderLap: number;
	/** Milliseconds left in a timed session, -1 when not applicable. */
	timeLeftMs: number;
	/** Monotonic sim time in ms — used to space replay checkpoints. */
	eventTimeMs: number;
	/** Flag colour: "green" | "yellow" | "red" | "white" | "checkered". */
	flagColor: string;
}

export interface AcSnapshot {
	session: AcSessionSnapshot;
	cars: AcCarSnapshot[];
}

export interface AcConfig {
	/** When false, snapshots are still received (and can be recorded) but not pushed to live state. */
	autoApply: boolean;
	/** Seconds of sim time between recorded replay checkpoints. */
	checkpointIntervalSec: number;
	/** Minimum wall-clock ms between live-state applies (throttles high-rate snapshots). 0 = every snapshot. */
	applyMinIntervalMs: number;
}

export interface AcStatus {
	/** True while snapshots are arriving (last one within the staleness window). */
	connected: boolean;
	config: AcConfig;
	sessionName: string | null;
	sessionType: string | null;
	trackName: string | null;
	driverCount: number;
	flagColor: string | null;
	isRecording: boolean;
	recordingStats: { drivers: number; checkpoints: number };
}

/** Per-car identity + accumulated checkpoints captured during a recording. */
export interface AcRecordingDriverInfo {
	code: string;
	number: number;
	firstName: string;
	lastName: string;
	teamName: string;
	teamColour: string;
}
