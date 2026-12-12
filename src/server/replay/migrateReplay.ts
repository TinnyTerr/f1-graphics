import {
	APP_STATE_VERSION,
	type AppState,
	type DeepPartial,
	type Driver,
} from "../../client/shared/types";
import { log } from "../logger";
import { detectVersion, migrateFragment } from "../state/migrate";
import type { Flag, ReplayEvent, ReplaySchema } from "./ReplayManager";

/**
 * Forward-migration for recorded and hand-written replay files.
 *
 * Two things change in v2:
 *
 *  1. Embedded AppState fragments (`initialState`, and every `state` event)
 *     follow the regrouped v2 schema, so each is run through the same state
 *     migration used for persisted state.
 *
 *  2. The `cars[]` checkpoint format is converted into ordinary `state` events
 *     at load time. It used to be a second, permanently-resident playback
 *     engine inside ReplayManager that actively fought the recorder-produced
 *     path — `_prepare` rebuilt `drivers` from `cars[]` *after* applying
 *     `initialState`, clobbering the snapshot whenever a file had both. Doing
 *     the conversion once here means playback has exactly one code path.
 *
 * Hand-written checkpoint replays therefore keep working unchanged; they are
 * just translated on the way in.
 */

/** Bumped when the replay file format changes incompatibly. */
export const REPLAY_SCHEMA_VERSION = 2;

interface ReplayCar {
	number: number;
	code: string;
	firstName: string;
	lastName: string;
	teamName: string;
	teamColour: string;
	checkpoints: string[];
}

/**
 * v1 hand-written files (and the old JSON Schema that documented them) spelled
 * the ending flags `safety_car_end` / `vsc_end`. The player never mapped those,
 * so they silently fell back to a green flag; they are renamed here instead.
 */
const LEGACY_FLAGS: Record<string, Flag> = {
	safety_car_end: "safety_car_ending",
	vsc_end: "vsc_ending",
};

function normaliseFlag(flag: string): Flag {
	return LEGACY_FLAGS[flag] ?? (flag as Flag);
}

function parseReplayTime(t: string): number {
	const [m, rest] = t.split(":");
	const [s, cs] = (rest ?? "0.0").split(".");
	return (
		parseInt(m ?? "0", 10) * 60_000 +
		parseInt(s ?? "0", 10) * 1_000 +
		parseInt(cs ?? "0", 10) * 10
	);
}

function formatReplayTime(elapsedMs: number): string {
	const totalSeconds = Math.max(0, elapsedMs) / 1000;
	const m = Math.floor(totalSeconds / 60);
	const s = Math.floor(totalSeconds % 60);
	const cs = Math.floor((totalSeconds % 1) * 100);
	return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}.${cs
		.toString()
		.padStart(2, "0")}`;
}

function formatGap(ms: number): string {
	return `+${(ms / 1_000).toFixed(3)}`;
}

function baseDriver(car: ReplayCar, position: number): Driver {
	return {
		position,
		code: car.code,
		number: car.number,
		firstName: car.firstName,
		lastName: car.lastName,
		teamName: car.teamName,
		teamColour: car.teamColour,
		tyre: "medium",
		tyreAge: 0,
		tyreIsNew: true,
		gap: position === 1 ? "LEADER" : "---",
		interval: "---",
		lastLap: null,
		fastestLap: null,
		isFastestLap: false,
		sectors: [
			{ time: null, status: "grey" },
			{ time: null, status: "grey" },
			{ time: null, status: "grey" },
		],
		drs: "off",
		status: "racing",
		pitStops: 0,
		positionChange: 0,
		penalties: [],
		inFight: null,
	};
}

/**
 * Convert a checkpoint-based `cars[]` replay into timed `drivers` state events.
 * Reproduces the ordering, gap and interval maths the old in-engine
 * implementation used, so converted files play back identically.
 */
function carsToStateEvents(
	cars: ReplayCar[],
	events: ReplayEvent[],
): ReplayEvent[] {
	const initialDrivers = cars.map((car, i) => baseDriver(car, i + 1));
	const progress = cars.map(() => ({ cpIdx: -1, timeMs: 0 }));
	const overrides = cars.map(() => ({ retired: false, inPit: false }));

	function gapBetween(behindIdx: number, aheadIdx: number): string {
		const b = progress[behindIdx];
		const a = progress[aheadIdx];
		if (!b || !a || b.cpIdx < 0 || a.cpIdx < 0) return "---";
		const common = Math.min(b.cpIdx, a.cpIdx);
		const aheadCp = cars[aheadIdx]?.checkpoints[common];
		const behindCp = cars[behindIdx]?.checkpoints[common];
		if (!aheadCp || !behindCp) return "---";
		return formatGap(parseReplayTime(behindCp) - parseReplayTime(aheadCp));
	}

	function buildDrivers(): Driver[] {
		const activeIdxs = cars
			.map((_, i) => i)
			.filter((i) => !overrides[i]?.retired)
			.sort((a, b) => {
				const pa = progress[a];
				const pb = progress[b];
				if (!pa || !pb) return 0;
				if (pb.cpIdx !== pa.cpIdx) return pb.cpIdx - pa.cpIdx;
				return pa.timeMs - pb.timeMs;
			});
		const retiredIdxs = cars
			.map((_, i) => i)
			.filter((i) => overrides[i]?.retired);
		const leaderIdx = activeIdxs[0] ?? 0;

		const active = activeIdxs
			.map((ci, pos) => {
				const cpIdx = progress[ci]?.cpIdx ?? -1;
				const base = initialDrivers[ci];
				if (!base) return null;
				return {
					...base,
					status: overrides[ci]?.inPit
						? ("pit_in" as const)
						: ("racing" as const),
					position: pos + 1,
					gap:
						ci === leaderIdx
							? "LEADER"
							: cpIdx >= 0
								? gapBetween(ci, leaderIdx)
								: "---",
					interval:
						pos > 0 && cpIdx >= 0
							? gapBetween(ci, activeIdxs[pos - 1] ?? 0)
							: "---",
				};
			})
			.filter((d): d is NonNullable<typeof d> => d !== null);

		const retired = retiredIdxs
			.map((ci, i) => {
				const base = initialDrivers[ci];
				if (!base) return null;
				return {
					...base,
					status: "dnf" as const,
					position: active.length + i + 1,
					gap: "DNF",
					interval: "---",
				};
			})
			.filter((d): d is NonNullable<typeof d> => d !== null);

		return [...active, ...retired];
	}

	// Every moment the field changes: a checkpoint crossing, a retirement or a
	// pit-status change. Sorted so the simulation runs in playback order.
	type Mutation = { timeMs: number; apply: () => void };
	const mutations: Mutation[] = [];

	cars.forEach((car, ci) => {
		car.checkpoints.forEach((cp, j) => {
			const timeMs = parseReplayTime(cp);
			mutations.push({
				timeMs,
				apply: () => {
					progress[ci] = { cpIdx: j, timeMs };
				},
			});
		});
	});

	for (const ev of events) {
		if (!("retired" in ev) && !("inPit" in ev)) continue;
		const ci = cars.findIndex(
			(c) => c.code === (ev as { car: string }).car,
		);
		if (ci === -1) {
			log.warn("Replay migration: event references unknown car", {
				car: (ev as { car: string }).car,
			});
			continue;
		}
		const timeMs = parseReplayTime(ev.time);
		if ("retired" in ev) {
			const r = ev.retired;
			mutations.push({
				timeMs,
				apply: () => {
					const o = overrides[ci];
					if (o) o.retired = r;
				},
			});
		} else {
			const p = (ev as { inPit: boolean }).inPit;
			mutations.push({
				timeMs,
				apply: () => {
					const o = overrides[ci];
					if (o) o.inPit = p;
				},
			});
		}
	}

	mutations.sort((a, b) => a.timeMs - b.timeMs);

	// Everything the checkpoint format actually knows about. Later snapshots
	// carry only these keys, so fields v1 never recorded — tyre, sectors, lap
	// times — stay owned by whoever set them last (initial snapshot or
	// operator) instead of being reset to the invented defaults on every
	// crossing. Playback merges each entry by code (see ReplayManager).
	function dynamicDrivers(): DeepPartial<Driver>[] {
		return buildDrivers().map(
			({ code, position, gap, interval, status }) => ({
				code,
				position,
				gap,
				interval,
				status,
			}),
		);
	}

	// Emit one drivers snapshot per distinct timestamp, after all mutations at
	// that instant have been applied — matching the old engine, where several
	// events at the same time each rebuilt from the same accumulated state.
	const out: ReplayEvent[] = [];
	// The opening snapshot is complete: it has to populate drivers that are not
	// in state at all, so every required Driver field must be present.
	if (initialDrivers.length > 0)
		out.push({
			time: formatReplayTime(0),
			state: { drivers: buildDrivers() } as DeepPartial<AppState>,
		});

	let i = 0;
	while (i < mutations.length) {
		const first = mutations[i];
		if (!first) break;
		const t = first.timeMs;
		while (i < mutations.length) {
			const m = mutations[i];
			if (!m || m.timeMs !== t) break;
			m.apply();
			i++;
		}
		out.push({
			time: formatReplayTime(t),
			state: { drivers: dynamicDrivers() } as DeepPartial<AppState>,
		});
	}

	return out;
}

/** Detect a replay file's version. Files predating versioning are v1. */
export function detectReplayVersion(schema: unknown): number {
	if (
		schema !== null &&
		typeof schema === "object" &&
		typeof (schema as { schemaVersion?: unknown }).schemaVersion ===
			"number"
	)
		return (schema as { schemaVersion: number }).schemaVersion;
	return 1;
}

/**
 * Migrate a replay file to the current format. Safe to call on an already
 * current file — it is returned unchanged.
 */
export function migrateReplaySchema(input: ReplaySchema): ReplaySchema {
	const version = detectReplayVersion(input);
	if (version >= REPLAY_SCHEMA_VERSION) {
		// Replay file is already v2+, but embedded AppState snapshots/patches
		// recorded on an older AppState version (e.g. v2/v3) still need to be
		// forward-migrated to APP_STATE_VERSION.
		const stateVersion = input.initialState
			? detectVersion(input.initialState)
			: APP_STATE_VERSION;
		if (stateVersion >= APP_STATE_VERSION) return input;

		log.info("Migrating embedded AppState in replay file", {
			from: stateVersion,
			to: APP_STATE_VERSION,
			session: input.sessionName,
		});
		const migratedInitial = migrateFragment(
			input.initialState,
			stateVersion,
		) as DeepPartial<AppState>;
		migratedInitial.schemaVersion = APP_STATE_VERSION;
		const migratedEvents: ReplayEvent[] = (input.events ?? []).map((ev) =>
			"state" in ev
				? {
						time: ev.time,
						state: migrateFragment(
							ev.state,
							stateVersion,
						) as DeepPartial<AppState>,
					}
				: ev,
		);
		return {
			...input,
			initialState: migratedInitial,
			events: migratedEvents,
		};
	}

	const cars = (input.cars ?? []) as ReplayCar[];
	const events = input.events ?? [];

	log.info("Migrating replay file", {
		from: version,
		to: REPLAY_SCHEMA_VERSION,
		session: input.sessionName,
		cars: cars.length,
		events: events.length,
	});

	// Migrate every embedded AppState fragment into the v2 shape, and normalise
	// the flag spellings v1 files used.
	const migratedEvents: ReplayEvent[] = events.map((ev) => {
		if ("state" in ev)
			return {
				time: ev.time,
				state: migrateFragment(
					ev.state,
					version,
				) as DeepPartial<AppState>,
			};
		if ("flag" in ev)
			return { time: ev.time, flag: normaliseFlag(ev.flag) };
		return ev;
	});

	// Checkpoint cars become plain drivers snapshots; the retired/inPit events
	// that drove them are now baked into those snapshots and can be dropped.
	const converted =
		cars.length > 0
			? carsToStateEvents(cars, events)
			: ([] as ReplayEvent[]);
	const withoutCarEvents = migratedEvents.filter(
		(ev) => !("retired" in ev) && !("inPit" in ev),
	);

	const allEvents = [...converted, ...withoutCarEvents].sort(
		(a, b) => parseReplayTime(a.time) - parseReplayTime(b.time),
	);

	const migrated: ReplaySchema = {
		...input,
		schemaVersion: REPLAY_SCHEMA_VERSION,
		events: allEvents,
	};
	if (input.initialState)
		migrated.initialState = migrateFragment(
			input.initialState,
			detectVersion(input.initialState) === 1 ? 1 : version,
		) as DeepPartial<AppState>;
	// The checkpoint format is gone; playback reads only initialState + events.
	migrated.cars = undefined;

	log.info("Replay migration complete", {
		events: allEvents.length,
		fromCheckpoints: converted.length,
	});
	return migrated;
}
