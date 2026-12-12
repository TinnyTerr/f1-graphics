import { describe, expect, test } from "bun:test";
import { APP_STATE_VERSION } from "../client/shared/types";
import {
	detectVersion,
	migrateAppState,
	migrateStateV1toV2,
	migrateStateV2toV3,
	migrateStateV3toV4,
	migrateStateV4toV5,
} from "../server/state/migrate";

// A representative v1 state, matching the shape that shipped in .cache/state.json
// and inside recorded replay files' initialState.
const V1_STATE = {
	session: { name: "BAHRAIN GRAND PRIX", type: "laps", lap: 23 },
	drivers: [{ code: "VER", position: 1 }],
	trackStatus: "green",
	pitLane: { VER: { driverCode: "VER" } },
	graphics: {
		series: "F1",
		timingTowerMode: "interval",
		timingTowerLayout: "per_class",
		timingTowerScroll: true,
		timingTowerScrollInterval: 5000,
		timingTowerScrollWindowSize: 12,
		timingTowerPinnedRows: 2,
		timingTowerScrollPage: 3,
		timedSortMode: "laptime",
		trackMap: true,
		trackMapSvg: "<svg/>",
		trackMapSize: 300,
		trackMapDriverDots: false,
		trackMapShowCodes: false,
		trackMapSectorOffset: 2,
		escDrivers: ["VER", "HAM"],
		escActive: true,
		escPiPDriver: "VER",
		replayMode: false,
		lowerThird: null,
		popoutsEnabled: true,
	},
	replay: {
		active: true,
		label: "SLOW MOTION",
		subLabel: "TURN 4",
		speedMultiplier: 0.5,
		currentTimeMs: 1234,
	},
	classes: [{ name: "LMP2", color: "#00f", driverLimit: 0 }],
	classFilter: "LMP2",
	miniSectorFlags: ["green", "yellow"],
	driverTrackPositions: { VER: 0.5 },
};

describe("detectVersion", () => {
	test("treats unversioned state as v1", () => {
		expect(detectVersion(V1_STATE)).toBe(1);
		expect(detectVersion({ schemaVersion: 2 })).toBe(2);
	});
});

describe("migrateStateV1toV2", () => {
	const m = migrateStateV1toV2(V1_STATE);
	const g = m.graphics as Record<string, Record<string, unknown>>;

	test("groups the flat timing-tower fields", () => {
		expect(g.tower).toEqual({
			mode: "interval",
			layout: "per_class",
			scroll: true,
			scrollInterval: 5000,
			scrollWindowSize: 12,
			pinnedRows: 2,
			scrollPage: 3,
			timedSortMode: "laptime",
		});
	});

	test("turns the trackMap boolean into a config object", () => {
		expect(g.trackMap).toEqual({
			visible: true,
			svg: "<svg/>",
			size: 300,
			driverDots: false,
			showCodes: false,
			sectorOffset: 2,
		});
	});

	test("groups the onboard/esc fields", () => {
		expect(g.onboard).toEqual({
			drivers: ["VER", "HAM"],
			active: true,
			pipDriver: "VER",
		});
	});

	test("drops the vestigial replayMode flag and old flat keys", () => {
		expect("replayMode" in g).toBe(false);
		expect("timingTowerMode" in g).toBe(false);
		expect("trackMapSvg" in g).toBe(false);
		expect("escDrivers" in g).toBe(false);
	});

	test("moves track-map telemetry to its own object", () => {
		expect(m.trackMap).toEqual({
			miniSectorFlags: ["green", "yellow"],
			driverPositions: { VER: 0.5 },
		});
		expect("miniSectorFlags" in m).toBe(false);
		expect("driverTrackPositions" in m).toBe(false);
	});

	test("pairs classes with their filter", () => {
		expect(m.classes).toEqual({
			list: [{ name: "LMP2", color: "#00f", driverLimit: 0 }],
			filter: "LMP2",
		});
		expect("classFilter" in m).toBe(false);
	});

	test("routes the old replay.active flag to the on-air bug graphic", () => {
		// This is the whole point of the split: `active` described the graphic,
		// not the playback engine.
		expect(g.replayBug).toEqual({
			visible: true,
			label: "SLOW MOTION",
			subLabel: "TURN 4",
		});
	});

	test("resets engine status rather than claiming mid-playback", () => {
		expect(m.replay).toMatchObject({
			playing: false,
			loaded: false,
			recording: false,
			speedMultiplier: 0.5,
		});
	});

	test("leaves untouched race data alone", () => {
		expect(m.drivers).toEqual([{ code: "VER", position: 1 }]);
		expect(m.pitLane).toEqual({ VER: { driverCode: "VER" } });
	});

	test("tolerates deep-partial fragments from replay events", () => {
		expect(
			migrateStateV1toV2({ graphics: { timingTowerMode: "tyres" } }),
		).toEqual({ graphics: { tower: { mode: "tyres" } } });

		expect(
			migrateStateV1toV2({ driverTrackPositions: { HAM: 0.2 } }),
		).toEqual({ trackMap: { driverPositions: { HAM: 0.2 } } });

		// A fragment touching nothing we moved passes straight through.
		expect(migrateStateV1toV2({ trackStatus: "red" })).toEqual({
			trackStatus: "red",
		});

		expect(migrateStateV1toV2({})).toEqual({});
	});

	test("does not mutate its input", () => {
		const before = JSON.stringify(V1_STATE);
		migrateStateV1toV2(V1_STATE);
		expect(JSON.stringify(V1_STATE)).toBe(before);
	});
});

describe("migrateStateV2toV3", () => {
	test("drops the dead tyreOverlay flag and leaves everything else alone", () => {
		const m = migrateStateV2toV3({
			schemaVersion: 2,
			graphics: {
				series: "F2",
				tyreOverlay: true,
				popoutsEnabled: false,
			},
			trackStatus: "red",
		});
		expect(m.graphics).toEqual({ series: "F2", popoutsEnabled: false });
		expect(m.trackStatus).toBe("red");
	});

	test("tolerates fragments with no graphics at all", () => {
		expect(migrateStateV2toV3({ trackStatus: "vsc" })).toEqual({
			trackStatus: "vsc",
		});
		expect(migrateStateV2toV3({})).toEqual({});
	});

	test("does not mutate its input", () => {
		const input = { graphics: { tyreOverlay: true } };
		migrateStateV2toV3(input);
		expect(input.graphics.tyreOverlay).toBe(true);
	});
});

describe("migrateStateV3toV4", () => {
	const towerOf = (o: Record<string, unknown>) =>
		(o.graphics as Record<string, Record<string, unknown>>).tower;

	test("only the gap sort meant distance-based ranking", () => {
		for (const [sort, ranking] of [
			["gap", "distance"],
			["laptime", "laptime"],
			["position", "laptime"],
		]) {
			const m = migrateStateV3toV4({
				schemaVersion: 3,
				graphics: { tower: { mode: "gap", timedSortMode: sort } },
			});
			expect(towerOf(m)).toEqual({ mode: "gap", timedRanking: ranking });
		}
	});

	test("leaves a tower that never carried the field alone", () => {
		const m = migrateStateV3toV4({
			schemaVersion: 3,
			graphics: { tower: { scrollPage: 2 } },
		});
		expect(towerOf(m)).toEqual({ scrollPage: 2 });
	});

	test("tolerates fragments with no graphics or no tower", () => {
		expect(migrateStateV3toV4({ trackStatus: "sc" })).toEqual({
			trackStatus: "sc",
		});
		expect(migrateStateV3toV4({ graphics: { series: "F3" } })).toEqual({
			graphics: { series: "F3" },
		});
		expect(migrateStateV3toV4({})).toEqual({});
	});

	test("does not mutate its input", () => {
		const input = { graphics: { tower: { timedSortMode: "gap" } } };
		migrateStateV3toV4(input);
		expect(input.graphics.tower.timedSortMode).toBe("gap");
	});
});

describe("migrateStateV4toV5", () => {
	const towerOf = (o: Record<string, unknown>) =>
		(o.graphics as Record<string, Record<string, unknown>>).tower;

	test("renames timedRanking to ranking for timed sessions and fragments", () => {
		const timed = migrateStateV4toV5({
			schemaVersion: 4,
			session: { type: "timed" },
			graphics: { tower: { mode: "gap", timedRanking: "laptime" } },
		});
		expect(towerOf(timed)).toEqual({ mode: "gap", ranking: "laptime" });

		const fragment = migrateStateV4toV5({
			graphics: { tower: { timedRanking: "distance" } },
		});
		expect(towerOf(fragment)).toEqual({ ranking: "distance" });
	});

	test("preserves distance ranking for lap-based sessions that previously ignored timedRanking", () => {
		const laps = migrateStateV4toV5({
			schemaVersion: 4,
			session: { type: "laps" },
			graphics: { tower: { mode: "gap", timedRanking: "laptime" } },
		});
		expect(towerOf(laps)).toEqual({ mode: "gap", ranking: "distance" });
	});
});

describe("migrateAppState", () => {
	// A stored v2 state predates ClassState.levels/levelFilter; without the
	// version bump forcing a defaults pass it would come back with
	// classes.levels undefined and take the tower down on first render.
	test("fills in the class levels a v2 state never had", () => {
		const s = migrateAppState({
			schemaVersion: 2,
			classes: { list: [{ name: "GT3", color: "#0f0", driverLimit: 0 }] },
			graphics: { tyreOverlay: true },
		});
		expect(s.schemaVersion).toBe(APP_STATE_VERSION);
		expect(s.classes.levels).toEqual([]);
		expect(s.classes.levelFilter).toBeNull();
		expect(s.classes.list).toHaveLength(1);
		expect(s.graphics.tower.driverIdent).toBe("code");
		expect(s.graphics.tower.showLocalYellow).toBe(true);
		expect("tyreOverlay" in s.graphics).toBe(false);
	});

	test("produces a complete, current-version state", () => {
		const s = migrateAppState(V1_STATE);
		expect(s.schemaVersion).toBe(APP_STATE_VERSION);
		// Migrated values survive…
		expect(s.graphics.tower.mode).toBe("interval");
		expect(s.graphics.tower.ranking).toBe("distance");
		expect(s.graphics.replayBug.visible).toBe(true);
		// …and fields v1 never had are filled from defaults.
		expect(s.graphics.popoutsEnabled).toBe(true);
		expect(s.replay.recordedEvents).toBe(0);
		expect(s.championship).toEqual({ visible: false, wdc: [], wcc: [] });
	});

	test("passes a current-version state through untouched", () => {
		const current = migrateAppState(V1_STATE);
		expect(migrateAppState(current)).toBe(current);
	});

	test("explicit nulls survive rather than being replaced by defaults", () => {
		const s = migrateAppState({
			...V1_STATE,
			graphics: { ...V1_STATE.graphics, lowerThird: null },
		});
		expect(s.graphics.lowerThird).toBeNull();
	});

	test("recovers from a totally empty or corrupt state", () => {
		const s = migrateAppState({});
		expect(s.schemaVersion).toBe(APP_STATE_VERSION);
		expect(s.graphics.tower.mode).toBe("gap");
		expect(s.drivers).toEqual([]);
	});
});
