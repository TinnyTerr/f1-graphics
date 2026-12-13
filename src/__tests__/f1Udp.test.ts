import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { deepMerge } from "../client/shared/patch";
import type { AppState, DeepPartial, Driver } from "../client/shared/types";
import { F1UdpConnector } from "../server/external/F1UdpConnector";
import {
	F1_HEADER_SIZE,
	F1_MAX_CARS,
	F1_PACKET_FORMAT_2026,
	maxCarsForFormat,
	parseCarStatusPacket,
	parseCarTelemetryPacket,
	parseEventPacket,
	parseHeader,
	parseLapDataPacket,
	parseParticipantsPacket,
	parseSessionPacket,
	sessionSegment,
	sessionTypeName,
} from "../server/external/f1-udp-spec";
import type { StateManager } from "../server/state/StateManager";

// ── 2026 Season Pack fixtures — captured from a live F1 25 (2026 Season
// Pack) session, not synthesized. See src/__tests__/fixtures/f1-udp-2026.
const FIXTURE_DIR = `${import.meta.dir}/fixtures/f1-udp-2026`;

function loadFixture(name: string): DataView {
	const buf = readFileSync(`${FIXTURE_DIR}/${name}`);
	return new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
}

// ── Synthetic packet builders ────────────────────────────────────────────────

function makePacket(
	packetId: number,
	bodySize: number,
	sessionUID = 1n,
): { buf: Buffer; view: DataView } {
	const buf = Buffer.alloc(F1_HEADER_SIZE + bodySize);
	const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
	view.setUint16(0, 2024, true); // packetFormat
	view.setUint8(2, 24); // gameYear
	view.setUint8(6, packetId);
	view.setBigUint64(7, sessionUID, true);
	return { buf, view };
}

function makeSessionPacket(opts: {
	sessionType: number;
	totalLaps?: number;
	trackId?: number;
	trackLength?: number;
	timeLeft?: number;
	safetyCarStatus?: number;
	yellowZones?: number[];
}): Buffer {
	const { buf, view } = makePacket(1, 644);
	const o = F1_HEADER_SIZE;
	view.setUint8(o + 3, opts.totalLaps ?? 0);
	view.setUint16(o + 4, opts.trackLength ?? 5000, true);
	view.setUint8(o + 6, opts.sessionType);
	view.setInt8(o + 7, opts.trackId ?? 3);
	view.setUint16(o + 9, opts.timeLeft ?? 0, true);
	view.setUint8(o + 18, 21); // numMarshalZones
	for (const z of opts.yellowZones ?? []) view.setInt8(o + 19 + z * 5 + 4, 3);
	view.setUint8(o + 19 + 21 * 5, opts.safetyCarStatus ?? 0);
	return buf;
}

interface CarSpec {
	position: number;
	lastLapMs?: number;
	deltaLeaderMs?: number;
	deltaFrontMs?: number;
	currentLapNum?: number;
	lapDistance?: number;
	pitStatus?: number;
	numPitStops?: number;
	resultStatus?: number;
	gridPosition?: number;
}

function makeLapDataPacket(cars: CarSpec[]): Buffer {
	const { buf, view } = makePacket(2, F1_MAX_CARS * 57 + 2);
	cars.forEach((c, i) => {
		const o = F1_HEADER_SIZE + i * 57;
		view.setUint32(o + 0, c.lastLapMs ?? 0, true);
		view.setUint16(o + 14, c.deltaFrontMs ?? 0, true);
		view.setUint16(o + 17, c.deltaLeaderMs ?? 0, true);
		view.setFloat32(o + 20, c.lapDistance ?? 0, true);
		view.setUint8(o + 32, c.position);
		view.setUint8(o + 33, c.currentLapNum ?? 1);
		view.setUint8(o + 34, c.pitStatus ?? 0);
		view.setUint8(o + 35, c.numPitStops ?? 0);
		view.setUint8(o + 43, c.gridPosition ?? c.position);
		view.setUint8(o + 44, 4); // driverStatus: on track
		view.setUint8(o + 45, c.resultStatus ?? 2);
	});
	return buf;
}

function makeParticipantsPacket(
	drivers: Array<{ name: string; teamId: number; raceNumber: number }>,
): Buffer {
	const { buf, view } = makePacket(4, 1 + F1_MAX_CARS * 60);
	view.setUint8(F1_HEADER_SIZE, drivers.length);
	drivers.forEach((d, i) => {
		const o = F1_HEADER_SIZE + 1 + i * 60;
		view.setUint8(o + 3, d.teamId);
		view.setUint8(o + 5, d.raceNumber);
		buf.write(d.name, o + 7, 47, "utf-8");
	});
	return buf;
}

function makeCarStatusPacket(
	cars: Array<{
		visualTyre?: number;
		tyreAge?: number;
		drsAllowed?: boolean;
	}>,
): Buffer {
	const { buf, view } = makePacket(7, F1_MAX_CARS * 55);
	cars.forEach((c, i) => {
		const o = F1_HEADER_SIZE + i * 55;
		view.setUint8(o + 22, c.drsAllowed ? 1 : 0);
		view.setUint8(o + 26, c.visualTyre ?? 17);
		view.setUint8(o + 27, c.tyreAge ?? 0);
	});
	return buf;
}

function makeEventPacket(code: string, payload: number[] = []): Buffer {
	const { buf } = makePacket(3, 4 + 12);
	buf.write(code, F1_HEADER_SIZE, 4, "ascii");
	payload.forEach((b, i) => buf.writeUint8(b, F1_HEADER_SIZE + 4 + i));
	return buf;
}

// ── Parser tests ─────────────────────────────────────────────────────────────

describe("f1-udp-spec parsing", () => {
	test("parses the packet header", () => {
		const buf = makeSessionPacket({ sessionType: 15 });
		const header = parseHeader(
			new DataView(buf.buffer, buf.byteOffset, buf.byteLength),
		)!;
		expect(header.packetFormat).toBe(2024);
		expect(header.gameYear).toBe(24);
		expect(header.packetId).toBe(1);
		expect(header.sessionUID).toBe(1n);
	});

	test("rejects truncated packets", () => {
		const view = new DataView(new ArrayBuffer(10));
		expect(parseHeader(view)).toBeNull();
		const short = new DataView(new ArrayBuffer(F1_HEADER_SIZE + 4));
		expect(parseSessionPacket(short)).toBeNull();
		expect(parseLapDataPacket(short)).toBeNull();
	});

	test("parses session data with marshal zones and safety car", () => {
		const buf = makeSessionPacket({
			sessionType: 15,
			totalLaps: 57,
			trackId: 3,
			yellowZones: [2, 5],
			safetyCarStatus: 2,
		});
		const s = parseSessionPacket(
			new DataView(buf.buffer, buf.byteOffset, buf.byteLength),
		)!;
		expect(s.totalLaps).toBe(57);
		expect(s.trackId).toBe(3);
		expect(s.safetyCarStatus).toBe(2);
		expect(s.marshalZoneFlags[2]).toBe(3);
		expect(s.marshalZoneFlags[5]).toBe(3);
		expect(s.marshalZoneFlags[0]).toBe(0);
	});

	test("parses lap data with minute-folded deltas", () => {
		const buf = makeLapDataPacket([
			{ position: 1, lastLapMs: 92500, currentLapNum: 12 },
		]);
		const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
		// hand-set a 1m02.345s delta for car 0
		view.setUint16(F1_HEADER_SIZE + 17, 2345, true);
		view.setUint8(F1_HEADER_SIZE + 19, 1);
		const laps = parseLapDataPacket(view)!;
		expect(laps).toHaveLength(F1_MAX_CARS);
		expect(laps[0]?.lastLapTimeMs).toBe(92500);
		expect(laps[0]?.currentLapNum).toBe(12);
		expect(laps[0]?.deltaToRaceLeaderMs).toBe(62345);
	});

	test("parses participants names and teams", () => {
		const buf = makeParticipantsPacket([
			{ name: "VERSTAPPEN", teamId: 2, raceNumber: 1 },
			{ name: "NORRIS", teamId: 8, raceNumber: 4 },
		]);
		const p = parseParticipantsPacket(
			new DataView(buf.buffer, buf.byteOffset, buf.byteLength),
			2024,
		)!;
		expect(p).toHaveLength(2);
		expect(p[0]?.name).toBe("VERSTAPPEN");
		expect(p[0]?.teamId).toBe(2);
		expect(p[1]?.raceNumber).toBe(4);
	});

	test("parses event packets", () => {
		const ftlp = makeEventPacket("FTLP", [3]);
		const fv = new DataView(ftlp.buffer, ftlp.byteOffset, ftlp.byteLength);
		fv.setFloat32(F1_HEADER_SIZE + 5, 90.123, true);
		const ev = parseEventPacket(fv)!;
		expect(ev.code).toBe("FTLP");
		expect((ev as { vehicleIdx: number }).vehicleIdx).toBe(3);
		expect((ev as { lapTimeSec: number }).lapTimeSec).toBeCloseTo(
			90.123,
			3,
		);

		const rdfl = makeEventPacket("RDFL");
		expect(
			parseEventPacket(
				new DataView(rdfl.buffer, rdfl.byteOffset, rdfl.byteLength),
			)?.code,
		).toBe("RDFL");
	});

	test("maps session types", () => {
		expect(sessionTypeName(1)).toBe("Practice 1");
		expect(sessionTypeName(7)).toBe("Qualifying");
		expect(sessionTypeName(15)).toBe("Race");
		expect(sessionSegment(7)).toBe("Q3");
		expect(sessionSegment(15)).toBeNull();
	});
});

// ── 2026 Season Pack format — verified against live capture ────────────────

describe("f1-udp-spec 2026 Season Pack format", () => {
	test("maxCarsForFormat grows the grid to 24", () => {
		expect(maxCarsForFormat(2024)).toBe(22);
		expect(maxCarsForFormat(2025)).toBe(22);
		expect(maxCarsForFormat(F1_PACKET_FORMAT_2026)).toBe(24);
	});

	test("parses the 2026 header", () => {
		const header = parseHeader(loadFixture("session.bin"))!;
		expect(header.packetFormat).toBe(2026);
		expect(header.packetId).toBe(1);
	});

	test("parses 2026 lap data for all 24 cars", () => {
		const laps = parseLapDataPacket(loadFixture("lapdata.bin"), 2026)!;
		expect(laps).toHaveLength(24);
		// Ground truth from the capture: car 0 mid-lap 2, well-formed distances.
		expect(laps[0]?.currentLapNum).toBe(2);
		expect(laps[0]?.carPosition).toBe(20);
		expect(laps[0]?.lapDistance).toBeGreaterThan(0);
		expect(laps[0]?.lapDistance).toBeLessThan(10_000);
		for (const lap of laps) {
			expect(lap.carPosition).toBeGreaterThanOrEqual(0);
			expect(lap.carPosition).toBeLessThanOrEqual(24);
		}
	});

	test("parses 2026 participants with the shifted name prefix", () => {
		const participants = parseParticipantsPacket(
			loadFixture("participants.bin"),
			2026,
		)!;
		expect(participants.length).toBeGreaterThan(0);
		expect(participants[0]?.name).toBe("HULKENBERG");
		expect(participants.map((p) => p.name)).toContain("VERSTAPPEN");
		expect(participants.map((p) => p.name)).toContain("NORRIS");
	});

	test("parses 2026 car telemetry with the narrower stride", () => {
		const telemetry = parseCarTelemetryPacket(
			loadFixture("cartelemetry.bin"),
			2026,
		)!;
		expect(telemetry).toHaveLength(24);
		for (const t of telemetry.slice(0, 5)) {
			expect(t.speedKph).toBeGreaterThan(0);
			expect(t.speedKph).toBeLessThan(400);
		}
	});

	test("parses 2026 car status with the wider stride", () => {
		const status = parseCarStatusPacket(
			loadFixture("carstatus.bin"),
			2026,
		)!;
		expect(status).toHaveLength(24);
	});
});

// ── Connector integration ────────────────────────────────────────────────────

function makeConnector(): {
	feed: (buf: Buffer) => void;
	patches: DeepPartial<AppState>[];
} {
	const patches: DeepPartial<AppState>[] = [];
	const sm = {
		patch: (p: DeepPartial<AppState>) => patches.push(p),
	} as unknown as StateManager;
	const connector = new F1UdpConnector(sm, {
		id: "f1-codemasters",
		label: "F1 24/25",
		defaultPort: 20777,
	});
	const feed = (buf: Buffer) =>
		(
			connector as unknown as {
				handlePacket(b: Buffer, r: unknown): void;
			}
		).handlePacket(buf, { address: "127.0.0.1", port: 20777 });
	return { feed, patches };
}

describe("F1UdpConnector", () => {
	test("builds drivers and session from a race packet stream", () => {
		const { feed, patches } = makeConnector();
		feed(
			makeParticipantsPacket([
				{ name: "VERSTAPPEN", teamId: 2, raceNumber: 1 },
				{ name: "NORRIS", teamId: 8, raceNumber: 4 },
			]),
		);
		feed(
			makeCarStatusPacket([
				{ visualTyre: 18, tyreAge: 5 },
				{ visualTyre: 16 },
			]),
		);
		feed(
			makeSessionPacket({
				sessionType: 15,
				totalLaps: 57,
				trackId: 3,
				trackLength: 5412,
			}),
		);
		feed(
			makeLapDataPacket([
				{
					position: 1,
					currentLapNum: 12,
					lastLapMs: 92500,
					lapDistance: 2706,
				},
				{
					position: 2,
					currentLapNum: 12,
					deltaLeaderMs: 2145,
					deltaFrontMs: 2145,
					numPitStops: 1,
				},
			]),
		);

		const patch = patches.at(-1)!;
		expect(patch.session?.name).toBe("Race");
		expect(patch.session?.type).toBe("laps");
		expect(patch.session?.lap).toBe(12);
		expect(patch.session?.totalLaps).toBe(57);
		expect(patch.session?.circuitKey).toBe("bahrain");
		expect(patch.trackStatus).toBe("green");

		const drivers = patch.drivers as Driver[];
		expect(drivers).toHaveLength(2);
		expect(drivers[0]?.code).toBe("VER");
		expect(drivers[0]?.teamName).toBe("Red Bull Racing");
		expect(drivers[0]?.tyre).toBe("hard");
		expect(drivers[0]?.tyreAge).toBe(5);
		expect(drivers[0]?.gap).toBe("LEADER");
		expect(drivers[0]?.lastLap).toBe("1:32.500");
		expect(drivers[1]?.code).toBe("NOR");
		expect(drivers[1]?.gap).toBe("+2.145");
		expect(drivers[1]?.pitStops).toBe(1);

		// Track map positions derived from lapDistance / trackLength. The
		// connector rebuilds this record each tick and sends it wrapped in
		// replace(), so assert on the applied result rather than the raw patch.
		const applied = deepMerge<Partial<AppState>>({}, patch);
		expect(applied.trackMap?.driverPositions?.VER).toBeCloseTo(0.5, 3);
	});

	test("track positions replace rather than merge, clearing stale dots", () => {
		const { feed, patches } = makeConnector();
		feed(
			makeParticipantsPacket([
				{ name: "VERSTAPPEN", teamId: 2, raceNumber: 1 },
			]),
		);
		feed(
			makeSessionPacket({
				sessionType: 15,
				trackId: 3,
				trackLength: 5412,
			}),
		);
		feed(makeLapDataPacket([{ position: 1, lapDistance: 2706 }]));

		// Applied over a state that still holds a driver who has since left the
		// field. Under the old merge semantics NOR's entry was unreachable and
		// their dot stayed pinned to the track map forever.
		const stale: Partial<AppState> = {
			trackMap: {
				miniSectorFlags: [],
				driverPositions: { VER: 0.1, NOR: 0.9 },
			},
		};
		const applied = deepMerge(stale, patches.at(-1)!);
		expect(Object.keys(applied.trackMap?.driverPositions ?? {})).toEqual([
			"VER",
		]);
		expect(applied.trackMap?.driverPositions?.VER).toBeCloseTo(0.5, 3);
	});

	test("safety car and red flag drive trackStatus", () => {
		const { feed, patches } = makeConnector();
		feed(
			makeParticipantsPacket([
				{ name: "VERSTAPPEN", teamId: 2, raceNumber: 1 },
			]),
		);
		feed(makeSessionPacket({ sessionType: 15, safetyCarStatus: 1 }));
		feed(makeLapDataPacket([{ position: 1 }]));
		expect(patches.at(-1)?.trackStatus).toBe("safety_car");
		expect(patches.at(-1)?.safetyCar?.deployed).toBe(true);
		expect(patches.at(-1)?.safetyCar?.type).toBe("sc");

		feed(makeEventPacket("RDFL"));
		expect(patches.at(-1)?.trackStatus).toBe("red");
	});

	test("marshal zone yellows escalate to double yellow", () => {
		const { feed, patches } = makeConnector();
		feed(
			makeParticipantsPacket([
				{ name: "NORRIS", teamId: 8, raceNumber: 4 },
			]),
		);
		feed(makeSessionPacket({ sessionType: 15, yellowZones: [1, 4] }));
		feed(makeLapDataPacket([{ position: 1 }]));
		const patch = patches.at(-1)!;
		expect(patch.trackStatus).toBe("fcy");
		expect(patch.trackMap?.miniSectorFlags?.[1]).toBe("yellow");
		expect(patch.trackMap?.miniSectorFlags?.[0]).toBe("green");
	});

	test("ignores unknown packet formats", () => {
		const { feed, patches } = makeConnector();
		const buf = makeSessionPacket({ sessionType: 15 });
		buf.writeUint16LE(2020, 0);
		feed(buf);
		expect(patches).toHaveLength(0);
	});
});
