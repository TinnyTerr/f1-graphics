import { log } from "../logger";

export interface TimedEvent {
	id: string;
	timeMs: number;
	fire: () => void;
}

export class ReplayTimeline {
	private _origin = 0;
	private _multiplier = 1;
	private _handles = new Set<ReturnType<typeof setTimeout>>();
	private _events: TimedEvent[] = [];
	private _steppedCursorMs = -1;
	private _mode: "live" | "stepped" = "live";

	/** Current playback position in replay-milliseconds. */
	get currentMs(): number {
		if (this._mode === "stepped") return Math.max(0, this._steppedCursorMs);
		if (this._events.length === 0) return 0;
		return (performance.now() - this._origin) * this._multiplier;
	}

	/**
	 * Load events without scheduling any timers. Playback is then driven
	 * externally via advanceTo() — used by the offline video renderer.
	 */
	startPaused(events: TimedEvent[]): void {
		this.stop();
		this._mode = "stepped";
		this._events = [...events].sort((a, b) => a.timeMs - b.timeMs);
		this._steppedCursorMs = -1;
		log.debug("ReplayTimeline.startPaused", {
			events: this._events.length,
			durationMs: this._events.at(-1)?.timeMs ?? 0,
		});
	}

	/**
	 * Fire only the events in (cursor, timeMs] synchronously. No timers are
	 * involved, so repeated calls step the replay deterministically.
	 */
	advanceTo(timeMs: number): number {
		let fired = 0;
		for (const ev of this._events) {
			if (ev.timeMs <= this._steppedCursorMs) continue;
			if (ev.timeMs > timeMs) break;
			ev.fire();
			fired++;
		}
		this._steppedCursorMs = Math.max(this._steppedCursorMs, timeMs);
		log.silly("ReplayTimeline.advanceTo", { timeMs, fired });
		return fired;
	}

	get durationMs(): number {
		return this._events.at(-1)?.timeMs ?? 0;
	}

	play(events: TimedEvent[], multiplier = 1): void {
		this.stop();
		this._mode = "live";
		this._events = [...events].sort((a, b) => a.timeMs - b.timeMs);
		this._multiplier = multiplier;
		this._origin = performance.now();
		log.debug("ReplayTimeline.play", {
			events: this._events.length,
			multiplier,
			durationMs: this._events.at(-1)?.timeMs ?? 0,
		});
		// Nothing has fired yet, so schedule from before the start — events
		// sitting exactly at t=0 must be included. They previously fell foul
		// of a `<= 0` skip and never fired at all, which silently killed the
		// recorder's one and only clockRemainingMs event and left replays
		// with no session countdown for their entire duration.
		this._scheduleAll(Number.NEGATIVE_INFINITY, 0);
	}

	seek(timeMs: number): void {
		if (!Number.isFinite(timeMs) || timeMs < 0) return;
		log.debug("ReplayTimeline.seek", {
			timeMs,
			multiplier: this._multiplier,
		});
		this._clearHandles();
		this._origin = performance.now() - timeMs / this._multiplier;

		// Fire all events up to timeMs synchronously (state catch-up)
		let caught = 0;
		for (const ev of this._events) {
			if (ev.timeMs <= timeMs) {
				ev.fire();
				caught++;
			}
		}
		log.debug("ReplayTimeline.seek catch-up fired", { caught, timeMs });

		if (this._mode === "stepped") {
			this._steppedCursorMs = timeMs;
			return;
		}
		if (this._events.length === 0) return;

		// Re-schedule remaining events (those at exactly timeMs just fired)
		this._scheduleAll(timeMs, timeMs);
	}

	setSpeed(multiplier: number): void {
		if (!Number.isFinite(multiplier) || multiplier <= 0) return;
		const elapsed = (performance.now() - this._origin) * this._multiplier;
		log.debug("ReplayTimeline.setSpeed", {
			from: this._multiplier,
			to: multiplier,
			elapsedMs: Math.round(elapsed),
		});
		this._clearHandles();
		this._multiplier = multiplier;
		this._origin = performance.now() - elapsed / multiplier;
		if (this._mode === "live" && this._events.length > 0) {
			this._scheduleAll(elapsed, elapsed);
		}
	}

	stop(): void {
		const cleared = this._handles.size;
		this._clearHandles();
		this._events = [];
		log.debug("ReplayTimeline.stop", { pendingHandlesCleared: cleared });
	}

	/**
	 * Schedule every event strictly after `afterMs`, with delays measured from
	 * playback position `baseMs`.
	 *
	 * The two are separate because starting playback must schedule events at
	 * t=0 (afterMs = -Infinity) while still timing them from 0 (baseMs = 0). A
	 * seek, by contrast, has already fired everything up to and including its
	 * target synchronously, so both are the seek position.
	 */
	private _scheduleAll(afterMs: number, baseMs: number): void {
		let scheduled = 0;
		for (const ev of this._events) {
			if (ev.timeMs <= afterMs) continue;
			const delay = Math.max(0, ev.timeMs - baseMs) / this._multiplier;
			const handle = setTimeout(() => {
				this._handles.delete(handle);
				log.silly("ReplayTimeline event fired", {
					id: ev.id,
					timeMs: ev.timeMs,
				});
				ev.fire();
			}, delay);
			this._handles.add(handle);
			scheduled++;
		}
		log.debug("ReplayTimeline._scheduleAll", {
			scheduled,
			afterMs,
			baseMs,
		});
	}

	private _clearHandles(): void {
		for (const h of this._handles) clearTimeout(h);
		this._handles.clear();
	}
}
