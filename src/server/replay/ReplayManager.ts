import type { AppState, DeepPartial, Driver } from "../../client/shared/types";
import { log } from "../logger";
import type { StateManager } from "../state/StateManager";
import { PositionLapTimer } from "./PositionLapTimer";
import { ReplayTimeline } from "./ReplayTimeline";

type Flag =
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
	| { time: string; state: DeepPartial<AppState> };

export interface ReplaySchema {
	sessionName?: string;
	speedMultiplier?: number;
	/**
	 * Full AppState snapshot captured when the recording started. Applied
	 * before any events fire so the replay opens exactly as the session did.
	 */
	initialState?: DeepPartial<AppState>;
	/**
	 * Checkpoint-based car list (hand-written replays / legacy recordings).
	 * Optional — recorder-produced replays carry everything in
	 * initialState + state events instead.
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

function formatGap(ms: number): string {
	return `+${(ms / 1_000).toFixed(3)}`;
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

	store(schema: ReplaySchema): void {
		this._schema = schema;
		this._positionTimer = new PositionLapTimer(
			schema,
			this._timingReferenceFrac,
		);
		const cars = schema.cars ?? [];
		const totalCheckpoints = cars.reduce(
			(n, c) => n + c.checkpoints.length,
			0,
		);
		log.info("ReplayManager.store — schema loaded", {
			session: schema.sessionName,
			cars: cars.length,
			hasInitialState: schema.initialState !== undefined,
			events: schema.events?.length ?? 0,
			totalCheckpoints,
			speedMultiplier: schema.speedMultiplier ?? 1,
		});
	}

	start(sm: StateManager): void {
		const { events, speed } = this._prepare(sm, "start");
		this._timeline.play(events, speed);
	}

	/**
	 * Load the replay without any timers; playback is driven externally via
	 * advanceTo(). Used by the offline video renderer for deterministic,
	 * frame-accurate stepping.
	 */
	startStepped(sm: StateManager): void {
		const { events } = this._prepare(sm, "startStepped");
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

	private _prepare(
		sm: StateManager,
		via: string,
	): { events: import("./ReplayTimeline").TimedEvent[]; speed: number } {
		if (!this._schema) throw new Error("No replay stored");
		log.info(`ReplayManager.${via}`, {
			session: this._schema.sessionName,
			cars: this._schema.cars?.length ?? 0,
		});
		this.stop();
		this._running = true;
		this._stepped = via === "startStepped";
		this._sm = sm;
		this._steppedClock = null;

		const schema = this._schema;
		const cars = schema.cars ?? [];
		const speed = schema.speedMultiplier ?? 1;

		// Build initial driver list
		const initialDrivers: Driver[] = cars.map((car, i) => ({
			position: i + 1,
			code: car.code,
			number: car.number,
			firstName: car.firstName,
			lastName: car.lastName,
			teamName: car.teamName,
			teamColour: car.teamColour,
			tyre: "medium",
			tyreAge: 0,
			tyreIsNew: true,
			gap: i === 0 ? "LEADER" : "---",
			interval: "---",
			lastLap: null,
			fastestLap: null,
			isFastestLap: false,
			sectors: [
				{ time: null, status: "grey" },
				{ time: null, status: "grey" },
				{ time: null, status: "grey" },
			],
			drs: "off",
			status: "racing",
			pitStops: 0,
			positionChange: 0,
			penalties: [],
			inFight: null,
		}));

		log.debug("ReplayManager.start — initial drivers built", {
			count: initialDrivers.length,
		});

		// Recorder-produced replays open from a full state snapshot, so the
		// session begins exactly as it looked when recording started.
		if (schema.initialState) {
			const snapshot = structuredClone(schema.initialState) as Record<
				string,
				unknown
			>;
			delete snapshot.replay;
			sm.patch(snapshot as DeepPartial<AppState>);
			this._applyPositionTiming(sm, 0);
		}

		sm.patch({
			session: {
				name:
					schema.sessionName ??
					schema.initialState?.session?.name ??
					"REPLAY",
				// Clear any live-connector clock; clock events rebase the
				// countdown onto playback time as they fire.
				clockStartedAt: null,
				clockTotalMs: null,
			},
			...(initialDrivers.length > 0 ? { drivers: initialDrivers } : {}),
			replay: {
				// Stepped playback feeds the overlay as if live — don't raise
				// the on-air REPLAY bug (which suppresses the other overlays).
				active: via !== "startStepped",
				label: "REPLAY",
				subLabel: null,
				speedMultiplier: speed,
				currentTimeMs: 0,
			},
		});

		const progress: { cpIdx: number; timeMs: number }[] = cars.map(() => ({
			cpIdx: -1,
			timeMs: 0,
		}));
		const statusOverrides: { retired: boolean; inPit: boolean }[] =
			cars.map(() => ({ retired: false, inPit: false }));

		function gapBetween(behindIdx: number, aheadIdx: number): string {
			const b = progress[behindIdx];
			const a = progress[aheadIdx];
			if (!b || !a || b.cpIdx < 0 || a.cpIdx < 0) return "---";
			const common = Math.min(b.cpIdx, a.cpIdx);
			const aheadCp = cars[aheadIdx]?.checkpoints[common];
			const behindCp = cars[behindIdx]?.checkpoints[common];
			if (!aheadCp || !behindCp) return "---";
			return formatGap(
				parseReplayTime(behindCp) - parseReplayTime(aheadCp),
			);
		}

		function buildDrivers(): Driver[] {
			const activeIdxs = cars
				.map((_, i) => i)
				.filter((i) => !statusOverrides[i]?.retired)
				.sort((a, b) => {
					const pa = progress[a];
					const pb = progress[b];
					if (!pa || !pb) return 0;
					if (pb.cpIdx !== pa.cpIdx) return pb.cpIdx - pa.cpIdx;
					return pa.timeMs - pb.timeMs;
				});
			const retiredIdxs = cars
				.map((_, i) => i)
				.filter((i) => statusOverrides[i]?.retired);
			const leaderIdx = activeIdxs[0] ?? 0;

			const active = activeIdxs
				.map((ci, pos) => {
					const cpIdx = progress[ci]?.cpIdx ?? -1;
					const gap =
						ci === leaderIdx
							? "LEADER"
							: cpIdx >= 0
								? gapBetween(ci, leaderIdx)
								: "---";
					const interval =
						pos > 0 && cpIdx >= 0
							? gapBetween(ci, activeIdxs[pos - 1] ?? 0)
							: "---";
					const base = initialDrivers[ci];
					if (!base) return null;
					return {
						...base,
						status: statusOverrides[ci]?.inPit
							? ("pit_in" as const)
							: ("racing" as const),
						position: pos + 1,
						gap,
						interval,
					};
				})
				.filter((d): d is NonNullable<typeof d> => d !== null);

			const retired = retiredIdxs
				.map((ci, i) => {
					const base = initialDrivers[ci];
					if (!base) return null;
					return {
						...base,
						status: "dnf" as const,
						position: active.length + i + 1,
						gap: "DNF",
						interval: "---",
					};
				})
				.filter((d): d is NonNullable<typeof d> => d !== null);

			return [...active, ...retired];
		}

		// Build timeline events
		const events: import("./ReplayTimeline").TimedEvent[] = [];

		for (let ci = 0; ci < cars.length; ci++) {
			const car = cars[ci];
			if (!car) continue;
			for (let j = 0; j < car.checkpoints.length; j++) {
				const cp = car.checkpoints[j];
				if (!cp) continue;
				const timeMs = parseReplayTime(cp);
				const capCi = ci;
				const capJ = j;
				events.push({
					id: `cp-${ci}-${j}`,
					timeMs,
					fire: () => {
						log.silly("Replay checkpoint", {
							car: cars[capCi]?.code,
							checkpoint: capJ,
							timeMs,
						});
						progress[capCi] = { cpIdx: capJ, timeMs };
						sm.patch({ drivers: buildDrivers() });
					},
				});
			}
		}

		for (const ev of schema.events ?? []) {
			const timeMs = parseReplayTime(ev.time);
			if ("flag" in ev) {
				const flag = ev.flag;
				events.push({
					id: `flag-${timeMs}`,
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
					id: `overlay-${timeMs}`,
					timeMs,
					fire: () => {
						log.debug("Replay event: overlay", {
							visible,
							label,
							subLabel,
							timeMs,
						});
						sm.patch({
							replay: { active: visible, label, subLabel },
						});
					},
				});
			} else if ("clockRemainingMs" in ev) {
				const remainingMs = ev.clockRemainingMs;
				events.push({
					id: `clock-${timeMs}`,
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
			} else if ("state" in ev) {
				const patch = ev.state;
				events.push({
					id: `state-${timeMs}`,
					timeMs,
					fire: () => {
						log.debug("Replay event: state patch", {
							keys: Object.keys(patch),
							timeMs,
						});
						sm.patch(patch);
						if (patch.drivers)
							this._applyPositionTiming(sm, timeMs);
					},
				});
			} else if ("retired" in ev || "inPit" in ev) {
				const ci = cars.findIndex(
					(c) => c.code === (ev as { car: string }).car,
				);
				if (ci === -1) {
					log.warn("Replay event: car not found", {
						car: (ev as { car: string }).car,
					});
					continue;
				}
				if ("retired" in ev) {
					const r = ev.retired;
					events.push({
						id: `ret-${ci}-${timeMs}`,
						timeMs,
						fire: () => {
							log.debug("Replay event: retired", {
								car: cars[ci]?.code,
								retired: r,
								timeMs,
							});
							const so = statusOverrides[ci];
							if (so) so.retired = r;
							sm.patch({ drivers: buildDrivers() });
						},
					});
				}
				if ("inPit" in ev) {
					const p = ev.inPit;
					events.push({
						id: `pit-${ci}-${timeMs}`,
						timeMs,
						fire: () => {
							log.debug("Replay event: pit", {
								car: cars[ci]?.code,
								inPit: p,
								timeMs,
							});
							const so = statusOverrides[ci];
							if (so) so.inPit = p;
							sm.patch({ drivers: buildDrivers() });
						},
					});
				}
			}
		}

		// End event
		if (events.length > 0) {
			const maxMs = Math.max(
				...events.map((e) => e.timeMs),
				schema.durationMs ?? 0,
			);
			events.push({
				id: "end",
				timeMs: maxMs + 500,
				fire: () => {
					log.info("ReplayManager — replay finished");
					this._running = false;
					sm.patch({ replay: { active: false } });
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
		this._timeline.seek(timeMs);
	}

	setSpeed(multiplier: number): void {
		log.debug("ReplayManager.setSpeed", { multiplier });
		this._timeline.setSpeed(multiplier);
	}
}
