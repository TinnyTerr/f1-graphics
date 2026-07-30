import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { createDefaultState } from "../client/shared/defaultState";
import { ReplayFileSchema, ReplayUploadSchema } from "../schemas/replay";
import { AppStatePatchSchema, AppStateSchema } from "../schemas/state";
import {
	migrateReplaySchema,
	REPLAY_SCHEMA_VERSION,
} from "../server/replay/migrateReplay";
import type { ReplaySchema } from "../server/replay/ReplayManager";

describe("AppStateSchema", () => {
	test("accepts the default state", () => {
		const parsed = AppStateSchema.safeParse(createDefaultState());
		expect(parsed.error?.issues ?? []).toEqual([]);
		expect(parsed.success).toBe(true);
	});

	test("rejects a wrong-typed field", () => {
		const bad = { ...createDefaultState(), trackStatus: "rainbow" };
		expect(AppStateSchema.safeParse(bad).success).toBe(false);
	});

	test("converts to JSON Schema", () => {
		const json = z.toJSONSchema(AppStateSchema) as Record<string, unknown>;
		expect(json.title).toBe("AppState");
		const props = json.properties as Record<string, unknown>;
		// Every AppState key must be described, or the endpoint lies.
		for (const key of Object.keys(createDefaultState()))
			expect(props[key]).toBeDefined();
	});
});

describe("AppStatePatchSchema", () => {
	test("accepts a deeply partial patch", () => {
		const parsed = AppStatePatchSchema.safeParse({
			graphics: { tower: { mode: "gap", timedSortMode: "laptime" } },
		});
		expect(parsed.success).toBe(true);
	});

	test("accepts a partial driver entry — playback merges by code", () => {
		const parsed = AppStatePatchSchema.safeParse({
			drivers: [{ code: "VER", position: 1, gap: "LEADER" }],
		});
		expect(parsed.success).toBe(true);
	});

	test("passes unknown keys through for the state migrations to read", () => {
		// Typed as DeepPartial<AppState>, so the legacy key it preserves is only
		// visible through an untyped view of the result.
		const parsed = AppStatePatchSchema.parse({
			graphics: { timingTowerMode: "interval" },
		}) as Record<string, unknown>;
		expect(parsed).toEqual({ graphics: { timingTowerMode: "interval" } });
	});

	test("still rejects a known field with the wrong type", () => {
		const parsed = AppStatePatchSchema.safeParse({
			session: { lap: "twelve" },
		});
		expect(parsed.success).toBe(false);
	});

	test("accepts a full state — a patch may carry everything", () => {
		expect(
			AppStatePatchSchema.safeParse(createDefaultState()).success,
		).toBe(true);
	});
});

const V2_REPLAY: ReplaySchema = {
	schemaVersion: REPLAY_SCHEMA_VERSION,
	sessionName: "SCHEMA GP",
	speedMultiplier: 1,
	durationMs: 30_000,
	initialState: createDefaultState(),
	events: [
		{ time: "00:05.00", flag: "safety_car" },
		{ time: "00:06.00", clockRemainingMs: 3_600_000 },
		{ time: "00:07.00", replayOverlay: true, label: "SLOW MO" },
		{ time: "00:08.00", state: { session: { lap: 12 } } },
		{ time: "120:00.00", state: { trackStatus: "chequered" } },
	],
};

describe("ReplayFileSchema", () => {
	test("accepts a current replay file", () => {
		const parsed = ReplayFileSchema.safeParse(V2_REPLAY);
		expect(parsed.error?.issues ?? []).toEqual([]);
		expect(parsed.success).toBe(true);
	});

	test("rejects a malformed event time", () => {
		const parsed = ReplayFileSchema.safeParse({
			events: [{ time: "5s", flag: "green" }],
		});
		expect(parsed.success).toBe(false);
	});

	test("accepts times past 99 minutes", () => {
		const parsed = ReplayFileSchema.safeParse({
			events: [{ time: "184:12.03", flag: "green" }],
		});
		expect(parsed.success).toBe(true);
	});

	test("converts to JSON Schema describing the state payload", () => {
		const json = JSON.stringify(z.toJSONSchema(ReplayFileSchema));
		expect(json).toContain("initialState");
		expect(json).toContain("timedSortMode");
	});

	test("a migrated v1 file validates", () => {
		const v1: ReplaySchema = {
			sessionName: "LEGACY GP",
			cars: [
				{
					number: 1,
					code: "VER",
					firstName: "Max",
					lastName: "Verstappen",
					teamName: "Red Bull Racing",
					teamColour: "#3671C6",
					checkpoints: ["00:10.00", "00:20.00"],
				},
			],
			events: [
				{ time: "00:15.00", flag: "yellow" },
				// v1 shapes the state migration reshapes: a boolean track map and
				// a bare classes array.
				{
					time: "00:16.00",
					state: {
						graphics: { trackMap: true },
						classes: [
							{ name: "GT3", color: "#f80", driverLimit: 0 },
						],
					},
				} as never,
			],
			durationMs: 25_000,
		};
		const parsed = ReplayFileSchema.safeParse(migrateReplaySchema(v1));
		expect(parsed.error?.issues ?? []).toEqual([]);
		expect(parsed.success).toBe(true);
	});

	test("migration renames the v1 ending-flag spellings", () => {
		const migrated = migrateReplaySchema({
			events: [
				{ time: "00:01.00", flag: "safety_car_end" },
				{ time: "00:02.00", flag: "vsc_end" },
			],
		} as unknown as ReplaySchema);
		expect(migrated.events).toEqual([
			{ time: "00:01.00", flag: "safety_car_ending" },
			{ time: "00:02.00", flag: "vsc_ending" },
		]);
		expect(ReplayFileSchema.safeParse(migrated).success).toBe(true);
	});
});

describe("ReplayUploadSchema", () => {
	test("lets an unmigrated v1 file through the upload gate", () => {
		const v1 = {
			sessionName: "LEGACY GP",
			events: [
				{ time: "00:16.00", state: { graphics: { trackMap: true } } },
			],
		};
		expect(ReplayUploadSchema.safeParse(v1).success).toBe(true);
	});

	test("rejects something that is not a replay file", () => {
		expect(ReplayUploadSchema.safeParse("nope").success).toBe(false);
		expect(ReplayUploadSchema.safeParse({ events: 3 }).success).toBe(false);
	});
});
