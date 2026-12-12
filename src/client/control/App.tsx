import { useCallback, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { useWebSocket } from "../overlay/hooks/useWebSocket";
import { createDefaultState } from "../shared/defaultState";
import type {
	AppState,
	DeepPartial,
	ExternalStatusData,
	ServerMessage,
	TowerMode,
	TrackStatus,
} from "../shared/types";
import { parseClientHz, useClockedState } from "../shared/useClockedState";
import { ClassesPanel } from "./panels/ClassesPanel";
import { DriversPanel } from "./panels/DriversPanel";
import { ExternalPanel } from "./panels/ExternalPanel";
import { GraphicsPanel } from "./panels/GraphicsPanel";
import { LogPanel } from "./panels/LogPanel";
import { ReplayPanel } from "./panels/ReplayPanel";
import { SessionPanel } from "./panels/SessionPanel";
import { TrackMapPanel } from "./panels/TrackMapPanel";

type Tab =
	| "SESSION"
	| "DRIVERS"
	| "CLASSES"
	| "GRAPHICS"
	| "TRACK MAP"
	| "REPLAY"
	| "EXTERNAL"
	| "LOG";

const NAV_GROUPS: { label: string; tabs: Tab[] }[] = [
	{ label: "RACE", tabs: ["SESSION", "DRIVERS", "CLASSES"] },
	{ label: "BROADCAST", tabs: ["GRAPHICS", "TRACK MAP", "REPLAY"] },
	{ label: "SOURCES", tabs: ["EXTERNAL", "LOG"] },
];

const QUICK_FLAGS: { label: string; status: TrackStatus; colour: string }[] = [
	{ label: "GREEN", status: "green", colour: "#00C853" },
	{ label: "YELLOW", status: "yellow", colour: "#FFD700" },
	{ label: "VSC", status: "vsc", colour: "#FFD700" },
	{ label: "SC", status: "safety_car", colour: "#FFD700" },
	{ label: "RED", status: "red", colour: "#FF3B30" },
	{ label: "CHEQ", status: "chequered", colour: "#ffffff" },
];

const TOWER_MODES: TowerMode[] = [
	"gap",
	"interval",
	"tyres",
	"positions",
	"pitStops",
	"names",
	"mini_tower",
	"mini_header",
	"header",
	"hidden",
];

// ── Quick-action bar — common controls without switching tabs ────────────────

function QuickBar({
	state,
	send,
}: {
	state: AppState;
	send: (patch: DeepPartial<AppState>) => void;
}) {
	const { graphics, trackStatus } = state;
	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				gap: 14,
				padding: "8px 20px",
				background: "#101014",
				borderBottom: "1px solid #1e1e1e",
				flexWrap: "wrap",
			}}
		>
			{/* Flags */}
			<div style={{ display: "flex", alignItems: "center", gap: 4 }}>
				<span style={quickLabel}>FLAG</span>
				{QUICK_FLAGS.map(({ label, status, colour }) => {
					const active = trackStatus === status;
					return (
						<button
							type="button"
							key={status}
							onClick={() => send({ trackStatus: status })}
							style={{
								...quickBtn,
								background: active ? colour : "#1a1a1f",
								color: active
									? status === "green" || status === "red"
										? "#fff"
										: "#111"
									: "#999",
								borderColor: active ? colour : "#2a2a30",
							}}
						>
							{label}
						</button>
					);
				})}
			</div>

			<Divider />

			{/* Tower mode */}
			<div style={{ display: "flex", alignItems: "center", gap: 6 }}>
				<span style={quickLabel}>TOWER</span>
				<select
					value={graphics.tower.mode}
					onChange={(e) =>
						send({
							graphics: {
								tower: { mode: e.target.value as TowerMode },
							},
						})
					}
					style={{
						background: "#1a1a1f",
						color: "#eee",
						border: "1px solid #2a2a30",
						borderRadius: 4,
						padding: "4px 8px",
						fontFamily: "inherit",
						fontSize: 11,
						letterSpacing: "0.04em",
						cursor: "pointer",
					}}
				>
					{TOWER_MODES.map((m) => (
						<option key={m} value={m}>
							{m.replace("_", " ").toUpperCase()}
						</option>
					))}
				</select>
			</div>

			<Divider />

			{/* Toggles */}
			<div style={{ display: "flex", alignItems: "center", gap: 4 }}>
				<button
					type="button"
					onClick={() =>
						send({
							graphics: {
								popoutsEnabled: !graphics.popoutsEnabled,
							},
						})
					}
					style={{
						...quickBtn,
						background: graphics.popoutsEnabled
							? "#103318"
							: "#1a1a1f",
						color: graphics.popoutsEnabled ? "#00C853" : "#999",
						borderColor: graphics.popoutsEnabled
							? "#1d5c2e"
							: "#2a2a30",
					}}
				>
					POPOUTS
				</button>
				<button
					type="button"
					onClick={() =>
						send({
							graphics: {
								trackMap: {
									visible: !graphics.trackMap.visible,
								},
							},
						})
					}
					style={{
						...quickBtn,
						background: graphics.trackMap.visible
							? "#103318"
							: "#1a1a1f",
						color: graphics.trackMap.visible ? "#00C853" : "#999",
						borderColor: graphics.trackMap.visible
							? "#1d5c2e"
							: "#2a2a30",
					}}
				>
					TRACK MAP
				</button>
				{graphics.lowerThird && (
					<button
						type="button"
						onClick={() => send({ graphics: { lowerThird: null } })}
						style={{
							...quickBtn,
							background: "#331010",
							color: "#FF3B30",
							borderColor: "#5c1d1d",
						}}
					>
						✕ LOWER THIRD
					</button>
				)}
			</div>
		</div>
	);
}

function Divider() {
	return <div style={{ width: 1, height: 20, background: "#26262c" }} />;
}

const quickLabel: React.CSSProperties = {
	fontSize: 9,
	fontWeight: 700,
	color: "#555",
	letterSpacing: "0.14em",
	marginRight: 4,
};

const quickBtn: React.CSSProperties = {
	padding: "4px 10px",
	border: "1px solid #2a2a30",
	borderRadius: 4,
	fontFamily: "inherit",
	fontSize: 10,
	fontWeight: 700,
	letterSpacing: "0.08em",
	cursor: "pointer",
};

// ── App shell ─────────────────────────────────────────────────────────────────

function App() {
	const { state, ingestState, ingestPatch } = useClockedState(
		createDefaultState,
		parseClientHz(15),
	);
	const [external, setExternal] = useState<ExternalStatusData | null>(null);
	const [tab, setTab] = useState<Tab>("SESSION");
	const [tickHz, setTickHz] = useState<number | null>(null);
	const wsProto = location.protocol === "https:" ? "wss:" : "ws:";
	const { connected, send, subscribe } = useWebSocket(
		`${wsProto}//${location.host}/ws`,
	);

	useEffect(() => {
		fetch("/api/clock")
			.then((r) => (r.ok ? r.json() : null))
			.then((d: { hz?: number } | null) => {
				if (d && typeof d.hz === "number") setTickHz(d.hz);
			})
			.catch(() => {});
	}, []);

	const updateTickHz = useCallback((hz: number) => {
		setTickHz(hz);
		fetch("/api/clock", {
			method: "PATCH",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ hz }),
		}).catch(() => {});
	}, []);

	const handleMessage = useCallback(
		(msg: ServerMessage) => {
			if (msg.type === "state") ingestState(msg.data);
			else if (msg.type === "patch") ingestPatch(msg.data);
			else if (msg.type === "external") setExternal(msg.data);
		},
		[ingestPatch, ingestState],
	);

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
				height: "100vh",
				display: "flex",
				flexDirection: "column",
				background: "#111",
				color: "#eee",
				overflow: "hidden",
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
					flexShrink: 0,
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
					{tickHz !== null && (
						<div
							style={{
								display: "flex",
								alignItems: "center",
								gap: 3,
								marginRight: 8,
								background: "#16161b",
								border: "1px solid #26262e",
								borderRadius: 4,
								padding: "2px 4px",
							}}
							title="Server state clock-cycle processing rate"
						>
							<span
								style={{
									fontSize: 9,
									color: "#666",
									fontWeight: 700,
									letterSpacing: "0.08em",
									padding: "0 4px",
								}}
							>
								TICK
							</span>
							{[10, 20, 30, 60].map((hz) => {
								const active = tickHz === hz;
								return (
									<button
										type="button"
										key={hz}
										onClick={() => updateTickHz(hz)}
										style={{
											border: "none",
											borderRadius: 3,
											padding: "2px 6px",
											fontSize: 10,
											fontWeight: 700,
											fontFamily: "inherit",
											cursor: "pointer",
											background: active
												? "#E8002D"
												: "transparent",
											color: active ? "#fff" : "#777",
										}}
									>
										{hz}Hz
									</button>
								);
							})}
						</div>
					)}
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

			{/* Quick actions — always visible */}
			<QuickBar state={state} send={sendPatch} />

			{/* Body: sidebar + content */}
			<div style={{ display: "flex", flex: 1, minHeight: 0 }}>
				{/* Sidebar nav */}
				<div
					style={{
						width: 168,
						flexShrink: 0,
						background: "#0d0d0d",
						borderRight: "1px solid #1e1e1e",
						padding: "12px 0",
						overflowY: "auto",
					}}
				>
					{NAV_GROUPS.map((group) => (
						<div key={group.label} style={{ marginBottom: 14 }}>
							<div
								style={{
									padding: "0 16px 5px",
									fontSize: 9,
									fontWeight: 700,
									color: "#444",
									letterSpacing: "0.18em",
								}}
							>
								{group.label}
							</div>
							{group.tabs.map((t) => {
								const active = tab === t;
								return (
									<button
										type="button"
										key={t}
										onClick={() => setTab(t)}
										style={{
											display: "block",
											width: "100%",
											textAlign: "left",
											padding: "8px 16px",
											border: "none",
											borderLeft: active
												? "3px solid #E8002D"
												: "3px solid transparent",
											background: active
												? "#1a1a1f"
												: "none",
											color: active ? "#fff" : "#777",
											fontFamily:
												"Titillium Web, Arial, sans-serif",
											fontSize: 11,
											fontWeight: 700,
											letterSpacing: "0.1em",
											cursor: "pointer",
										}}
									>
										{t}
									</button>
								);
							})}
						</div>
					))}
				</div>

				{/* Panel content */}
				<div
					style={{
						flex: 1,
						overflowY: "auto",
						padding: "16px 20px 40px",
					}}
				>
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
					{tab === "TRACK MAP" && (
						<TrackMapPanel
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
						<ExternalPanel
							state={state}
							send={sendPatch}
							external={external}
						/>
					)}
					{tab === "LOG" && <LogPanel subscribe={subscribe} />}
				</div>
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
