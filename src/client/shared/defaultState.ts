import { APP_STATE_VERSION, type AppState } from "./types";

/**
 * The canonical empty AppState.
 *
 * Both React apps used to carry their own near-identical FALLBACK_STATE literal
 * alongside the server's INITIAL_STATE — three copies that drifted (the control
 * panel's was already missing `sessionLabel`). Everything now derives from this
 * one definition; the server layers demo drivers on top in initialState.ts.
 */
export function createDefaultState(): AppState {
	return {
		schemaVersion: APP_STATE_VERSION,
		session: {
			name: "",
			type: "laps",
			round: 1,
			lap: null,
			totalLaps: null,
			timeRemaining: null,
			clockStartedAt: null,
			clockTotalMs: null,
			circuitKey: "",
			sessionSegment: null,
			isFinalLap: false,
		},
		drivers: [],
		trackStatus: "green",
		safetyCar: { deployed: false, type: null, ending: false },
		pitLane: {},
		championship: { visible: false, wdc: [], wcc: [] },
		raceControl: [],
		classes: { list: [], filter: null, levels: [], levelFilter: null },
		trackMap: { miniSectorFlags: [], driverPositions: {} },
		graphics: {
			theme: "f1-2021",
			series: "F1",
			sessionLabel: null,
			lowerThird: null,
			popoutsEnabled: true,
			livePiP: false,
			tower: {
				mode: "gap",
				layout: "mixed",
				scroll: true,
				scrollInterval: 8000,
				scrollWindowSize: 17,
				pinnedRows: 3,
				scrollPage: 0,
				ranking: "distance",
				driverIdent: "code",
				showLevels: false,
				showLocalYellow: true,
			},
			trackMap: {
				visible: false,
				svg: null,
				size: 220,
				driverDots: true,
				showCodes: true,
				sectorOffset: 0,
			},
			onboard: { drivers: [], active: false, pipDriver: null },
			replayBug: { visible: false, label: "REPLAY", subLabel: null },
		},
		replay: {
			playing: false,
			loaded: false,
			recording: false,
			recordedEvents: 0,
			speedMultiplier: 1,
			currentTimeMs: 0,
			durationMs: 0,
		},
	};
}
