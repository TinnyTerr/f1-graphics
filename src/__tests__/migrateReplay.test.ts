import { describe, expect, test } from "bun:test";
import { createDefaultState } from "../client/shared/defaultState";
import type { AppState, Driver } from "../client/shared/types";
import {
	migrateReplaySchema,
	REPLAY_SCHEMA_VERSION,
} from "../server/replay/migrateReplay";
import {
	ReplayManager,
	type ReplaySchema,
} from "../server/replay/ReplayManager";
import { StateManager } from "../server/state/StateManager";

// A hand-written v1 checkpoint replay of exactly the kind the user has on disk.
const V1_REPLAY: ReplaySchema = {
	sessionName: "LEGACY GP",
	cars: [
		{
			number: 1,
			code: "VER",
			firstName: "Max",
			lastName: "Verstappen",
			teamName: "Red Bull Racing",
			teamColour: "#3671C6",
			checkpoints: ["00:10.00", "00:20.00", "00:30.00"],
		},
		{
			number: 4,
			code: "NOR",
			firstName: "Lando",
			lastName: "Norris",
			teamName: "McLaren",
			teamColour: "#FF8000",
			checkpoints: ["00:12.50", "00:22.50"],
		},
	],
	events: [
		{ time: "00:15.00", flag: "yellow" },
		{ time: "00:25.00", car: "NOR", inPit: true },
		{ time: "00:40.00", car: "NOR", retired: true },
		{ time: "00:05.00", replayOverlay: true, label: "SLOW MO" },
		{
			time: "00:35.00",
			state: { graphics: { timingTowerMode: "interval" } },
		} as never,
	],
	durationMs: 45_000,
};

function freshState(): AppState {
	const s = createDefaultState();
	s.drivers = [];
	return s;
}

describe("migrateReplaySchema", () => {
	const m = migrateReplaySchema(V1_REPLAY);

	test("stamps the current version and drops cars[]", () => {
		expect(m.schemaVersion).toBe(REPLAY_SCHEMA_VERSION);
		expect(m.cars).toBeUndefined();
	});

	test("converts checkpoints into timed drivers snapshots", () => {
		const driverEvents = (m.events ?? []).filter(
			(e) => "state" in e && e.state.drivers,
		);
		// One at t=0 plus one per distinct checkpoint/status timestamp.
		expect(driverEvents.length).toBeGreaterThan(1);

		const first = driverEvents[0] as { state: { drivers: Driver[] } };
		expect(first.state.drivers.map((d) => d.code)).toEqual(["VER", "NOR"]);
		expect(first.state.drivers[0]!.teamName).toBe("Red Bull Racing");
		expect(first.state.drivers[0]!.gap).toBe("LEADER");
	});

	test("bakes retired and inPit events into the snapshots", () => {
		// Those event kinds no longer exist after migration…
		expect(
			(m.events ?? []).some((e) => "retired" in e || "inPit" in e),
		).toBe(false);

		// …their effect shows up in the driver snapshots instead.
		const snapshots = (m.events ?? []).filter(
			(e): e is { time: string; state: { drivers: Driver[] } } =>
				"state" in e && Boolean(e.state.drivers),
		);
		const afterPit = snapshots.find((e) => e.time === "00:25.00");
		expect(
			afterPit?.state.drivers.find((d) => d.code === "NOR")?.status,
		).toBe("pit_in");

		const afterRetire = snapshots.find((e) => e.time === "00:40.00");
		const nor = afterRetire?.state.drivers.find((d) => d.code === "NOR");
		expect(nor?.status).toBe("dnf");
		expect(nor?.gap).toBe("DNF");
	});

	test("computes gaps from checkpoint crossings", () => {
		const snapshots = (m.events ?? []).filter(
			(e): e is { time: string; state: { drivers: Driver[] } } =>
				"state" in e && Boolean(e.state.drivers),
		);
		// At 00:12.50 both have crossed checkpoint 0: VER at 10.00, NOR at 12.50.
		const at1250 = snapshots.find((e) => e.time === "00:12.50");
		const nor = at1250?.state.drivers.find((d) => d.code === "NOR");
		expect(nor?.gap).toBe("+2.500");
	});

	test("preserves flag and overlay events, migrating embedded state", () => {
		expect((m.events ?? []).some((e) => "flag" in e)).toBe(true);
		expect((m.events ?? []).some((e) => "replayOverlay" in e)).toBe(true);

		// The embedded v1 graphics fragment is regrouped to the v2 shape.
		const stateEv = (m.events ?? []).find(
			(e) => "state" in e && e.state.graphics,
		) as { state: { graphics: { tower: { mode: string } } } };
		expect(stateEv.state.graphics.tower.mode).toBe("interval");
	});

	test("keeps events in chronological order", () => {
		const times = (m.events ?? []).map((e) => e.time);
		expect([...times].sort()).toEqual(times);
	});

	test("is idempotent", () => {
		expect(migrateReplaySchema(m)).toBe(m);
	});
});

describe("legacy replay playback", () => {
	test("a v1 checkpoint file still plays back through the single engine", async () => {
		const sm = new StateManager(freshState());
		const manager = new ReplayManager();
		manager.store(V1_REPLAY);
		manager.start(sm);

		// t=0 snapshot lands immediately — this is the case that never fired
		// before the timeline fix.
		await new Promise((r) => setTimeout(r, 40));
		expect(sm.state.drivers.map((d) => d.code)).toEqual(["VER", "NOR"]);
		expect(sm.state.session.name).toBe("LEGACY GP");
		expect(sm.state.replay.playing).toBe(true);

		manager.stop();
	});

	test("the on-air bug event drives the graphic, not the engine", async () => {
		const sm = new StateManager(freshState());
		const manager = new ReplayManager();
		manager.store(V1_REPLAY);
		manager.start(sm);
		manager.seek(6_000); // past the 00:05.00 replayOverlay event

		expect(sm.state.graphics.replayBug.visible).toBe(true);
		expect(sm.state.graphics.replayBug.label).toBe("SLOW MO");
		manager.stop();
	});

	test("migrates embedded AppState v2/v3 fragments inside a v2 replay file", () => {
		const v2ReplayWithV3State: ReplaySchema = {
			schemaVersion: 2,
			sessionName: "V3 EMBEDDED",
			initialState: {
				schemaVersion: 3,
				graphics: {
					tower: { mode: "gap", timedSortMode: "gap" },
				},
			} as unknown as ReplaySchema["initialState"],
			events: [
				{
					time: "00:01.00",
					state: {
						graphics: { tower: { timedSortMode: "laptime" } },
					} as unknown as Record<string, unknown>,
				},
			],
		};
		const migrated = migrateReplaySchema(v2ReplayWithV3State);
		expect(migrated.initialState?.graphics?.tower?.timedRanking).toBe(
			"distance",
		);
		const ev0 = migrated.events?.[0];
		expect(
			ev0 && "state" in ev0
				? ev0.state.graphics?.tower?.timedRanking
				: undefined,
		).toBe("laptime");
	});
});
