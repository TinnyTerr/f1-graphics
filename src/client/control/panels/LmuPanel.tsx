import { useCallback, useEffect, useRef, useState } from "react";
import type { AppState, DeepPartial } from "../../shared/types";

// ── Types ──────────────────────────────────────────────────────────────────

interface LmuStatus {
	connected: boolean;
	config: {
		wsUrl: string;
		httpBase: string;
		pollIntervalMs: number;
		standingsMinIntervalMs: number;
		perDriverMinIntervalMs: number;
		autoApply: boolean;
	};
	sessionName: string | null;
	sessionType: string | null;
	trackName: string | null;
	driverCount: number;
	yellowFlagState: string | null;
	sectorFlags: string[];
	isRecording: boolean;
	recordingStats: { drivers: number; checkpoints: number };
}

// ── Styles ─────────────────────────────────────────────────────────────────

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

// ── API helpers ────────────────────────────────────────────────────────────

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

// ── Component ──────────────────────────────────────────────────────────────

export function LmuPanel({
	state: _state,
	send: _send,
}: {
	state: AppState;
	send: (p: DeepPartial<AppState>) => void;
}) {
	const [status, setStatus] = useState<LmuStatus | null>(null);
	const [wsUrl, setWsUrl] = useState(
		"ws://localhost:6398/websocket/controlpanel",
	);
	const [httpBase, setHttpBase] = useState("http://localhost:6397");
	const [error, setError] = useState("");
	const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

	const fetchStatus = useCallback(async () => {
		try {
			const res = await apiGet("/external/lmu/status");
			if (res.ok) {
				const data = (await res.json()) as LmuStatus;
				setStatus(data);
				// Sync local URL fields with server config (once)
				if (!status) {
					setWsUrl(data.config.wsUrl);
					setHttpBase(data.config.httpBase);
				}
			}
		} catch {
			// server may not be ready yet
		}
	}, [status]);

	useEffect(() => {
		fetchStatus();
		pollRef.current = setInterval(fetchStatus, 1500);
		return () => {
			if (pollRef.current) clearInterval(pollRef.current);
		};
	}, [fetchStatus]);

	async function handleConnect() {
		setError("");
		try {
			await apiPost("/external/lmu/connect", { wsUrl, httpBase });
		} catch (err) {
			setError(String(err));
		}
	}

	async function handleDisconnect() {
		await apiPost("/external/lmu/disconnect");
	}

	async function handleAutoApplyToggle() {
		if (!status) return;
		await apiPatch("/external/lmu/config", {
			autoApply: !status.config.autoApply,
		});
	}

	async function handleStartRecording() {
		await apiPost("/external/lmu/recording/start");
	}

	async function handleStopRecording() {
		await apiPost("/external/lmu/recording/stop");
	}

	async function handleExport() {
		const res = await apiGet("/external/lmu/recording/export");
		if (!res.ok) {
			setError("Nothing to export");
			return;
		}
		const blob = await res.blob();
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download =
			res.headers
				.get("Content-Disposition")
				?.match(/filename="(.+)"/)?.[1] ?? "lmu-replay.json";
		a.click();
		URL.revokeObjectURL(url);
	}

	async function handleRateLimitChange(
		key: "standingsMinIntervalMs" | "perDriverMinIntervalMs",
		value: number,
	) {
		await apiPatch("/external/lmu/config", { [key]: value });
	}

	async function handlePollIntervalChange(value: number) {
		await apiPatch("/external/lmu/config", { pollIntervalMs: value });
	}

	const connected = status?.connected ?? false;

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
			{error && (
				<div
					style={{
						fontSize: 11,
						color: "#ff6666",
						background: "#1a0808",
						border: "1px solid #3a1010",
						borderRadius: 4,
						padding: "6px 10px",
					}}
				>
					{error}
				</div>
			)}

			<div
				style={{
					display: "grid",
					gridTemplateColumns: "1fr 1fr",
					gap: 12,
				}}
			>
				{/* Connection */}
				<Panel title="LMU Connection">
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 8,
						}}
					>
						<div
							style={{
								display: "flex",
								gap: 6,
								alignItems: "center",
							}}
						>
							{!connected ? (
								<button
									type="button"
									style={btn(false, "#1e2a4a", "#4477ff")}
									onClick={handleConnect}
								>
									CONNECT
								</button>
							) : (
								<button
									type="button"
									style={btn(false, "#2a1a1a", "#CC0000")}
									onClick={handleDisconnect}
								>
									DISCONNECT
								</button>
							)}
							<div
								style={{
									width: 7,
									height: 7,
									borderRadius: "50%",
									background: connected ? "#00C853" : "#444",
									flexShrink: 0,
								}}
							/>
							<span
								style={{
									fontSize: 11,
									color: connected ? "#00C853" : "#555",
								}}
							>
								{connected ? "LIVE" : "OFFLINE"}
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
								WS URL
								<input
									style={{ ...inp, width: "100%", marginTop: 3 }}
									value={wsUrl}
									onChange={(e) => setWsUrl(e.target.value)}
									disabled={connected}
									spellCheck={false}
								/>
							</label>
							<label style={{ fontSize: 10, color: "#555" }}>
								HTTP BASE
								<input
									style={{ ...inp, width: "100%", marginTop: 3 }}
									value={httpBase}
									onChange={(e) => setHttpBase(e.target.value)}
									disabled={connected}
									spellCheck={false}
								/>
							</label>
							<label style={{ fontSize: 10, color: "#555" }}>
								POLL INTERVAL (ms)
								<input
									style={{ ...inp, width: "100%", marginTop: 3 }}
									type="number"
									min={500}
									max={30000}
									step={500}
									value={status?.config.pollIntervalMs ?? 3000}
									onChange={(e) =>
										handlePollIntervalChange(
											Math.max(500, Number(e.target.value)),
										)
									}
								/>
							</label>
						</div>
					</div>
				</Panel>

				{/* Live state */}
				<Panel title="LMU State">
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 6,
						}}
					>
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
								Session:{" "}
								<span style={{ color: "#aaa" }}>
									{status?.sessionName ?? "—"}
								</span>
							</div>
							<div>
								Track:{" "}
								<span style={{ color: "#aaa" }}>
									{status?.trackName ?? "—"}
								</span>
							</div>
							<div>
								Drivers:{" "}
								<span style={{ color: "#aaa" }}>
									{status?.driverCount || "—"}
								</span>
							</div>
							<div>
								Yellow state:{" "}
								<span style={{ color: "#FF8800" }}>
									{status?.yellowFlagState ?? "—"}
								</span>
							</div>
							{(status?.sectorFlags?.length ?? 0) > 0 && (
								<div>
									Sectors:{" "}
									{status!.sectorFlags.map((f, i) => (
										<span
											key={`s${i}`}
											style={{
												color:
													f === "YELLOW"
														? "#FFD700"
														: f === "DOUBLE_YELLOW"
															? "#FF8800"
															: "#444",
												marginRight: 4,
												fontSize: 10,
											}}
										>
											S{i + 1}:{f}
										</span>
									))}
								</div>
							)}
						</div>
					</div>
				</Panel>
			</div>

			<div
				style={{
					display: "grid",
					gridTemplateColumns: "1fr 1fr",
					gap: 12,
				}}
			>
				{/* Rate limits */}
				<Panel title="Rate Limits">
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 8,
						}}
					>
						<div style={{ fontSize: 10, color: "#444", marginBottom: 2 }}>
							0 = disabled (pass through all updates)
						</div>
						<label style={{ fontSize: 10, color: "#555" }}>
							GLOBAL MIN INTERVAL (ms)
							<div
								style={{ fontSize: 9, color: "#333", marginBottom: 3 }}
							>
								Min ms between full standings applies
							</div>
							<input
								style={{ ...inp, width: "100%", marginTop: 3 }}
								type="number"
								min={0}
								max={5000}
								step={50}
								value={status?.config.standingsMinIntervalMs ?? 0}
								onChange={(e) =>
									handleRateLimitChange(
										"standingsMinIntervalMs",
										Math.max(0, Number(e.target.value)),
									)
								}
							/>
						</label>
						<label style={{ fontSize: 10, color: "#555" }}>
							PER-DRIVER MIN INTERVAL (ms)
							<div
								style={{ fontSize: 9, color: "#333", marginBottom: 3 }}
							>
								Min ms before re-applying an individual driver's data
							</div>
							<input
								style={{ ...inp, width: "100%", marginTop: 3 }}
								type="number"
								min={0}
								max={10000}
								step={100}
								value={status?.config.perDriverMinIntervalMs ?? 0}
								onChange={(e) =>
									handleRateLimitChange(
										"perDriverMinIntervalMs",
										Math.max(0, Number(e.target.value)),
									)
								}
							/>
						</label>
					</div>
				</Panel>

				{/* Recording */}
				<Panel title="Recording">
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 8,
						}}
					>
						<div style={{ fontSize: 10, color: "#444" }}>
							Records lap completions from live LMU data and exports a
							replay JSON file.
						</div>
						<div
							style={{
								display: "flex",
								gap: 6,
								alignItems: "center",
							}}
						>
							{!status?.isRecording ? (
								<button
									type="button"
									style={{
										...btn(false, "#1a2a1a", "#00C853"),
										opacity: connected ? 1 : 0.4,
									}}
									onClick={handleStartRecording}
									disabled={!connected}
								>
									● REC
								</button>
							) : (
								<button
									type="button"
									style={btn(false, "#2a1a1a", "#CC0000")}
									onClick={handleStopRecording}
								>
									■ STOP
								</button>
							)}
							<div
								style={{
									width: 7,
									height: 7,
									borderRadius: "50%",
									background: status?.isRecording
										? "#CC0000"
										: "#444",
									flexShrink: 0,
								}}
							/>
							<span
								style={{
									fontSize: 11,
									color: status?.isRecording ? "#CC0000" : "#555",
								}}
							>
								{status?.isRecording ? "RECORDING" : "IDLE"}
							</span>
						</div>

						{(status?.recordingStats.drivers ?? 0) > 0 && (
							<div
								style={{
									fontSize: 11,
									color: "#444",
									borderTop: "1px solid #1e1e1e",
									paddingTop: 6,
								}}
							>
								<div>
									Drivers:{" "}
									<span style={{ color: "#aaa" }}>
										{status!.recordingStats.drivers}
									</span>
								</div>
								<div>
									Checkpoints:{" "}
									<span style={{ color: "#aaa" }}>
										{status!.recordingStats.checkpoints}
									</span>
								</div>
							</div>
						)}

						<button
							type="button"
							style={{
								...btn(false, "#1e2a3a", "#4477ff"),
								opacity:
									(status?.recordingStats.checkpoints ?? 0) === 0
										? 0.4
										: 1,
							}}
							onClick={handleExport}
							disabled={
								(status?.recordingStats.checkpoints ?? 0) === 0
							}
						>
							↓ EXPORT REPLAY JSON
						</button>
					</div>
				</Panel>
			</div>
		</div>
	);
}
