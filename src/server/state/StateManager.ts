import { deepMerge } from "../../client/shared/patch";
import type { AppState, DeepPartial } from "../../client/shared/types";
import { log } from "../logger";
import type { StateClock } from "./StateClock";

/**
 * How a state change reached the listeners: an incremental `patch`, or a
 * wholesale `replace`. Replacements cannot be expressed as a merge — merging a
 * full state leaves stale keys behind in records like pitLane — so listeners
 * are told which they received and forward it accordingly.
 */
export type StateChange =
	| { kind: "patch"; patch: DeepPartial<AppState> }
	| { kind: "replace"; state: AppState };

export class StateManager {
	private _state: AppState;
	private _listeners = new Set<(change: StateChange) => void>();
	private _clock: StateClock | null = null;

	constructor(initial: AppState) {
		this._state = structuredClone(initial);
		log.debug("StateManager initialised", {
			session: initial.session.name,
			drivers: initial.drivers.length,
		});
	}

	get state(): AppState {
		return this._state;
	}

	get clock(): StateClock | null {
		return this._clock;
	}

	attachClock(clock: StateClock | null): void {
		this._clock = clock;
	}

	flush(): void {
		this._clock?.flush();
	}

	patch(update: DeepPartial<AppState>): void {
		if (this._clock?.running) {
			this._clock.consumePatch(update);
			return;
		}
		this.commitPatch(update);
	}

	commitPatch(update: DeepPartial<AppState>): void {
		const keys = Object.keys(update);
		log.debug("StateManager.patch", {
			keys,
			listenerCount: this._listeners.size,
		});
		this._state = deepMerge(this._state, update);
		log.silly("StateManager.patch merged — notifying listeners");
		for (const fn of this._listeners) fn({ kind: "patch", patch: update });
	}

	replace(next: AppState): void {
		if (this._clock?.running) {
			this._clock.consumeReplace(next);
			return;
		}
		this.commitReplace(next);
	}

	commitReplace(next: AppState): void {
		log.debug("StateManager.replace — full state replacement", {
			session: next.session.name,
			drivers: next.drivers.length,
		});
		this._state = structuredClone(next);
		for (const fn of this._listeners)
			fn({ kind: "replace", state: this._state });
	}

	onChange(fn: (change: StateChange) => void): () => void {
		this._listeners.add(fn);
		log.silly("StateManager.onChange registered", {
			total: this._listeners.size,
		});
		return () => {
			this._listeners.delete(fn);
			log.silly("StateManager.onChange removed", {
				total: this._listeners.size,
			});
		};
	}
}
