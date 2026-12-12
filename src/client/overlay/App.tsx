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
import { LowerThird2021 } from "./themes/f1-2021/LowerThird2021";
import { NotificationBanner2021 } from "./themes/f1-2021/NotificationBanner2021";
import { ReplayBug2021 } from "./themes/f1-2021/ReplayBanner2021";
import { TimingTower2021 } from "./themes/f1-2021/TimingTower2021";
import { TopFastestLapBanner2021 } from "./themes/f1-2021/TopFastestLapBanner2021";

const DEBUG =
	typeof location !== "undefined" &&
	new URLSearchParams(location.search).has("debug");
const dbg = (...args: unknown[]) => {
	if (DEBUG) console.debug("[Overlay]", ...args);
};

/**
 * Scales the virtual 1920×1080 broadcast canvas to fit any 16:9 viewport
 * (720p, 1080p, 1440p, 4K, or preview window) with zero layout distortion.
 * At native 1920×1080, scale === 1 (identity transform).
 */
function useCanvasScale(): number {
	const [scale, setScale] = useState(() =>
		typeof window === "undefined"
			? 1
			: Math.min(window.innerWidth / 1920, window.innerHeight / 1080),
	);

	useEffect(() => {
		const update = () => {
			setScale(
				Math.min(window.innerWidth / 1920, window.innerHeight / 1080),
			);
		};
		window.addEventListener("resize", update);
		return () => window.removeEventListener("resize", update);
	}, []);

	return scale;
}

function App() {
	const [state, setState] = useState<AppState>(createDefaultState);
	const wsProto = location.protocol === "https:" ? "wss:" : "ws:";
	const { connected, subscribe } = useWebSocket(
		`${wsProto}//${location.host}/ws`,
	);
	const { queue: eventQueue, push: pushEvent } = useGraphicEvents();
	const scale = useCanvasScale();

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

	const replayPhase = useReplayPhase(state.graphics.replayBug.visible);
	const suppress = replayPhase !== "idle";

	if (!connected || state.drivers.length === 0) {
		return null;
	}

	const theme = state.graphics.theme ?? "f1-2021";
	const is2021 = theme === "f1-2021";

	const towerVisible = !suppress && state.graphics.tower.mode !== "hidden";
	const showLower = !suppress && !!state.graphics.lowerThird;
	const showRC = !suppress && state.raceControl.length > 0;
	const showPiP = replayPhase === "active" && state.graphics.livePiP;

	return (
		<div
			style={{
				width: "100vw",
				height: "100vh",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				overflow: "hidden",
				background: "transparent",
			}}
		>
			<div
				style={{
					position: "relative",
					width: 1920,
					height: 1080,
					overflow: "hidden",
					transform: scale === 1 ? undefined : `scale(${scale})`,
					transformOrigin: "center center",
					flexShrink: 0,
				}}
			>
				{/* ── Replay transition (full-screen entering/exiting) ── */}
				<AnimatePresence>
					{(replayPhase === "entering" ||
						replayPhase === "exiting") && (
						<ReplayTransitionCard key={replayPhase} />
					)}
				</AnimatePresence>

				{/* ── REPLAY bug — top-left ── */}
				{is2021 ? (
					<ReplayBug2021
						replay={state.graphics.replayBug}
						phase={replayPhase}
					/>
				) : (
					<ReplayBug
						replay={state.graphics.replayBug}
						phase={replayPhase}
					/>
				)}

				{/* ── Live PiP — top-right during replay ── */}
				<LivePiP visible={showPiP} />

				{/* ── Timing Tower — top-left — always mounted to avoid re-entrance churn ── */}
				<motion.div
					animate={{ opacity: towerVisible ? 1 : 0 }}
					transition={{ duration: 0.28, ease: "easeInOut" }}
					style={{
						position: "absolute",
						top: is2021 ? 56 : 80,
						left: is2021 ? 64 : 20,
						pointerEvents: towerVisible ? "auto" : "none",
					}}
				>
					{is2021 ? (
						<TimingTower2021 state={state} />
					) : (
						<TimingTower state={state} />
					)}
				</motion.div>

				{/* ── Race control / Fastest lap top-centre stack ── */}
				<div
					style={{
						position: "absolute",
						top: is2021 ? 52 : 16,
						left: "50%",
						transform: "translateX(-50%)",
						display: "flex",
						flexDirection: "column",
						alignItems: "center",
						gap: 8,
					}}
				>
					{is2021 ? (
						<>
							<TopFastestLapBanner2021
								queue={
									!suppress && state.graphics.popoutsEnabled
										? eventQueue
										: []
								}
								drivers={state.drivers}
							/>
							<NotificationBanner2021
								messages={showRC ? state.raceControl : []}
							/>
						</>
					) : (
						<NotificationBanner
							messages={showRC ? state.raceControl : []}
						/>
					)}
				</div>

				{/* ── Lower Third — bottom-centre ── */}
				<div
					style={{
						position: "absolute",
						bottom: is2021 ? 68 : 100,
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
							>
								{is2021 ? (
									<LowerThird2021 state={state} />
								) : (
									<LowerThird state={state} />
								)}
							</motion.div>
						)}
					</AnimatePresence>
				</div>

				{/* ── Track map — bottom-right in 2021, top-right in apex ── */}
				{state.graphics.trackMap.svg && (
					<div
						style={{
							position: "absolute",
							...(is2021
								? { bottom: 64, right: 64 }
								: { top: 80, right: 20 }),
							zIndex: 100,
						}}
					>
						<TrackMap
							svgContent={state.graphics.trackMap.svg}
							miniSectorFlags={
								state.trackMap.miniSectorFlags ?? []
							}
							sectorOffset={
								state.graphics.trackMap.sectorOffset ?? 0
							}
							driverPositions={
								state.trackMap.driverPositions ?? {}
							}
							drivers={state.drivers}
							showDots={
								state.graphics.trackMap.driverDots ?? true
							}
							showCodes={
								state.graphics.trackMap.showCodes ?? true
							}
							displaySize={state.graphics.trackMap.size ?? 220}
							visible={
								!suppress && state.graphics.trackMap.visible
							}
						/>
					</div>
				)}

				{/* ── Popout stack — bottom-right ── */}
				{!suppress && state.graphics.popoutsEnabled && (
					<PopoutStack
						queue={eventQueue}
						drivers={state.drivers}
						excludeKinds={is2021 ? ["fastest_lap"] : undefined}
					/>
				)}
			</div>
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
