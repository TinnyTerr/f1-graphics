/**
 * Fit rules for the timing tower — the sizing and abbreviation logic that keeps
 * long values inside a 280px (or 135px mini) panel.
 */

import { describe, expect, test } from "bun:test";
import { abbreviatePenalty } from "../client/overlay/components/TimingTower/PenaltyBadge";
import { valueFontSize } from "../client/overlay/components/TimingTower/Row";
import { clockFontSize } from "../client/overlay/components/TimingTower/SessionHeader";

describe("clockFontSize", () => {
	test("keeps a sprint clock at full size", () => {
		expect(clockFontSize("12:34", false)).toBe(26);
		expect(clockFontSize("12:34", true)).toBe(26);
	});

	test("shrinks an endurance HH:MM:SS clock, hardest in the mini header", () => {
		// The case that filled the 135px mini header end to end.
		expect(clockFontSize("5:59:12", true)).toBeLessThan(26);
		expect(clockFontSize("5:59:12", true)).toBeLessThan(
			clockFontSize("5:59:12", false),
		);
		expect(clockFontSize("12:59:12", true)).toBeLessThan(
			clockFontSize("5:59:12", true),
		);
	});

	test("never shrinks below a readable size", () => {
		expect(clockFontSize("23:59:59", true)).toBeGreaterThanOrEqual(16);
		expect(clockFontSize("23:59:59", false)).toBeGreaterThanOrEqual(16);
	});
});

describe("valueFontSize", () => {
	test("leaves ordinary gaps alone", () => {
		expect(valueFontSize("+1.234", 11)).toBe(11);
		expect(valueFontSize("LEADER", 11)).toBe(11);
	});

	test("steps down for long gaps and lap times", () => {
		expect(valueFontSize("+1:02.345", 11)).toBe(11);
		expect(valueFontSize("+1:02:03.4", 11)).toBeLessThan(11);
		expect(valueFontSize("+1:02:03.456", 11)).toBeLessThan(
			valueFontSize("+1:02:03.4", 11),
		);
	});

	test("passes non-string values through untouched", () => {
		expect(valueFontSize(null, 11)).toBe(11);
		expect(valueFontSize(42, 11)).toBe(11);
	});
});

describe("abbreviatePenalty", () => {
	test("keeps short time penalties verbatim", () => {
		expect(abbreviatePenalty("5s")).toBe("5S");
		expect(abbreviatePenalty("10s")).toBe("10S");
	});

	test("uses known abbreviations for the common penalties", () => {
		expect(abbreviatePenalty("DRIVE THROUGH")).toBe("DT");
		expect(abbreviatePenalty("Drive-through")).toBe("DT");
		expect(abbreviatePenalty("STOP/GO")).toBe("S/G");
		expect(abbreviatePenalty("UNDER INVESTIGATION")).toBe("INV");
	});

	test("falls back to initials, never running long", () => {
		expect(abbreviatePenalty("TRACK LIMITS DELETED LAP")).toBe("TLD");
		expect(abbreviatePenalty("Disqualification")).toBe("DIS");
		expect(abbreviatePenalty("anything at all").length).toBeLessThanOrEqual(
			4,
		);
	});
});
