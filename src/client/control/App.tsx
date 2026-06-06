import { useCallback, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { useWebSocket } from "../overlay/hooks/useWebSocket";
import type { AppState, DeepPartial, ServerMessage } from "../shared/types";
import { ClassesPanel } from "./panels/ClassesPanel";
import { DriversPanel } from "./panels/DriversPanel";
import { ExternalPanel } from "./panels/ExternalPanel";
import { GraphicsPanel } from "./panels/GraphicsPanel";
import { LogPanel } from "./panels/LogPanel";
import { ReplayPanel } from "./panels/ReplayPanel";
import { SessionPanel } from "./panels/SessionPanel";

const TABS = [
	"DRIVERS",
	"SESSION",
	"GRAPHICS",
	"CLASSES",
	"REPLAY",
	"EXTERNAL",
	"LOG",
] as const;
type Tab = (typeof TABS)[number];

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
		timingTowerMode: "gap",
		lowerThird: null,
		popoutsEnabled: true,
		trackMap: false,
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
};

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

function App() {
	const [state, setState] = useState<AppState>(FALLBACK_STATE);
	const [tab, setTab] = useState<Tab>("DRIVERS");
	const { connected, send, subscribe } = useWebSocket(
		`ws://${location.host}/ws`,
	);

	const handleMessage = useCallback((msg: ServerMessage) => {
		if (msg.type === "state") setState(msg.data);
		else if (msg.type === "patch")
			setState((prev) => deepMerge(prev, msg.data as Partial<AppState>));
	}, []);

	useEffect(() => subscribe(handleMessage), [subscribe, handleMessage]);

	const sendPatch = useCallback(
		(patch: DeepPartial<AppState>) => {
			send({ type: "update", data: patch });
		},
		[send],
	);

	const sorted = useMemo(
		() => [...state.drivers].sort((a, b) => a.position - b.position),
		[state.drivers],
	);

	return (
		<div
			style={{
				fontFamily: "Titillium Web, Arial, sans-serif",
				minHeight: "100vh",
				background: "#111",
				color: "#eee",
				padding: "0 0 40px",
			}}
		>
			{/* Header */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					padding: "12px 20px",
					borderBottom: "1px solid #1e1e1e",
					background: "#0d0d0d",
					gap: 16,
				}}
			>
				<span
					style={{
						fontSize: 13,
						fontWeight: 800,
						letterSpacing: "0.14em",
						color: "#fff",
					}}
				>
					F1 GRAPHICS
				</span>
				<span
					style={{
						fontSize: 11,
						color: "#555",
						letterSpacing: "0.06em",
					}}
				>
					{state.session.name || "—"}
				</span>
				<div
					style={{
						marginLeft: "auto",
						display: "flex",
						alignItems: "center",
						gap: 8,
					}}
				>
					<div
						style={{
							width: 7,
							height: 7,
							borderRadius: "50%",
							background: connected ? "#00C853" : "#CC0000",
						}}
					/>
					<span
						style={{
							fontSize: 10,
							color: connected ? "#00C853" : "#CC0000",
							fontWeight: 700,
							letterSpacing: "0.1em",
						}}
					>
						{connected ? "LIVE" : "DISCONNECTED"}
					</span>
					{state.trackStatus !== "green" && (
						<span
							style={{
								fontSize: 10,
								fontWeight: 700,
								letterSpacing: "0.1em",
								color: "#FFD700",
								marginLeft: 8,
							}}
						>
							{state.trackStatus.replace("_", " ").toUpperCase()}
						</span>
					)}
				</div>
			</div>

			{/* Tab bar */}
			<div
				style={{
					display: "flex",
					borderBottom: "1px solid #1e1e1e",
					background: "#0d0d0d",
				}}
			>
				{TABS.map((t) => (
					<button
						type="button"
						key={t}
						onClick={() => setTab(t)}
						style={{
							padding: "10px 18px",
							border: "none",
							background: "none",
							borderBottom:
								tab === t
									? "2px solid #fff"
									: "2px solid transparent",
							color: tab === t ? "#fff" : "#555",
							fontFamily: "Titillium Web, Arial, sans-serif",
							fontSize: 11,
							fontWeight: 700,
							letterSpacing: "0.1em",
							cursor: "pointer",
							marginBottom: -1,
						}}
					>
						{t}
					</button>
				))}
			</div>

			{/* Tab content */}
			<div style={{ padding: "16px 20px" }}>
				{tab === "DRIVERS" && (
					<DriversPanel state={state} send={sendPatch} />
				)}
				{tab === "SESSION" && (
					<SessionPanel state={state} send={sendPatch} />
				)}
				{tab === "GRAPHICS" && (
					<GraphicsPanel
						state={state}
						send={sendPatch}
						sorted={sorted}
					/>
				)}
				{tab === "CLASSES" && (
					<ClassesPanel state={state} send={sendPatch} />
				)}
				{tab === "REPLAY" && (
					<ReplayPanel state={state} send={sendPatch} />
				)}
				{tab === "EXTERNAL" && (
					<ExternalPanel state={state} send={sendPatch} />
				)}
				{tab === "LOG" && <LogPanel subscribe={subscribe} />}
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
