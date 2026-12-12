/**
 * zod schema for a replay file — replaces the hand-maintained
 * `src/replay.schema.json`, which had drifted from the code it documented
 * (`cars[].team`/`teamColor` vs the `teamName`/`teamColour` the migration
 * actually reads, and `safety_car_end`/`vsc_end` flags the player never mapped).
 *
 * `/api/replay/schema` serves this, converted to JSON Schema, and
 * `ReplayManager.store()` validates uploads against it.
 */

import { z } from "zod";
import type { AppState, DeepPartial } from "../client/shared/types";
import type { ReplayEvent, ReplaySchema } from "../server/replay/ReplayManager";
import type { Assert, Exact } from "./assert";
import { AppStatePatchSchema, TyreCompoundSchema } from "./state";

/**
 * `MM:SS.cs` from the start of the recording. Minutes are not capped at two
 * digits — a two-hour endurance recording legitimately reaches "120:00.00".
 */
export const ReplayTimeSchema = z
	.string()
	.regex(/^\d{2,}:\d{2}\.\d{2}$/)
	.meta({
		description: "Absolute time from the start of the recording — MM:SS.cs",
		examples: ["00:20.07", "01:13.61"],
	});

export const ReplayFlagSchema = z.enum([
	"green",
	"yellow",
	"fcy",
	"red",
	"safety_car",
	"safety_car_ending",
	"vsc",
	"vsc_ending",
	"chequered",
]);

export const FlagEventSchema = z
	.object({ time: ReplayTimeSchema, flag: ReplayFlagSchema })
	.meta({ id: "FlagEvent", title: "FlagEvent" });

export const RetiredEventSchema = z
	.object({
		time: ReplayTimeSchema,
		car: z.string().meta({ description: "Must match a cars[].code value" }),
		retired: z.boolean().meta({
			description:
				"true = DNF the car and move it to the bottom of the tower",
		}),
	})
	.meta({
		id: "RetiredEvent",
		title: "RetiredEvent",
		description: "DEPRECATED (v1) — baked into drivers snapshots on load",
	});

export const PitEventSchema = z
	.object({
		time: ReplayTimeSchema,
		car: z.string().meta({ description: "Must match a cars[].code value" }),
		inPit: z.boolean(),
	})
	.meta({
		id: "PitEvent",
		title: "PitEvent",
		description: "DEPRECATED (v1) — baked into drivers snapshots on load",
	});

export const ReplayOverlayEventSchema = z
	.object({
		time: ReplayTimeSchema,
		replayOverlay: z.boolean(),
		label: z.string().optional(),
		subLabel: z.string().optional(),
	})
	.meta({
		id: "ReplayOverlayEvent",
		title: "ReplayOverlayEvent",
		description:
			"Show or hide the on-air REPLAY bug (graphics.replayBug). The broadcast graphic only — it does not control the playback engine.",
	});

export const ClockEventSchema = z
	.object({
		time: ReplayTimeSchema,
		clockRemainingMs: z.number().min(0),
	})
	.meta({
		id: "ClockEvent",
		title: "ClockEvent",
		description:
			"Session countdown sync: this many ms were left on the clock at this point. Playback rebases it onto the live countdown (clockStartedAt/clockTotalMs), so one event drives the whole clock rather than a stream of timeRemaining strings.",
	});

export const StateEventSchema = z
	.object({ time: ReplayTimeSchema, state: AppStatePatchSchema })
	.meta({
		id: "StateEvent",
		title: "StateEvent",
		description:
			'Merge a partial AppState into the live state, e.g. { "session": { "lap": 12 } } or { "trackStatus": "yellow" }. Driver entries are merged by code, so an entry may carry only the fields that changed.',
	});

export const GraphicEventSchema = z.union([
	z.object({
		kind: z.literal("fastest_lap"),
		driver: z.string(),
		time: z.string(),
		prev: z.string(),
	}),
	z.object({
		kind: z.literal("overtake"),
		driver: z.string(),
		newPosition: z.number(),
		turn: z.string().optional(),
		overtaken: z.string().optional(),
	}),
	z.object({
		kind: z.literal("pit_in"),
		driver: z.string(),
	}),
	z.object({
		kind: z.literal("pit_out"),
		driver: z.string(),
		stopTime: z.string(),
		tyre: TyreCompoundSchema,
		isNew: z.boolean(),
	}),
	z.object({
		kind: z.literal("dnf"),
		driver: z.string(),
		reason: z.string(),
	}),
	z.object({
		kind: z.literal("penalty"),
		driver: z.string(),
		penalty: z.string(),
	}),
	z.object({
		kind: z.literal("sector_purple"),
		driver: z.string(),
		sector: z.union([z.literal(1), z.literal(2), z.literal(3)]),
	}),
	z.object({
		kind: z.literal("radio"),
		driver: z.string(),
		duration: z.number(),
		text: z.string().optional(),
	}),
]);

export const GraphicEventReplaySchema = z
	.object({ time: ReplayTimeSchema, graphicEvent: GraphicEventSchema })
	.meta({
		id: "GraphicEventReplay",
		title: "GraphicEventReplay",
		description:
			"Emit a fire-and-forget GraphicEvent popout/banner during playback",
	});

export const ReplayEventSchema = z.union([
	FlagEventSchema,
	RetiredEventSchema,
	PitEventSchema,
	ReplayOverlayEventSchema,
	ClockEventSchema,
	GraphicEventReplaySchema,
	StateEventSchema,
]);

export const ReplayCarSchema = z
	.object({
		number: z.int().min(0),
		code: z.string().meta({ examples: ["VER", "NOR"] }),
		firstName: z.string(),
		lastName: z.string(),
		teamName: z.string(),
		teamColour: z.string().meta({ examples: ["#3671C6"] }),
		checkpoints: z.array(ReplayTimeSchema).meta({
			description:
				"Absolute times from the start when this car crosses each timing point",
		}),
	})
	.meta({
		id: "ReplayCar",
		title: "ReplayCar",
		description:
			"DEPRECATED (v1). Converted into equivalent drivers state events on load.",
	});

export const ReplayFileSchema = z
	.object({
		schemaVersion: z.int().min(1).optional().meta({
			default: 2,
			description:
				"Replay file format version. Files without it are treated as v1 and migrated on load.",
		}),
		sessionName: z
			.string()
			.optional()
			.meta({ description: "Displayed in the timing tower header" }),
		speedMultiplier: z.number().positive().optional().meta({
			default: 1,
			description: "Playback speed multiplier (2 = twice real-time)",
		}),
		initialState: AppStatePatchSchema.optional().meta({
			description:
				"State snapshot captured when recording started, applied before any event fires so playback opens exactly as the session looked",
		}),
		cars: z.array(ReplayCarSchema).optional(),
		events: z
			.array(ReplayEventSchema)
			.optional()
			.meta({ description: "Timed events that fire during playback" }),
		durationMs: z.number().min(0).optional().meta({
			description:
				"Total recording length in ms; lets playback outlive the last event",
		}),
	})
	.meta({
		id: "ReplaySchema",
		title: "ReplaySchema",
		description: "F1 Graphics replay session definition",
	});

/**
 * Pre-migration gate for uploads. A v1 file cannot be checked against
 * `ReplayFileSchema` — v1 wrote `graphics.trackMap` as a boolean and `classes`
 * as an array, both of which the state migration reshapes — so an upload is
 * only checked for being structurally a replay file here, and validated
 * properly once `migrateReplaySchema()` has brought it up to date.
 */
export const ReplayUploadSchema = z.looseObject({
	schemaVersion: z.number().optional(),
	cars: z.array(z.unknown()).optional(),
	events: z.array(z.unknown()).optional(),
});

/**
 * The shape the schema validates. Kept structurally identical to the
 * `ReplaySchema` interface in ReplayManager, which stays canonical — the guards
 * below fail to compile if the two drift.
 */
export type ReplayFile = z.infer<typeof ReplayFileSchema>;

// ── Drift guards ─────────────────────────────────────────────────────────────

export type _ReplayEventInSync = Assert<
	Exact<z.infer<typeof ReplayEventSchema>, ReplayEvent>
>;
export type _ReplayFileInSync = Assert<Exact<ReplayFile, ReplaySchema>>;
// The replay schema must describe the same state the rest of the API serves.
export type _InitialStateIsPartialAppState = Assert<
	Exact<
		NonNullable<z.infer<typeof ReplayFileSchema>["initialState"]>,
		DeepPartial<AppState>
	>
>;
