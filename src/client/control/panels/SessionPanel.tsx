import { useState } from "react";
import { clockRemainingMs } from "../../shared/clock";
import type {
	AppState,
	DeepPartial,
	RaceControlMessage,
	TrackStatus,
} from "../../shared/types";

function parseDurationToMs(s: string): number | null {
	const parts = s.trim().split(":");
	if (parts.length === 3) {
		const h = parseInt(parts[0] ?? "", 10);
		const m = parseInt(parts[1] ?? "", 10);
		const sec = parseInt(parts[2] ?? "", 10);
		if (!Number.isNaN(h) && !Number.isNaN(m) && !Number.isNaN(sec))
			return (h * 3600 + m * 60 + sec) * 1000;
	}
	if (parts.length === 2) {
		const m = parseInt(parts[0] ?? "", 10);
		const sec = parseInt(parts[1] ?? "", 10);
		if (!Number.isNaN(m) && !Number.isNaN(sec))
			return (m * 60 + sec) * 1000;
	}
	if (parts.length === 1) {
		const n = parseInt(parts[0] ?? "", 10);
		if (!Number.isNaN(n)) return n * 60 * 1000;
	}
	return null;
}

function formatMsToDisplay(ms: number): string {
	const total = Math.max(0, Math.floor(ms / 1000));
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	if (h > 0)
		return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
	return `${m}:${s.toString().padStart(2, "0")}`;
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
const btnBase = (
	active: boolean,
	bg = "#2a2a2a",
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

const FLAG_BUTTONS: { label: string; status: TrackStatus; bg: string }[] = [
	{ label: "GREEN", status: "green", bg: "#00A651" },
	{ label: "YELLOW", status: "yellow", bg: "#FFD700" },
	{ label: "FCY", status: "fcy", bg: "#FFD700" },
	{ label: "RED", status: "red", bg: "#CC0000" },
	{ label: "SC", status: "safety_car", bg: "#FF8800" },
	{ label: "END SC", status: "safety_car_ending", bg: "#FF8800" },
	{ label: "VSC", status: "vsc", bg: "#FF6600" },
	{ label: "END VSC", status: "vsc_ending", bg: "#FF8800" },
	{ label: "CHEQUERED", status: "chequered", bg: "#888" },
];

const RC_PRESETS = [
	"DRS ENABLED",
	"DRS DISABLED",
	"TRACK LIMITS WARNING",
	"TRACK LIMITS NOTED",
	"INVESTIGATION NOTED - INCIDENT DURING RACE",
	"NO FURTHER ACTION - INCIDENT DURING RACE",
	"TIME PENALTY - CAR",
	"DRIVE-THROUGH PENALTY - CAR",
	"BLACK FLAG - CAR",
	"MEDICAL CAR DEPLOYED",
	"DEBRIS ON TRACK",
	"CHEQUERED FLAG WILL BE SHOWN AT END OF NEXT LAP",
];

type Source = RaceControlMessage["source"];

export function SessionPanel({
	state,
	send,
}: {
	state: AppState;
	send: (p: DeepPartial<AppState>) => void;
}) {
	const [rcDraft, setRcDraft] = useState("");
	const [rcSource, setRcSource] = useState<Source>("race_control");
	const [clockInput, setClockInput] = useState("");
	const { session } = state;
	const isTimed = session.type === "timed";
	const clockRunning = session.clockStartedAt !== null;

	function startClock() {
		const ms = parseDurationToMs(clockInput) ?? session.clockTotalMs ?? 0;
		send({
			session: { clockStartedAt: Date.now(), clockTotalMs: ms },
		});
		setClockInput("");
	}

	function stopClock() {
		const remaining = clockRemainingMs(session);
		if (remaining !== null) {
			send({
				session: {
					clockStartedAt: null,
					clockTotalMs: remaining,
					timeRemaining: formatMsToDisplay(remaining),
				},
			});
		} else {
			send({ session: { clockStartedAt: null } });
		}
		setClockInput("");
	}

	function adjustClock(deltaMs: number) {
		if (clockRunning && session.clockStartedAt !== null) {
			send({
				session: {
					clockTotalMs: Math.max(
						0,
						(session.clockTotalMs ?? 0) + deltaMs,
					),
				},
			});
		} else {
			const current = session.clockTotalMs ?? 0;
			const next = Math.max(0, current + deltaMs);
			send({
				session: {
					clockTotalMs: next,
					timeRemaining: formatMsToDisplay(next),
				},
			});
		}
		setClockInput("");
	}

	function sendRC(text: string) {
		const cleaned = text.trim();
		if (!cleaned) return;
		const msg: RaceControlMessage = {
			id: `rc-${Date.now()}`,
			source: rcSource,
			message: cleaned.toUpperCase(),
			priority: "info",
			timestamp: Date.now(),
		};
		send({ raceControl: [...(state.raceControl ?? []).slice(-7), msg] });
	}

	function clearRC() {
		send({ raceControl: [] });
	}

	return (
		<div
			style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}
		>
			<div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
				<Panel title="Session">
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 8,
						}}
					>
						{/* Mode toggle: laps / timed */}
						<div style={{ display: "flex", gap: 6 }}>
							{(["laps", "timed"] as const).map((t) => (
								<button
									type="button"
									key={t}
									style={{
										...btnBase(session.type === t),
										flex: 1,
										fontSize: 11,
									}}
									onClick={() =>
										send({ session: { type: t } })
									}
								>
									{t.toUpperCase()}
								</button>
							))}
						</div>

						<input
							style={{ ...inp, width: "100%" }}
							value={session.name}
							onChange={(e) =>
								send({ session: { name: e.target.value } })
							}
							placeholder="Session name, e.g. BAHRAIN GRAND PRIX"
						/>

						{/* Segment label (Q1/Q2/Q3 or custom) */}
						<div
							style={{
								display: "flex",
								gap: 6,
								alignItems: "center",
							}}
						>
							<span
								style={{
									fontSize: 11,
									color: "#777",
									flexShrink: 0,
								}}
							>
								Segment
							</span>
							{(["Q1", "Q2", "Q3", null] as const).map((seg) => (
								<button
									type="button"
									key={String(seg)}
									style={{
										...btnBase(
											session.sessionSegment === seg,
										),
										fontSize: 10,
										padding: "4px 10px",
									}}
									onClick={() =>
										send({
											session: {
												sessionSegment: seg,
											},
										})
									}
								>
									{seg ?? "NONE"}
								</button>
							))}
						</div>

						{isTimed ? (
							<>
								{/* Clock input + start/stop */}
								<div
									style={{
										display: "flex",
										gap: 6,
										alignItems: "center",
									}}
								>
									<input
										style={{
											...inp,
											flex: 1,
											fontVariantNumeric: "tabular-nums",
											fontWeight: 700,
											fontSize: 15,
											color: clockRunning
												? "#FFD700"
												: "#ddd",
										}}
										value={
											clockRunning &&
											clockRemainingMs(session) !== null
												? formatMsToDisplay(
														clockRemainingMs(
															session,
														) as number,
													)
												: clockInput ||
													(session.clockTotalMs !==
													null
														? formatMsToDisplay(
																session.clockTotalMs,
															)
														: (session.timeRemaining ??
															""))
										}
										readOnly={clockRunning}
										onChange={(e) => {
											setClockInput(e.target.value);
											const ms = parseDurationToMs(
												e.target.value,
											);
											if (ms !== null)
												send({
													session: {
														clockTotalMs: ms,
														timeRemaining:
															e.target.value,
													},
												});
										}}
										placeholder="45:00"
									/>
									<button
										type="button"
										style={{
											...btnBase(
												clockRunning,
												"#1a2a1a",
												"#00cc44",
											),
											padding: "6px 12px",
											fontSize: 11,
										}}
										onClick={
											clockRunning
												? stopClock
												: startClock
										}
									>
										{clockRunning ? "STOP" : "START"}
									</button>
								</div>

								{/* Adjust buttons */}
								<div style={{ display: "flex", gap: 5 }}>
									{[
										{ label: "+10m", ms: 600000 },
										{ label: "+1m", ms: 60000 },
										{ label: "+10s", ms: 10000 },
										{ label: "−10s", ms: -10000 },
										{ label: "−1m", ms: -60000 },
										{ label: "−10m", ms: -600000 },
									].map(({ label, ms }) => (
										<button
											type="button"
											key={label}
											style={{
												...btnBase(false),
												flex: 1,
												fontSize: 9,
												padding: "4px 2px",
											}}
											onClick={() => adjustClock(ms)}
										>
											{label}
										</button>
									))}
								</div>

								{/* What the timed session ranks on: best lap
								    (practice/qualifying) or distance covered
								    (endurance race). */}
								<div
									style={{
										display: "flex",
										gap: 6,
										alignItems: "center",
									}}
								>
									<span
										style={{
											fontSize: 11,
											color: "#777",
											flexShrink: 0,
										}}
									>
										Ranked on
									</span>
									{(
										[
											{
												value: "laptime",
												label: "LAP TIME",
											},
											{
												value: "distance",
												label: "DISTANCE",
											},
										] as const
									).map(({ value, label }) => (
										<button
											type="button"
											key={value}
											style={{
												...btnBase(
													state.graphics.tower
														.timedRanking === value,
												),
												fontSize: 10,
												padding: "4px 9px",
											}}
											onClick={() =>
												send({
													graphics: {
														tower: {
															timedRanking: value,
														},
													},
												})
											}
										>
											{label}
										</button>
									))}
								</div>
							</>
						) : (
							<>
								{/* Lap counter */}
								<div
									style={{
										display: "flex",
										alignItems: "center",
										gap: 8,
									}}
								>
									<span
										style={{
											fontSize: 11,
											color: "#777",
											flexShrink: 0,
										}}
									>
										Lap
									</span>
									<button
										type="button"
										style={btnBase(false)}
										onClick={() =>
											send({
												session: {
													lap: Math.max(
														0,
														(session.lap ?? 0) - 1,
													),
												},
											})
										}
									>
										−
									</button>
									<input
										style={{
											...inp,
											width: 52,
											textAlign: "center",
											fontSize: 16,
											fontWeight: 700,
											padding: "3px 4px",
										}}
										value={session.lap ?? ""}
										type="number"
										onChange={(e) => {
											const n = parseInt(
												e.target.value,
												10,
											);
											if (!Number.isNaN(n))
												send({ session: { lap: n } });
										}}
									/>
									<button
										type="button"
										style={btnBase(false)}
										onClick={() =>
											send({
												session: {
													lap: Math.min(
														session.totalLaps ??
															999,
														(session.lap ?? 0) + 1,
													),
												},
											})
										}
									>
										+
									</button>
									<span
										style={{ fontSize: 11, color: "#555" }}
									>
										/
									</span>
									<input
										style={{
											...inp,
											width: 52,
											textAlign: "center",
										}}
										value={session.totalLaps ?? ""}
										type="number"
										onChange={(e) => {
											const n = parseInt(
												e.target.value,
												10,
											);
											if (!Number.isNaN(n))
												send({
													session: { totalLaps: n },
												});
										}}
									/>
									<button
										type="button"
										style={{
											...btnBase(
												!!session.isFinalLap,
												"#2a2a00",
												"#FFD700",
											),
											fontSize: 10,
											padding: "4px 8px",
										}}
										onClick={() =>
											send({
												session: {
													isFinalLap:
														!session.isFinalLap,
												},
											})
										}
									>
										FINAL LAP
									</button>
								</div>
							</>
						)}
					</div>
				</Panel>

				<Panel title="Track Status">
					<div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
						{FLAG_BUTTONS.map(({ label, status, bg }) => (
							<button
								type="button"
								key={status}
								style={{
									...btnBase(
										state.trackStatus === status,
										"#1a1a1a",
										bg,
									),
									color:
										state.trackStatus === status
											? status === "yellow" ||
												status === "fcy" ||
												status === "vsc" ||
												status === "vsc_ending" ||
												status.includes("safety")
												? "#111"
												: "#fff"
											: "#bbb",
								}}
								onClick={() => send({ trackStatus: status })}
							>
								{label}
							</button>
						))}
					</div>
				</Panel>
			</div>

			<Panel title="Race Control Messages">
				<div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
					{(
						[
							"race_control",
							"stewards",
							"race_director",
							"fia",
						] as Source[]
					).map((src) => (
						<button
							type="button"
							key={src}
							style={{
								...btnBase(
									rcSource === src,
									"#1a1a1a",
									"#4477ff",
								),
								fontSize: 10,
								padding: "4px 8px",
							}}
							onClick={() => setRcSource(src)}
						>
							{src.replace("_", " ").toUpperCase()}
						</button>
					))}
				</div>
				<div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
					<input
						style={{ ...inp, flex: 1, textTransform: "uppercase" }}
						value={rcDraft}
						onChange={(e) => setRcDraft(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Enter") {
								sendRC(rcDraft);
								setRcDraft("");
							}
						}}
						placeholder="Type message..."
					/>
					<button
						type="button"
						style={btnBase(false, "#1e2a4a", "#4477ff")}
						onClick={() => {
							sendRC(rcDraft);
							setRcDraft("");
						}}
					>
						SEND
					</button>
				</div>
				<div
					style={{
						display: "flex",
						gap: 6,
						alignItems: "center",
						marginBottom: 10,
						padding: "6px 10px",
						background: "#111",
						borderRadius: 4,
						border: "1px solid #222",
					}}
				>
					<div
						style={{
							flex: 1,
							fontSize: 11,
							color:
								state.raceControl.length > 0 ? "#ddd" : "#444",
							fontStyle:
								state.raceControl.length > 0
									? "normal"
									: "italic",
						}}
					>
						{state.raceControl.slice(-1)[0]?.message ??
							"No messages"}
					</div>
					<button
						type="button"
						style={{
							...btnBase(false, "#2a1a1a"),
							color: "#ff6666",
							padding: "3px 8px",
							fontSize: 10,
						}}
						onClick={clearRC}
					>
						CLR
					</button>
				</div>
				<div
					style={{
						fontSize: 10,
						color: "#444",
						letterSpacing: "0.1em",
						marginBottom: 6,
					}}
				>
					PRESETS
				</div>
				<div
					style={{
						display: "flex",
						flexDirection: "column",
						gap: 3,
						maxHeight: 260,
						overflowY: "auto",
					}}
				>
					{RC_PRESETS.map((msg) => (
						<button
							type="button"
							key={msg}
							style={
								{
									...inp,
									textAlign: "left",
									cursor: "pointer",
									fontSize: 11,
									background: "#1a1a1a",
									border: "1px solid #2a2a2a",
								} as React.CSSProperties
							}
							onClick={() => sendRC(msg)}
						>
							{msg}
						</button>
					))}
				</div>
			</Panel>
		</div>
	);
}
