import type { AppState, DeepPartial, Driver } from "../../client/shared/types";
import { log } from "../logger";
import type { StateManager } from "../state/StateManager";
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
	| { time: string; state: DeepPartial<AppState> };

export interface ReplaySchema {
	sessionName?: string;
	speedMultiplier?: number;
	cars: ReplayCar[];
	events?: ReplayEvent[];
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

	get stored(): boolean {
		return this._schema !== null;
	}
	get running(): boolean {
		return this._running;
	}
	get schema(): ReplaySchema | null {
		return this._schema;
	}

	store(schema: ReplaySchema): void {
		this._schema = schema;
		const totalCheckpoints = schema.cars.reduce(
			(n, c) => n + c.checkpoints.length,
			0,
		);
		log.info("ReplayManager.store — schema loaded", {
			session: schema.sessionName,
			cars: schema.cars.length,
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
		return this._timeline.advanceTo(timeMs);
	}

	get durationMs(): number {
		return this._timeline.durationMs;
	}

	private _prepare(
		sm: StateManager,
		via: string,
	): { events: import("./ReplayTimeline").TimedEvent[]; speed: number } {
		if (!this._schema) throw new Error("No replay stored");
		log.info(`ReplayManager.${via}`, {
			session: this._schema.sessionName,
			cars: this._schema.cars.length,
		});
		this.stop();
		this._running = true;

		const schema = this._schema;
		const speed = schema.speedMultiplier ?? 1;

		// Build initial driver list
		const initialDrivers: Driver[] = schema.cars.map((car, i) => ({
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

		sm.patch({
			session: {
				name: schema.sessionName ?? "REPLAY",
				// Clear any live-connector clock so replayed `session.timeRemaining`
				// values in the events array aren't overridden by a stale countdown.
				clockStartedAt: null,
				clockTotalMs: null,
			},
			drivers: initialDrivers,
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

		const progress: { cpIdx: number; timeMs: number }[] = schema.cars.map(
			() => ({ cpIdx: -1, timeMs: 0 }),
		);
		const statusOverrides: { retired: boolean; inPit: boolean }[] =
			schema.cars.map(() => ({ retired: false, inPit: false }));

		function gapBetween(behindIdx: number, aheadIdx: number): string {
			const b = progress[behindIdx];
			const a = progress[aheadIdx];
			if (!b || !a || b.cpIdx < 0 || a.cpIdx < 0) return "---";
			const common = Math.min(b.cpIdx, a.cpIdx);
			const aheadCp = schema.cars[aheadIdx]?.checkpoints[common];
			const behindCp = schema.cars[behindIdx]?.checkpoints[common];
			if (!aheadCp || !behindCp) return "---";
			return formatGap(
				parseReplayTime(behindCp) - parseReplayTime(aheadCp),
			);
		}

		function buildDrivers(): Driver[] {
			const activeIdxs = schema.cars
				.map((_, i) => i)
				.filter((i) => !statusOverrides[i]?.retired)
				.sort((a, b) => {
					const pa = progress[a];
					const pb = progress[b];
					if (!pa || !pb) return 0;
					if (pb.cpIdx !== pa.cpIdx) return pb.cpIdx - pa.cpIdx;
					return pa.timeMs - pb.timeMs;
				});
			const retiredIdxs = schema.cars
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

		for (let ci = 0; ci < schema.cars.length; ci++) {
			const car = schema.cars[ci];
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
							car: schema.cars[capCi]?.code,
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
					},
				});
			} else if ("retired" in ev || "inPit" in ev) {
				const ci = schema.cars.findIndex(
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
								car: schema.cars[ci]?.code,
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
								car: schema.cars[ci]?.code,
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
			const maxMs = Math.max(...events.map((e) => e.timeMs));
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
