import { useCallback, useEffect, useRef, useState } from "react";
import type { AppState, DeepPartial } from "../../shared/types";

interface UdpStatus {
	listening: boolean;
	config: {
		port: number;
		address: string;
		autoApply: boolean;
	};
	packetsReceived: number;
	lastPacketAt: number | null;
}

const inp: React.CSSProperties = {
	background: "#1e1e1e",
	border: "1px solid #333",
	borderRadius: 4,
	color: "#ddd",
	fontSize: 12,
	padding: "5px 8px",
	fontFamily: "Titillium Web, Arial, sans-serif",
	outline: "none",
	boxSizing: "border-box",
};

const btn = (
	active: boolean,
	bg = "#252525",
	activeBg = "#fff",
): React.CSSProperties => ({
	padding: "7px 13px",
	border: "none",
	borderRadius: 5,
	background: active ? activeBg : bg,
	color: active ? "#111" : "#bbb",
	fontFamily: "Titillium Web, Arial, sans-serif",
	fontSize: 12,
	fontWeight: 700,
	letterSpacing: "0.06em",
	cursor: "pointer",
});

function Panel({
	title,
	children,
}: {
	title: string;
	children: React.ReactNode;
}) {
	return (
		<div
			style={{
				background: "#181818",
				borderRadius: 8,
				padding: "12px 14px",
				border: "1px solid #272727",
			}}
		>
			<div
				style={{
					fontSize: 10,
					fontWeight: 700,
					letterSpacing: "0.12em",
					color: "#555",
					marginBottom: 10,
					textTransform: "uppercase",
				}}
			>
				{title}
			</div>
			{children}
		</div>
	);
}

const API_KEY = "f1graphics";
const headers = { "X-API-Key": API_KEY, "Content-Type": "application/json" };

async function apiGet(path: string) {
	return fetch(`/api${path}`, { headers });
}
async function apiPost(path: string, body?: unknown) {
	return fetch(`/api${path}`, {
		method: "POST",
		headers,
		body: body !== undefined ? JSON.stringify(body) : undefined,
	});
}
async function apiPatch(path: string, body: unknown) {
	return fetch(`/api${path}`, {
		method: "PATCH",
		headers,
		body: JSON.stringify(body),
	});
}

const GAME_PRESETS = [
	{ label: "F1 24/25 (Codemasters)", port: 20777 },
	{ label: "Assetto Corsa Competizione", port: 9000 },
	{ label: "Gran Turismo 7", port: 33740 },
	{ label: "Forza Motorsport", port: 5300 },
] as const;

export function UdpPanel({
	state: _state,
	send: _send,
}: {
	state: AppState;
	send: (p: DeepPartial<AppState>) => void;
}) {
	const [status, setStatus] = useState<UdpStatus | null>(null);
	const [port, setPort] = useState(20777);
	const [address, setAddress] = useState("0.0.0.0");
	const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

	const fetchStatus = useCallback(async () => {
		try {
			const res = await apiGet("/external/udp/status");
			if (res.ok) {
				const data = (await res.json()) as UdpStatus;
				setStatus(data);
				if (!status) {
					setPort(data.config.port);
					setAddress(data.config.address);
				}
			}
		} catch {
			// server not ready yet
		}
	}, [status]);

	useEffect(() => {
		fetchStatus();
		pollRef.current = setInterval(fetchStatus, 1500);
		return () => {
			if (pollRef.current) clearInterval(pollRef.current);
		};
	}, [fetchStatus]);

	async function handleStart() {
		await apiPost("/external/udp/start", { port, address });
	}

	async function handleStop() {
		await apiPost("/external/udp/stop");
	}

	async function handleAutoApplyToggle() {
		if (!status) return;
		await apiPatch("/external/udp/config", {
			autoApply: !status.config.autoApply,
		});
	}

	function applyPreset(presetPort: number) {
		setPort(presetPort);
	}

	const listening = status?.listening ?? false;
	const lastPacket = status?.lastPacketAt
		? new Date(status.lastPacketAt).toLocaleTimeString()
		: "—";

	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				gap: 12,
				maxHeight: "calc(100vh - 140px)",
				overflowY: "auto",
			}}
		>
			<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
				{/* Connection */}
				<Panel title="UDP Socket">
					<div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
						<div style={{ display: "flex", gap: 6, alignItems: "center" }}>
							{!listening ? (
								<button
									type="button"
									style={btn(false, "#1e2a4a", "#4477ff")}
									onClick={handleStart}
								>
									LISTEN
								</button>
							) : (
								<button
									type="button"
									style={btn(false, "#2a1a1a", "#CC0000")}
									onClick={handleStop}
								>
									STOP
								</button>
							)}
							<div
								style={{
									width: 7,
									height: 7,
									borderRadius: "50%",
									background: listening ? "#00C853" : "#444",
									flexShrink: 0,
								}}
							/>
							<span
								style={{
									fontSize: 11,
									color: listening ? "#00C853" : "#555",
								}}
							>
								{listening ? "LISTENING" : "CLOSED"}
							</span>
						</div>

						<div
							style={{
								borderTop: "1px solid #1e1e1e",
								paddingTop: 8,
								display: "flex",
								flexDirection: "column",
								gap: 6,
							}}
						>
							<label style={{ fontSize: 10, color: "#555" }}>
								PORT
								<input
									style={{ ...inp, width: "100%", marginTop: 3 }}
									type="number"
									min={1024}
									max={65535}
									value={port}
									onChange={(e) => setPort(Number(e.target.value))}
									disabled={listening}
								/>
							</label>
							<label style={{ fontSize: 10, color: "#555" }}>
								BIND ADDRESS
								<div style={{ fontSize: 9, color: "#333", marginBottom: 3 }}>
									0.0.0.0 = all interfaces
								</div>
								<input
									style={{ ...inp, width: "100%", marginTop: 3 }}
									value={address}
									onChange={(e) => setAddress(e.target.value)}
									disabled={listening}
									spellCheck={false}
								/>
							</label>
						</div>

						{/* Presets */}
						<div
							style={{
								borderTop: "1px solid #1e1e1e",
								paddingTop: 8,
							}}
						>
							<div
								style={{
									fontSize: 9,
									color: "#444",
									marginBottom: 5,
									textTransform: "uppercase",
									letterSpacing: "0.08em",
								}}
							>
								Game presets
							</div>
							<div
								style={{
									display: "flex",
									flexDirection: "column",
									gap: 3,
								}}
							>
								{GAME_PRESETS.map((p) => (
									<button
										type="button"
										key={p.label}
										onClick={() => applyPreset(p.port)}
										disabled={listening}
										style={{
											background: "none",
											border: "1px solid #2a2a2a",
											borderRadius: 4,
											color: port === p.port ? "#4488ff" : "#555",
											fontSize: 10,
											padding: "4px 8px",
											cursor: listening ? "not-allowed" : "pointer",
											textAlign: "left",
											fontFamily: "Titillium Web, Arial, sans-serif",
										}}
									>
										{p.label}{" "}
										<span style={{ color: "#333" }}>:{p.port}</span>
									</button>
								))}
							</div>
						</div>
					</div>
				</Panel>

				{/* Stats */}
				<Panel title="UDP State">
					<div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
						<div
							style={{
								display: "flex",
								justifyContent: "space-between",
								alignItems: "center",
								marginBottom: 4,
							}}
						>
							<span style={{ fontSize: 11, color: "#555" }}>
								AUTO-APPLY TO STATE
							</span>
							<button
								type="button"
								style={btn(
									status?.config.autoApply ?? true,
									"#1a1a1a",
									"#00C853",
								)}
								onClick={handleAutoApplyToggle}
							>
								{status?.config.autoApply ?? true ? "ON" : "OFF"}
							</button>
						</div>
						<div
							style={{
								fontSize: 11,
								color: "#444",
								borderTop: "1px solid #1e1e1e",
								paddingTop: 6,
								display: "flex",
								flexDirection: "column",
								gap: 2,
							}}
						>
							<div>
								Packets received:{" "}
								<span style={{ color: "#aaa" }}>
									{status?.packetsReceived ?? 0}
								</span>
							</div>
							<div>
								Last packet:{" "}
								<span style={{ color: "#aaa" }}>{lastPacket}</span>
							</div>
						</div>
					</div>
				</Panel>
			</div>

			{/* Developer note */}
			<Panel title="Template — Extend to Add Game Support">
				<div
					style={{
						fontSize: 11,
						color: "#444",
						lineHeight: 1.7,
						display: "flex",
						flexDirection: "column",
						gap: 4,
					}}
				>
					<div>
						The UDP connector is a base class template. To support a specific
						game, extend <span style={{ color: "#aaa" }}>UdpConnector</span> and
						override <span style={{ color: "#aaa" }}>handlePacket()</span>.
					</div>
					<div style={{ color: "#333", fontFamily: "monospace", fontSize: 10 }}>
						src/server/external/UdpConnector.ts
					</div>
					<div style={{ color: "#333" }}>
						Call <span style={{ color: "#555" }}>this.applyPatch(&#123;...&#125;)</span> with
						parsed state to push data to the overlay in real time.
					</div>
				</div>
			</Panel>
		</div>
	);
}
