import { describe, expect, test } from "bun:test";
import { AcConnector } from "../server/external/AcConnector";
import { snapshotToDrivers } from "../server/external/ac-transform";
import type { AcCarSnapshot, AcSnapshot } from "../server/external/ac-types";
import { driverCode } from "../server/external/lmu-transform";
import { INITIAL_STATE } from "../server/state/initialState";
import { StateManager } from "../server/state/StateManager";

// Most transform tests don't care about uniqueness — use the raw name code.
const rawCode = (c: AcCarSnapshot) => driverCode(c.driverName);

function makeCar(over: Partial<AcCarSnapshot>): AcCarSnapshot {
	return {
		index: 0,
		position: 1,
		number: 1,
		driverName: "Max Verstappen",
		carName: "RB20",
		teamName: "Red Bull",
		bestLapMs: 90000,
		lastLapMs: 90500,
		lapCount: 5,
		splinePosition: 0.5,
		totalTimeMs: 450000,
		gapToLeaderMs: 0,
		isInPit: false,
		isInPitlane: false,
		isRetired: false,
		compoundIndex: 0,
		compound: "Soft",
		connected: true,
		...over,
	};
}

function makeSnapshot(cars: AcCarSnapshot[]): AcSnapshot {
	return {
		session: {
			trackName: "Spa",
			trackId: "spa",
			sessionType: 3, // Race
			sessionName: "Race",
			isTimedRace: false,
			totalLaps: 20,
			leaderLap: 5,
			timeLeftMs: -1,
			eventTimeMs: 60000,
			flagColor: "green",
		},
		cars,
	};
}

describe("ac-transform", () => {
	test("orders drivers by position and computes gap/interval", () => {
		const snap = makeSnapshot([
			makeCar({
				index: 1,
				position: 2,
				driverName: "Lando Norris",
				gapToLeaderMs: 2500,
			}),
			makeCar({
				index: 0,
				position: 1,
				driverName: "Max Verstappen",
				gapToLeaderMs: 0,
			}),
			makeCar({
				index: 2,
				position: 3,
				driverName: "Charles Leclerc",
				gapToLeaderMs: 4000,
			}),
		]);
		const drivers = snapshotToDrivers(snap, rawCode);
		expect(drivers.map((d) => d.position)).toEqual([1, 2, 3]);
		expect(drivers[0]?.gap).toBe("LEADER");
		expect(drivers[1]?.gap).toBe("+2.500");
		expect(drivers[1]?.interval).toBe("+2.500");
		expect(drivers[2]?.interval).toBe("+1.500"); // 4.0 - 2.5
		expect(drivers[0]?.code).toBe("VER");
	});

	test("marks the fastest lap and maps tyre compound", () => {
		const snap = makeSnapshot([
			makeCar({
				index: 0,
				position: 1,
				bestLapMs: 91000,
				compound: "Hard",
			}),
			makeCar({
				index: 1,
				position: 2,
				driverName: "Lando Norris",
				bestLapMs: 90000,
				compound: "Medium",
			}),
		]);
		const drivers = snapshotToDrivers(snap, rawCode);
		expect(drivers[0]?.isFastestLap).toBe(false);
		expect(drivers[1]?.isFastestLap).toBe(true);
		expect(drivers[0]?.tyre).toBe("hard");
		expect(drivers[1]?.tyre).toBe("medium");
	});

	test("ignores disconnected cars", () => {
		const snap = makeSnapshot([
			makeCar({ index: 0, position: 1 }),
			makeCar({ index: 1, position: 2, connected: false }),
		]);
		expect(snapshotToDrivers(snap, rawCode)).toHaveLength(1);
	});
});

describe("AcConnector", () => {
	test("ingest applies drivers and session to live state", () => {
		const sm = new StateManager(INITIAL_STATE);
		const ac = new AcConnector(sm);
		ac.ingest(
			makeSnapshot([
				makeCar({ index: 0, position: 1 }),
				makeCar({ index: 1, position: 2, driverName: "Lando Norris" }),
			]),
		);
		expect(sm.state.drivers).toHaveLength(2);
		expect(sm.state.session.type).toBe("laps");
		expect(sm.state.session.totalLaps).toBe(20);
		expect(sm.state.session.lap).toBe(5);
		expect(ac.status.connected).toBe(true);
		expect(ac.status.driverCount).toBe(2);
	});

	test("autoApply=false suppresses live patches but still tracks status", () => {
		const sm = new StateManager(INITIAL_STATE);
		const ac = new AcConnector(sm);
		ac.config.autoApply = false;
		const before = sm.state.drivers.length;
		ac.ingest(makeSnapshot([makeCar({ index: 0, position: 1 })]));
		expect(sm.state.drivers.length).toBe(before);
		expect(ac.status.driverCount).toBe(1);
	});

	test("recording exports a schema-shaped replay file with checkpoints", () => {
		const sm = new StateManager(INITIAL_STATE);
		const ac = new AcConnector(sm);
		ac.config.checkpointIntervalSec = 10;

		// First snapshot at t=60s starts the clock.
		const t = (ms: number, gap: number): AcSnapshot => {
			const s = makeSnapshot([
				makeCar({ index: 0, position: 1, gapToLeaderMs: 0 }),
				makeCar({
					index: 1,
					position: 2,
					driverName: "Lando Norris",
					gapToLeaderMs: gap,
				}),
			]);
			s.session.eventTimeMs = ms;
			return s;
		};

		ac.startRecording();
		ac.ingest(t(60000, 2000)); // start, first checkpoint at elapsed 0
		ac.ingest(t(71000, 2000)); // +11s → second checkpoint
		ac.stopRecording();

		const replay = ac.exportRecording() as {
			sessionName: string;
			cars: Array<{
				code: string;
				teamName: string;
				teamColour: string;
				checkpoints: string[];
			}>;
		} | null;
		expect(replay).not.toBeNull();
		if (!replay) return;
		expect(replay.cars).toHaveLength(2);
		const leader = replay.cars.find((c) => c.code === "VER");
		expect(leader?.checkpoints.length).toBeGreaterThanOrEqual(2);
		// Checkpoint format MM:SS.cs
		expect(leader?.checkpoints[0]).toMatch(/^\d{2}:\d{2}\.\d{2}$/);
		expect(leader?.teamName).toBeTruthy();
		expect(leader?.teamColour).toBeTruthy();
	});

	test("recording captures pit, retired, flag, and lap state changes", () => {
		const sm = new StateManager(INITIAL_STATE);
		const ac = new AcConnector(sm);
		ac.config.checkpointIntervalSec = 10;

		const t = (
			ms: number,
			over: Partial<AcCarSnapshot> = {},
		): AcSnapshot => {
			const s = makeSnapshot([
				makeCar({ index: 0, position: 1, gapToLeaderMs: 0, ...over }),
			]);
			s.session.eventTimeMs = ms;
			return s;
		};

		ac.startRecording();
		ac.ingest(t(60000)); // baseline: green, not in pit, lap 5
		ac.ingest({
			...t(61000, { isInPit: true }),
			session: { ...t(61000).session, flagColor: "yellow" },
		});
		ac.ingest(t(62000, { isInPit: false }));
		ac.ingest(t(63000, { isRetired: true }));
		const later = t(64000, { isRetired: true });
		later.session.leaderLap = 6;
		ac.ingest(later);
		ac.stopRecording();

		const replay = ac.exportRecording() as {
			events: Array<Record<string, unknown>>;
		} | null;
		expect(replay).not.toBeNull();
		if (!replay) return;

		const flagEvents = replay.events.filter((e) => "flag" in e);
		expect(flagEvents.some((e) => e.flag === "yellow")).toBe(true);

		const pitEvents = replay.events.filter((e) => "inPit" in e);
		expect(pitEvents.some((e) => e.inPit === true)).toBe(true);
		expect(pitEvents.some((e) => e.inPit === false)).toBe(true);

		const retiredEvents = replay.events.filter((e) => "retired" in e);
		expect(retiredEvents.some((e) => e.retired === true)).toBe(true);

		const stateEvents = replay.events.filter((e) => "state" in e);
		expect(
			stateEvents.some(
				(e) =>
					(e.state as { session?: { lap?: number } }).session?.lap ===
					6,
			),
		).toBe(true);
	});

	test("exportRecording returns null when nothing recorded", () => {
		const sm = new StateManager(INITIAL_STATE);
		const ac = new AcConnector(sm);
		expect(ac.exportRecording()).toBeNull();
	});

	test("assigns unique, stable codes when surnames collide", () => {
		const sm = new StateManager(INITIAL_STATE);
		const ac = new AcConnector(sm);
		ac.ingest(
			makeSnapshot([
				makeCar({
					index: 0,
					number: 47,
					position: 1,
					driverName: "Mick Schumacher",
				}),
				makeCar({
					index: 1,
					number: 11,
					position: 2,
					driverName: "Ralf Schumacher",
				}),
				makeCar({
					index: 2,
					number: 5,
					position: 3,
					driverName: "Michael Schumacher",
				}),
			]),
		);
		const codes = sm.state.drivers.map((d) => d.code);
		expect(new Set(codes).size).toBe(3); // no duplicates
		expect(codes).toContain("SCH");

		// Codes are stable across snapshots even as positions shuffle.
		const firstByNumber = new Map(
			sm.state.drivers.map((d) => [d.number, d.code]),
		);
		ac.config.applyMinIntervalMs = 0;
		ac.ingest(
			makeSnapshot([
				makeCar({
					index: 2,
					number: 5,
					position: 1,
					driverName: "Michael Schumacher",
				}),
				makeCar({
					index: 0,
					number: 47,
					position: 2,
					driverName: "Mick Schumacher",
				}),
				makeCar({
					index: 1,
					number: 11,
					position: 3,
					driverName: "Ralf Schumacher",
				}),
			]),
		);
		for (const d of sm.state.drivers) {
			expect(d.code).toBe(firstByNumber.get(d.number) ?? "");
		}
	});

	test("WebSocket open/close drives connection status", () => {
		const sm = new StateManager(INITIAL_STATE);
		const ac = new AcConnector(sm);
		expect(ac.status.connected).toBe(false);
		ac.handleWsOpen();
		expect(ac.status.connected).toBe(true);
		ac.handleWsClose();
		expect(ac.status.connected).toBe(false);
	});

	test("applyMinIntervalMs throttles live applies", () => {
		const sm = new StateManager(INITIAL_STATE);
		const ac = new AcConnector(sm);
		ac.config.applyMinIntervalMs = 10_000;
		ac.ingest(makeSnapshot([makeCar({ index: 0, position: 1 })]));
		expect(sm.state.drivers).toHaveLength(1);
		// Second snapshot within the window must not re-apply (still 1 driver).
		ac.ingest(
			makeSnapshot([
				makeCar({ index: 0, position: 1 }),
				makeCar({ index: 1, position: 2, driverName: "Lando Norris" }),
			]),
		);
		expect(sm.state.drivers).toHaveLength(1);
	});
});
