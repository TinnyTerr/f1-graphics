import { describe, expect, test } from "bun:test";
import { LmuConnector } from "../server/external/LmuConnector";
import {
	gpStringToTrackStatus,
	overlayStateToTrackStatus,
	sessionInfoToTrackStatus,
	sessionTypeFromLmu,
	standingsToDrivers,
} from "../server/external/lmu-transform";
import type {
	LmuSessionInfo,
	LmuStandingsBody,
} from "../server/external/lmu-types";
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

function makeSessionInfo(
	overrides: Partial<LmuSessionInfo> = {},
): LmuSessionInfo {
	return {
		ambientTemp: 22,
		currentEventTime: 600,
		endEventTime: 3600,
		gameMode: "SERVER",
		gamePhase: 5,
		inRealtime: true,
		lapDistance: 3925,
		numberOfVehicles: 43,
		playerName: "Driver",
		raceCompletion: { timeCompletion: 0.16 },
		raining: 0,
		sectorFlag: ["UNKNOWN", "UNKNOWN", "UNKNOWN"],
		session: "RACE1",
		startEventTime: 0,
		trackName: "Indianapolis Road Course",
		trackTemp: 30,
		yellowFlagState: "NONE",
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

	test("orders by authoritative LMU position before lapsCompleted or timeBehindLeader", () => {
		const bodies = [
			makeBody({
				slotID: 1,
				driverName: "Slow ManyLaps",
				position: 2,
				lapsCompleted: 8,
				timeBehindLeader: 0,
			}),
			makeBody({
				slotID: 2,
				driverName: "Fast Pole",
				position: 1,
				lapsCompleted: 3,
				timeBehindLeader: 0,
			}),
		];
		const { drivers } = standingsToDrivers(bodies, new Map());
		expect(drivers.map((d) => d.lastName)).toEqual(["Pole", "ManyLaps"]);
		expect(drivers.map((d) => d.position)).toEqual([1, 2]);
	});

	test("formats lapped drivers with +N LAP(S) overall and in class", () => {
		const bodies = [
			makeBody({
				slotID: 1,
				driverName: "Lead Driver",
				position: 1,
				lapsCompleted: 12,
				lapsBehindLeader: 0,
				timeBehindLeader: 0,
			}),
			makeBody({
				slotID: 2,
				driverName: "Lapped Once",
				position: 2,
				lapsCompleted: 11,
				lapsBehindLeader: 1,
				timeBehindLeader: 0,
			}),
			makeBody({
				slotID: 3,
				driverName: "Lapped Twice",
				position: 3,
				lapsCompleted: 10,
				lapsBehindLeader: 2,
				timeBehindLeader: 0,
			}),
		];
		const { drivers } = standingsToDrivers(bodies, new Map());
		expect(drivers[0]?.gap).toBe("LEADER");
		expect(drivers[1]?.gap).toBe("+1 LAP");
		expect(drivers[1]?.classGap).toBe("+1 LAP");
		expect(drivers[2]?.gap).toBe("+2 LAPS");
		expect(drivers[2]?.classGap).toBe("+2 LAPS");
	});
});

describe("sessionInfoToTrackStatus", () => {
	test("treats sector yellow flags as yellow even when yellowFlagState is NONE", () => {
		const info = makeSessionInfo({
			yellowFlagState: "NONE",
			sectorFlag: ["UNKNOWN", "UNKNOWN", "YELLOW"],
		});
		expect(sessionInfoToTrackStatus(info)).toBe("yellow");
	});

	test("returns green when yellowFlagState is NONE and no sector has a yellow/red flag", () => {
		const info = makeSessionInfo({
			yellowFlagState: "NONE",
			sectorFlag: ["UNKNOWN", "UNKNOWN", "UNKNOWN"],
		});
		expect(sessionInfoToTrackStatus(info)).toBe("green");
	});

	test("prioritises red sector flag and FCY double yellow", () => {
		expect(
			sessionInfoToTrackStatus(
				makeSessionInfo({
					yellowFlagState: "DOUBLE_YELLOW",
					sectorFlag: ["UNKNOWN", "YELLOW", "UNKNOWN"],
				}),
			),
		).toBe("fcy");
		expect(
			sessionInfoToTrackStatus(
				makeSessionInfo({
					yellowFlagState: "NONE",
					sectorFlag: ["UNKNOWN", "RED", "YELLOW"],
				}),
			),
		).toBe("red");
	});

	test("maps LMU control panel fullCourseYellow and FCY gamePhase to fcy", () => {
		expect(
			overlayStateToTrackStatus({
				eventType: "",
				leagueName: "",
				leagueLogoType: "",
				primaryOverlays: {
					checkeredFlag: false,
					fullCourseYellow: true,
					greenFlag: false,
					redFlag: false,
					safetyCar: false,
					yellowFlag: false,
				},
				uiFlagStatus: null,
				raceControlMessage: "",
				selectedClassFilter: "",
				visibleClasses: [],
				towerDataOverlays: {},
			}),
		).toBe("fcy");
		expect(gpStringToTrackStatus("FULL_COURSE_YELLOW")).toBe("fcy");
		expect(gpStringToTrackStatus("FCY")).toBe("fcy");
	});
});

describe("sessionTypeFromLmu", () => {
	test("detects timed endurance RACE1 from finite endEventTime", () => {
		const info = makeSessionInfo({
			session: "RACE1",
			endEventTime: 3600,
			maximumLaps: 2147483647,
		});
		expect(sessionTypeFromLmu(info)).toBe("timed");
	});

	test("detects lap-based race when maximumLaps is set without a finite time limit", () => {
		const info = makeSessionInfo({
			session: "RACE1",
			endEventTime: 0,
			maximumLaps: 25,
		});
		expect(sessionTypeFromLmu(info)).toBe("laps");
	});

	test("treats practice and qualifying as timed", () => {
		expect(
			sessionTypeFromLmu(makeSessionInfo({ session: "PRACTICE1" })),
		).toBe("timed");
		expect(
			sessionTypeFromLmu(makeSessionInfo({ session: "QUALIFY1" })),
		).toBe("timed");
	});
});

describe("LmuConnector", () => {
	test("defaults standingsMinIntervalMs to a non-zero throttle for high-rate LMU feeds", () => {
		const sm = new StateManager(INITIAL_STATE);
		const lmu = new LmuConnector(sm);
		expect(lmu.config.standingsMinIntervalMs).toBeGreaterThanOrEqual(200);
	});

	test("sets timed + distance ranking and sector yellow on RACE1 sessionInfo without clobbering operator overrides", () => {
		const sm = new StateManager(INITIAL_STATE);
		const lmu = new LmuConnector(sm);
		const handlePacket = (
			lmu as unknown as { handlePacket: (m: unknown) => void }
		).handlePacket.bind(lmu);

		handlePacket({
			type: "sessionInfo",
			body: makeSessionInfo({
				session: "RACE1",
				trackName: "Indianapolis Road Course",
				yellowFlagState: "NONE",
				sectorFlag: ["UNKNOWN", "UNKNOWN", "YELLOW"],
			}),
		});

		expect(sm.state.session.type).toBe("timed");
		expect(sm.state.graphics.tower.ranking).toBe("distance");
		expect(sm.state.trackStatus).toBe("yellow");

		// Operator manually switches ranking to laptime mid-session; next
		// packet in the same session must not overwrite it.
		sm.patch({ graphics: { tower: { ranking: "laptime" } } });
		handlePacket({
			type: "sessionInfo",
			body: makeSessionInfo({
				session: "RACE1",
				trackName: "Indianapolis Road Course",
				yellowFlagState: "NONE",
				sectorFlag: ["UNKNOWN", "UNKNOWN", "UNKNOWN"],
			}),
		});
		expect(sm.state.trackStatus).toBe("green");
		expect(sm.state.graphics.tower.ranking).toBe("laptime");
	});
});
