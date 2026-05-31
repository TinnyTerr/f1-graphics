import type { AppState, DeepPartial } from "../../client/shared/types";
import { log } from "../logger";

function deepMerge<T>(target: T, patch: DeepPartial<T>): T {
	if (patch === null || patch === undefined) return target;
	if (typeof patch !== "object" || Array.isArray(patch)) return patch as T;
	const result = { ...target } as Record<string, unknown>;
	for (const key of Object.keys(patch) as Array<keyof typeof patch>) {
		const pv = patch[key];
		const tv = (target as Record<string, unknown>)[key as string];
		if (
			pv !== null &&
			typeof pv === "object" &&
			!Array.isArray(pv) &&
			tv !== null &&
			typeof tv === "object" &&
			!Array.isArray(tv)
		) {
			result[key as string] = deepMerge(tv, pv as DeepPartial<typeof tv>);
		} else if (pv !== undefined) {
			result[key as string] = pv;
		}
	}
	return result as T;
}

export class StateManager {
	private _state: AppState;
	private _listeners = new Set<(patch: DeepPartial<AppState>) => void>();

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

	patch(update: DeepPartial<AppState>): void {
		const keys = Object.keys(update);
		log.debug("StateManager.patch", {
			keys,
			listenerCount: this._listeners.size,
		});
		this._state = deepMerge(this._state, update);
		log.silly("StateManager.patch merged — notifying listeners");
		for (const fn of this._listeners) fn(update);
	}

	replace(next: AppState): void {
		log.debug("StateManager.replace — full state replacement", {
			session: next.session.name,
			drivers: next.drivers.length,
		});
		this._state = structuredClone(next);
		for (const fn of this._listeners) fn(next as DeepPartial<AppState>);
	}

	onChange(fn: (patch: DeepPartial<AppState>) => void): () => void {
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
