import { log } from "../logger";

export interface TimedEvent {
	id: string;
	timeMs: number;
	fire: () => void;
}

export class ReplayTimeline {
	private _origin = 0;
	private _multiplier = 1;
	private _handles = new Map<string, ReturnType<typeof setTimeout>>();
	private _events: TimedEvent[] = [];
	private _firedUpTo = 0;

	play(events: TimedEvent[], multiplier = 1): void {
		this.stop();
		this._events = [...events].sort((a, b) => a.timeMs - b.timeMs);
		this._multiplier = multiplier;
		this._origin = performance.now();
		this._firedUpTo = 0;
		log.debug("ReplayTimeline.play", {
			events: this._events.length,
			multiplier,
			durationMs: this._events.at(-1)?.timeMs ?? 0,
		});
		this._scheduleAll(0);
	}

	seek(timeMs: number): void {
		log.debug("ReplayTimeline.seek", { timeMs, multiplier: this._multiplier });
		this._clearHandles();
		this._firedUpTo = timeMs;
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

		// Re-schedule remaining events
		this._scheduleAll(timeMs);
	}

	setSpeed(multiplier: number): void {
		const elapsed = (performance.now() - this._origin) * this._multiplier;
		log.debug("ReplayTimeline.setSpeed", { from: this._multiplier, to: multiplier, elapsedMs: Math.round(elapsed) });
		this._clearHandles();
		this._multiplier = multiplier;
		this._origin = performance.now() - elapsed / multiplier;
		this._scheduleAll(elapsed);
	}

	stop(): void {
		const cleared = this._handles.size;
		this._clearHandles();
		this._events = [];
		this._firedUpTo = 0;
		log.debug("ReplayTimeline.stop", { pendingHandlesCleared: cleared });
	}

	private _scheduleAll(fromMs: number): void {
		let scheduled = 0;
		for (const ev of this._events) {
			if (ev.timeMs <= fromMs) continue;
			const delay = (ev.timeMs - fromMs) / this._multiplier;
			const handle = setTimeout(() => {
				this._handles.delete(ev.id);
				log.silly("ReplayTimeline event fired", { id: ev.id, timeMs: ev.timeMs });
				ev.fire();
			}, delay);
			this._handles.set(ev.id, handle);
			scheduled++;
		}
		log.debug("ReplayTimeline._scheduleAll", { scheduled, fromMs });
	}

	private _clearHandles(): void {
		for (const h of this._handles.values()) clearTimeout(h);
		this._handles.clear();
	}
}
