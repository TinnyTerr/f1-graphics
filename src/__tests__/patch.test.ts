import { describe, expect, test } from "bun:test";
import {
	composePatch,
	DELETE,
	deepMerge,
	replace,
} from "../client/shared/patch";

// The patch module is deliberately schema-agnostic, so these fixtures use open
// record types rather than AppState — the tests are about merge semantics.
type Obj = Record<string, unknown>;

const merge = (target: Obj, patch: Obj): Obj => deepMerge<Obj>(target, patch);
const compose = (a: Obj, b: Obj): Obj => composePatch<Obj>(a, b) as Obj;

describe("deepMerge", () => {
	test("merges nested objects without mutating the target", () => {
		const target: Obj = { a: { b: 1, c: 2 }, d: 3 };
		expect(merge(target, { a: { b: 9 } })).toEqual({
			a: { b: 9, c: 2 },
			d: 3,
		});
		expect(target).toEqual({ a: { b: 1, c: 2 }, d: 3 });
	});

	test("skips undefined but honours null as a value", () => {
		expect(merge({ a: 1, b: 2 }, { a: undefined, b: null })).toEqual({
			a: 1,
			b: null,
		});
	});

	test("replaces arrays wholesale rather than element-merging", () => {
		expect(merge({ xs: [1, 2, 3] }, { xs: [9] })).toEqual({ xs: [9] });
	});

	test("DELETE removes a key from a record", () => {
		const result = merge(
			{ pitLane: { VER: { stop: 1 }, HAM: { stop: 2 } } },
			{ pitLane: { VER: DELETE } },
		);
		expect(result).toEqual({ pitLane: { HAM: { stop: 2 } } });
		expect("VER" in (result.pitLane as Obj)).toBe(false);
	});

	test("replace() swaps a whole subtree, dropping absent keys", () => {
		// The ghost-dot bug: a rebuilt record must not inherit stale keys.
		expect(
			merge(
				{ driverTrackPositions: { VER: 0.1, HAM: 0.2 } },
				{ driverTrackPositions: replace({ VER: 0.5 }) },
			),
		).toEqual({ driverTrackPositions: { VER: 0.5 } });
	});

	test("markers survive a JSON round-trip over the wire", () => {
		const wire = JSON.parse(
			JSON.stringify({
				pitLane: { VER: DELETE },
				pos: replace({ a: 1 }),
			}),
		) as Obj;
		expect(
			merge(
				{ pitLane: { VER: { stop: 1 }, HAM: {} }, pos: { b: 2 } },
				wire,
			),
		).toEqual({ pitLane: { HAM: {} }, pos: { a: 1 } });
	});

	test("merging an object into a non-object target replaces it", () => {
		expect(merge({ a: null }, { a: { b: 1 } })).toEqual({ a: { b: 1 } });
	});

	test("resolves markers nested under a key the target lacks", () => {
		// Nothing to merge into, but the markers must still be applied rather
		// than surviving verbatim into the merged state.
		expect(
			merge({}, { trackMap: { driverPositions: replace({ VER: 0.5 }) } }),
		).toEqual({ trackMap: { driverPositions: { VER: 0.5 } } });

		expect(merge({}, { pitLane: { VER: DELETE } })).toEqual({
			pitLane: {},
		});
	});
});

describe("composePatch", () => {
	test("composition equals sequential application", () => {
		const state: Obj = { a: { b: 1, c: 2 }, d: 3 };
		const p1: Obj = { a: { b: 10 } };
		const p2: Obj = { a: { c: 20 }, d: 30 };
		expect(merge(state, compose(p1, p2))).toEqual(
			merge(merge(state, p1), p2),
		);
	});

	test("retains a DELETE marker instead of applying it", () => {
		const composed = compose(
			{ pitLane: { VER: { stop: 1 } } },
			{ pitLane: { VER: DELETE } },
		);
		// The marker must still be present — it has not met a state yet.
		expect((composed.pitLane as Obj).VER).toBe(DELETE);
		// Applying it to a state that had VER from elsewhere still removes it.
		expect(
			merge({ pitLane: { VER: { stop: 9 }, HAM: {} } }, composed),
		).toEqual({ pitLane: { HAM: {} } });
	});

	test("a later replace() supersedes earlier partial edits", () => {
		const composed = compose(
			{ pos: { VER: 0.1 } },
			{ pos: replace({ HAM: 0.9 }) },
		);
		expect(merge({ pos: { VER: 0.5, SAI: 0.7 } }, composed)).toEqual({
			pos: { HAM: 0.9 },
		});
	});

	test("a partial after a DELETE starts fresh rather than merging", () => {
		const composed = compose(
			{ pitLane: { VER: DELETE } },
			{ pitLane: { VER: { stop: 3 } } },
		);
		const state: Obj = { pitLane: { VER: { stop: 1, tyre: "soft" } } };
		expect(merge(state, composed)).toEqual({
			pitLane: { VER: { stop: 3 } },
		});
		// Equivalent to applying the two patches in sequence.
		expect(merge(state, composed)).toEqual(
			merge(merge(state, { pitLane: { VER: DELETE } }), {
				pitLane: { VER: { stop: 3 } },
			}),
		);
	});

	test("a partial after a replace() folds into the replacement", () => {
		const composed = compose(
			{ pos: replace({ VER: 0.1, HAM: 0.2 }) },
			{ pos: { VER: 0.9 } },
		);
		expect(merge({ pos: { SAI: 0.7 } }, composed)).toEqual({
			pos: { VER: 0.9, HAM: 0.2 },
		});
	});

	test("a top-level replace() followed by a partial folds the partial into the replacement", () => {
		const composed = composePatch(replace({ a: 1, b: 2 }), { b: 99 });
		expect(merge({ a: 0, b: 0, c: 3 }, composed)).toEqual({ a: 1, b: 99 });
	});

	test("nested DELETE markers inside a patch after a DELETE do not leak raw sentinels", () => {
		const composed = composePatch(
			{ pit: DELETE as unknown as Record<string, number> },
			{ pit: { VER: 1, HAM: DELETE as unknown as number } },
		);
		const result = merge({ pit: { NOR: 5 } }, composed);
		expect(result).toEqual({ pit: { VER: 1 } });
		expect("HAM" in (result.pit as Record<string, unknown>)).toBe(false);
	});
});
