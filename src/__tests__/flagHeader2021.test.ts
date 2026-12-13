import { describe, expect, test } from "bun:test";
import {
	getFlagHeader2021Dimensions,
	getFlagHeader2021Variant,
	HEADER_2021_DEFAULT,
	HEADER_2021_FLAG,
	HEADER_2021_POS,
	HEADER_2021_TALL,
	isTallFlag2021,
} from "../client/overlay/themes/f1-2021/FlagHeader2021";
import type { TrackStatus } from "../client/shared/types";

const ALL_STATUSES: TrackStatus[] = [
	"green",
	"yellow",
	"fcy",
	"vsc",
	"vsc_ending",
	"safety_car",
	"safety_car_ending",
	"red",
	"chequered",
];

describe("2021 FlagHeader geometry", () => {
	test("positions header at (100, 50)", () => {
		expect(HEADER_2021_POS).toEqual({ x: 100, y: 50 });
	});

	test("default lap header is 145x75 when no flag is visible", () => {
		for (const status of ALL_STATUSES) {
			expect(getFlagHeader2021Variant(status, false)).toBe("default");
			const dims = getFlagHeader2021Dimensions(status, false);
			expect(dims).toEqual(HEADER_2021_DEFAULT);
			expect(dims.width).toBe(145);
			expect(dims.height).toBe(75);
			expect(dims.lapHeight + dims.bottomHeight).toBe(dims.height);
		}
	});

	test("standard flag header is 250x110 with 250x70 lap indicator", () => {
		for (const status of ["yellow", "fcy", "green"] as const) {
			expect(isTallFlag2021(status)).toBe(false);
			expect(getFlagHeader2021Variant(status, true)).toBe("flag");
			const dims = getFlagHeader2021Dimensions(status, true);
			expect(dims).toEqual(HEADER_2021_FLAG);
			expect(dims.width).toBe(250);
			expect(dims.height).toBe(110);
			expect(dims.lapHeight).toBe(70);
			expect(dims.bottomHeight).toBe(40);
			expect(dims.lapHeight + dims.bottomHeight).toBe(dims.height);
		}
	});

	test("SC / VSC / Red flag header is 250x170 with 250x70 top lap indicator", () => {
		for (const status of [
			"safety_car",
			"safety_car_ending",
			"vsc",
			"vsc_ending",
			"red",
		] as const) {
			expect(isTallFlag2021(status)).toBe(true);
			expect(getFlagHeader2021Variant(status, true)).toBe("tall");
			const dims = getFlagHeader2021Dimensions(status, true);
			expect(dims).toEqual(HEADER_2021_TALL);
			expect(dims.width).toBe(250);
			expect(dims.height).toBe(170);
			expect(dims.lapHeight).toBe(70);
			expect(dims.bottomHeight).toBe(100);
			expect(dims.lapHeight + dims.bottomHeight).toBe(dims.height);
		}
	});
});
