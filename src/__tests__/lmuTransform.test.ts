import { describe, expect, test } from "bun:test";
import { LmuConnector } from "../server/external/LmuConnector";
import { standingsToDrivers } from "../server/external/lmu-transform";
import type { LmuStandingsBody } from "../server/external/lmu-types";
import { INITIAL_STATE } from "../server/state/initialState";
import { StateManager } from "../server/state/StateManager";

function makeBody(
	overrides: Partial<LmuStandingsBody> & {
		slotID: number;
		driverName: string;
	},
): LmuStandingsBody {
	return {
		bestLapTime: 92.5,
		carClass: "LMGT3",
		carNumber: String(overrides.slotID + 1),
		finishStatus: "FSTAT_NONE",
		fullTeamName: "Test Team",
		gamePhase: "GREEN",
		inGarageStall: false,
		lapsBehindLeader: 0,
		lapsCompleted: 10,
		lastLapTime: 93.1,
		penalties: 0,
		pitstops: 0,
		pitting: false,
		player: false,
		position: overrides.slotID + 1,
		timeBehindLeader: overrides.slotID * 1.5,
		timeBehindNext: 1.5,
		vehicleFilename: "car.veh",
		vehicleName: "Car",
		...overrides,
	};
}

describe("standingsToDrivers", () => {
	test("disambiguates colliding 3-letter surname codes so keys never duplicate", () => {
		const bodies = [
			makeBody({ slotID: 1, driverName: "Alex Harrison", position: 1 }),
			makeBody({ slotID: 2, driverName: "Ben Hartley", position: 2 }),
			makeBody({ slotID: 3, driverName: "Carl Harvey", position: 3 }),
			makeBody({ slotID: 4, driverName: "Dan Anderson", position: 4 }),
			makeBody({ slotID: 5, driverName: "Eric Andrews", position: 5 }),
		];
		const { drivers } = standingsToDrivers(bodies, new Map());
		const codes = drivers.map((d) => d.code);
		expect(new Set(codes).size).toBe(5);
		expect(codes).toEqual(["HAR", "HA2", "HA3", "AND", "AN2"]);
	});
});

describe("LmuConnector", () => {
	test("defaults standingsMinIntervalMs to a non-zero throttle for high-rate LMU feeds", () => {
		const sm = new StateManager(INITIAL_STATE);
		const lmu = new LmuConnector(sm);
		expect(lmu.config.standingsMinIntervalMs).toBeGreaterThanOrEqual(200);
	});
});
