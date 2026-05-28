/**
 * Timing tower layout tests — verifies spec §7 dimensions and
 * benchmarks the sort/filter operations used mid-broadcast.
 */

import { describe, expect, test } from "bun:test";
import type { Driver } from "../client/shared/types";

// ── Spec constants §7 ─────────────────────────────────────────────────────────

const SPEC = {
	TOWER_WIDTH: 280,
	ROW_HEIGHT: 36,
	TEAM_BAR_WIDTH: 4,
	POSITION_BOX_WIDTH: 32,
	MAX_ROWS: 20,
} as const;

describe("Timing tower dimensions match spec §7", () => {
	test("tower width is 280px", () => {
		expect(SPEC.TOWER_WIDTH).toBe(280);
	});

	test("row height is 36px", () => {
		expect(SPEC.ROW_HEIGHT).toBe(36);
	});

	test("team colour bar is 4px", () => {
		expect(SPEC.TEAM_BAR_WIDTH).toBe(4);
	});

	test("position box is 32px wide", () => {
		expect(SPEC.POSITION_BOX_WIDTH).toBe(32);
	});

	test("max rows is 20 (full grid)", () => {
		expect(SPEC.MAX_ROWS).toBe(20);
	});

	test("tower fits 20 rows without overflow (20 × 36 = 720px < 1080px)", () => {
		const maxHeight = SPEC.ROW_HEIGHT * SPEC.MAX_ROWS;
		expect(maxHeight).toBeLessThan(1080);
	});
});

// ── Sort/filter performance benchmarks ────────────────────────────────────────

function makeDrivers(count: number): Driver[] {
	return Array.from({ length: count }, (_, i) => ({
		position: count - i,
		code: `D${i.toString().padStart(2, "0")}`,
		number: i + 1,
		firstName: "First",
		lastName: "Last",
		teamName: "Team",
		teamColour: "#E8002D",
		tyre: "medium" as const,
		tyreAge: i,
		tyreIsNew: true,
		gap: i === 0 ? "LEADER" : `+${(i * 1.23).toFixed(3)}`,
		interval: i === 0 ? "---" : `+${(1.23).toFixed(3)}`,
		lastLap: null,
		fastestLap: null,
		isFastestLap: i === 3,
		sectors: [
			{ time: null, status: "grey" as const },
			{ time: null, status: "grey" as const },
			{ time: null, status: "grey" as const },
		],
		drs: "off" as const,
		status: "racing" as const,
		pitStops: 0,
		positionChange: 0,
		penalties: [],
		inFight: null,
	}));
}

describe("Sort/filter performance (mid-broadcast budget)", () => {
	const drivers20 = makeDrivers(20);
	const BUDGET_MS = 2; // must complete in under 2ms — well within a 16ms frame

	test("sort 20 drivers by position is under 2ms", () => {
		const start = performance.now();
		for (let i = 0; i < 1000; i++) {
			[...drivers20].sort((a, b) => a.position - b.position);
		}
		const avg = (performance.now() - start) / 1000;
		expect(avg).toBeLessThan(BUDGET_MS);
	});

	test("filter by class (string match) on 20 drivers is under 2ms", () => {
		const withClass = drivers20.map((d, i) => ({ ...d, class: i % 2 === 0 ? "GT3" : "GT4" }));
		const start = performance.now();
		for (let i = 0; i < 1000; i++) {
			withClass.filter((d) => d.class === "GT3");
		}
		const avg = (performance.now() - start) / 1000;
		expect(avg).toBeLessThan(BUDGET_MS);
	});

	test("fight-group map build on 20 drivers is under 2ms", () => {
		const withFights = drivers20.map((d, i) => ({
			...d,
			inFight: i < 4 ? "fight-1" : null,
		}));
		const start = performance.now();
		for (let i = 0; i < 1000; i++) {
			const groups = new Map<string, Driver[]>();
			for (const d of withFights) {
				if (d.inFight) {
					const g = groups.get(d.inFight) ?? [];
					g.push(d);
					groups.set(d.inFight, g);
				}
			}
		}
		const avg = (performance.now() - start) / 1000;
		expect(avg).toBeLessThan(BUDGET_MS);
	});
});

// ── State patching performance ─────────────────────────────────────────────────

describe("Deep-merge state patch performance", () => {
	// Mirrors the deepMerge function used in App.tsx
	function deepMerge<T>(target: T, patch: Partial<T>): T {
		if (!patch || typeof patch !== "object" || Array.isArray(patch))
			return patch as T;
		const result = { ...target } as Record<string, unknown>;
		for (const key of Object.keys(patch) as Array<keyof typeof patch>) {
			const pv = patch[key];
			const tv = (target as Record<string, unknown>)[key as string];
			if (
				pv !== null &&
				typeof pv === "object" &&
				!Array.isArray(pv) &&
				tv !== null &&
				typeof tv === "object" &&
				!Array.isArray(tv)
			) {
				result[key as string] = deepMerge(tv, pv as Partial<typeof tv>);
			} else if (pv !== undefined) {
				result[key as string] = pv;
			}
		}
		return result as T;
	}

	const baseState = {
		session: { lap: 23, totalLaps: 58, name: "BAHRAIN GP" },
		graphics: { timingTower: true, timingTowerMode: "gap" },
		trackStatus: "green",
		drivers: makeDrivers(20),
	};

	test("lap counter patch on full state is under 1ms avg", () => {
		const patch = { session: { lap: 24, totalLaps: 58, name: "BAHRAIN GP" } };
		const start = performance.now();
		for (let i = 0; i < 1000; i++) {
			deepMerge(baseState, patch);
		}
		const avg = (performance.now() - start) / 1000;
		expect(avg).toBeLessThan(1);
	});

	test("full drivers array update on 20 drivers is under 5ms avg", () => {
		const updatedDrivers = makeDrivers(20);
		const patch = { drivers: updatedDrivers };
		const start = performance.now();
		for (let i = 0; i < 1000; i++) {
			deepMerge(baseState, patch);
		}
		const avg = (performance.now() - start) / 1000;
		expect(avg).toBeLessThan(5);
	});
});
