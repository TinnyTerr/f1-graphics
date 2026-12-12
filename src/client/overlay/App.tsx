import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { TIMING } from "../shared/animations";
import { createDefaultState } from "../shared/defaultState";
import { composePatch, deepMerge } from "../shared/patch";
import type { AppState, DeepPartial, ServerMessage } from "../shared/types";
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

function App() {
	const [state, setState] = useState<AppState>(createDefaultState);
	const wsProto = location.protocol === "https:" ? "wss:" : "ws:";
	const { connected, subscribe } = useWebSocket(
		`${wsProto}//${location.host}/ws`,
	);
	const { queue: eventQueue, push: pushEvent } = useGraphicEvents();

	const pendingPatchRef = useRef<DeepPartial<AppState> | null>(null);
	const rafRef = useRef<number | null>(null);

	useEffect(() => {
		return () => {
			if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
		};
	}, []);

	const handleMessage = useCallback(
		(msg: ServerMessage) => {
			if (msg.type === "state") {
				dbg("full state received", {
					session: msg.data.session.name,
					drivers: msg.data.drivers.length,
					trackStatus: msg.data.trackStatus,
				});
				pendingPatchRef.current = null;
				if (rafRef.current !== null) {
					cancelAnimationFrame(rafRef.current);
					rafRef.current = null;
				}
				setState(msg.data);
			} else if (msg.type === "patch") {
				dbg("patch received", { keys: Object.keys(msg.data) });
				// Coalesce bursts of high-frequency telemetry patches (e.g. LMU)
				// into at most one React state update per animation frame.
				pendingPatchRef.current = pendingPatchRef.current
					? (composePatch(
							pendingPatchRef.current,
							msg.data,
						) as DeepPartial<AppState>)
					: msg.data;
				if (rafRef.current === null) {
					rafRef.current = requestAnimationFrame(() => {
						rafRef.current = null;
						const batch = pendingPatchRef.current;
						pendingPatchRef.current = null;
						if (batch) setState((prev) => deepMerge(prev, batch));
					});
				}
			} else if (msg.type === "event") {
				dbg("graphic event received", { kind: msg.data.kind });
				pushEvent(msg.data);
			} else if (msg.type === "external") {
				// Connector status updates are only consumed by the control panel.
			} else {
				console.warn("[Overlay] unknown message type", msg);
			}
		},
		[pushEvent],
	);

	useEffect(() => subscribe(handleMessage), [subscribe, handleMessage]);

	// Suppression follows the on-air REPLAY bug — i.e. "replay footage is on
	// the programme feed, hide the live graphics" — and NOT the playback engine.
	// These were one flag until now, which meant playing back a recorded
	// session blanked the tower, lower third, race control, popouts and track
	// map for its entire duration.
	const replayPhase = useReplayPhase(state.graphics.replayBug.visible);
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

	const towerVisible = !suppress && state.graphics.tower.mode !== "hidden";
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
			<ReplayBug replay={state.graphics.replayBug} phase={replayPhase} />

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
				<NotificationBanner
					messages={showRC ? state.raceControl : []}
				/>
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
				<AnimatePresence>
					{showLower && (
						<motion.div
							key="lower-third"
							initial={{ opacity: 0 }}
							animate={{ opacity: 1 }}
							exit={{ opacity: 0 }}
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
							<LowerThird state={state} />
						</motion.div>
					)}
				</AnimatePresence>
			</div>

			{/* ── Track map — top-right ── */}
			{state.graphics.trackMap.svg && (
				<div
					style={{
						position: "absolute",
						top: 80,
						right: 20,
						zIndex: 100,
					}}
				>
					<TrackMap
						svgContent={state.graphics.trackMap.svg}
						miniSectorFlags={state.trackMap.miniSectorFlags ?? []}
						sectorOffset={state.graphics.trackMap.sectorOffset ?? 0}
						driverPositions={state.trackMap.driverPositions ?? {}}
						drivers={state.drivers}
						showDots={state.graphics.trackMap.driverDots ?? true}
						showCodes={state.graphics.trackMap.showCodes ?? true}
						displaySize={state.graphics.trackMap.size ?? 220}
						visible={!suppress && state.graphics.trackMap.visible}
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

const container = document.getElementById("root") as HTMLElement;
if (document.readyState === "loading") {
	document.addEventListener("DOMContentLoaded", () =>
		createRoot(container).render(<App />),
	);
} else {
	createRoot(container).render(<App />);
}
