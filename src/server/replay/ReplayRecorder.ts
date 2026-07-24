import type { AppState, DeepPartial } from "../../client/shared/types";
import { log } from "../logger";
import type { StateManager } from "../state/StateManager";
import type { ReplayEvent, ReplaySchema } from "./ReplayManager";

/**
 * Global replay recorder.
 *
 * Listens to every StateManager patch — no matter which connector or operator
 * action produced it — and records:
 *   - a full `initialState` snapshot when recording starts, and
 *   - the stream of state patches as timed replay events.
 *
 * The session countdown is special-cased: patches that carry the live clock
 * (clockStartedAt/clockTotalMs) are converted into compact `clockRemainingMs`
 * events, so playback re-drives the existing countdown logic instead of the
 * file being littered with periodic timeRemaining strings.
 */

/** Merge-window for consecutive patches (ms) — keeps the file compact. */
const MERGE_WINDOW_MS = 150;
/** Minimum spacing between recorded `drivers` snapshots (ms). */
const DRIVERS_MIN_INTERVAL_MS = 2000;

function formatReplayTime(elapsedMs: number): string {
	const totalSeconds = Math.max(0, elapsedMs) / 1000;
	const m = Math.floor(totalSeconds / 60);
	const s = Math.floor(totalSeconds % 60);
	const cs = Math.floor((totalSeconds % 1) * 100);
	return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}.${cs.toString().padStart(2, "0")}`;
}

function deepMergeInto(
	target: Record<string, unknown>,
	patch: Record<string, unknown>,
): void {
	for (const key of Object.keys(patch)) {
		const pv = patch[key];
		const tv = target[key];
		if (
			pv !== null &&
			typeof pv === "object" &&
			!Array.isArray(pv) &&
			tv !== null &&
			tv !== undefined &&
			typeof tv === "object" &&
			!Array.isArray(tv)
		) {
			deepMergeInto(
				tv as Record<string, unknown>,
				pv as Record<string, unknown>,
			);
		} else {
			target[key] = pv;
		}
	}
}

interface StateEvent {
	time: string;
	state: DeepPartial<AppState>;
}

export class ReplayRecorder {
	private _recording = false;
	private _startedAtWall = 0;
	private _initialState: DeepPartial<AppState> | null = null;
	private _sessionName = "";
	private _events: ReplayEvent[] = [];
	private _lastStateEvent: { atMs: number; event: StateEvent } | null = null;
	private _lastClock: { atMs: number; remainingMs: number } | null = null;
	private _pendingDrivers: { atMs: number; drivers: unknown } | null = null;
	private _lastDriversFlushMs = Number.NEGATIVE_INFINITY;

	constructor(private sm: StateManager) {
		sm.onChange((patch) => this._onPatch(patch));
	}

	get isRecording(): boolean {
		return this._recording;
	}

	get stats(): { drivers: number; events: number } {
		return {
			drivers: this.sm.state.drivers.length,
			events: this._events.length,
		};
	}

	start(): void {
		this._startedAtWall = Date.now();
		this._sessionName = this.sm.state.session.name || "Recorded Session";
		this._events = [];
		this._lastStateEvent = null;
		this._lastClock = null;
		this._pendingDrivers = null;
		this._lastDriversFlushMs = Number.NEGATIVE_INFINITY;

		// Full snapshot of everything, so playback opens exactly here.
		const snapshot = structuredClone(this.sm.state) as unknown as Record<
			string,
			unknown
		>;
		delete snapshot.replay;
		this._extractClock(snapshot.session as Record<string, unknown>, 0);
		this._initialState = snapshot as DeepPartial<AppState>;

		this._recording = true;
		log.info("ReplayRecorder: recording started", {
			session: this._sessionName,
			drivers: this.sm.state.drivers.length,
		});
	}

	stop(): void {
		if (!this._recording) return;
		this._flushDrivers(this._elapsedMs());
		this._recording = false;
		log.info("ReplayRecorder: recording stopped", {
			events: this._events.length,
			durationMs: this._elapsedMs(),
		});
	}

	export(): ReplaySchema | null {
		if (!this._initialState) return null;
		this._flushDrivers(this._elapsedMs());
		return {
			sessionName: this._sessionName,
			initialState: this._initialState,
			events: this._events,
			durationMs: this._recording
				? this._elapsedMs()
				: (this._lastEventMs() ?? 0),
		};
	}

	private _elapsedMs(): number {
		return Date.now() - this._startedAtWall;
	}

	private _lastEventMs(): number | null {
		const last = this._events[this._events.length - 1];
		if (!last) return null;
		const [m, rest] = last.time.split(":");
		const [s, cs] = (rest ?? "0.0").split(".");
		return (
			parseInt(m ?? "0", 10) * 60_000 +
			parseInt(s ?? "0", 10) * 1_000 +
			parseInt(cs ?? "0", 10) * 10
		);
	}

	/**
	 * Pull live-clock fields out of a session patch and, when the clock is
	 * running, record it as a single rebased clockRemainingMs event. Returns
	 * with the clock fields removed from the patch object.
	 */
	private _extractClock(
		session: Record<string, unknown> | undefined,
		atMs: number,
	): void {
		if (!session) return;
		const startedAt = session.clockStartedAt;
		const totalMs = session.clockTotalMs;
		const hasClock =
			typeof startedAt === "number" && typeof totalMs === "number";
		if (
			!("clockStartedAt" in session) &&
			!("clockTotalMs" in session) &&
			!("timeRemaining" in session)
		)
			return;

		delete session.clockStartedAt;
		delete session.clockTotalMs;

		if (hasClock) {
			// Static timeRemaining strings are redundant next to a live clock.
			delete session.timeRemaining;
			const remainingMs = Math.round(
				Math.max(
					0,
					(totalMs as number) - (Date.now() - (startedAt as number)),
				),
			);
			// Skip clock re-syncs that agree with the already-recorded
			// countdown — one event is enough for the whole session.
			if (this._lastClock) {
				const projected =
					this._lastClock.remainingMs - (atMs - this._lastClock.atMs);
				if (Math.abs(projected - remainingMs) < 1500) return;
			}
			this._events.push({
				time: formatReplayTime(atMs),
				clockRemainingMs: remainingMs,
			});
			this._lastClock = { atMs, remainingMs };
		}
		// A bare timeRemaining string (manual/legacy connectors) stays in the
		// patch and replays as-is.
	}

	private _flushDrivers(atMs: number): void {
		if (!this._pendingDrivers) return;
		this._events.push({
			time: formatReplayTime(this._pendingDrivers.atMs),
			state: {
				drivers: this._pendingDrivers.drivers,
			} as DeepPartial<AppState>,
		});
		this._lastDriversFlushMs = atMs;
		this._pendingDrivers = null;
	}

	private _onPatch(patch: DeepPartial<AppState>): void {
		if (!this._recording) return;
		const atMs = this._elapsedMs();

		const clone = structuredClone(patch) as Record<string, unknown>;
		// Replay/on-air bug state is playback bookkeeping, never re-recorded.
		delete clone.replay;
		this._extractClock(clone.session as Record<string, unknown>, atMs);
		if (clone.session && Object.keys(clone.session as object).length === 0)
			delete clone.session;

		// Driver snapshots are the bulk of the data — throttle them so a long
		// session stays a reasonably sized file (latest snapshot wins).
		if ("drivers" in clone) {
			this._pendingDrivers = { atMs, drivers: clone.drivers };
			delete clone.drivers;
			if (atMs - this._lastDriversFlushMs >= DRIVERS_MIN_INTERVAL_MS) {
				this._flushDrivers(atMs);
			}
		}

		if (Object.keys(clone).length === 0) return;

		// Merge rapid-fire patches into one event to keep the file readable.
		if (
			this._lastStateEvent &&
			atMs - this._lastStateEvent.atMs <= MERGE_WINDOW_MS
		) {
			deepMergeInto(
				this._lastStateEvent.event.state as Record<string, unknown>,
				clone,
			);
			return;
		}

		const event: StateEvent = {
			time: formatReplayTime(atMs),
			state: clone as DeepPartial<AppState>,
		};
		this._events.push(event);
		this._lastStateEvent = { atMs, event };
	}
}
