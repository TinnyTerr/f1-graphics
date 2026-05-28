/**
 * Colour system tests — verifies spec §2 CSS custom property values and
 * that the SERIES_ACCENT map covers all series correctly.
 */

import { describe, expect, test } from "bun:test";
import { SECTOR_COLOUR, TYRE_COLOUR } from "../client/shared/colours";
import { SERIES_ACCENT, SERIES_LABEL } from "../client/shared/types";

describe("SERIES_ACCENT covers all three championships §2", () => {
	test("F1 accent is the F1 red", () => {
		expect(SERIES_ACCENT.F1.toUpperCase()).toBe("#E8002D");
	});

	test("F2 accent is the F2 blue", () => {
		expect(SERIES_ACCENT.F2.toUpperCase()).toBe("#0067FF");
	});

	test("F3 accent is the F3 silver", () => {
		expect(SERIES_ACCENT.F3.toUpperCase()).toBe("#C0C0C0");
	});

	test("all series have accent colours", () => {
		for (const s of ["F1", "F2", "F3"] as const) {
			expect(SERIES_ACCENT[s]).toBeDefined();
			expect(SERIES_ACCENT[s]).toMatch(/^#[0-9A-Fa-f]{6}$/);
		}
	});
});

describe("SERIES_LABEL covers all three championships", () => {
	test("F1 label is FORMULA 1", () => {
		expect(SERIES_LABEL.F1).toBe("FORMULA 1");
	});

	test("F2 label is FORMULA 2", () => {
		expect(SERIES_LABEL.F2).toBe("FORMULA 2");
	});

	test("F3 label is FORMULA 3", () => {
		expect(SERIES_LABEL.F3).toBe("FORMULA 3");
	});
});

describe("Sector colours match spec §2", () => {
	test("purple is session best", () => {
		const c = SECTOR_COLOUR["purple"];
		expect(c).toBeDefined();
		expect(c?.toUpperCase()).toMatch(/^#(AA00FF|BF00FF)$/);
	});

	test("green is personal best", () => {
		const c = SECTOR_COLOUR["green"];
		expect(c).toBeDefined();
		expect(c?.toUpperCase()).toBe("#00C853");
	});

	test("yellow is slower than pb", () => {
		const c = SECTOR_COLOUR["yellow"];
		expect(c).toBeDefined();
		expect(c?.toUpperCase()).toMatch(/^#F(FD700|5C518)$/);
	});
});

describe("Tyre colours match spec §15", () => {
	test("soft is red", () => {
		expect(TYRE_COLOUR.soft.toUpperCase()).toBe("#E8002D");
	});

	test("medium is yellow", () => {
		expect(TYRE_COLOUR.medium.toUpperCase()).toMatch(/^#FFD[67]0[07]$/);
	});

	test("hard is white", () => {
		expect(TYRE_COLOUR.hard.toUpperCase()).toBe("#FFFFFF");
	});

	test("inter is green", () => {
		expect(TYRE_COLOUR.inter.toUpperCase()).toBe("#39B54A");
	});

	test("wet is blue", () => {
		expect(TYRE_COLOUR.wet.toUpperCase()).toBe("#0067FF");
	});
});

describe("Colour format sanity", () => {
	const hexPattern = /^#[0-9A-Fa-f]{6}$/;

	test("all SERIES_ACCENT values are valid hex", () => {
		for (const [, v] of Object.entries(SERIES_ACCENT)) {
			expect(v).toMatch(hexPattern);
		}
	});

	test("all TYRE_COLOUR values are valid hex", () => {
		for (const [, v] of Object.entries(TYRE_COLOUR)) {
			expect(v).toMatch(hexPattern);
		}
	});

	test("all SECTOR_COLOUR values are valid hex", () => {
		for (const [, v] of Object.entries(SECTOR_COLOUR)) {
			expect(v).toMatch(hexPattern);
		}
	});
});
