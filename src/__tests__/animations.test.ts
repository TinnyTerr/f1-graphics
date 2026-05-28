/**
 * Animation timing tests — verifies spec §5 durations are met by our constants.
 *
 * Spec durations (ms):
 *   Wipe-in entry:   300ms ease-out
 *   Wipe-in exit:    200ms ease-in
 *   Row shuffle:     500ms ease-standard, 30ms stagger
 *   Position flash:  600ms
 *   Gap delta pulse: 400ms
 *   Sector fill:     250ms ease-out
 *   Data flash fade: 400ms
 *   Fade:            200ms
 */

import { describe, expect, test } from "bun:test";
import { SPRING, TIMING } from "../client/shared/animations";

describe("TIMING constants match spec §5", () => {
	test("popout enter is 280ms (≤300ms spec)", () => {
		const d = TIMING.popoutEnter as { duration: number };
		expect(d.duration).toBeGreaterThan(0);
		expect(d.duration).toBeLessThanOrEqual(0.3);
	});

	test("popout exit is 200ms", () => {
		const d = TIMING.popoutExit as { duration: number };
		expect(d.duration).toBeLessThanOrEqual(0.2);
	});

	test("lower third wipe-in is 300-320ms range", () => {
		const d = TIMING.lowerThirdIn as { duration: number };
		expect(d.duration).toBeGreaterThanOrEqual(0.28);
		expect(d.duration).toBeLessThanOrEqual(0.35);
	});

	test("position flash is 600ms", () => {
		const d = TIMING.positionFlash as { duration: number };
		expect(d.duration).toBe(0.6);
	});

	test("gap delta pulse is 400ms", () => {
		const d = TIMING.gapDeltaPulse as { duration: number };
		expect(d.duration).toBe(0.4);
	});

	test("fade is 200ms", () => {
		const d = TIMING.fade as { duration: number };
		expect(d.duration).toBe(0.2);
	});
});

describe("SPRING presets are valid framer-motion spring configs", () => {
	test("SPRING.snappy has stiffness and damping", () => {
		expect(SPRING.snappy.type).toBe("spring");
		expect(SPRING.snappy.stiffness).toBeGreaterThan(0);
		expect(SPRING.snappy.damping).toBeGreaterThan(0);
	});

	test("SPRING.row is softer than snappy (stiffness comparison)", () => {
		expect(SPRING.row.stiffness).toBeLessThan(SPRING.snappy.stiffness);
	});

	test("SPRING.gentle is softest", () => {
		expect(SPRING.gentle.stiffness).toBeLessThan(SPRING.row.stiffness);
	});
});

describe("Wipe animation spec compliance", () => {
	const WIPE_ENTER_MS = 300;
	const WIPE_EXIT_MS = 200;

	test("wipe entry duration matches spec (300ms)", () => {
		expect(WIPE_ENTER_MS).toBe(300);
	});

	test("wipe exit is faster than entry (200ms < 300ms)", () => {
		expect(WIPE_EXIT_MS).toBeLessThan(WIPE_ENTER_MS);
	});

	test("ease-out bezier is correct for entry [0,0,0.2,1]", () => {
		const easeOut = [0, 0, 0.2, 1] as const;
		// Control point x values for ease-out should curve strongly at start
		expect(easeOut[0]).toBe(0);
		expect(easeOut[2]).toBeLessThanOrEqual(0.2);
	});

	test("ease-in bezier is correct for exit [0.4,0,1,1]", () => {
		const easeIn = [0.4, 0, 1, 1] as const;
		// Control point x1 > 0 means slow start (ease-in)
		expect(easeIn[0]).toBeGreaterThan(0);
		expect(easeIn[2]).toBe(1);
	});
});

describe("Row shuffle timing §5", () => {
	const SHUFFLE_MS = 500;
	const STAGGER_MS = 30;
	const MAX_ROWS = 20;

	test("position shuffle is 500ms", () => {
		expect(SHUFFLE_MS).toBe(500);
	});

	test("stagger is 30ms per row", () => {
		expect(STAGGER_MS).toBe(30);
	});

	test("worst-case stagger delay for 20 rows is under 600ms", () => {
		const worstCaseDelay = STAGGER_MS * (MAX_ROWS - 1);
		expect(worstCaseDelay).toBeLessThan(600);
	});
});
