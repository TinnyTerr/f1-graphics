// Single source of truth for how state patches are applied.
//
// The server, both React apps and the replay recorder all merge deep-partial
// patches into a state tree. They used to carry four subtly different copies of
// this logic, which disagreed on null handling and — more damagingly — had no
// way to express *removal*. Keyed records (pitLane, driverTrackPositions) could
// therefore only ever grow: once a key reached a client, no patch could clear
// it, leaving ghost pit entries and phantom track-map dots behind.
//
// Two JSON-safe markers close that gap:
//   DELETE       — drop this key from the target entirely
//   replace(v)   — substitute this subtree wholesale instead of merging into it
//
// Both survive JSON.stringify/parse, so they work identically over the wire and
// inside recorded replay files.

/** Marker value meaning "remove this key". */
const DELETE_TOKEN = "\u0000delete";

/** Wrapper key meaning "use this value as-is, do not merge into the target". */
const REPLACE_KEY = "\u0000replace";

/**
 * Assign to any field to remove it from the merged state.
 *
 *   sm.patch({ pitLane: { VER: DELETE } });
 *
 * Typed as `never` so it slots into any field without casting at the call site.
 */
export const DELETE = DELETE_TOKEN as never;

/**
 * Wrap a value so it replaces the target subtree rather than merging into it.
 * Use for keyed records that are rebuilt from scratch each tick, where absent
 * keys are meaningful:
 *
 *   sm.patch({ driverTrackPositions: replace(this.buildTrackPositions()) });
 */
export function replace<T>(value: T): T {
	return { [REPLACE_KEY]: value } as unknown as T;
}

/** True for mergeable objects — excludes null, arrays and class instances. */
function isPlainObject(v: unknown): v is Record<string, unknown> {
	if (v === null || typeof v !== "object" || Array.isArray(v)) return false;
	const proto = Object.getPrototypeOf(v);
	return proto === Object.prototype || proto === null;
}

/** Unwrap a replace() marker, or return undefined if this isn't one. */
function unwrapReplace(v: unknown): { value: unknown } | undefined {
	if (isPlainObject(v) && REPLACE_KEY in v) return { value: v[REPLACE_KEY] };
	return undefined;
}

/**
 * Merge a deep-partial patch into a target, returning a new value. The target
 * is never mutated.
 *
 * Semantics, applied per key:
 *   undefined     → key untouched
 *   DELETE        → key removed
 *   replace(v)    → key set to v, no recursion
 *   null          → key set to null
 *   array         → replaces the target array wholesale (never element-merged)
 *   plain object  → recurses when the target is also a plain object, else replaces
 *   anything else → replaces
 */
export function deepMerge<T>(target: T, patch: DeepPartialPatch<T>): T {
	const replaced = unwrapReplace(patch);
	if (replaced) return replaced.value as T;

	// A non-object patch (primitive, array, null) replaces the target outright.
	if (!isPlainObject(patch)) return patch as unknown as T;

	// Merging an object into a non-object target: nothing to preserve, so start
	// from an empty object and let the patch populate it.
	const base: Record<string, unknown> = isPlainObject(target)
		? { ...target }
		: {};

	for (const key of Object.keys(patch)) {
		const pv = (patch as Record<string, unknown>)[key];

		if (pv === undefined) continue;

		if (pv === DELETE_TOKEN) {
			delete base[key];
			continue;
		}

		const pvReplaced = unwrapReplace(pv);
		if (pvReplaced) {
			base[key] = pvReplaced.value;
			continue;
		}

		const tv = base[key];
		// Recurse whenever the patch value is an object — even if the target
		// has nothing there. Assigning it verbatim would leave any nested
		// DELETE/replace() markers unresolved in the merged state.
		base[key] = isPlainObject(pv)
			? deepMerge(isPlainObject(tv) ? tv : {}, pv)
			: pv;
	}

	return base as T;
}

/**
 * Deep-partial that also permits the DELETE marker and replace() wrappers at
 * any depth. Mirrors DeepPartial in types.ts but stays independent of it so
 * this module has no import cycle with the state schema.
 */
export type DeepPartialPatch<T> = T extends object
	? { [K in keyof T]?: DeepPartialPatch<T[K]> | typeof DELETE }
	: T;

/**
 * Compose two patches into one, such that applying the result is equivalent to
 * applying `earlier` then `later`.
 *
 * This is distinct from deepMerge: markers are *carried through* rather than
 * acted on, because the composed patch has not met a target state yet. The
 * replay recorder relies on this when coalescing rapid-fire patches into a
 * single event — if an event set `pitLane.VER` and the next cleared it, the
 * merged event must still carry the DELETE so playback reproduces the removal
 * against whatever state the replay had reached.
 */
export function composePatch<T>(
	earlier: DeepPartialPatch<T>,
	later: DeepPartialPatch<T>,
): DeepPartialPatch<T> {
	// A replace() or non-object on the later side supersedes everything before.
	if (unwrapReplace(later) || !isPlainObject(later))
		return later as DeepPartialPatch<T>;
	if (earlier === DELETE_TOKEN)
		return replace(deepMerge({}, later)) as DeepPartialPatch<T>;
	const earlierReplaced = unwrapReplace(earlier);
	if (earlierReplaced)
		return replace(
			deepMerge(earlierReplaced.value, later),
		) as DeepPartialPatch<T>;
	if (!isPlainObject(earlier)) return later as DeepPartialPatch<T>;

	const out: Record<string, unknown> = { ...earlier };
	for (const key of Object.keys(later)) {
		const lv = (later as Record<string, unknown>)[key];
		if (lv === undefined) continue;

		// Markers and scalars on the later side win outright, marker intact.
		if (lv === DELETE_TOKEN || unwrapReplace(lv) || !isPlainObject(lv)) {
			out[key] = lv;
			continue;
		}

		const ev = out[key];

		// Earlier side removed the key, so the later partial builds a fresh
		// value from nothing — it must not merge into whatever the target
		// happens to hold. replace() pins that down, and deepMerge resolves
		// any nested DELETE/replace() markers inside lv so they never leak.
		if (ev === DELETE_TOKEN) {
			out[key] = replace(deepMerge({}, lv));
			continue;
		}

		// Earlier side replaced the subtree wholesale; the later partial merges
		// into that known value, and the result is still a wholesale replace.
		const evReplaced = unwrapReplace(ev);
		if (evReplaced) {
			out[key] = replace(deepMerge(evReplaced.value, lv));
			continue;
		}

		out[key] =
			isPlainObject(ev) && isPlainObject(lv)
				? composePatch(ev, lv as DeepPartialPatch<unknown>)
				: lv;
	}
	return out as DeepPartialPatch<T>;
}

/** True if the value is the DELETE marker. */
export function isDelete(v: unknown): boolean {
	return v === DELETE_TOKEN;
}
