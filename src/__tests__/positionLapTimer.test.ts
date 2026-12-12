import { describe, expect, test } from "bun:test";
import { PositionLapTimer } from "../server/replay/PositionLapTimer";
import type { ReplaySchema } from "../server/replay/ReplayManager";

function stateEvent(timeMs: number, frac: Record<string, number>) {
	return {
		time: formatReplayTime(timeMs),
		state: { trackMap: { driverPositions: frac } },
	};
}

function formatReplayTime(ms: number): string {
	const total = ms / 1000;
	const m = Math.floor(total / 60);
	const s = Math.floor(total % 60);
	const cs = Math.round((total % 1) * 100);
	return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}.${cs.toString().padStart(2, "0")}`;
}

describe("PositionLapTimer", () => {
	test("derives lap time from a downward wrap crossing frac 0", () => {
		const schema: ReplaySchema = {
			initialState: { trackMap: { driverPositions: { VER: 0.9 } } },
			events: [
				stateEvent(1000, { VER: 0.95 }),
				stateEvent(2000, { VER: 0.02 }), // wraps between 1000-2000
				stateEvent(12000, { VER: 0.9 }),
				stateEvent(13000, { VER: 0.03 }), // second wrap ~13000
			],
		};
		const timer = new PositionLapTimer(schema, 0);
		expect(timer.hasData).toBe(true);
		// Second crossing minus first crossing ≈ 11000ms (interpolated near 13000-2000)
		const lastLap = timer.lastLapAt("VER", 13500);
		expect(lastLap).not.toBeNull();
		const [m, rest] = lastLap?.split(":") ?? [];
		const seconds = parseFloat(`${m}`) * 60 + parseFloat(`${rest}`);
		expect(seconds).toBeGreaterThan(10);
		expect(seconds).toBeLessThan(12);
	});

	test("no crossing yet yields null", () => {
		const schema: ReplaySchema = {
			initialState: { trackMap: { driverPositions: { VER: 0.1 } } },
			events: [stateEvent(1000, { VER: 0.2 })],
		};
		const timer = new PositionLapTimer(schema, 0);
		expect(timer.hasData).toBe(false);
		expect(timer.lastLapAt("VER", 5000)).toBeNull();
	});

	test("respects a non-zero reference fraction", () => {
		const schema: ReplaySchema = {
			initialState: { trackMap: { driverPositions: { VER: 0.4 } } },
			events: [
				stateEvent(1000, { VER: 0.5 }), // crosses ref 0.5 between 0-1000
				stateEvent(2000, { VER: 0.9 }),
				stateEvent(3000, { VER: 0.1 }), // wraps, but ref 0.5 not reached yet
				stateEvent(4000, { VER: 0.6 }), // crosses ref 0.5 between 3000-4000
			],
		};
		const timer = new PositionLapTimer(schema, 0.5);
		expect(timer.hasData).toBe(true);
		const lastLap = timer.lastLapAt("VER", 4500);
		expect(lastLap).not.toBeNull();
	});

	test("tracks fastest lap across drivers", () => {
		const schema: ReplaySchema = {
			initialState: { trackMap: { driverPositions: { A: 0.9, B: 0.9 } } },
			events: [
				stateEvent(1000, { A: 0.02, B: 0.02 }),
				stateEvent(6000, { A: 0.9, B: 0.9 }), // A/B both approach wrap
				stateEvent(6500, { A: 0.02 }), // A laps in ~5500ms
				stateEvent(9000, { B: 0.02 }), // B laps in ~8000ms
			],
		};
		const timer = new PositionLapTimer(schema, 0);
		expect(timer.isOverallFastestAt("A", 9500)).toBe(true);
		expect(timer.isOverallFastestAt("B", 9500)).toBe(false);
	});

	test("ignores small backward telemetry jitter instead of fabricating a full lap", () => {
		const schema: ReplaySchema = {
			initialState: { trackMap: { driverPositions: { VER: 0.5 } } },
			events: [
				stateEvent(1000, { VER: 0.495 }), // slight jitter backward
				stateEvent(2000, { VER: 0.49 }), // more backward motion
				stateEvent(3000, { VER: 0.51 }),
			],
		};
		const timer = new PositionLapTimer(schema, 0);
		expect(timer.hasData).toBe(false);
		expect(timer.lastLapAt("VER", 5000)).toBeNull();
	});
});
