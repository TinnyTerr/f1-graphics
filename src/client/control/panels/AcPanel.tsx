// Pure type file — safe to import in browser bundle
import type { AcStatus } from "../../../server/external/ac-types";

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

export function AcPanel({ status }: { status: AcStatus | null }) {
	const connected = status?.connected ?? false;

	async function handleAutoApplyToggle() {
		if (!status) return;
		await apiPatch("/external/ac/config", {
			autoApply: !status.config.autoApply,
		});
	}

	async function handleConfigChange(
		key: "applyMinIntervalMs" | "checkpointIntervalSec",
		value: number,
	) {
		await apiPatch("/external/ac/config", { [key]: value });
	}

	async function handleStartRecording() {
		await apiPost("/external/ac/recording/start");
	}

	async function handleStopRecording() {
		await apiPost("/external/ac/recording/stop");
	}

	async function handleExport() {
		const res = await apiGet("/external/ac/recording/export");
		if (!res.ok) return;
		const blob = await res.blob();
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download =
			res.headers
				.get("Content-Disposition")
				?.match(/filename="(.+)"/)?.[1] ?? "ac-replay.json";
		a.click();
		URL.revokeObjectURL(url);
	}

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
			<div
				style={{
					display: "grid",
					gridTemplateColumns: "1fr 1fr",
					gap: 12,
				}}
			>
				{/* Connection — driven by the in-game app over WebSocket */}
				<Panel title="AC Connection">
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
								fontSize: 10,
								color: "#444",
								lineHeight: 1.5,
							}}
						>
							The in-game CSP app connects out to{" "}
							<code style={{ color: "#777" }}>/ac-ws</code> and
							streams telemetry. Enable “F1 Graphics Bridge”
							inside Assetto Corsa to go live.
						</div>
						<label style={{ fontSize: 10, color: "#555" }}>
							APPLY INTERVAL (ms)
							<div
								style={{
									fontSize: 9,
									color: "#333",
									marginBottom: 3,
								}}
							>
								Min ms between live-state updates (throttles
								snapshots)
							</div>
							<input
								style={{ ...inp, width: "100%", marginTop: 3 }}
								type="number"
								min={0}
								max={2000}
								step={50}
								value={status?.config.applyMinIntervalMs ?? 200}
								onChange={(e) =>
									handleConfigChange(
										"applyMinIntervalMs",
										Math.max(0, Number(e.target.value)),
									)
								}
							/>
						</label>
					</div>
				</Panel>

				{/* Live state */}
				<Panel title="AC State">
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
								{(status?.config.autoApply ?? true)
									? "ON"
									: "OFF"}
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
									{status?.sessionType ?? "—"}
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
								Flag:{" "}
								<span
									style={{
										color:
											status?.flagColor === "yellow"
												? "#FFD700"
												: status?.flagColor === "red"
													? "#CC0000"
													: "#888",
									}}
								>
									{status?.flagColor ?? "—"}
								</span>
							</div>
						</div>
					</div>
				</Panel>
			</div>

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
						Captures timing checkpoints from live AC data and
						exports a replay JSON file (validates against the replay
						schema).
					</div>
					<div
						style={{
							display: "flex",
							gap: 10,
							alignItems: "center",
							flexWrap: "wrap",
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
						<label
							style={{
								fontSize: 10,
								color: "#555",
								marginLeft: "auto",
							}}
						>
							CHECKPOINT (s)
							<input
								style={{ ...inp, width: 70, marginLeft: 6 }}
								type="number"
								min={1}
								max={60}
								step={1}
								value={
									status?.config.checkpointIntervalSec ?? 10
								}
								onChange={(e) =>
									handleConfigChange(
										"checkpointIntervalSec",
										Math.max(1, Number(e.target.value)),
									)
								}
							/>
						</label>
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
									{status?.recordingStats.drivers}
								</span>
							</div>
							<div>
								Checkpoints:{" "}
								<span style={{ color: "#aaa" }}>
									{status?.recordingStats.checkpoints}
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
	);
}
