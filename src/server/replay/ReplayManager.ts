import { clockRemainingMs } from "../../client/shared/clock";
import { deepMerge } from "../../client/shared/patch";
import type {
	AppState,
	DeepPartial,
	Driver,
	GraphicEvent,
} from "../../client/shared/types";
import { formatIssues } from "../../schemas/issues";
import { ReplayFileSchema } from "../../schemas/replay";
import { log } from "../logger";
import type { StateManager } from "../state/StateManager";
import { migrateReplaySchema } from "./migrateReplay";
import { PositionLapTimer } from "./PositionLapTimer";
import { ReplayTimeline } from "./ReplayTimeline";

export type Flag =
	| "green"
	| "yellow"
	| "fcy"
	| "red"
	| "safety_car"
	| "safety_car_ending"
	| "vsc"
	| "vsc_ending"
	| "chequered";

interface ReplayCar {
	number: number;
	code: string;
	firstName: string;
	lastName: string;
	teamName: string;
	teamColour: string;
	checkpoints: string[];
}

export type ReplayEvent =
	| { time: string; flag: Flag }
	| { time: string; car: string; retired: boolean }
	| { time: string; car: string; inPit: boolean }
	| {
			time: string;
			replayOverlay: boolean;
			label?: string;
			subLabel?: string;
	  }
	// Session countdown expressed as "X ms were left on the clock at this
	// point of the replay". Playback rebases it onto the live countdown logic
	// (clockStartedAt/clockTotalMs) instead of replaying timeRemaining strings.
	| { time: string; clockRemainingMs: number }
	| { time: string; graphicEvent: GraphicEvent }
	| { time: string; state: DeepPartial<AppState> };

export interface ReplaySchema {
	/** Absent on files predating versioning, which are treated as v1. */
	schemaVersion?: number;
	sessionName?: string;
	speedMultiplier?: number;
	/**
	 * Full AppState snapshot captured when the recording started. Applied
	 * before any events fire so the replay opens exactly as the session did.
	 */
	initialState?: DeepPartial<AppState>;
	/**
	 * @deprecated v1 checkpoint-based car list. Converted into equivalent
	 * `state` events by migrateReplaySchema() when the file is loaded, so
	 * playback never sees it. Retained on the type only so old files parse.
	 */
	cars?: ReplayCar[];
	events?: ReplayEvent[];
	/** Total recording length; lets playback outlive the last event. */
	durationMs?: number;
}

function parseReplayTime(t: string): number {
	const [m, rest] = t.split(":");
	const [s, cs] = (rest ?? "0.0").split(".");
	return (
		parseInt(m ?? "0", 10) * 60_000 +
		parseInt(s ?? "0", 10) * 1_000 +
		parseInt(cs ?? "0", 10) * 10
	);
}

function formatClock(ms: number): string | null {
	const total = Math.floor(ms / 1000);
	if (total <= 0) return null;
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	if (h > 0)
		return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
	return `${m}:${s.toString().padStart(2, "0")}`;
}

const FLAG_TO_TRACK_STATUS: Record<string, string> = {
	green: "green",
	yellow: "yellow",
	fcy: "fcy",
	red: "red",
	safety_car: "safety_car",
	safety_car_ending: "safety_car_ending",
	vsc: "vsc",
	vsc_ending: "vsc_ending",
	chequered: "chequered",
};

export class ReplayManager {
	private _schema: ReplaySchema | null = null;
	private _timeline: ReplayTimeline = new ReplayTimeline();
	private _running = false;
	private _stepped = false;
	private _sm: StateManager | null = null;
	// Last clock event fired in stepped mode — advanceTo() derives the
	// displayed countdown from it because the browser clock is virtualised.
	private _steppedClock: { anchorMs: number; remainingMs: number } | null =
		null;
	// Position-derived lap timer — overlays lastLap/fastestLap on top of
	// whatever the connector recorded, replacing it with times derived from
	// driverTrackPositions crossings instead. Live output is untouched.
	private _positionTimer: PositionLapTimer | null = null;
	private _timingReferenceFrac = 0;
	private _onGraphicEvent: ((ev: GraphicEvent) => void) | null = null;

	get stored(): boolean {
		return this._schema !== null;
	}
	get running(): boolean {
		return this._running;
	}
	get schema(): ReplaySchema | null {
		return this._schema;
	}
	get timingReferenceFrac(): number {
		return this._timingReferenceFrac;
	}

	/** Rebuild the position-derived lap-time table. `frac` null resets to auto (0). */
	setTimingReference(frac: number | null): void {
		this._timingReferenceFrac = frac ?? 0;
		if (this._schema) {
			this._positionTimer = new PositionLapTimer(
				this._schema,
				this._timingReferenceFrac,
			);
		}
		log.info("ReplayManager.setTimingReference", {
			referenceFrac: this._timingReferenceFrac,
			hasData: this._positionTimer?.hasData ?? false,
		});
	}

	/**
	 * Load a replay file. Returns any schema issues found: validation runs
	 * *after* migration (a v1 file cannot satisfy the current schema by
	 * definition) and is advisory — an imperfect file still plays, because
	 * refusing to load one mid-broadcast is worse than rendering it imperfectly.
	 */
	store(raw: ReplaySchema): string[] {
		if (this._running) this.stop();
		// Old files are converted on the way in — including v1 checkpoint
		// replays, whose cars[] become ordinary state events — so playback has
		// a single code path regardless of a file's age.
		const schema = migrateReplaySchema(raw);
		const parsed = ReplayFileSchema.safeParse(schema);
		const issues = parsed.success ? [] : formatIssues(parsed.error);
		if (issues.length > 0)
			log.warn("ReplayManager.store — file does not match the schema", {
				issues: issues.slice(0, 20),
				total: issues.length,
			});
		this._schema = schema;
		this._positionTimer = new PositionLapTimer(
			schema,
			this._timingReferenceFrac,
		);
		log.info("ReplayManager.store — schema loaded", {
			session: schema.sessionName,
			schemaVersion: schema.schemaVersion,
			migratedFrom: raw.schemaVersion ?? 1,
			hasInitialState: schema.initialState !== undefined,
			events: schema.events?.length ?? 0,
			speedMultiplier: schema.speedMultiplier ?? 1,
			schemaIssues: issues.length,
		});
		return issues;
	}

	start(sm: StateManager, onGraphicEvent?: (ev: GraphicEvent) => void): void {
		const { events, speed } = this._prepare(sm, "start", onGraphicEvent);
		this._timeline.play(events, speed);
	}

	/**
	 * Load the replay without any timers; playback is driven externally via
	 * advanceTo(). Used by the offline video renderer for deterministic,
	 * frame-accurate stepping.
	 */
	startStepped(
		sm: StateManager,
		onGraphicEvent?: (ev: GraphicEvent) => void,
	): void {
		const { events } = this._prepare(sm, "startStepped", onGraphicEvent);
		this._timeline.startPaused(events);
	}

	advanceTo(timeMs: number): number {
		const fired = this._timeline.advanceTo(timeMs);
		// The stepped renderer virtualises the browser clock, so the countdown
		// is synthesised server-side from the last clock event instead of
		// letting the overlay tick clockStartedAt against Date.now().
		if (this._stepped && this._steppedClock && this._sm) {
			const { anchorMs, remainingMs } = this._steppedClock;
			this._sm.patch({
				session: {
					timeRemaining: formatClock(
						remainingMs - (timeMs - anchorMs),
					),
				},
			});
		}
		return fired;
	}

	get durationMs(): number {
		return Math.max(
			this._timeline.durationMs,
			this._schema?.durationMs ?? 0,
		);
	}

	/**
	 * Overlay position-derived lastLap/fastestLap onto sm's current drivers,
	 * for whichever driver codes the timer has crossing data for at atMs.
	 * No-op if the schema carried no driverTrackPositions samples.
	 */
	private _applyPositionTiming(sm: StateManager, atMs: number): void {
		const timer = this._positionTimer;
		if (!timer?.hasData) return;
		let changed = false;
		const drivers = sm.state.drivers.map((d) => {
			const lastLap = timer.lastLapAt(d.code, atMs);
			const fastestLap = timer.fastestLapAt(d.code, atMs);
			if (lastLap === null && fastestLap === null) return d;
			changed = true;
			return {
				...d,
				...(lastLap !== null ? { lastLap } : {}),
				...(fastestLap !== null
					? {
							fastestLap,
							isFastestLap: timer.isOverallFastestAt(
								d.code,
								atMs,
							),
						}
					: {}),
			};
		});
		if (changed) sm.patch({ drivers });
	}

	/**
	 * Apply a recorded state patch. `drivers` gets special treatment: a bare
	 * array patch replaces the field outright, which wipes every field the
	 * recording does not carry — so a replay whose source knew nothing about
	 * tyres (converted v1 files) kept stomping operator-set tyre data every
	 * time the field moved. Recorded entries are merged into the driver of the
	 * same code instead, so absent keys keep whatever the operator set.
	 */
	private _applyStatePatch(
		sm: StateManager,
		patch: DeepPartial<AppState>,
	): void {
		const recorded = patch.drivers as DeepPartial<Driver>[] | undefined;
		if (!recorded) {
			sm.patch(patch);
			return;
		}
		const current = new Map(sm.state.drivers.map((d) => [d.code, d]));
		const drivers = recorded.map((entry) => {
			const base = entry.code ? current.get(entry.code) : undefined;
			return (base ? deepMerge(base, entry) : entry) as Driver;
		});
		sm.patch({ ...patch, drivers });
	}

	private _applyInitialSnapshot(
		sm: StateManager,
		schema: ReplaySchema,
	): void {
		if (schema.initialState) {
			const snapshot = structuredClone(schema.initialState) as Record<
				string,
				unknown
			>;
			delete snapshot.replay;
			sm.patch(snapshot as DeepPartial<AppState>);
			this._applyPositionTiming(sm, 0);
		}
	}

	private _prepare(
		sm: StateManager,
		via: string,
		onGraphicEvent?: (ev: GraphicEvent) => void,
	): { events: import("./ReplayTimeline").TimedEvent[]; speed: number } {
		if (!this._schema) throw new Error("No replay stored");
		log.info(`ReplayManager.${via}`, {
			session: this._schema.sessionName,
			events: this._schema.events?.length ?? 0,
		});
		this.stop();
		this._running = true;
		this._stepped = via === "startStepped";
		this._sm = sm;
		this._onGraphicEvent = onGraphicEvent ?? null;
		this._steppedClock = null;

		const schema = this._schema;
		const speed = schema.speedMultiplier ?? 1;

		// Recorder-produced replays open from a full state snapshot, so the
		// session begins exactly as it looked when recording started. Legacy
		// checkpoint files are converted into equivalent state events on load
		// (see migrateReplay.ts), so this is the only path playback needs.
		this._applyInitialSnapshot(sm, schema);

		// A clock carried by the snapshot itself. The recorder converts the clock
		// into a t=0 clockRemainingMs event, but files written by hand or by
		// another exporter express it as clockStartedAt/clockTotalMs on the
		// snapshot — honour that instead of dropping it, otherwise the session
		// opens with no countdown at all and the overlay falls back to the
		// (usually absent) timeRemaining string.
		const snapshotRemainingMs = clockRemainingMs({
			clockStartedAt:
				schema.initialState?.session?.clockStartedAt ?? null,
			clockTotalMs: schema.initialState?.session?.clockTotalMs ?? null,
		});

		sm.patch({
			session: {
				name:
					schema.sessionName ??
					schema.initialState?.session?.name ??
					"REPLAY",
				// Rebase the snapshot's clock onto playback t=0, or clear any
				// live-connector clock so it cannot bleed into playback.
				// Recorded clockRemainingMs events re-establish the countdown
				// from t=0 onwards regardless.
				...(snapshotRemainingMs !== null && !this._stepped
					? {
							clockStartedAt: Date.now(),
							clockTotalMs: snapshotRemainingMs,
							timeRemaining: null,
						}
					: {
							clockStartedAt: null,
							clockTotalMs: null,
							...(snapshotRemainingMs !== null
								? {
										timeRemaining:
											formatClock(snapshotRemainingMs),
									}
								: {}),
						}),
			},
			// Engine status only. Playing a recording back no longer raises the
			// on-air REPLAY bug — that is a separate, operator-owned graphic
			// (graphics.replayBug), and conflating the two meant every other
			// overlay was hidden for the whole of a recorded session.
			replay: {
				playing: true,
				loaded: true,
				speedMultiplier: speed,
				currentTimeMs: 0,
				durationMs: schema.durationMs ?? 0,
			},
		});

		// Stepped playback virtualises the browser clock, so the snapshot's
		// countdown is anchored at t=0 and synthesised by advanceTo().
		if (this._stepped && snapshotRemainingMs !== null)
			this._steppedClock = {
				anchorMs: 0,
				remainingMs: snapshotRemainingMs,
			};

		// Build timeline events
		const events: import("./ReplayTimeline").TimedEvent[] = [];

		for (const [idx, ev] of (schema.events ?? []).entries()) {
			const timeMs = parseReplayTime(ev.time);
			if ("flag" in ev) {
				const flag = ev.flag;
				events.push({
					id: `flag-${idx}-${timeMs}`,
					timeMs,
					fire: () => {
						log.debug("Replay event: flag", { flag, timeMs });
						sm.patch({
							trackStatus: (FLAG_TO_TRACK_STATUS[flag] ??
								"green") as AppState["trackStatus"],
						});
					},
				});
			} else if ("replayOverlay" in ev) {
				const visible = ev.replayOverlay;
				const label = ev.label ?? "REPLAY";
				const subLabel = ev.subLabel ?? null;
				events.push({
					id: `overlay-${idx}-${timeMs}`,
					timeMs,
					fire: () => {
						log.debug("Replay event: replay bug", {
							visible,
							label,
							subLabel,
							timeMs,
						});
						// This event always described the on-air REPLAY bug, so
						// it drives the graphic, not the playback engine.
						sm.patch({
							graphics: {
								replayBug: { visible, label, subLabel },
							},
						});
					},
				});
			} else if ("clockRemainingMs" in ev) {
				const remainingMs = ev.clockRemainingMs;
				events.push({
					id: `clock-${idx}-${timeMs}`,
					timeMs,
					fire: () => {
						// Rebase onto the current playback position — after a
						// seek the timeline may already be past this event.
						const over = Math.max(
							0,
							this._timeline.currentMs - timeMs,
						);
						const remaining = Math.round(
							Math.max(0, remainingMs - over),
						);
						log.debug("Replay event: clock", {
							remainingMs: remaining,
							timeMs,
						});
						if (this._stepped) {
							this._steppedClock = {
								anchorMs: timeMs,
								remainingMs,
							};
							sm.patch({
								session: {
									clockStartedAt: null,
									clockTotalMs: null,
									timeRemaining: formatClock(remaining),
								},
							});
						} else {
							// Hand the countdown to the overlay's live clock.
							sm.patch({
								session: {
									clockStartedAt: Date.now(),
									clockTotalMs: remaining,
									timeRemaining: null,
								},
							});
						}
					},
				});
			} else if ("graphicEvent" in ev) {
				const graphicEvent = ev.graphicEvent;
				events.push({
					id: `ge-${idx}-${timeMs}`,
					timeMs,
					fire: () => {
						log.debug("Replay event: graphicEvent", {
							kind: graphicEvent.kind,
							timeMs,
						});
						this._onGraphicEvent?.(graphicEvent);
					},
				});
			} else if ("state" in ev) {
				const patch = ev.state;
				events.push({
					id: `state-${idx}-${timeMs}`,
					timeMs,
					fire: () => {
						log.debug("Replay event: state patch", {
							keys: Object.keys(patch),
							timeMs,
						});
						this._applyStatePatch(sm, patch);
						if (patch.drivers)
							this._applyPositionTiming(sm, timeMs);
					},
				});
			}
		}

		// End event
		if (events.length > 0) {
			let maxMs = schema.durationMs ?? 0;
			for (const e of events) {
				if (e.timeMs > maxMs) maxMs = e.timeMs;
			}
			events.push({
				id: "end",
				timeMs: maxMs + 500,
				fire: () => {
					log.info("ReplayManager — replay finished");
					this._running = false;
					sm.patch({ replay: { playing: false } });
				},
			});
		}

		log.debug(`ReplayManager.${via} — timeline events built`, {
			total: events.length,
			speed,
		});
		return { events, speed };
	}

	stop(): void {
		log.info("ReplayManager.stop", { wasRunning: this._running });
		this._timeline.stop();
		this._running = false;
	}

	seek(timeMs: number): void {
		log.debug("ReplayManager.seek", { timeMs });
		if (this._sm && this._schema) {
			this._steppedClock = null;
			this._applyInitialSnapshot(this._sm, this._schema);
		}
		this._timeline.seek(timeMs);
	}

	setSpeed(multiplier: number): void {
		log.debug("ReplayManager.setSpeed", { multiplier });
		this._timeline.setSpeed(multiplier);
	}
}
