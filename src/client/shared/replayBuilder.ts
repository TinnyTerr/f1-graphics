import type {
	ReplayEvent,
	ReplaySchema,
} from "../../server/replay/ReplayManager";
import { createDefaultState } from "./defaultState";
import { deepMerge } from "./patch";
import type {
	AppState,
	DeepPartial,
	Driver,
	DriverStatus,
	GraphicEvent,
	GraphicsTheme,
	LowerThirdConfig,
	RaceControlMessage,
	Series,
	TowerMode,
	TrackStatus,
	TyreCompound,
} from "./types";

export interface BuilderDriver {
	position: number;
	code: string;
	number: number;
	firstName: string;
	lastName: string;
	teamName: string;
	teamColour: string;
	tyre: TyreCompound;
	tyreAge: number;
	gap: string;
	interval: string;
	status: DriverStatus;
}

export type BuilderAction =
	| { id: string; timeMs: number; kind: "flag"; flag: TrackStatus }
	| {
			id: string;
			timeMs: number;
			kind: "lap";
			lap: number;
			isFinalLap?: boolean;
	  }
	| {
			id: string;
			timeMs: number;
			kind: "overtake";
			driverCode: string;
			targetCode: string;
			emitPopout: boolean;
			turn?: string;
	  }
	| {
			id: string;
			timeMs: number;
			kind: "driver_patch";
			driverCode: string;
			gap?: string;
			interval?: string;
			tyre?: TyreCompound;
			tyreAge?: number;
			status?: DriverStatus;
			lastLap?: string;
			fastestLap?: string;
			isFastestLap?: boolean;
			inFight?: string | null;
			penalty?: string;
	  }
	| { id: string; timeMs: number; kind: "tower_mode"; mode: TowerMode }
	| {
			id: string;
			timeMs: number;
			kind: "lower_third";
			ltType: LowerThirdConfig["type"] | "hide";
			drivers: string[];
	  }
	| {
			id: string;
			timeMs: number;
			kind: "race_control";
			action: "show" | "clear";
			source?: RaceControlMessage["source"];
			priority?: RaceControlMessage["priority"];
			message?: string;
	  }
	| {
			id: string;
			timeMs: number;
			kind: "replay_bug";
			visible: boolean;
			label?: string;
			subLabel?: string;
	  }
	| { id: string; timeMs: number; kind: "graphic_event"; event: GraphicEvent }
	| {
			id: string;
			timeMs: number;
			kind: "raw_patch";
			patch: DeepPartial<AppState>;
	  };

export interface BuilderDraft {
	sessionName: string;
	series: Series;
	theme: GraphicsTheme;
	sessionType: "laps" | "timed";
	lap: number;
	totalLaps: number;
	clockRemainingSec: number;
	trackStatus: TrackStatus;
	towerMode: TowerMode;
	durationSec: number;
	drivers: BuilderDriver[];
	actions: BuilderAction[];
}

export function uid(prefix = "act"): string {
	return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export function formatBuilderTime(ms: number): string {
	const clamped = Math.max(0, Math.round(ms));
	const totalSec = clamped / 1000;
	const m = Math.floor(totalSec / 60);
	const s = Math.floor(totalSec % 60);
	const cs = Math.floor((clamped % 1000) / 10);
	return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

export function parseBuilderTime(t: string): number {
	const [m, rest] = t.split(":");
	const [s, cs] = (rest ?? "0.0").split(".");
	return (
		(parseInt(m ?? "0", 10) || 0) * 60_000 +
		(parseInt(s ?? "0", 10) || 0) * 1_000 +
		(parseInt(cs ?? "0", 10) || 0) * 10
	);
}

function toFullDriver(d: BuilderDriver): Driver {
	return {
		position: d.position,
		code: d.code.toUpperCase().slice(0, 4),
		number: d.number,
		firstName: d.firstName,
		lastName: d.lastName,
		teamName: d.teamName,
		teamColour: d.teamColour,
		tyre: d.tyre,
		tyreAge: d.tyreAge,
		tyreIsNew: d.tyreAge === 0,
		gap: d.position === 1 ? "LEADER" : d.gap,
		interval: d.position === 1 ? "---" : d.interval,
		lastLap: null,
		fastestLap: null,
		isFastestLap: false,
		sectors: [
			{ time: null, status: "grey" },
			{ time: null, status: "grey" },
			{ time: null, status: "grey" },
		],
		drs: "off",
		status: d.status,
		pitStops: 0,
		positionChange: 0,
		penalties: [],
		inFight: null,
	};
}

function fromFullDriver(d: Driver): BuilderDriver {
	return {
		position: d.position,
		code: d.code,
		number: d.number,
		firstName: d.firstName,
		lastName: d.lastName,
		teamName: d.teamName,
		teamColour: d.teamColour,
		tyre: d.tyre,
		tyreAge: d.tyreAge,
		gap: d.gap,
		interval: d.interval,
		status: d.status,
	};
}

const DEFAULT_GRID: BuilderDriver[] = [
	{
		position: 1,
		code: "VER",
		number: 33,
		firstName: "Max",
		lastName: "Verstappen",
		teamName: "Red Bull Racing",
		teamColour: "#0600EF",
		tyre: "medium",
		tyreAge: 8,
		gap: "LEADER",
		interval: "---",
		status: "racing",
	},
	{
		position: 2,
		code: "HAM",
		number: 44,
		firstName: "Lewis",
		lastName: "Hamilton",
		teamName: "Mercedes",
		teamColour: "#00D2BE",
		tyre: "medium",
		tyreAge: 8,
		gap: "+0.841",
		interval: "+0.841",
		status: "racing",
	},
	{
		position: 3,
		code: "LEC",
		number: 16,
		firstName: "Charles",
		lastName: "Leclerc",
		teamName: "Ferrari",
		teamColour: "#DC0000",
		tyre: "medium",
		tyreAge: 9,
		gap: "+1.964",
		interval: "+1.123",
		status: "racing",
	},
	{
		position: 4,
		code: "NOR",
		number: 4,
		firstName: "Lando",
		lastName: "Norris",
		teamName: "McLaren",
		teamColour: "#FF8700",
		tyre: "soft",
		tyreAge: 6,
		gap: "+4.210",
		interval: "+2.246",
		status: "racing",
	},
	{
		position: 5,
		code: "SAI",
		number: 55,
		firstName: "Carlos",
		lastName: "Sainz",
		teamName: "Ferrari",
		teamColour: "#DC0000",
		tyre: "hard",
		tyreAge: 11,
		gap: "+5.890",
		interval: "+1.680",
		status: "racing",
	},
	{
		position: 6,
		code: "GAS",
		number: 10,
		firstName: "Pierre",
		lastName: "Gasly",
		teamName: "AlphaTauri",
		teamColour: "#2B4562",
		tyre: "medium",
		tyreAge: 10,
		gap: "+8.440",
		interval: "+2.550",
		status: "racing",
	},
];

export function createDraftFromLiveState(state: AppState): BuilderDraft {
	const drivers =
		state.drivers.length > 0
			? [...state.drivers]
					.sort((a, b) => a.position - b.position)
					.map(fromFullDriver)
			: DEFAULT_GRID.map((d) => ({ ...d }));

	return {
		sessionName: state.session.name || "MANUAL GRAND PRIX",
		series: state.graphics.series ?? "F1",
		theme: state.graphics.theme ?? "f1-2021",
		sessionType: state.session.type,
		lap: state.session.lap ?? 1,
		totalLaps: state.session.totalLaps ?? 50,
		clockRemainingSec: 1800,
		trackStatus: state.trackStatus,
		towerMode:
			state.graphics.tower.mode === "hidden"
				? "gap"
				: state.graphics.tower.mode,
		durationSec: 20,
		drivers,
		actions: [],
	};
}

export function createPresetDraft(
	preset: "f1-battle" | "sc-restart",
): BuilderDraft {
	const grid = DEFAULT_GRID.map((d) => ({ ...d }));

	if (preset === "sc-restart") {
		return {
			sessionName: "EMILIA ROMAGNA GRAND PRIX",
			series: "F1",
			theme: "f1-2021",
			sessionType: "laps",
			lap: 5,
			totalLaps: 63,
			clockRemainingSec: 1800,
			trackStatus: "green",
			towerMode: "gap",
			durationSec: 20,
			drivers: grid,
			actions: [
				{
					id: uid(),
					timeMs: 1500,
					kind: "flag",
					flag: "yellow",
				},
				{
					id: uid(),
					timeMs: 3500,
					kind: "flag",
					flag: "safety_car",
				},
				{
					id: uid(),
					timeMs: 4200,
					kind: "race_control",
					action: "show",
					source: "race_control",
					priority: "warning",
					message: "DRIVERS TO FOLLOW SAFETY CAR, NO OVERTAKING",
				},
				{
					id: uid(),
					timeMs: 9000,
					kind: "flag",
					flag: "safety_car_ending",
				},
				{
					id: uid(),
					timeMs: 9500,
					kind: "race_control",
					action: "show",
					source: "race_control",
					priority: "warning",
					message:
						"HAZARD IS NOW CLEAR, RACING TO RESUME AT END OF LAP",
				},
				{
					id: uid(),
					timeMs: 13500,
					kind: "race_control",
					action: "clear",
				},
				{
					id: uid(),
					timeMs: 14000,
					kind: "flag",
					flag: "green",
				},
				{
					id: uid(),
					timeMs: 14200,
					kind: "lap",
					lap: 6,
				},
				{
					id: uid(),
					timeMs: 16000,
					kind: "overtake",
					driverCode: "HAM",
					targetCode: "VER",
					emitPopout: true,
					turn: "TURN 2",
				},
			],
		};
	}

	return {
		sessionName: "EMILIA ROMAGNA GRAND PRIX",
		series: "F1",
		theme: "f1-2021",
		sessionType: "laps",
		lap: 7,
		totalLaps: 63,
		clockRemainingSec: 1800,
		trackStatus: "green",
		towerMode: "gap",
		durationSec: 18,
		drivers: grid,
		actions: [
			{
				id: uid(),
				timeMs: 1500,
				kind: "driver_patch",
				driverCode: "VER",
				inFight: "lead-battle",
			},
			{
				id: uid(),
				timeMs: 1500,
				kind: "driver_patch",
				driverCode: "HAM",
				inFight: "lead-battle",
			},
			{
				id: uid(),
				timeMs: 1500,
				kind: "driver_patch",
				driverCode: "LEC",
				inFight: "lead-battle",
			},
			{
				id: uid(),
				timeMs: 4500,
				kind: "lower_third",
				ltType: "simple",
				drivers: ["HAM"],
			},
			{
				id: uid(),
				timeMs: 7000,
				kind: "overtake",
				driverCode: "HAM",
				targetCode: "VER",
				emitPopout: true,
				turn: "TAMBURELLO",
			},
			{
				id: uid(),
				timeMs: 9500,
				kind: "lower_third",
				ltType: "hide",
				drivers: [],
			},
			{
				id: uid(),
				timeMs: 10500,
				kind: "driver_patch",
				driverCode: "HAM",
				fastestLap: "1:17.842",
				isFastestLap: true,
			},
			{
				id: uid(),
				timeMs: 10500,
				kind: "graphic_event",
				event: {
					kind: "fastest_lap",
					driver: "HAM",
					time: "1:17.842",
					prev: "1:18.210",
				},
			},
			{
				id: uid(),
				timeMs: 14500,
				kind: "tower_mode",
				mode: "positions",
			},
		],
	};
}

/**
 * Compile a manual BuilderDraft into a valid v2 ReplaySchema ready for
 * `.f1r` binary encoding and immediate playback.
 */
export function compileBuilderDraft(draft: BuilderDraft): ReplaySchema {
	const base = createDefaultState();
	const startGrid = [...draft.drivers]
		.sort((a, b) => a.position - b.position)
		.map((d, idx) => toFullDriver({ ...d, position: idx + 1 }));

	const initialState: DeepPartial<AppState> = {
		...base,
		session: {
			...base.session,
			name: draft.sessionName || "MANUAL REPLAY",
			type: draft.sessionType,
			lap: draft.sessionType === "laps" ? draft.lap : null,
			totalLaps: draft.sessionType === "laps" ? draft.totalLaps : null,
			clockStartedAt: null,
			clockTotalMs: null,
		},
		drivers: startGrid,
		trackStatus: draft.trackStatus,
		graphics: {
			...base.graphics,
			series: draft.series,
			theme: draft.theme,
			tower: {
				...base.graphics.tower,
				mode: draft.towerMode,
			},
		},
	};

	const events: ReplayEvent[] = [];
	if (draft.sessionType === "timed" && draft.clockRemainingSec > 0) {
		events.push({
			time: "00:00.00",
			clockRemainingMs: Math.round(draft.clockRemainingSec * 1000),
		});
	}

	let currentDrivers = startGrid.map((d) => structuredClone(d));
	const sortedActions = [...draft.actions].sort(
		(a, b) => a.timeMs - b.timeMs,
	);

	for (const act of sortedActions) {
		const time = formatBuilderTime(act.timeMs);
		switch (act.kind) {
			case "flag":
				events.push({ time, flag: act.flag });
				break;

			case "lap":
				events.push({
					time,
					state: {
						session: {
							lap: act.lap,
							...(act.isFinalLap !== undefined
								? { isFinalLap: act.isFinalLap }
								: {}),
						},
					},
				});
				break;

			case "tower_mode":
				events.push({
					time,
					state: { graphics: { tower: { mode: act.mode } } },
				});
				break;

			case "lower_third":
				events.push({
					time,
					state: {
						graphics: {
							lowerThird:
								act.ltType === "hide"
									? null
									: {
											type: act.ltType,
											drivers: act.drivers,
										},
						},
					},
				});
				break;

			case "race_control":
				events.push({
					time,
					state: {
						raceControl:
							act.action === "clear"
								? []
								: [
										{
											id: act.id,
											source:
												act.source ?? "race_control",
											priority: act.priority ?? "info",
											message: act.message ?? "",
											timestamp: act.timeMs,
										},
									],
					},
				});
				break;

			case "replay_bug":
				events.push({
					time,
					replayOverlay: act.visible,
					...(act.label ? { label: act.label } : {}),
					...(act.subLabel ? { subLabel: act.subLabel } : {}),
				});
				break;

			case "graphic_event":
				events.push({ time, graphicEvent: act.event });
				break;

			case "overtake": {
				const attacker = currentDrivers.find(
					(d) => d.code === act.driverCode,
				);
				const target = currentDrivers.find(
					(d) => d.code === act.targetCode,
				);
				if (attacker && target && attacker.position > target.position) {
					const oldPos = attacker.position;
					const newPos = target.position;
					currentDrivers = currentDrivers.map((d) => {
						if (d.code === attacker.code) {
							return {
								...d,
								position: newPos,
								positionChange:
									d.positionChange + (oldPos - newPos),
								gap: newPos === 1 ? "LEADER" : d.gap,
								interval: newPos === 1 ? "---" : d.interval,
							};
						}
						if (d.position >= newPos && d.position < oldPos) {
							const nextPos = d.position + 1;
							return {
								...d,
								position: nextPos,
								positionChange: d.positionChange - 1,
								gap: d.gap === "LEADER" ? "+0.350" : d.gap,
								interval:
									d.interval === "---"
										? "+0.350"
										: d.interval,
							};
						}
						return d;
					});
					currentDrivers.sort((a, b) => a.position - b.position);
					events.push({
						time,
						state: {
							drivers: currentDrivers.map((d) =>
								structuredClone(d),
							),
						},
					});
					if (act.emitPopout) {
						events.push({
							time,
							graphicEvent: {
								kind: "overtake",
								driver: attacker.code,
								newPosition: newPos,
								overtaken: target.code,
								...(act.turn ? { turn: act.turn } : {}),
							},
						});
					}
				}
				break;
			}

			case "driver_patch": {
				currentDrivers = currentDrivers.map((d) => {
					if (act.isFastestLap && d.code !== act.driverCode) {
						return { ...d, isFastestLap: false };
					}
					if (d.code !== act.driverCode) return d;
					return {
						...d,
						...(act.gap !== undefined ? { gap: act.gap } : {}),
						...(act.interval !== undefined
							? { interval: act.interval }
							: {}),
						...(act.tyre !== undefined ? { tyre: act.tyre } : {}),
						...(act.tyreAge !== undefined
							? { tyreAge: act.tyreAge }
							: {}),
						...(act.status !== undefined
							? { status: act.status }
							: {}),
						...(act.lastLap !== undefined
							? { lastLap: act.lastLap }
							: {}),
						...(act.fastestLap !== undefined
							? { fastestLap: act.fastestLap }
							: {}),
						...(act.isFastestLap !== undefined
							? { isFastestLap: act.isFastestLap }
							: {}),
						...(act.inFight !== undefined
							? { inFight: act.inFight }
							: {}),
						...(act.penalty
							? {
									penalties: [
										...d.penalties,
										{ type: act.penalty, active: true },
									],
								}
							: {}),
					};
				});
				events.push({
					time,
					state: {
						drivers: currentDrivers.map((d) => structuredClone(d)),
					},
				});
				break;
			}

			case "raw_patch":
				if (act.patch.drivers) {
					currentDrivers = act.patch.drivers
						.filter((entry): entry is DeepPartial<Driver> =>
							Boolean(entry),
						)
						.map((entry) => {
							const prev = entry.code
								? currentDrivers.find(
										(d) => d.code === entry.code,
									)
								: undefined;
							return (
								prev ? deepMerge(prev, entry) : entry
							) as Driver;
						});
				}
				events.push({ time, state: act.patch });
				break;
		}
	}

	const lastActionMs =
		sortedActions.length > 0
			? (sortedActions[sortedActions.length - 1]?.timeMs ?? 0)
			: 0;

	return {
		schemaVersion: 2,
		sessionName: draft.sessionName || "MANUAL REPLAY",
		speedMultiplier: 1,
		initialState,
		events,
		durationMs: Math.max(draft.durationSec * 1000, lastActionMs + 1000),
	};
}

/**
 * Convert an existing ReplaySchema (`.f1r` or `.json`) into an editable BuilderDraft.
 */
export function importReplayToDraft(schema: ReplaySchema): BuilderDraft {
	const base = createDefaultState();
	const init = schema.initialState
		? (deepMerge(base, schema.initialState) as AppState)
		: base;

	const drivers =
		init.drivers.length > 0
			? [...init.drivers]
					.sort((a, b) => a.position - b.position)
					.map(fromFullDriver)
			: DEFAULT_GRID.map((d) => ({ ...d }));

	const actions: BuilderAction[] = [];
	let clockRemainingSec = 1800;

	for (const ev of schema.events ?? []) {
		const timeMs = parseBuilderTime(ev.time);
		if ("clockRemainingMs" in ev) {
			if (timeMs === 0) {
				clockRemainingSec = Math.round(ev.clockRemainingMs / 1000);
			}
			continue;
		}
		if ("flag" in ev) {
			actions.push({
				id: uid(),
				timeMs,
				kind: "flag",
				flag: ev.flag,
			});
		} else if ("replayOverlay" in ev) {
			actions.push({
				id: uid(),
				timeMs,
				kind: "replay_bug",
				visible: ev.replayOverlay,
				label: ev.label,
				subLabel: ev.subLabel,
			});
		} else if ("graphicEvent" in ev) {
			actions.push({
				id: uid(),
				timeMs,
				kind: "graphic_event",
				event: ev.graphicEvent,
			});
		} else if ("state" in ev) {
			const st = ev.state;
			if (st.graphics?.tower?.mode && Object.keys(st).length === 1) {
				actions.push({
					id: uid(),
					timeMs,
					kind: "tower_mode",
					mode: st.graphics.tower.mode,
				});
			} else if (
				st.graphics &&
				"lowerThird" in st.graphics &&
				Object.keys(st).length === 1
			) {
				const lt = st.graphics.lowerThird;
				actions.push({
					id: uid(),
					timeMs,
					kind: "lower_third",
					ltType: lt?.type ?? "hide",
					drivers: (lt?.drivers ?? []).filter((x): x is string =>
						Boolean(x),
					),
				});
			} else if (
				st.session?.lap !== undefined &&
				st.session.lap !== null &&
				Object.keys(st).length === 1
			) {
				actions.push({
					id: uid(),
					timeMs,
					kind: "lap",
					lap: st.session.lap,
					isFinalLap: st.session.isFinalLap,
				});
			} else if (st.raceControl && Object.keys(st).length === 1) {
				const first = st.raceControl[0];
				actions.push(
					first
						? {
								id: uid(),
								timeMs,
								kind: "race_control",
								action: "show",
								source: first.source,
								priority: first.priority,
								message: first.message,
							}
						: {
								id: uid(),
								timeMs,
								kind: "race_control",
								action: "clear",
							},
				);
			} else {
				actions.push({
					id: uid(),
					timeMs,
					kind: "raw_patch",
					patch: st,
				});
			}
		}
	}

	const durationSec = Math.max(
		10,
		Math.ceil((schema.durationMs ?? 20_000) / 1000),
	);

	return {
		sessionName: schema.sessionName ?? (init.session.name || "IMPORTED"),
		series: init.graphics.series ?? "F1",
		theme: init.graphics.theme ?? "f1-2021",
		sessionType: init.session.type,
		lap: init.session.lap ?? 1,
		totalLaps: init.session.totalLaps ?? 50,
		clockRemainingSec,
		trackStatus: init.trackStatus,
		towerMode:
			init.graphics.tower.mode === "hidden"
				? "gap"
				: init.graphics.tower.mode,
		durationSec,
		drivers,
		actions,
	};
}
