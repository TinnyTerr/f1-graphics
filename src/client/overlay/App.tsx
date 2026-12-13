import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { createDefaultState } from "../shared/defaultState";
import type { ServerMessage } from "../shared/types";
import { parseClientHz, useClockedState } from "../shared/useClockedState";
import { useReplayPhase } from "./components/Replay/ReplayBanner";
import { useGraphicEvents } from "./hooks/useGraphicEvents";
import { useWebSocket } from "./hooks/useWebSocket";
import { getOverlayTheme } from "./themes";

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
	const { state, ingestState, ingestPatch } = useClockedState(
		createDefaultState,
		parseClientHz(20),
	);
	const wsProto = location.protocol === "https:" ? "wss:" : "ws:";
	const { connected, subscribe } = useWebSocket(
		`${wsProto}//${location.host}/ws`,
	);
	const { queue: eventQueue, push: pushEvent } = useGraphicEvents();
	const scale = useCanvasScale();

	const handleMessage = useCallback(
		(msg: ServerMessage) => {
			if (msg.type === "state") {
				dbg("full state received", {
					session: msg.data.session.name,
					drivers: msg.data.drivers.length,
					trackStatus: msg.data.trackStatus,
				});
				ingestState(msg.data);
			} else if (msg.type === "patch") {
				dbg("patch received", { keys: Object.keys(msg.data) });
				ingestPatch(msg.data);
			} else if (msg.type === "event") {
				dbg("graphic event received", { kind: msg.data.kind });
				pushEvent(msg.data);
			} else if (msg.type === "external") {
				// Connector status updates are only consumed by the control panel.
			} else {
				console.warn("[Overlay] unknown message type", msg);
			}
		},
		[ingestPatch, ingestState, pushEvent],
	);

	useEffect(() => subscribe(handleMessage), [subscribe, handleMessage]);

	const replayPhase = useReplayPhase(state.graphics.replayBug.visible);

	if (!connected || state.drivers.length === 0) {
		return null;
	}

	const Overlay = getOverlayTheme(state.graphics.theme);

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
				<Overlay
					state={state}
					eventQueue={eventQueue}
					replayPhase={replayPhase}
				/>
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
