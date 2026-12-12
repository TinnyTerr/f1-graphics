import { useRef, useState } from "react";
import {
	type BuilderDraft,
	importReplayToDraft,
} from "../../shared/replayBuilder";
import { decodeReplayAuto } from "../../shared/replayCodec";
import type { AppState, DeepPartial } from "../../shared/types";
import { ReplayBuilder } from "./ReplayBuilder";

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

async function apiCall(path: string, method: string, body?: unknown) {
	return fetch(`/api${path}`, {
		method,
		headers: { "Content-Type": "application/json" },
		body: body ? JSON.stringify(body) : undefined,
	});
}

export function ReplayPanel({
	state,
	send,
}: {
	state: AppState;
	send: (p: DeepPartial<AppState>) => void;
}) {
	const { replay } = state;
	const bug = state.graphics.replayBug;
	const fileRef = useRef<HTMLInputElement>(null);
	// Recorder/playback status is server-owned and arrives on the patch stream,
	// so it stays correct across reloads and across multiple operator windows.
	// Only genuinely local UI state lives here.
	const recording = replay.recording;
	const uploaded = replay.loaded;
	const speed = replay.speedMultiplier;
	const [seekMs, setSeekMs] = useState(0);
	const [status, setStatus] = useState<string>("");
	const [timingReferencePct, setTimingReferencePct] = useState(0);
	const [subTab, setSubTab] = useState<"playback" | "builder">("playback");
	const [builderDraft, setBuilderDraft] = useState<BuilderDraft | null>(null);

	async function editLoadedInBuilder() {
		try {
			const res = await fetch("/api/replay/export");
			if (!res.ok) {
				setStatus("No replay loaded to edit");
				return;
			}
			const buf = await res.arrayBuffer();
			const { schema } = await decodeReplayAuto(buf);
			setBuilderDraft(importReplayToDraft(schema));
			setSubTab("builder");
		} catch (e) {
			setStatus(`Failed to load into builder: ${String(e)}`);
		}
	}

	async function uploadFile(file: File) {
		try {
			const buf = await file.arrayBuffer();
			const res = await fetch("/api/replay", {
				method: "POST",
				headers: { "Content-Type": "application/octet-stream" },
				body: buf,
			});
			const body = (await res.json().catch(() => null)) as {
				warnings?: string[];
				issues?: string[];
				error?: string;
				format?: string;
				byteSize?: number;
				eventCount?: number;
			} | null;
			if (res.ok) {
				const warnings = body?.warnings ?? [];
				const kb = ((body?.byteSize ?? buf.byteLength) / 1024).toFixed(
					1,
				);
				const fmt = (body?.format ?? "f1r").toUpperCase();
				setStatus(
					warnings.length > 0
						? `Loaded ${fmt} (${kb} KB) with ${warnings.length} warning(s): ${warnings[0]}`
						: `Loaded ${fmt} (${kb} KB, ${body?.eventCount ?? 0} events)`,
				);
			} else {
				setStatus(
					`Upload failed: ${
						body?.issues?.join("; ") ??
						body?.error ??
						res.statusText
					}`,
				);
			}
		} catch (e) {
			setStatus(`Upload error: ${String(e)}`);
		}
	}

	async function startRecording() {
		const r = await apiCall("/replay/recording/start", "POST");
		if (r.ok) setStatus("Recording — capturing all state changes");
	}
	async function stopRecording() {
		const r = await apiCall("/replay/recording/stop", "POST");
		if (r.ok) setStatus("Recording stopped");
	}
	async function exportRecording() {
		const res = await fetch("/api/replay/recording/export");
		if (!res.ok) {
			setStatus("Nothing recorded yet");
			return;
		}
		const blob = await res.blob();
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download =
			res.headers
				.get("Content-Disposition")
				?.match(/filename="(.+)"/)?.[1] ?? `replay-${Date.now()}.f1r`;
		a.click();
		URL.revokeObjectURL(url);
		setStatus(
			`Replay exported (.f1r, ${(blob.size / 1024).toFixed(1)} KB)`,
		);
	}

	async function applySpeed(multiplier: number) {
		const r = await apiCall("/replay/speed", "POST", { multiplier });
		setStatus(r.ok ? `Speed ${multiplier}×` : "Error");
	}

	async function startReplay() {
		const r = await apiCall("/replay/start", "POST");
		setStatus(r.ok ? "Started" : `Error: ${r.statusText}`);
	}
	async function stopReplay() {
		const r = await apiCall("/replay/stop", "POST");
		setStatus(r.ok ? "Stopped" : `Error: ${r.statusText}`);
	}
	async function seekReplay() {
		const r = await apiCall("/replay/seek", "POST", { timeMs: seekMs });
		setStatus(r.ok ? `Seeked to ${seekMs}ms` : "Error");
	}
	async function applyTimingReference(frac: number | null) {
		const r = await apiCall("/replay/timing-reference", "POST", { frac });
		setStatus(
			r.ok
				? frac === null
					? "Lap timing reference reset to auto (0%)"
					: `Lap timing reference set to ${Math.round(frac * 100)}%`
				: "Error",
		);
	}

	return (
		<div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
			<div style={{ display: "flex", gap: 6 }}>
				<button
					type="button"
					style={btn(subTab === "playback", "#1a1a1f", "#fff")}
					onClick={() => setSubTab("playback")}
				>
					PLAYBACK & RECORDING
				</button>
				<button
					type="button"
					style={btn(subTab === "builder", "#1a1a1f", "#E8002D")}
					onClick={() => setSubTab("builder")}
				>
					REPLAY BUILDER
				</button>
			</div>

			{subTab === "builder" ? (
				<ReplayBuilder liveState={state} externalDraft={builderDraft} />
			) : (
				<div
					style={{
						display: "grid",
						gridTemplateColumns: "1fr 1fr",
						gap: 12,
					}}
				>
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 12,
						}}
					>
						<Panel title="Record Session">
							<div
								style={{
									fontSize: 10,
									color: "#555",
									marginBottom: 8,
								}}
							>
								Records every state change globally — all
								connectors and operator actions — with a full
								initial-state snapshot.
							</div>
							<div
								style={{
									display: "flex",
									gap: 6,
									alignItems: "center",
								}}
							>
								{!recording ? (
									<button
										type="button"
										style={btn(false, "#1a2a1a", "#00C853")}
										onClick={startRecording}
									>
										● REC
									</button>
								) : (
									<button
										type="button"
										style={btn(false, "#2a1a1a", "#CC0000")}
										onClick={stopRecording}
									>
										■ STOP
									</button>
								)}
								<button
									type="button"
									style={btn(false, "#1e2a4a", "#4477ff")}
									onClick={exportRecording}
								>
									↓ EXPORT
								</button>
								<span
									style={{
										fontSize: 11,
										color: recording ? "#CC0000" : "#555",
									}}
								>
									{recording ? "RECORDING" : "IDLE"}
								</span>
							</div>
						</Panel>

						<Panel title="Replay File">
							<div
								style={{
									display: "flex",
									gap: 6,
									marginBottom: 10,
								}}
							>
								<button
									type="button"
									style={btn(false, "#1e2a4a", "#4477ff")}
									onClick={() => fileRef.current?.click()}
								>
									UPLOAD REPLAY (.F1R / .JSON)
								</button>
								<input
									ref={fileRef}
									type="file"
									accept=".f1r,.f1replay,.bin,.json"
									style={{ display: "none" }}
									onChange={(e) => {
										if (e.target.files?.[0])
											uploadFile(e.target.files[0]);
										e.target.value = "";
									}}
								/>
							</div>
							{uploaded && (
								<div
									style={{
										padding: "6px 10px",
										background: "#111",
										borderRadius: 4,
										fontSize: 11,
										color: "#00C853",
										marginBottom: 8,
									}}
								>
									Schema ready
								</div>
							)}
							<div style={{ display: "flex", gap: 6 }}>
								<button
									type="button"
									style={btn(
										!replay.playing,
										"#1e2a1a",
										"#00C853",
									)}
									onClick={startReplay}
									disabled={!uploaded}
								>
									START
								</button>
								<button
									type="button"
									style={btn(false, "#2a1a1a", "#CC0000")}
									onClick={stopReplay}
								>
									STOP
								</button>
								<button
									type="button"
									style={btn(false, "#1e2a4a", "#4477ff")}
									onClick={editLoadedInBuilder}
									disabled={!uploaded}
								>
									EDIT IN BUILDER
								</button>
							</div>
						</Panel>

						<Panel title="Speed Multiplier">
							<div
								style={{
									display: "flex",
									gap: 6,
									flexWrap: "wrap",
									marginBottom: 8,
								}}
							>
								{[0.25, 0.5, 1, 2, 4, 8].map((s) => (
									<button
										type="button"
										key={s}
										style={{
											...btn(
												speed === s,
												"#252525",
												"#4488ff",
											),
											padding: "4px 10px",
											fontSize: 11,
										}}
										onClick={() => applySpeed(s)}
									>
										{s}×
									</button>
								))}
							</div>
							<div style={{ display: "flex", gap: 8 }}>
								<input
									style={{ ...inp, flex: 1 }}
									type="number"
									min={0.1}
									step={0.1}
									value={speed}
									onChange={(e) => {
										const next = parseFloat(e.target.value);
										if (Number.isFinite(next) && next > 0)
											applySpeed(next);
									}}
								/>
								<button
									type="button"
									style={btn(false, "#1e2a4a", "#4477ff")}
									onClick={() => applySpeed(speed)}
								>
									APPLY
								</button>
							</div>
						</Panel>

						<Panel title="Seek">
							<div
								style={{
									display: "flex",
									gap: 8,
									alignItems: "center",
									marginBottom: 8,
								}}
							>
								<input
									style={{ ...inp, flex: 1 }}
									type="number"
									min={0}
									value={seekMs}
									onChange={(e) =>
										setSeekMs(
											parseInt(e.target.value, 10) || 0,
										)
									}
									placeholder="Time (ms)"
								/>
								<button
									type="button"
									style={btn(false, "#1e2a4a", "#4477ff")}
									onClick={seekReplay}
								>
									SEEK
								</button>
							</div>
							<div style={{ fontSize: 10, color: "#555" }}>
								Enter time in milliseconds from replay start
							</div>
						</Panel>

						<Panel title="Lap Timing">
							<div
								style={{
									fontSize: 10,
									color: "#555",
									marginBottom: 8,
								}}
							>
								Derives lap times from car track-position
								crossings instead of trusting the connector's
								recorded lastLap — like a trackside timing loop.
								Reference point as % of the lap; 0%
								(start/finish) is the auto default.
							</div>
							<div style={{ display: "flex", gap: 8 }}>
								<input
									style={{ ...inp, flex: 1 }}
									type="number"
									min={0}
									max={100}
									step={1}
									value={timingReferencePct}
									onChange={(e) =>
										setTimingReferencePct(
											parseFloat(e.target.value) || 0,
										)
									}
								/>
								<button
									type="button"
									style={btn(false, "#1e2a4a", "#4477ff")}
									onClick={() =>
										applyTimingReference(
											timingReferencePct / 100,
										)
									}
								>
									APPLY
								</button>
								<button
									type="button"
									style={btn(false)}
									onClick={() => {
										setTimingReferencePct(0);
										applyTimingReference(null);
									}}
								>
									RESET
								</button>
							</div>
						</Panel>
					</div>

					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 12,
						}}
					>
						{/* The on-air REPLAY bug — a graphic the operator raises when
				    replay footage is on the programme feed. Independent of the
				    playback engine below. */}
						<Panel title="Replay Overlay (on-air bug)">
							<div
								style={{
									display: "flex",
									gap: 6,
									flexDirection: "column",
								}}
							>
								<div style={{ display: "flex", gap: 6 }}>
									<button
										type="button"
										style={btn(
											bug.visible,
											"#1a1a1a",
											"#fff",
										)}
										onClick={() =>
											send({
												graphics: {
													replayBug: {
														visible: !bug.visible,
													},
												},
											})
										}
									>
										{bug.visible ? "ON AIR" : "OFF AIR"}
									</button>
								</div>
								<div>
									<div
										style={{
											fontSize: 9,
											color: "#555",
											letterSpacing: "0.12em",
											marginBottom: 3,
										}}
									>
										LABEL
									</div>
									<input
										style={{ ...inp, width: "100%" }}
										value={bug.label}
										onChange={(e) =>
											send({
												graphics: {
													replayBug: {
														label: e.target.value,
													},
												},
											})
										}
										placeholder="REPLAY"
									/>
								</div>
								<div>
									<div
										style={{
											fontSize: 9,
											color: "#555",
											letterSpacing: "0.12em",
											marginBottom: 3,
										}}
									>
										SUB-LABEL
									</div>
									<input
										style={{ ...inp, width: "100%" }}
										value={bug.subLabel ?? ""}
										onChange={(e) =>
											send({
												graphics: {
													replayBug: {
														subLabel:
															e.target.value ||
															null,
													},
												},
											})
										}
										placeholder="LAP 23, TURN 4 INCIDENT…"
									/>
								</div>
								<button
									type="button"
									style={btn(
										state.graphics.livePiP,
										"#1a1a1a",
										"#4488ff",
									)}
									onClick={() =>
										send({
											graphics: {
												livePiP:
													!state.graphics.livePiP,
											},
										})
									}
								>
									{state.graphics.livePiP
										? "PiP ON"
										: "PiP OFF"}
								</button>
							</div>
						</Panel>

						<Panel title="Status">
							<div
								style={{
									fontSize: 12,
									color: "#ddd",
									marginBottom: 6,
								}}
							>
								<div>
									Playing:{" "}
									<span
										style={{
											color: replay.playing
												? "#00C853"
												: "#555",
										}}
									>
										{replay.playing ? "YES" : "NO"}
									</span>
								</div>
								<div>
									On-air bug:{" "}
									<span
										style={{
											color: bug.visible
												? "#00C853"
												: "#555",
										}}
									>
										{bug.visible ? "SHOWN" : "HIDDEN"}
									</span>
								</div>
								<div>
									Speed:{" "}
									<span style={{ color: "#fff" }}>
										{replay.speedMultiplier}×
									</span>
								</div>
								<div>
									Time:{" "}
									<span
										style={{
											fontVariantNumeric: "tabular-nums",
											color: "#fff",
										}}
									>
										{(replay.currentTimeMs / 1000).toFixed(
											2,
										)}
										s
									</span>
								</div>
							</div>
							{status && (
								<div
									style={{
										padding: "6px 10px",
										background: "#111",
										borderRadius: 4,
										fontSize: 11,
										color: "#aaa",
										marginTop: 8,
									}}
								>
									{status}
								</div>
							)}
						</Panel>
					</div>
				</div>
			)}
		</div>
	);
}
