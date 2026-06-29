import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { TIMING } from "../shared/animations";
import type { AppState, ServerMessage } from "../shared/types";
import { LowerThird } from "./components/LowerThird";
import { NotificationBanner } from "./components/Notification/NotificationBanner";
import { PopoutStack } from "./components/Popouts/PopoutStack";
import {
	LivePiP,
	ReplayBug,
	ReplayTransitionCard,
	useReplayPhase,
} from "./components/Replay/ReplayBanner";
import { TimingTower } from "./components/TimingTower";
import { TrackMap } from "./components/TrackMap";
import { useGraphicEvents } from "./hooks/useGraphicEvents";
import { useWebSocket } from "./hooks/useWebSocket";

const dbg = (...args: unknown[]) => console.debug("[Overlay]", ...args);

const FALLBACK_STATE: AppState = {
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
	graphics: {
		series: "F1",
		timingTowerMode: "gap",
		lowerThird: null,
		popoutsEnabled: true,
		trackMap: false,
		trackMapSvg: null,
		trackMapSize: 220,
		trackMapDriverDots: true,
		trackMapShowCodes: true,
		trackMapSectorOffset: 0,
		tyreOverlay: false,
		replayMode: false,
		livePiP: false,
		timingTowerLayout: "mixed",
		timingTowerScroll: false,
		timingTowerScrollInterval: 8000,
		timingTowerScrollWindowSize: 10,
		timingTowerPinnedRows: 3,
		timingTowerScrollPage: 0,
		timedSortMode: "position",
		escDrivers: [],
		escActive: false,
		escPiPDriver: null,
	},
	replay: {
		active: false,
		label: "REPLAY",
		subLabel: null,
		speedMultiplier: 1,
		currentTimeMs: 0,
	},
	raceControl: [],
	classes: [],
	classFilter: null,
	miniSectorFlags: [],
	driverTrackPositions: {},
};

function App() {
	const [state, setState] = useState<AppState>(FALLBACK_STATE);
	const { connected, subscribe } = useWebSocket(`ws://${location.host}/ws`);
	const { queue: eventQueue, push: pushEvent } = useGraphicEvents();

	const handleMessage = useCallback(
		(msg: ServerMessage) => {
			if (msg.type === "state") {
				dbg("full state received", {
					session: msg.data.session.name,
					drivers: msg.data.drivers.length,
					trackStatus: msg.data.trackStatus,
				});
				setState(msg.data);
			} else if (msg.type === "patch") {
				dbg("patch received", { keys: Object.keys(msg.data) });
				setState((prev) =>
					deepMerge(prev, msg.data as Partial<AppState>),
				);
			} else if (msg.type === "event") {
				dbg("graphic event received", { kind: msg.data.kind });
				pushEvent(msg.data);
			} else {
				console.warn("[Overlay] unknown message type", msg);
			}
		},
		[pushEvent],
	);

	useEffect(() => subscribe(handleMessage), [subscribe, handleMessage]);

	const replayPhase = useReplayPhase(state.replay.active);
	const suppress = replayPhase !== "idle";

	useEffect(() => {
		dbg("connection status changed", { connected });
	}, [connected]);

	useEffect(() => {
		dbg("trackStatus changed", { trackStatus: state.trackStatus });
	}, [state.trackStatus]);

	useEffect(() => {
		dbg("session changed", {
			name: state.session.name,
			type: state.session.type,
			lap: state.session.lap,
		});
	}, [state.session]);

	if (!connected || state.drivers.length === 0) {
		dbg("render suppressed", { connected, drivers: state.drivers.length });
		return null;
	}

	const towerVisible =
		!suppress && state.graphics.timingTowerMode !== "hidden";
	const showLower = !suppress && !!state.graphics.lowerThird;
	const showRC = !suppress && state.raceControl.length > 0;
	const showPiP = replayPhase === "active" && state.graphics.livePiP;

	dbg("render", { towerVisible, showLower, showRC, showPiP, replayPhase });

	return (
		<div
			style={{
				position: "relative",
				width: 1920,
				height: 1080,
				overflow: "hidden",
			}}
		>
			{/* ── Replay transition (full-screen entering/exiting) ── */}
			<AnimatePresence>
				{(replayPhase === "entering" || replayPhase === "exiting") && (
					<ReplayTransitionCard key={replayPhase} />
				)}
			</AnimatePresence>

			{/* ── REPLAY bug — top-left ── */}
			<ReplayBug replay={state.replay} phase={replayPhase} />

			{/* ── Live PiP — top-right during replay ── */}
			<LivePiP visible={showPiP} />

			{/* ── Timing Tower — top-left — always mounted to avoid re-entrance animations ── */}
			<motion.div
				animate={{ opacity: towerVisible ? 1 : 0 }}
				transition={{ duration: 0.3, ease: "easeInOut" }}
				style={{
					position: "absolute",
					top: 80,
					left: 20,
					pointerEvents: towerVisible ? "auto" : "none",
				}}
			>
				<TimingTower state={state} />
			</motion.div>

			{/* ── Race control notification — top-centre ── */}
			<div
				style={{
					position: "absolute",
					top: 16,
					left: "50%",
					transform: "translateX(-50%)",
				}}
			>
				<AnimatePresence>
					{showRC && (
						<NotificationBanner messages={state.raceControl} />
					)}
				</AnimatePresence>
			</div>

			{/* ── Lower Third — bottom-centre ── */}
			<div
				style={{
					position: "absolute",
					bottom: 100,
					left: "50%",
					transform: "translateX(-50%)",
				}}
			>
				<motion.div
					animate={{ opacity: showLower ? 1 : 0 }}
					transition={TIMING.fade}
					style={{ pointerEvents: "none" }}
					onAnimationStart={(def) =>
						dbg("LowerThird animationStart", { def })
					}
					onAnimationComplete={(def) =>
						dbg("LowerThird animationComplete", {
							visible: showLower,
							def,
						})
					}
				>
					{showLower && <LowerThird state={state} />}
				</motion.div>
			</div>

			{/* ── Track map — top-right ── */}
			{state.graphics.trackMapSvg && (
				<div
					style={{
						position: "absolute",
						top: 80,
						right: 20,
						zIndex: 100,
					}}
				>
					<TrackMap
						svgContent={state.graphics.trackMapSvg}
						miniSectorFlags={state.miniSectorFlags ?? []}
						sectorOffset={state.graphics.trackMapSectorOffset ?? 0}
						driverPositions={state.driverTrackPositions ?? {}}
						drivers={state.drivers}
						showDots={state.graphics.trackMapDriverDots ?? true}
						showCodes={state.graphics.trackMapShowCodes ?? true}
						displaySize={state.graphics.trackMapSize ?? 220}
						visible={!suppress && state.graphics.trackMap}
					/>
				</div>
			)}

			{/* ── Popout stack — bottom-right ── */}
			{!suppress && state.graphics.popoutsEnabled && (
				<PopoutStack queue={eventQueue} drivers={state.drivers} />
			)}
		</div>
	);
}

// Simple deep merge for state patches (same logic as server-side)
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

const container = document.getElementById("root") as HTMLElement;
if (document.readyState === "loading") {
	document.addEventListener("DOMContentLoaded", () =>
		createRoot(container).render(<App />),
	);
} else {
	createRoot(container).render(<App />);
}
