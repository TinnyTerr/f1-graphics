import mqtt from "mqtt";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	buildDrivers,
	flagToTrackStatus,
	openf1SessionToInfo,
	rcMessageFromOpenF1,
} from "../../../server/external/openf1-transform";
// openf1 types and transforms are pure TS — safe to import in browser bundle
import type {
	OpenF1Driver,
	OpenF1Interval,
	OpenF1Lap,
	OpenF1Position,
	OpenF1RaceControl,
	OpenF1Session,
	OpenF1Status,
	OpenF1Stint,
} from "../../../server/external/openf1-types";
import type { AppState, DeepPartial } from "../../shared/types";
import { useServerField } from "../useServerField";

// ── Types ──────────────────────────────────────────────────────────────────

interface MqttUiState {
	connected: boolean;
	connecting: boolean;
	sessionKey: number | null;
	sessionName: string | null;
	driverCount: number;
	error: string | null;
}

interface LiveState {
	sessionKey: number | null;
	sessionInfo: OpenF1Session | null;
	drivers: Map<number, OpenF1Driver>;
	positions: Map<number, OpenF1Position>;
	intervals: Map<number, OpenF1Interval>;
	lastLaps: Map<number, OpenF1Lap>;
	bestLaps: Map<number, OpenF1Lap>;
	stints: Map<number, OpenF1Stint>;
	seenRcIds: Set<string>;
}

function emptyLive(): LiveState {
	return {
		sessionKey: null,
		sessionInfo: null,
		drivers: new Map(),
		positions: new Map(),
		intervals: new Map(),
		lastLaps: new Map(),
		bestLaps: new Map(),
		stints: new Map(),
		seenRcIds: new Set(),
	};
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

const btnStyle = (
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

function Row({
	label,
	hint,
	children,
}: {
	label: string;
	hint?: string;
	children: React.ReactNode;
}) {
	return (
		<div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
			<span style={{ fontSize: 10, color: "#555" }}>{label}</span>
			{hint && <span style={{ fontSize: 9, color: "#333" }}>{hint}</span>}
			{children}
		</div>
	);
}

// ── API helpers ────────────────────────────────────────────────────────────

const hdr = { "Content-Type": "application/json" };

async function apiPost(path: string, body?: unknown) {
	return fetch(`/api${path}`, {
		method: "POST",
		headers: hdr,
		body: body !== undefined ? JSON.stringify(body) : undefined,
	});
}
async function apiPatch(path: string, body: unknown) {
	return fetch(`/api${path}`, {
		method: "PATCH",
		headers: hdr,
		body: JSON.stringify(body),
	});
}

const MQTT_TOPICS = [
	"v1/sessions",
	"v1/drivers",
	"v1/position",
	"v1/intervals",
	"v1/laps",
	"v1/stints",
	"v1/race_control",
] as const;

// ── Component ──────────────────────────────────────────────────────────────

export function OpenF1Panel({
	state: _state,
	send,
	serverStatus,
}: {
	state: AppState;
	send: (p: DeepPartial<AppState>) => void;
	serverStatus: OpenF1Status | null;
}) {
	// Credentials and the poll session key mirror the stored server config, so
	// the panel opens showing what the connector is actually configured with
	// instead of blank defaults that misrepresent it.
	const email = useServerField(serverStatus?.config.email ?? "");
	const password = useServerField(serverStatus?.config.password ?? "");
	const sessionKeyInput = useServerField(
		String(serverStatus?.config.sessionKey ?? "latest"),
	);
	// Mode is a view choice, not server state.
	const [mode, setMode] = useState<"mqtt" | "poll">("mqtt");

	// Browser-side MQTT status
	const [mqttUi, setMqttUi] = useState<MqttUiState>({
		connected: false,
		connecting: false,
		sessionKey: null,
		sessionName: null,
		driverCount: 0,
		error: null,
	});

	// MQTT internals — held in refs, no re-render on change
	const mqttRef = useRef<ReturnType<typeof mqtt.connect> | null>(null);
	const liveRef = useRef<LiveState>(emptyLive());
	const rebuildTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const mountedRef = useRef(true);

	// Disconnect MQTT on unmount
	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
			mqttRef.current?.end(true);
			mqttRef.current = null;
			if (rebuildTimerRef.current) clearTimeout(rebuildTimerRef.current);
		};
	}, []);

	// ── MQTT state rebuild + send ──────────────────────────────────────────

	const scheduleBuild = useCallback(() => {
		if (rebuildTimerRef.current) clearTimeout(rebuildTimerRef.current);
		rebuildTimerRef.current = setTimeout(() => {
			const s = liveRef.current;
			if (s.drivers.size === 0) return;

			const allStints = Array.from(s.stints.values());
			const drivers = buildDrivers(
				Array.from(s.drivers.values()),
				s.positions,
				s.intervals,
				s.stints,
				allStints,
				s.bestLaps,
				s.lastLaps,
			);

			const maxLap =
				s.lastLaps.size > 0
					? Math.max(
							...Array.from(s.lastLaps.values()).map(
								(l) => l.lap_number,
							),
						)
					: null;

			const patch: DeepPartial<AppState> = { drivers };
			if (s.sessionInfo) {
				patch.session = {
					...openf1SessionToInfo(s.sessionInfo),
					lap: maxLap,
				};
			}
			send(patch);

			setMqttUi((prev) => ({
				...prev,
				driverCount: drivers.length,
				sessionKey: s.sessionKey,
				sessionName: s.sessionInfo?.session_name ?? null,
			}));
		}, 200);
	}, [send]);

	// ── MQTT message handler ───────────────────────────────────────────────

	const handleMessage = useCallback(
		(topic: string, payload: Buffer) => {
			let msg: Record<string, unknown>;
			try {
				msg = JSON.parse(payload.toString()) as Record<string, unknown>;
			} catch {
				return;
			}

			const s = liveRef.current;
			const msgSessionKey = msg.session_key as number | undefined;

			if (topic === "v1/sessions") {
				const session = msg as unknown as OpenF1Session;
				if (session.session_key !== s.sessionKey) {
					liveRef.current = emptyLive();
					liveRef.current.sessionKey = session.session_key;
				}
				liveRef.current.sessionInfo = session;
				scheduleBuild();
				return;
			}

			// Ignore messages not for the current session
			if (s.sessionKey !== null && msgSessionKey !== s.sessionKey) return;

			switch (topic) {
				case "v1/drivers": {
					const d = msg as unknown as OpenF1Driver;
					liveRef.current.drivers.set(d.driver_number, d);
					break;
				}
				case "v1/position": {
					const p = msg as unknown as OpenF1Position;
					const ex = s.positions.get(p.driver_number);
					if (!ex || p.date > ex.date)
						s.positions.set(p.driver_number, p);
					break;
				}
				case "v1/intervals": {
					const i = msg as unknown as OpenF1Interval;
					const ex = s.intervals.get(i.driver_number);
					if (!ex || i.date > ex.date)
						s.intervals.set(i.driver_number, i);
					break;
				}
				case "v1/laps": {
					const l = msg as unknown as OpenF1Lap;
					if (l.lap_duration !== null && !l.is_pit_out_lap) {
						const exLast = s.lastLaps.get(l.driver_number);
						if (!exLast || l.lap_number > exLast.lap_number)
							s.lastLaps.set(l.driver_number, l);
						const exBest = s.bestLaps.get(l.driver_number);
						if (
							!exBest?.lap_duration ||
							l.lap_duration < exBest.lap_duration
						)
							s.bestLaps.set(l.driver_number, l);
					}
					break;
				}
				case "v1/stints": {
					const st = msg as unknown as OpenF1Stint;
					const ex = s.stints.get(st.driver_number);
					if (!ex || st.stint_number >= ex.stint_number)
						s.stints.set(st.driver_number, st);
					break;
				}
				case "v1/race_control": {
					const rc = msg as unknown as OpenF1RaceControl;
					const key = `${rc.date}-${rc.message}`;
					if (!s.seenRcIds.has(key)) {
						s.seenRcIds.add(key);
						send({ raceControl: [rcMessageFromOpenF1(rc)] });
						if (rc.category === "Flag" && rc.flag)
							send({ trackStatus: flagToTrackStatus(rc.flag) });
					}
					return; // No full rebuild needed for RC messages
				}
			}
			scheduleBuild();
		},
		[scheduleBuild, send],
	);

	// ── Connect / disconnect ───────────────────────────────────────────────

	async function handleMqttConnect() {
		setMqttUi((prev) => ({ ...prev, connecting: true, error: null }));

		let accessToken: string;
		try {
			// Fetch token via server proxy (avoids CORS on direct browser → openf1.org request)
			const res = await apiPost("/external/openf1/token", {
				email: email.value,
				password: password.value,
			});
			if (!mountedRef.current) return;
			if (!res.ok) {
				const err = await res
					.json()
					.catch(() => ({ error: "Token fetch failed" }));
				setMqttUi((prev) => ({
					...prev,
					connecting: false,
					error: (err as { error: string }).error,
				}));
				return;
			}
			const data = (await res.json()) as { access_token: string };
			if (!mountedRef.current) return;
			accessToken = data.access_token;
			email.commit();
			password.commit();
		} catch (err) {
			if (!mountedRef.current) return;
			setMqttUi((prev) => ({
				...prev,
				connecting: false,
				error: String(err),
			}));
			return;
		}

		mqttRef.current?.end(true);
		liveRef.current = emptyLive();

		const client = mqtt.connect("wss://mqtt.openf1.org:8084/mqtt", {
			username: email.value,
			password: accessToken,
			reconnectPeriod: 5000,
			connectTimeout: 15000,
		});
		mqttRef.current = client;

		client.on("connect", () => {
			if (!mountedRef.current || mqttRef.current !== client) return;
			setMqttUi((prev) => ({
				...prev,
				connected: true,
				connecting: false,
				error: null,
			}));
			for (const topic of MQTT_TOPICS) client.subscribe(topic);
		});

		client.on("message", handleMessage);

		client.on("error", (err: Error) => {
			if (!mountedRef.current || mqttRef.current !== client) return;
			setMqttUi((prev) => ({ ...prev, error: String(err) }));
		});

		client.on("close", () => {
			if (!mountedRef.current || mqttRef.current !== client) return;
			setMqttUi((prev) => ({ ...prev, connected: false }));
		});

		client.on("reconnect", () => {
			if (!mountedRef.current || mqttRef.current !== client) return;
			setMqttUi((prev) => ({ ...prev, connecting: true }));
		});
	}

	function handleMqttDisconnect() {
		mqttRef.current?.end(true);
		mqttRef.current = null;
		if (rebuildTimerRef.current) {
			clearTimeout(rebuildTimerRef.current);
			rebuildTimerRef.current = null;
		}
		liveRef.current = emptyLive();
		setMqttUi({
			connected: false,
			connecting: false,
			sessionKey: null,
			sessionName: null,
			driverCount: 0,
			error: null,
		});
	}

	async function handlePollStart() {
		const raw = sessionKeyInput.value.trim();
		const parsedKey = Number(raw);
		const sessionKey =
			!raw || raw === "latest" || !Number.isFinite(parsedKey)
				? "latest"
				: parsedKey;
		try {
			const res = await apiPost("/external/openf1/start", {
				email: email.value,
				password: password.value,
				sessionKey,
			});
			if (res.ok) {
				email.commit();
				password.commit();
				sessionKeyInput.commit();
			}
		} catch (err) {
			setMqttUi((prev) => ({ ...prev, error: String(err) }));
		}
	}

	async function handlePollStop() {
		try {
			await apiPost("/external/openf1/stop");
		} catch (err) {
			setMqttUi((prev) => ({ ...prev, error: String(err) }));
		}
	}

	// ── Derived state ──────────────────────────────────────────────────────

	const mqttActive = mqttUi.connected || mqttUi.connecting;
	const pollActive = serverStatus?.polling ?? false;
	const isActive = mode === "mqtt" ? mqttActive : pollActive;
	const hasCredentials =
		email.value.trim().length > 0 && password.value.trim().length > 0;

	const mqttStatusLabel = mqttUi.connected
		? "CONNECTED"
		: mqttUi.connecting
			? "CONNECTING…"
			: "DISCONNECTED";
	const mqttStatusColor = mqttUi.connected
		? "#00C853"
		: mqttUi.connecting
			? "#FF8800"
			: "#444";

	const pollStatusLabel = pollActive ? "POLLING" : "IDLE";
	const pollStatusColor = pollActive ? "#4488ff" : "#444";

	const lastPoll = serverStatus?.lastPollAt
		? new Date(serverStatus.lastPollAt).toLocaleTimeString()
		: null;

	// ── Render ─────────────────────────────────────────────────────────────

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
			{(mqttUi.error ?? serverStatus?.error) && (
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
					{mqttUi.error ?? serverStatus?.error}
				</div>
			)}

			<div
				style={{
					display: "grid",
					gridTemplateColumns: "1fr 1fr",
					gap: 12,
				}}
			>
				{/* ── Left: form ─────────────────────────────────── */}
				<div
					style={{
						display: "flex",
						flexDirection: "column",
						gap: 10,
					}}
				>
					{/* Credentials */}
					<Panel title="Credentials  ·  openf1.org account">
						<div
							style={{
								display: "flex",
								flexDirection: "column",
								gap: 8,
							}}
						>
							<Row label="EMAIL">
								<input
									style={inp}
									type="email"
									value={email.value}
									onChange={(e) => email.set(e.target.value)}
									disabled={isActive}
									placeholder="you@example.com"
									autoComplete="username"
								/>
							</Row>
							<Row label="PASSWORD">
								<input
									style={inp}
									type="password"
									value={password.value}
									onChange={(e) =>
										password.set(e.target.value)
									}
									disabled={isActive}
									autoComplete="current-password"
								/>
							</Row>
						</div>
					</Panel>

					{/* Mode */}
					<Panel title="Mode">
						<div
							style={{
								display: "flex",
								flexDirection: "column",
								gap: 8,
							}}
						>
							<div
								style={{
									display: "grid",
									gridTemplateColumns: "1fr 1fr",
									gap: 4,
								}}
							>
								{(["mqtt", "poll"] as const).map((m) => {
									const sel = mode === m;
									return (
										<button
											key={m}
											type="button"
											disabled={isActive}
											onClick={() => setMode(m)}
											style={{
												padding: "8px 6px",
												border: `1px solid ${sel ? "#4488ff" : "#1e1e1e"}`,
												borderRadius: 6,
												background: sel
													? "#0d1e3a"
													: "#141414",
												color: sel ? "#4488ff" : "#444",
												fontFamily:
													"Titillium Web, Arial, sans-serif",
												fontSize: 10,
												fontWeight: 700,
												letterSpacing: "0.08em",
												cursor: isActive
													? "default"
													: "pointer",
												display: "flex",
												flexDirection: "column",
												alignItems: "center",
												gap: 2,
											}}
										>
											{m === "mqtt"
												? "MQTT  (live)"
												: "REST  (historical)"}
											<span
												style={{
													fontSize: 8,
													fontWeight: 400,
													opacity: 0.6,
												}}
											>
												{m === "mqtt"
													? "browser · real-time push"
													: "server · polling"}
											</span>
										</button>
									);
								})}
							</div>

							{/* Poll-specific options */}
							{mode === "poll" && (
								<div
									style={{
										display: "flex",
										flexDirection: "column",
										gap: 6,
									}}
								>
									<Row
										label="SESSION KEY"
										hint={
											'"latest" or a numeric session_key for historical data'
										}
									>
										<input
											style={inp}
											value={sessionKeyInput.value}
											onChange={(e) =>
												sessionKeyInput.set(
													e.target.value,
												)
											}
											disabled={pollActive}
											spellCheck={false}
											placeholder="latest"
										/>
									</Row>
									<Row label="POLL INTERVAL (ms)">
										<input
											style={inp}
											type="number"
											min={2000}
											max={60000}
											step={1000}
											value={
												serverStatus?.config
													.pollIntervalMs ?? 5000
											}
											onChange={(e) =>
												apiPatch(
													"/external/openf1/config",
													{
														pollIntervalMs:
															Math.max(
																2000,
																Number(
																	e.target
																		.value,
																),
															),
													},
												)
											}
										/>
									</Row>
								</div>
							)}
						</div>
					</Panel>

					{/* Connect / stop */}
					<div
						style={{
							display: "flex",
							gap: 8,
							alignItems: "center",
						}}
					>
						{mode === "mqtt" ? (
							!mqttActive ? (
								<button
									type="button"
									style={btnStyle(
										false,
										"#1e2a4a",
										"#4477ff",
									)}
									onClick={handleMqttConnect}
									disabled={!hasCredentials}
								>
									CONNECT VIA MQTT
								</button>
							) : (
								<button
									type="button"
									style={btnStyle(
										false,
										"#2a1a1a",
										"#CC0000",
									)}
									onClick={handleMqttDisconnect}
								>
									DISCONNECT
								</button>
							)
						) : !pollActive ? (
							<button
								type="button"
								style={btnStyle(false, "#1e2a4a", "#4477ff")}
								onClick={handlePollStart}
							>
								START POLLING
							</button>
						) : (
							<button
								type="button"
								style={btnStyle(false, "#2a1a1a", "#CC0000")}
								onClick={handlePollStop}
							>
								STOP
							</button>
						)}
						<div
							style={{
								width: 7,
								height: 7,
								borderRadius: "50%",
								background:
									mode === "mqtt"
										? mqttStatusColor
										: pollStatusColor,
								flexShrink: 0,
							}}
						/>
						<span
							style={{
								fontSize: 11,
								color:
									mode === "mqtt"
										? mqttStatusColor
										: pollStatusColor,
							}}
						>
							{mode === "mqtt"
								? mqttStatusLabel
								: pollStatusLabel}
						</span>
					</div>
				</div>

				{/* ── Right: live state ───────────────────────────── */}
				<Panel title="Live State">
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 6,
						}}
					>
						{mode === "poll" && (
							<div
								style={{
									display: "flex",
									justifyContent: "space-between",
									alignItems: "center",
									marginBottom: 4,
								}}
							>
								<span style={{ fontSize: 11, color: "#555" }}>
									AUTO-APPLY
								</span>
								<button
									type="button"
									style={btnStyle(
										serverStatus?.config.autoApply ?? true,
										"#1a1a1a",
										"#00C853",
									)}
									onClick={() =>
										apiPatch("/external/openf1/config", {
											autoApply: !(
												serverStatus?.config
													.autoApply ?? true
											),
										})
									}
								>
									{(serverStatus?.config.autoApply ?? true)
										? "ON"
										: "OFF"}
								</button>
							</div>
						)}

						<div
							style={{
								fontSize: 11,
								color: "#444",
								borderTop: "1px solid #1e1e1e",
								paddingTop: 6,
								display: "flex",
								flexDirection: "column",
								gap: 3,
							}}
						>
							{mode === "mqtt"
								? (
										[
											["Session key", mqttUi.sessionKey],
											["Session", mqttUi.sessionName],
											[
												"Drivers",
												mqttUi.driverCount || null,
											],
										] as [string, string | number | null][]
									).map(([label, value]) => (
										<div key={label}>
											{label}:{" "}
											<span
												style={{
													color:
														value != null
															? "#aaa"
															: "#333",
												}}
											>
												{value ?? "—"}
											</span>
										</div>
									))
								: (
										[
											[
												"Session key",
												serverStatus?.sessionKey,
											],
											[
												"Session",
												serverStatus?.sessionName,
											],
											["Track", serverStatus?.trackName],
											["Year", serverStatus?.year],
											[
												"Drivers",
												serverStatus?.driverCount ||
													null,
											],
											...(lastPoll
												? [["Last poll", lastPoll]]
												: []),
										] as [
											string,
											string | number | null | undefined,
										][]
									).map(([label, value]) => (
										<div key={label}>
											{label}:{" "}
											<span
												style={{
													color:
														value != null
															? "#aaa"
															: "#333",
												}}
											>
												{value ?? "—"}
											</span>
										</div>
									))}
						</div>
					</div>
				</Panel>
			</div>
		</div>
	);
}
