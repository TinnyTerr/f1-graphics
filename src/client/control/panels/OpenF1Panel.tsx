import { useCallback, useEffect, useRef, useState } from "react";
import type { AppState, DeepPartial } from "../../shared/types";

interface OpenF1Status {
	mode: "idle" | "mqtt" | "poll";
	mqttConnected: boolean;
	config: {
		apiBase: string;
		mqttUrl: string;
		tokenUrl: string;
		pollIntervalMs: number;
		sessionKey: "latest" | number;
		autoApply: boolean;
		email: string;
		password: string;
	};
	sessionKey: number | null;
	sessionName: string | null;
	trackName: string | null;
	year: number | null;
	driverCount: number;
	lastPollAt: number | null;
	error: string | null;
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

export function OpenF1Panel({
	state: _state,
	send: _send,
}: {
	state: AppState;
	send: (p: DeepPartial<AppState>) => void;
}) {
	const [status, setStatus] = useState<OpenF1Status | null>(null);
	const [sessionKeyInput, setSessionKeyInput] = useState("latest");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [apiBase, setApiBase] = useState("https://api.openf1.org/v1");
	const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
	const initialised = useRef(false);

	const fetchStatus = useCallback(async () => {
		try {
			const res = await apiGet("/external/openf1/status");
			if (res.ok) {
				const data = (await res.json()) as OpenF1Status;
				setStatus(data);
				if (!initialised.current) {
					initialised.current = true;
					setSessionKeyInput(String(data.config.sessionKey));
					setApiBase(data.config.apiBase);
					if (data.config.email) setEmail(data.config.email);
				}
			}
		} catch {
			// server not ready yet
		}
	}, []);

	useEffect(() => {
		fetchStatus();
		pollRef.current = setInterval(fetchStatus, 2000);
		return () => {
			if (pollRef.current) clearInterval(pollRef.current);
		};
	}, [fetchStatus]);

	async function handleStart() {
		const sessionKey =
			sessionKeyInput.trim() === "latest"
				? "latest"
				: Number(sessionKeyInput.trim());
		await apiPost("/external/openf1/start", {
			sessionKey,
			apiBase,
			email,
			password,
		});
	}

	async function handleStop() {
		await apiPost("/external/openf1/stop");
	}

	async function handleAutoApplyToggle() {
		if (!status) return;
		await apiPatch("/external/openf1/config", {
			autoApply: !status.config.autoApply,
		});
	}

	async function handlePollIntervalChange(value: number) {
		await apiPatch("/external/openf1/config", { pollIntervalMs: value });
	}

	const active = (status?.mode ?? "idle") !== "idle";
	const mode = status?.mode ?? "idle";
	const isMqtt = mode === "mqtt";
	const mqttOk = status?.mqttConnected ?? false;

	// Status dot colour: green=mqtt connected, blue=polling, grey=idle
	const dotColor = isMqtt && mqttOk ? "#00C853" : mode === "poll" ? "#4488ff" : "#444";
	const statusLabel =
		isMqtt && mqttOk
			? "LIVE (MQTT)"
			: isMqtt && !mqttOk
				? "CONNECTING…"
				: mode === "poll"
					? "POLLING"
					: "IDLE";

	const lastPoll = status?.lastPollAt
		? new Date(status.lastPollAt).toLocaleTimeString()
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
			{status?.error && (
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
					{status.error}
				</div>
			)}

			<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
				{/* Connection */}
				<Panel title="OpenF1 Connection">
					<div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
						<div style={{ display: "flex", gap: 6, alignItems: "center" }}>
							{!active ? (
								<button
									type="button"
									style={btn(false, "#1e2a4a", "#4477ff")}
									onClick={handleStart}
								>
									START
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
									background: dotColor,
									flexShrink: 0,
								}}
							/>
							<span
								style={{
									fontSize: 11,
									color: dotColor,
								}}
							>
								{statusLabel}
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
							{/* MQTT credentials */}
							<div
								style={{
									fontSize: 9,
									color: "#333",
									letterSpacing: "0.08em",
									textTransform: "uppercase",
									marginBottom: 2,
								}}
							>
								MQTT credentials (optional — enables live streaming)
							</div>
							<label style={{ fontSize: 10, color: "#555" }}>
								EMAIL
								<input
									style={{ ...inp, width: "100%", marginTop: 3 }}
									type="email"
									value={email}
									onChange={(e) => setEmail(e.target.value)}
									disabled={active}
									placeholder="your@email.com"
									autoComplete="username"
								/>
							</label>
							<label style={{ fontSize: 10, color: "#555" }}>
								PASSWORD
								<input
									style={{ ...inp, width: "100%", marginTop: 3 }}
									type="password"
									value={password}
									onChange={(e) => setPassword(e.target.value)}
									disabled={active}
									autoComplete="current-password"
								/>
							</label>

							<div
								style={{
									borderTop: "1px solid #1a1a1a",
									paddingTop: 8,
									display: "flex",
									flexDirection: "column",
									gap: 6,
								}}
							>
								<div
									style={{
										fontSize: 9,
										color: "#333",
										letterSpacing: "0.08em",
										textTransform: "uppercase",
										marginBottom: 2,
									}}
								>
									REST polling (fallback / historical)
								</div>
								<label style={{ fontSize: 10, color: "#555" }}>
									SESSION KEY
									<div style={{ fontSize: 9, color: "#333", marginBottom: 2 }}>
										"latest" or a numeric session_key
									</div>
									<input
										style={{ ...inp, width: "100%", marginTop: 3 }}
										value={sessionKeyInput}
										onChange={(e) => setSessionKeyInput(e.target.value)}
										disabled={active}
										spellCheck={false}
										placeholder="latest"
									/>
								</label>
								<label style={{ fontSize: 10, color: "#555" }}>
									API BASE
									<input
										style={{ ...inp, width: "100%", marginTop: 3 }}
										value={apiBase}
										onChange={(e) => setApiBase(e.target.value)}
										disabled={active}
										spellCheck={false}
									/>
								</label>
								<label style={{ fontSize: 10, color: "#555" }}>
									POLL INTERVAL (ms)
									<input
										style={{ ...inp, width: "100%", marginTop: 3 }}
										type="number"
										min={2000}
										max={60000}
										step={1000}
										value={status?.config.pollIntervalMs ?? 5000}
										onChange={(e) =>
											handlePollIntervalChange(
												Math.max(2000, Number(e.target.value)),
											)
										}
									/>
								</label>
							</div>
						</div>
					</div>
				</Panel>

				{/* State */}
				<Panel title="OpenF1 State">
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
								Mode:{" "}
								<span
									style={{
										color: isMqtt ? "#00C853" : mode === "poll" ? "#4488ff" : "#333",
									}}
								>
									{mode === "idle" ? "—" : mode.toUpperCase()}
								</span>
							</div>
							<div>
								Session key:{" "}
								<span style={{ color: "#aaa" }}>
									{status?.sessionKey ?? "—"}
								</span>
							</div>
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
								Year:{" "}
								<span style={{ color: "#aaa" }}>{status?.year ?? "—"}</span>
							</div>
							<div>
								Drivers:{" "}
								<span style={{ color: "#aaa" }}>
									{status?.driverCount || "—"}
								</span>
							</div>
							{mode === "poll" && (
								<div>
									Last poll:{" "}
									<span style={{ color: "#aaa" }}>{lastPoll}</span>
								</div>
							)}
						</div>
					</div>
				</Panel>
			</div>
		</div>
	);
}
