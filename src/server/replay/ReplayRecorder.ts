import { clockRemainingMs } from "../../client/shared/clock";
import { composePatch, replace } from "../../client/shared/patch";
import type { AppState, DeepPartial } from "../../client/shared/types";
import { log } from "../logger";
import type { StateManager } from "../state/StateManager";
import { REPLAY_SCHEMA_VERSION } from "./migrateReplay";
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
		sm.onChange((change) => {
			// A wholesale replacement is recorded as a fresh full snapshot,
			// since it cannot be expressed as a merge into the prior state.
			if (change.kind === "replace") this._onReplace(change.state);
			else this._onPatch(change.patch);
		});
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
			schemaVersion: REPLAY_SCHEMA_VERSION,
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

	private _parseTimeMs(time: string): number {
		const [m, rest] = time.split(":");
		const [s, cs] = (rest ?? "0.0").split(".");
		return (
			parseInt(m ?? "0", 10) * 60_000 +
			parseInt(s ?? "0", 10) * 1_000 +
			parseInt(cs ?? "0", 10) * 10
		);
	}

	private _lastEventMs(): number | null {
		if (this._events.length === 0) return null;
		let maxMs = 0;
		for (const ev of this._events) {
			const t = this._parseTimeMs(ev.time);
			if (t > maxMs) maxMs = t;
		}
		return maxMs;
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
		if (
			!("clockStartedAt" in session) &&
			!("clockTotalMs" in session) &&
			!("timeRemaining" in session)
		)
			return;

		// Resolve against the live state rather than this patch alone. Listeners
		// run after the merge, so sm.state already reflects the change — and a
		// connector that re-syncs only one of the two clock fields still
		// describes a running clock. Reading them from the patch made `hasClock`
		// false in that case, so both fields were stripped and *no* event was
		// recorded in their place, silently dropping the update from the replay.
		const remaining = clockRemainingMs(this.sm.state.session);

		delete session.clockStartedAt;
		delete session.clockTotalMs;

		if (remaining !== null) {
			// Static timeRemaining strings are redundant next to a live clock.
			delete session.timeRemaining;
			const remainingMs = Math.round(remaining);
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
		const pendingMs = this._pendingDrivers.atMs;
		const ev: ReplayEvent = {
			time: formatReplayTime(pendingMs),
			state: {
				drivers: this._pendingDrivers.drivers,
			} as DeepPartial<AppState>,
		};
		// Keep _events in chronological order when non-driver events arrived
		// after the pending driver snapshot.
		let insertAt = this._events.length;
		while (
			insertAt > 0 &&
			this._parseTimeMs(this._events[insertAt - 1]?.time ?? "00:00.00") >
				pendingMs
		) {
			insertAt--;
		}
		this._events.splice(insertAt, 0, ev);
		this._lastDriversFlushMs = atMs;
		this._pendingDrivers = null;
	}

	/**
	 * A wholesale state replacement. Recorded as a single event carrying the
	 * full state wrapped in replace(), so playback swaps the tree outright
	 * rather than merging and leaving stale record keys behind.
	 */
	private _onReplace(state: AppState): void {
		if (!this._recording) return;
		const atMs = this._elapsedMs();

		const clone = structuredClone(state) as unknown as Record<
			string,
			unknown
		>;
		delete clone.replay;
		this._extractClock(clone.session as Record<string, unknown>, atMs);

		// The full snapshot supersedes any driver patch still awaiting flush.
		this._pendingDrivers = null;
		this._lastDriversFlushMs = atMs;

		this._events.push({
			time: formatReplayTime(atMs),
			state: replace(clone) as DeepPartial<AppState>,
		});
		// Never coalesce later patches into a wholesale replace.
		this._lastStateEvent = null;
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
		// composePatch (not deepMerge) preserves DELETE/replace markers, which
		// have not met a target state yet and must still act during playback.
		if (
			this._lastStateEvent &&
			atMs - this._lastStateEvent.atMs <= MERGE_WINDOW_MS
		) {
			this._lastStateEvent.event.state = composePatch(
				this._lastStateEvent.event.state,
				clone as DeepPartial<AppState>,
			) as DeepPartial<AppState>;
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
