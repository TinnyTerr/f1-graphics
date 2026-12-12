/**
 * zod schema for AppState — the runtime counterpart of the interfaces in
 * `src/client/shared/types.ts`, which stay canonical (see ./assert.ts). This is
 * what `/api/state/schema` serves, what validates REST bodies, and what the
 * replay schema embeds to describe its `state` events.
 */

import { z } from "zod";
import type {
	AppState,
	ChampionshipEntry,
	ChampionshipState,
	ClassState,
	DeepPartial,
	Driver,
	DriverIdent,
	DriverLevel,
	DriverStatus,
	GraphicsFlags,
	LowerThirdConfig,
	OnboardConfig,
	Penalty,
	PitEntry,
	RaceClass,
	RaceControlMessage,
	ReplayBugConfig,
	ReplayPlayback,
	SafetyCarState,
	SectorTime,
	Series,
	SessionInfo,
	TowerConfig,
	TowerLayout,
	TowerMode,
	TrackMapConfig,
	TrackMapData,
	TrackStatus,
	TyreCompound,
} from "../client/shared/types";
import type { Assert, Exact } from "./assert";
import { deepPartialObject } from "./deepPartial";

// ── Scalars ──────────────────────────────────────────────────────────────────

export const SeriesSchema = z.enum(["F1", "F2", "F3"]);

export const TyreCompoundSchema = z.enum([
	"soft",
	"medium",
	"hard",
	"inter",
	"wet",
]);

export const DriverStatusSchema = z.enum([
	"racing",
	"pit_in",
	"pit_out",
	"out",
	"dnf",
	"dns",
	"dsq",
]);

export const TrackStatusSchema = z.enum([
	"green",
	"yellow",
	"fcy",
	"vsc",
	"vsc_ending",
	"safety_car",
	"safety_car_ending",
	"red",
	"chequered",
]);

export const TowerModeSchema = z.enum([
	"gap",
	"interval",
	"tyres",
	"positions",
	"pitStops",
	"names",
	"mini_header",
	"mini_tower",
	"header",
	"hidden",
]);

// ── Race data ────────────────────────────────────────────────────────────────

export const SessionInfoSchema = z.object({
	name: z.string().meta({ examples: ["BAHRAIN GRAND PRIX"] }),
	type: z.enum(["laps", "timed"]),
	round: z.int(),
	lap: z.int().min(0).nullable(),
	totalLaps: z.int().min(0).nullable(),
	timeRemaining: z
		.string()
		.nullable()
		.meta({ description: "Countdown display, e.g. '1:23:45'" }),
	clockStartedAt: z.int().nullable().meta({
		description:
			"Epoch ms the countdown was handed to the overlay; it ticks locally from here",
	}),
	clockTotalMs: z.int().nullable(),
	circuitKey: z.string(),
	sessionSegment: z.enum(["Q1", "Q2", "Q3"]).nullable(),
	isFinalLap: z.boolean(),
});

export const SectorTimeSchema = z.object({
	time: z.string().nullable(),
	status: z.enum(["purple", "green", "yellow", "white", "grey"]),
});

export const PenaltySchema = z.object({
	type: z.string(),
	active: z.boolean(),
});

export const DriverSchema = z.object({
	position: z.int(),
	code: z.string().meta({ examples: ["VER", "NOR"] }),
	number: z.int(),
	firstName: z.string(),
	lastName: z.string(),
	teamName: z.string(),
	teamColour: z.string().meta({ examples: ["#3671C6"] }),
	tyre: TyreCompoundSchema,
	tyreAge: z.number(),
	tyreIsNew: z.boolean(),
	gap: z.string().meta({
		description:
			"Gap to the leader, as displayed: 'LEADER', '+1.234', '+2 LAPS', '---'",
	}),
	interval: z
		.string()
		.meta({ description: "Gap to the car ahead, as displayed" }),
	lastLap: z.string().nullable(),
	fastestLap: z.string().nullable(),
	isFastestLap: z.boolean(),
	sectors: z.array(SectorTimeSchema),
	drs: z.enum(["available", "active", "off"]),
	status: DriverStatusSchema,
	pitStops: z.number(),
	positionChange: z.number(),
	penalties: z.array(PenaltySchema),
	inFight: z.string().nullable(),
	// Multi-class fields — only populated when class data is available.
	class: z
		.string()
		.optional()
		.meta({ examples: ["LMP2", "GT3"] }),
	classColor: z.string().optional(),
	classPosition: z
		.number()
		.optional()
		.meta({ description: "Rank within class" }),
	classGap: z.string().optional(),
	classInterval: z.string().optional(),
	// Driver rating tier — only populated when level data is available.
	level: z
		.string()
		.optional()
		.meta({ examples: ["Bronze", "Silver", "Gold", "Platinum"] }),
	levelColor: z.string().optional(),
	levelPosition: z
		.number()
		.optional()
		.meta({ description: "Rank within class + level" }),
});

export const RaceClassSchema = z.object({
	name: z.string().meta({ examples: ["HYPERCAR", "LMP2", "GT3"] }),
	color: z.string(),
	driverLimit: z.number().meta({ description: "0 = unlimited" }),
});

export const DriverLevelSchema = z.object({
	name: z
		.string()
		.meta({ examples: ["Bronze", "Silver", "Gold", "Platinum"] }),
	short: z.string().meta({ description: "1–3 character badge, e.g. 'BRZ'" }),
	color: z.string(),
});

export const ClassStateSchema = z.object({
	list: z.array(RaceClassSchema),
	filter: z.string().nullable().meta({
		description: "null = show all classes; string = only this class",
	}),
	levels: z.array(DriverLevelSchema).meta({
		description:
			"Driver rating tiers, orthogonal to the class list — the same class is routinely split across several",
	}),
	levelFilter: z.string().nullable().meta({
		description: "null = show all levels; string = only this level",
	}),
});

export const SafetyCarStateSchema = z.object({
	deployed: z.boolean(),
	type: z.enum(["sc", "vsc"]).nullable(),
	ending: z.boolean(),
});

export const PitEntrySchema = z.object({
	driverCode: z.string(),
	entryTime: z.number(),
	exitTime: z.number().nullable(),
	stopTime: z.number().nullable(),
	tyreChange: TyreCompoundSchema,
	tyreIsNew: z.boolean(),
});

export const ChampionshipEntrySchema = z.object({
	name: z.string(),
	colour: z.string(),
	points: z.number(),
});

export const ChampionshipStateSchema = z.object({
	visible: z.boolean(),
	wdc: z.array(ChampionshipEntrySchema),
	wcc: z.array(ChampionshipEntrySchema),
});

export const RaceControlMessageSchema = z.object({
	id: z.string(),
	source: z.enum(["race_control", "stewards", "race_director", "fia"]),
	message: z.string(),
	priority: z.enum(["info", "warning", "critical"]),
	timestamp: z.number().meta({ description: "Epoch ms" }),
});

export const TrackMapDataSchema = z.object({
	miniSectorFlags: z.array(z.string()).meta({
		description:
			"Mini-sector flags, 0-based; values match TrackStatus keys",
	}),
	driverPositions: z.record(z.string(), z.number()).meta({
		description: "Driver code → 0–1 fraction along the track path",
	}),
});

// ── Graphics ─────────────────────────────────────────────────────────────────

export const TowerLayoutSchema = z.enum(["mixed", "per_class", "per_level"]);

export const DriverIdentSchema = z.enum(["code", "number", "both"]);

export const TowerRankingSchema = z.enum(["distance", "laptime"]);

export const TowerConfigSchema = z.object({
	mode: TowerModeSchema,
	layout: TowerLayoutSchema,
	scroll: z.boolean(),
	scrollInterval: z
		.number()
		.meta({ description: "ms between auto-advances" }),
	scrollWindowSize: z
		.number()
		.meta({ description: "Rows per page (0 = fill visible area)" }),
	pinnedRows: z.number().meta({ description: "Always-visible top rows" }),
	scrollPage: z
		.number()
		.meta({ description: "Current manual page (used when scroll=false)" }),
	ranking: TowerRankingSchema.meta({
		description:
			"How the tower orders rows, independent of session type: track distance/position (races, including timed endurance) or best lap time (practice/qualifying)",
	}),
	driverIdent: DriverIdentSchema.meta({
		description:
			"How a row identifies its driver: three-letter code, car number, or both",
	}),
	showLevels: z
		.boolean()
		.meta({ description: "Show the driver rating-tier badge on each row" }),
	showLocalYellow: z.boolean().meta({
		description:
			"Show a single (local/sector) yellow on the tower header; course-wide statuses always show",
	}),
});

export const TrackMapConfigSchema = z.object({
	visible: z.boolean(),
	svg: z.string().nullable(),
	size: z.number(),
	driverDots: z.boolean(),
	showCodes: z.boolean(),
	sectorOffset: z.number().meta({
		description: 'Rotate which sector index is physically "first"',
	}),
});

export const OnboardConfigSchema = z.object({
	drivers: z.array(z.string()),
	active: z.boolean(),
	pipDriver: z.string().nullable().meta({
		description: "Driver whose onboard PiP extends from the tower",
	}),
});

export const ReplayBugConfigSchema = z.object({
	visible: z.boolean(),
	label: z.string().meta({ examples: ["REPLAY"] }),
	subLabel: z.string().nullable(),
});

export const LowerThirdConfigSchema = z.object({
	type: z.enum(["simple", "battle", "sector", "lap", "history", "podium"]),
	drivers: z.array(z.string()),
});

export const GraphicsThemeSchema = z.enum(["f1-2021", "apex"]);

export const GraphicsFlagsSchema = z.object({
	theme: GraphicsThemeSchema.meta({
		description: "Broadcast graphics era / visual style",
	}),
	series: SeriesSchema,
	sessionLabel: z.string().nullable().optional().meta({
		description:
			"Manual override for the session-type label (e.g. 'HYPERPOLE'); null/absent auto-derives it",
	}),
	lowerThird: LowerThirdConfigSchema.nullable(),
	popoutsEnabled: z.boolean(),
	livePiP: z.boolean(),
	tower: TowerConfigSchema,
	trackMap: TrackMapConfigSchema,
	onboard: OnboardConfigSchema,
	replayBug: ReplayBugConfigSchema.meta({
		description:
			"The on-air REPLAY bug. Independent of the playback engine (AppState.replay)",
	}),
});

// ── Replay engine status ─────────────────────────────────────────────────────

export const ReplayPlaybackSchema = z.object({
	playing: z.boolean(),
	loaded: z.boolean(),
	recording: z.boolean(),
	recordedEvents: z.number(),
	speedMultiplier: z.number(),
	currentTimeMs: z.number(),
	durationMs: z.number(),
});

// ── AppState ─────────────────────────────────────────────────────────────────

export const AppStateSchema = z
	.object({
		schemaVersion: z.number(),
		session: SessionInfoSchema,
		drivers: z.array(DriverSchema),
		trackStatus: TrackStatusSchema,
		safetyCar: SafetyCarStateSchema,
		pitLane: z.record(z.string(), PitEntrySchema),
		championship: ChampionshipStateSchema,
		raceControl: z.array(RaceControlMessageSchema),
		classes: ClassStateSchema,
		trackMap: TrackMapDataSchema.meta({
			description:
				"Live track-map telemetry. Presentation options live in graphics.trackMap",
		}),
		graphics: GraphicsFlagsSchema,
		replay: ReplayPlaybackSchema,
	})
	.meta({
		id: "AppState",
		title: "AppState",
		description: "The entire F1 Graphics application state",
	});

/**
 * Every field optional, at every depth, with unknown keys passed through —
 * the shape of a `{ type: "update" }` WebSocket message, a `PATCH /api/state`
 * body and a replay `state` event. Unknown keys survive on purpose: state
 * migrations (src/server/state/migrate.ts) rename legacy fields, so validation
 * must not strip what they are about to read.
 *
 * The cast narrows the loose inferred shape (which carries an index signature)
 * back to DeepPartial<AppState> so callers stay as strongly typed as before.
 */
export const AppStatePatchSchema = deepPartialObject(AppStateSchema).meta({
	id: "AppStatePatch",
	title: "AppStatePatch",
	description:
		"Any subset of AppState, nested (not flattened), merged into the live state",
}) as unknown as z.ZodType<DeepPartial<AppState>, unknown>;

// ── Drift guards ─────────────────────────────────────────────────────────────

export type _SessionInfoInSync = Assert<
	Exact<z.infer<typeof SessionInfoSchema>, SessionInfo>
>;
export type _SectorTimeInSync = Assert<
	Exact<z.infer<typeof SectorTimeSchema>, SectorTime>
>;
export type _PenaltyInSync = Assert<
	Exact<z.infer<typeof PenaltySchema>, Penalty>
>;
export type _DriverInSync = Assert<Exact<z.infer<typeof DriverSchema>, Driver>>;
export type _DriverStatusInSync = Assert<
	Exact<z.infer<typeof DriverStatusSchema>, DriverStatus>
>;
export type _TyreCompoundInSync = Assert<
	Exact<z.infer<typeof TyreCompoundSchema>, TyreCompound>
>;
export type _TrackStatusInSync = Assert<
	Exact<z.infer<typeof TrackStatusSchema>, TrackStatus>
>;
export type _RaceClassInSync = Assert<
	Exact<z.infer<typeof RaceClassSchema>, RaceClass>
>;
export type _DriverLevelInSync = Assert<
	Exact<z.infer<typeof DriverLevelSchema>, DriverLevel>
>;
export type _ClassStateInSync = Assert<
	Exact<z.infer<typeof ClassStateSchema>, ClassState>
>;
export type _SafetyCarStateInSync = Assert<
	Exact<z.infer<typeof SafetyCarStateSchema>, SafetyCarState>
>;
export type _PitEntryInSync = Assert<
	Exact<z.infer<typeof PitEntrySchema>, PitEntry>
>;
export type _ChampionshipEntryInSync = Assert<
	Exact<z.infer<typeof ChampionshipEntrySchema>, ChampionshipEntry>
>;
export type _ChampionshipStateInSync = Assert<
	Exact<z.infer<typeof ChampionshipStateSchema>, ChampionshipState>
>;
export type _RaceControlMessageInSync = Assert<
	Exact<z.infer<typeof RaceControlMessageSchema>, RaceControlMessage>
>;
export type _TrackMapDataInSync = Assert<
	Exact<z.infer<typeof TrackMapDataSchema>, TrackMapData>
>;
export type _TowerModeInSync = Assert<
	Exact<z.infer<typeof TowerModeSchema>, TowerMode>
>;
export type _TowerLayoutInSync = Assert<
	Exact<z.infer<typeof TowerLayoutSchema>, TowerLayout>
>;
export type _DriverIdentInSync = Assert<
	Exact<z.infer<typeof DriverIdentSchema>, DriverIdent>
>;
export type _TowerConfigInSync = Assert<
	Exact<z.infer<typeof TowerConfigSchema>, TowerConfig>
>;
export type _TrackMapConfigInSync = Assert<
	Exact<z.infer<typeof TrackMapConfigSchema>, TrackMapConfig>
>;
export type _OnboardConfigInSync = Assert<
	Exact<z.infer<typeof OnboardConfigSchema>, OnboardConfig>
>;
export type _ReplayBugConfigInSync = Assert<
	Exact<z.infer<typeof ReplayBugConfigSchema>, ReplayBugConfig>
>;
export type _LowerThirdConfigInSync = Assert<
	Exact<z.infer<typeof LowerThirdConfigSchema>, LowerThirdConfig>
>;
export type _SeriesInSync = Assert<Exact<z.infer<typeof SeriesSchema>, Series>>;
export type _GraphicsFlagsInSync = Assert<
	Exact<z.infer<typeof GraphicsFlagsSchema>, GraphicsFlags>
>;
export type _ReplayPlaybackInSync = Assert<
	Exact<z.infer<typeof ReplayPlaybackSchema>, ReplayPlayback>
>;
export type _AppStateInSync = Assert<
	Exact<z.infer<typeof AppStateSchema>, AppState>
>;
