import { composePatch, deepMerge } from "../../client/shared/patch";
import type { AppState, DeepPartial } from "../../client/shared/types";
import { log } from "../logger";
import type { StateManager } from "./StateManager";

export interface StateClockStats {
	hz: number;
	intervalMs: number;
	running: boolean;
	ticks: number;
	ingestedPatches: number;
	flushedPatches: number;
	coalescedPatches: number;
	pending: boolean;
	lastTickMs: number;
}

function clampHz(raw: number): number {
	if (!Number.isFinite(raw)) return 20;
	if (raw <= 0) return 0;
	return Math.min(120, Math.max(1, Math.round(raw)));
}

/**
 * Fixed clock-cycle state processor ("consume-latest + fixed tick").
 *
 * All incoming state patches and wholesale replacements from connectors,
 * WebSocket clients, and real-time replays are absorbed into a single pending
 * buffer with zero downstream merge/broadcast overhead on arrival. On each
 * fixed clock tick (default 20 Hz / 50 ms), the accumulated latest state is
 * committed once to StateManager and broadcast to connected clients.
 *
 * Setting `hz = 0` puts the clock in immediate/bypass mode. Synchronous REST
 * mutations and stepped offline video rendering call `flush()` explicitly so
 * they remain deterministic.
 */
export class StateClock {
	private _hz: number;
	private _running = false;
	private _timer: ReturnType<typeof setInterval> | null = null;
	private _pendingPatch: DeepPartial<AppState> | null = null;
	private _pendingReplace: AppState | null = null;
	private _pendingCount = 0;

	private _ticks = 0;
	private _ingestedPatches = 0;
	private _flushedPatches = 0;
	private _coalescedPatches = 0;
	private _lastTickMs = 0;

	constructor(
		private sm: StateManager,
		options?: { hz?: number },
	) {
		const envHz = Number(process.env.TICK_HZ);
		const initialHz =
			options?.hz !== undefined
				? options.hz
				: Number.isFinite(envHz) && process.env.TICK_HZ !== undefined
					? envHz
					: 20;
		this._hz = clampHz(initialHz);
	}

	get hz(): number {
		return this._hz;
	}

	get running(): boolean {
		return this._running;
	}

	get intervalMs(): number {
		return this._hz === 0 ? 0 : Math.max(8, Math.round(1000 / this._hz));
	}

	get stats(): StateClockStats {
		return {
			hz: this._hz,
			intervalMs: this.intervalMs,
			running: this._running,
			ticks: this._ticks,
			ingestedPatches: this._ingestedPatches,
			flushedPatches: this._flushedPatches,
			coalescedPatches: this._coalescedPatches,
			pending:
				this._pendingPatch !== null || this._pendingReplace !== null,
			lastTickMs: this._lastTickMs,
		};
	}

	/** Buffer an incremental patch; coalesced until the next clock tick. */
	consumePatch(patch: DeepPartial<AppState>): void {
		this._ingestedPatches++;
		if (this._hz === 0 || !this._running) {
			this._flushedPatches++;
			this._lastTickMs = Date.now();
			this.sm.commitPatch(patch);
			return;
		}
		if (this._pendingReplace !== null) {
			this._pendingReplace = deepMerge(this._pendingReplace, patch);
			this._pendingCount++;
			return;
		}
		this._pendingPatch = this._pendingPatch
			? (composePatch(this._pendingPatch, patch) as DeepPartial<AppState>)
			: patch;
		this._pendingCount++;
	}

	/** Buffer a wholesale replacement, superseding any earlier pending patches. */
	consumeReplace(next: AppState): void {
		this._ingestedPatches++;
		if (this._hz === 0 || !this._running) {
			this._flushedPatches++;
			this._lastTickMs = Date.now();
			this.sm.commitReplace(next);
			return;
		}
		this._pendingReplace = structuredClone(next);
		this._pendingPatch = null;
		this._pendingCount++;
	}

	/** Flush any buffered state immediately. Returns true if state was committed. */
	flush(): boolean {
		if (this._pendingReplace === null && this._pendingPatch === null) {
			return false;
		}
		const rep = this._pendingReplace;
		const pat = this._pendingPatch;
		const count = this._pendingCount;

		// Clear before committing so re-entrant listeners never drop updates.
		this._pendingReplace = null;
		this._pendingPatch = null;
		this._pendingCount = 0;

		if (count > 1) this._coalescedPatches += count - 1;
		this._flushedPatches++;
		this._lastTickMs = Date.now();

		if (rep !== null) {
			this.sm.commitReplace(rep);
		} else if (pat !== null) {
			this.sm.commitPatch(pat);
		}
		return true;
	}

	start(): void {
		this._clearTimer();
		this._running = true;
		if (this._hz > 0) {
			const ms = this.intervalMs;
			this._timer = setInterval(() => {
				this._ticks++;
				this.flush();
			}, ms);
			(this._timer as { unref?: () => void }).unref?.();
		}
		log.info("StateClock started", {
			hz: this._hz,
			intervalMs: this.intervalMs,
		});
	}

	stop(): void {
		this.flush();
		this._clearTimer();
		this._running = false;
		log.info("StateClock stopped", {
			ticks: this._ticks,
			ingestedPatches: this._ingestedPatches,
			flushedPatches: this._flushedPatches,
			coalescedPatches: this._coalescedPatches,
		});
	}

	setHz(hz: number): void {
		const next = clampHz(hz);
		this._hz = next;
		if (next === 0) this.flush();
		if (this._running) {
			this._clearTimer();
			if (next > 0) {
				const ms = this.intervalMs;
				this._timer = setInterval(() => {
					this._ticks++;
					this.flush();
				}, ms);
				(this._timer as { unref?: () => void }).unref?.();
			}
		}
		log.info("StateClock rate updated", {
			hz: this._hz,
			intervalMs: this.intervalMs,
		});
	}

	private _clearTimer(): void {
		if (this._timer !== null) {
			clearInterval(this._timer);
			this._timer = null;
		}
	}
}
