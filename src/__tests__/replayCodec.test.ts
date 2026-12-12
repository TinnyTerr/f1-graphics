import { describe, expect, test } from "bun:test";
import { createDefaultState } from "../client/shared/defaultState";
import { DELETE, replace } from "../client/shared/patch";
import {
	decodeReplayAuto,
	decodeReplayBinary,
	encodeReplayBinary,
	inspectF1rHeader,
	isF1rBinary,
} from "../client/shared/replayCodec";
import type { AppState, DeepPartial } from "../client/shared/types";
import type { ReplaySchema } from "../server/replay/ReplayManager";

function makeRichReplay(): ReplaySchema {
	const base = createDefaultState();
	base.session.name = "EMILIA ROMAGNA GRAND PRIX 🏁";
	base.session.totalLaps = 63;
	base.session.lap = 7;
	base.drivers = Array.from({ length: 20 }, (_, i) => ({
		position: i + 1,
		code: `D${String(i + 1).padStart(2, "0")}`,
		number: i + 1,
		firstName: "Driver",
		lastName: `Pilot-${i + 1}`,
		teamName: i % 2 === 0 ? "Red Bull Racing" : "Ferrari",
		teamColour: i % 2 === 0 ? "#3671C6" : "#E8002D",
		tyre: "medium" as const,
		tyreAge: i + 3,
		tyreIsNew: false,
		gap: i === 0 ? "LEADER" : `+${(i * 1.432).toFixed(3)}`,
		interval: i === 0 ? "---" : "+1.432",
		lastLap: "1:18.432",
		fastestLap: i === 0 ? "1:17.900" : "1:18.432",
		isFastestLap: i === 0,
		sectors: [
			{ time: "25.123", status: "green" as const },
			{ time: "28.456", status: "yellow" as const },
			{ time: "24.853", status: "purple" as const },
		],
		drs: i === 1 ? ("active" as const) : ("off" as const),
		status: "racing" as const,
		pitStops: 1,
		positionChange: i % 3 === 0 ? 2 : -1,
		penalties: i === 5 ? [{ type: "5s", active: true }] : [],
		inFight: i < 3 ? "fight-1" : null,
	}));

	const events: ReplaySchema["events"] = [];
	for (let k = 0; k < 25; k++) {
		const sec = String(k).padStart(2, "0");
		events.push({
			time: `00:${sec}.50`,
			state: {
				session: { lap: 7 + Math.floor(k / 5) },
				drivers: base.drivers.map((d) => ({
					...d,
					gap:
						d.position === 1
							? "LEADER"
							: `+${(d.position * 1.2 + k * 0.03).toFixed(3)}`,
				})),
			},
		});
	}
	events.push({ time: "00:26.00", flag: "safety_car" });
	events.push({
		time: "00:27.00",
		replayOverlay: true,
		label: "REPLAY",
		subLabel: "TURN 2",
	});
	events.push({ time: "00:28.00", clockRemainingMs: 123456 });
	events.push({
		time: "00:29.00",
		state: {
			pitLane: { D01: DELETE },
			trackMap: { driverPositions: replace({ D01: 0.42, D02: 0.39 }) },
		} as DeepPartial<AppState>,
	});

	return {
		schemaVersion: 2,
		sessionName: "EMILIA ROMAGNA GRAND PRIX 🏁",
		speedMultiplier: 1.5,
		initialState: base as unknown as DeepPartial<AppState>,
		events,
		durationMs: 30_000,
	};
}

describe("replayCodec (.f1r binary format)", () => {
	test("encodes and decodes a rich ReplaySchema with DELETE and replace() markers", async () => {
		const original = makeRichReplay();
		const encoded = await encodeReplayBinary(original);

		expect(isF1rBinary(encoded)).toBe(true);
		const hdr = inspectF1rHeader(encoded);
		expect(hdr.containerVersion).toBe(1);
		expect(hdr.compressed).toBe(true);
		expect(hdr.schemaVersion).toBe(2);
		expect(hdr.payloadBytes).toBeGreaterThan(0);

		const decoded = await decodeReplayBinary(encoded);
		expect(decoded.sessionName).toBe(original.sessionName);
		expect(decoded.speedMultiplier).toBe(1.5);
		expect(decoded.durationMs).toBe(30_000);
		expect(decoded.events?.length).toBe(original.events?.length);

		// Verify DELETE and replace() markers survived binary round-trip
		const lastEv = decoded.events?.[decoded.events.length - 1];
		expect(lastEv && "state" in lastEv).toBe(true);
		if (lastEv && "state" in lastEv) {
			const state = lastEv.state as Record<string, unknown>;
			const pitLane = state.pitLane as Record<string, unknown>;
			expect(pitLane.D01).toBe(DELETE);
			const tm = state.trackMap as Record<string, unknown>;
			expect(tm.driverPositions).toEqual(
				replace({ D01: 0.42, D02: 0.39 }),
			);
		}
	});

	test("achieves significant size reduction compared to JSON", async () => {
		const original = makeRichReplay();
		const jsonBytes = new TextEncoder().encode(
			JSON.stringify(original),
		).length;
		const f1rBytes = (await encodeReplayBinary(original)).length;

		expect(f1rBytes * 4).toBeLessThan(jsonBytes);
	});

	test("rejects corrupted binary files via CRC32 check", async () => {
		const encoded = await encodeReplayBinary(makeRichReplay());
		const corrupted = new Uint8Array(encoded);
		corrupted[corrupted.length - 5] =
			(corrupted[corrupted.length - 5] ?? 0) ^ 0xff;

		await expect(decodeReplayBinary(corrupted)).rejects.toThrow();
	});

	test("decodeReplayAuto handles both .f1r binary and legacy JSON bytes", async () => {
		const original = makeRichReplay();
		const f1r = await encodeReplayBinary(original);
		const resBin = await decodeReplayAuto(f1r);
		expect(resBin.format).toBe("f1r");
		expect(resBin.schema.sessionName).toBe(original.sessionName);

		const json = new TextEncoder().encode(JSON.stringify(original));
		const resJson = await decodeReplayAuto(json);
		expect(resJson.format).toBe("json");
		expect(resJson.schema.sessionName).toBe(original.sessionName);
	});
});
