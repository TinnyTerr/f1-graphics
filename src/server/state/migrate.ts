import { createDefaultState } from "../../client/shared/defaultState";
import { APP_STATE_VERSION, type AppState } from "../../client/shared/types";
import { log } from "../logger";

/**
 * Forward-migration for persisted state and recorded replay files.
 *
 * v1 (unversioned) → v2 regrouped AppState: per-overlay sub-objects under
 * `graphics`, track-map telemetry under `trackMap`, classes paired with their
 * filter, and — most importantly — the replay *graphic* split away from the
 * replay *engine*. In v1 a single `replay.active` flag meant both "the REPLAY
 * bug is on air" and "a recording is playing back", and the overlay hid every
 * other graphic whenever it was set.
 *
 * Replay files embed AppState fragments (a full `initialState` snapshot plus
 * deep-partial `state` events), so the same field mapping has to run over
 * partials where most keys are absent. Everything here is therefore written to
 * tolerate missing fields rather than assuming a complete state.
 */

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj =>
	v !== null && typeof v === "object" && !Array.isArray(v);

/** Copy `from[key]` to `to[path]` only when the source key is present. */
function move(from: Obj, key: string, to: Obj, toKey: string): void {
	if (key in from) to[toKey] = from[key];
}

/** Ensure a nested object exists at `parent[key]` and return it. */
function nest(parent: Obj, key: string): Obj {
	const existing = parent[key];
	if (isObj(existing)) return existing;
	const created: Obj = {};
	parent[key] = created;
	return created;
}

/** Drop a sub-object again if the migration left it empty. */
function pruneEmpty(parent: Obj, key: string): void {
	const v = parent[key];
	if (isObj(v) && Object.keys(v).length === 0) delete parent[key];
}

/**
 * Migrate a v1 AppState — or any deep-partial fragment of one — to v2.
 * Returns a new object; the input is not mutated.
 */
export function migrateStateV1toV2(input: unknown): Obj {
	if (!isObj(input)) return {};
	const src = structuredClone(input) as Obj;
	const out: Obj = { ...src };

	// ── graphics: flat prefixed fields → per-overlay sub-objects ────────────
	if (isObj(src.graphics)) {
		const g = src.graphics;
		const ng: Obj = { ...g };

		const tower = nest(ng, "tower");
		move(g, "timingTowerMode", tower, "mode");
		move(g, "timingTowerLayout", tower, "layout");
		move(g, "timingTowerScroll", tower, "scroll");
		move(g, "timingTowerScrollInterval", tower, "scrollInterval");
		move(g, "timingTowerScrollWindowSize", tower, "scrollWindowSize");
		move(g, "timingTowerPinnedRows", tower, "pinnedRows");
		move(g, "timingTowerScrollPage", tower, "scrollPage");
		move(g, "timedSortMode", tower, "timedSortMode");

		// `trackMap` was a boolean visibility flag; it becomes an object whose
		// `visible` field carries the old value.
		const map = nest(ng, "trackMap");
		if (typeof g.trackMap === "boolean") map.visible = g.trackMap;
		move(g, "trackMapSvg", map, "svg");
		move(g, "trackMapSize", map, "size");
		move(g, "trackMapDriverDots", map, "driverDots");
		move(g, "trackMapShowCodes", map, "showCodes");
		move(g, "trackMapSectorOffset", map, "sectorOffset");

		const onboard = nest(ng, "onboard");
		move(g, "escDrivers", onboard, "drivers");
		move(g, "escActive", onboard, "active");
		move(g, "escPiPDriver", onboard, "pipDriver");

		for (const dead of [
			"timingTowerMode",
			"timingTowerLayout",
			"timingTowerScroll",
			"timingTowerScrollInterval",
			"timingTowerScrollWindowSize",
			"timingTowerPinnedRows",
			"timingTowerScrollPage",
			"timedSortMode",
			"trackMapSvg",
			"trackMapSize",
			"trackMapDriverDots",
			"trackMapShowCodes",
			"trackMapSectorOffset",
			"escDrivers",
			"escActive",
			"escPiPDriver",
			// Declared in v1 but referenced by no renderer — never had an effect.
			"replayMode",
		])
			delete ng[dead];

		for (const key of ["tower", "trackMap", "onboard"]) pruneEmpty(ng, key);
		out.graphics = ng;
	}

	// ── track-map telemetry → its own top-level object ──────────────────────
	const mapData: Obj = {};
	move(src, "miniSectorFlags", mapData, "miniSectorFlags");
	move(src, "driverTrackPositions", mapData, "driverPositions");
	if (Object.keys(mapData).length > 0) out.trackMap = mapData;
	delete out.miniSectorFlags;
	delete out.driverTrackPositions;

	// ── classes + its filter travel together ───────────────────────────────
	if ("classes" in src || "classFilter" in src) {
		const classes: Obj = {};
		if (Array.isArray(src.classes)) classes.list = src.classes;
		move(src, "classFilter", classes, "filter");
		out.classes = classes;
	}
	delete out.classFilter;

	// ── replay: one overloaded flag → a graphic and an engine status ────────
	if (isObj(src.replay)) {
		const r = src.replay;

		// The v1 `active` flag drove the on-air bug, so that is where its value
		// belongs. Engine status was never persisted meaningfully — a restored
		// state should never claim to be mid-playback — so it resets to idle.
		const bug: Obj = {};
		move(r, "active", bug, "visible");
		move(r, "label", bug, "label");
		move(r, "subLabel", bug, "subLabel");
		if (Object.keys(bug).length > 0) {
			const g = nest(out, "graphics");
			g.replayBug = {
				...(isObj(g.replayBug) ? g.replayBug : {}),
				...bug,
			};
		}

		const playback: Obj = {
			playing: false,
			loaded: false,
			recording: false,
		};
		move(r, "speedMultiplier", playback, "speedMultiplier");
		move(r, "currentTimeMs", playback, "currentTimeMs");
		out.replay = playback;
	}

	return out;
}

/**
 * v2 → v3 added driver rating levels (ClassState.levels/levelFilter, the
 * per-driver level fields and the tower's level options) and retired
 * `graphics.tyreOverlay`, a flag no renderer ever read. Only the dead flag
 * needs removing here — the new fields are additive, and a full state picks up
 * their defaults from fillDefaults below.
 */
export function migrateStateV2toV3(input: unknown): Obj {
	if (!isObj(input)) return {};
	const out = structuredClone(input) as Obj;
	if (isObj(out.graphics)) {
		const g: Obj = { ...out.graphics };
		delete g.tyreOverlay;
		out.graphics = g;
	}
	return out;
}

/**
 * v3 → v4 replaced the tower's `timedSortMode` ("position" | "laptime" | "gap")
 * with `timedRanking` ("laptime" | "distance"). The old field only chose a sort
 * order — the value column always showed lap times in a timed session, so a
 * timed *endurance* race read "NO TIME" on every row however it was sorted.
 *
 * Only "gap" expressed an interest in distance-based ordering, so it maps to
 * `distance`; everything else keeps the lap-time presentation it already had.
 */
export function migrateStateV3toV4(input: unknown): Obj {
	if (!isObj(input)) return {};
	const out = structuredClone(input) as Obj;
	if (!isObj(out.graphics)) return out;

	const g: Obj = { ...out.graphics };
	if (isObj(g.tower)) {
		const tower: Obj = { ...g.tower };
		if ("timedSortMode" in tower) {
			tower.timedRanking =
				tower.timedSortMode === "gap" ? "distance" : "laptime";
			delete tower.timedSortMode;
		}
		g.tower = tower;
	}
	out.graphics = g;
	return out;
}

/**
 * v4 → v5 decoupled tower ranking (`ranking`: "distance" | "laptime") from
 * `session.type` ("laps" | "timed"). Previously `timedRanking` was only active
 * during timed sessions, so lap-based sessions ignored it and timed endurance
 * races defaulted to lap-time sorting.
 *
 * When migrating a lap-based state, preserve its distance-based behaviour; for
 * timed sessions or partial fragments without `session.type`, carry over the
 * existing `timedRanking` choice.
 */
export function migrateStateV4toV5(input: unknown): Obj {
	if (!isObj(input)) return {};
	const out = structuredClone(input) as Obj;
	if (!isObj(out.graphics)) return out;

	const g: Obj = { ...out.graphics };
	if (isObj(g.tower)) {
		const tower: Obj = { ...g.tower };
		if ("timedRanking" in tower) {
			const isLaps = isObj(out.session) && out.session.type === "laps";
			tower.ranking = isLaps ? "distance" : tower.timedRanking;
			delete tower.timedRanking;
		}
		g.tower = tower;
	}
	out.graphics = g;
	return out;
}

/** Migrate a fragment through every version up to the current one. */
export function migrateFragment(input: unknown, fromVersion: number): Obj {
	let out = isObj(input) ? (structuredClone(input) as Obj) : {};
	if (fromVersion < 2) out = migrateStateV1toV2(out);
	if (fromVersion < 3) out = migrateStateV2toV3(out);
	if (fromVersion < 4) out = migrateStateV3toV4(out);
	if (fromVersion < 5) out = migrateStateV4toV5(out);
	return out;
}

/**
 * Detect the version of a stored state or replay fragment. v1 predates
 * versioning, so anything without the field is treated as v1.
 */
export function detectVersion(input: unknown): number {
	if (isObj(input) && typeof input.schemaVersion === "number")
		return input.schemaVersion;
	return 1;
}

/**
 * Migrate a persisted full AppState and fill in any fields the stored version
 * never had, so the result is always complete and current.
 */
export function migrateAppState(input: unknown): AppState {
	const version = detectVersion(input);
	if (version === APP_STATE_VERSION && isObj(input))
		return input as unknown as AppState;

	log.info("Migrating persisted state", {
		from: version,
		to: APP_STATE_VERSION,
	});
	const migrated = migrateFragment(input, version);
	const merged = fillDefaults(
		migrated,
		createDefaultState() as unknown as Obj,
	);
	merged.schemaVersion = APP_STATE_VERSION;
	return merged as unknown as AppState;
}

/**
 * Recursively fill in keys the migrated state is missing, using defaults.
 * Existing values always win — including explicit nulls, which are meaningful
 * (a null lowerThird means "hidden", not "unset").
 */
function fillDefaults(value: Obj, defaults: Obj): Obj {
	const out: Obj = { ...defaults, ...value };
	for (const key of Object.keys(defaults)) {
		const d = defaults[key];
		const v = value[key];
		if (isObj(d) && isObj(v)) out[key] = fillDefaults(v, d);
	}
	return out;
}
