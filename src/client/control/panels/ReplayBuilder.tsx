import { useMemo, useRef, useState } from "react";
import {
	type BuilderAction,
	type BuilderDraft,
	compileBuilderDraft,
	createDraftFromLiveState,
	createPresetDraft,
	formatBuilderTime,
	importReplayToDraft,
	uid,
} from "../../shared/replayBuilder";
import { decodeReplayAuto, encodeReplayBinary } from "../../shared/replayCodec";
import type {
	AppState,
	DriverStatus,
	GraphicEvent,
	GraphicsTheme,
	LowerThirdConfig,
	RaceControlMessage,
	Series,
	TowerMode,
	TrackStatus,
	TyreCompound,
} from "../../shared/types";
import { btn, btnSmall, FONT, inp, Panel } from "../ui";

const FLAGS: TrackStatus[] = [
	"green",
	"yellow",
	"fcy",
	"vsc",
	"vsc_ending",
	"safety_car",
	"safety_car_ending",
	"red",
	"chequered",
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

const TYRES: TyreCompound[] = ["soft", "medium", "hard", "inter", "wet"];

const DRIVER_STATUSES: DriverStatus[] = [
	"racing",
	"pit_in",
	"pit_out",
	"out",
	"dnf",
	"dns",
	"dsq",
];

const ACTION_KINDS: { value: BuilderAction["kind"]; label: string }[] = [
	{ value: "flag", label: "Track Flag" },
	{ value: "overtake", label: "Overtake" },
	{ value: "lap", label: "Lap Change" },
	{ value: "driver_patch", label: "Driver Update" },
	{ value: "tower_mode", label: "Tower Mode" },
	{ value: "lower_third", label: "Lower Third" },
	{ value: "race_control", label: "Race Control" },
	{ value: "graphic_event", label: "Popout / Fastest Lap" },
	{ value: "replay_bug", label: "Replay Bug" },
];

const ACTION_COLOUR: Record<BuilderAction["kind"], string> = {
	flag: "#FFD600",
	overtake: "#E8002D",
	lap: "#47D832",
	driver_patch: "#38BDF8",
	tower_mode: "#60A5FA",
	lower_third: "#818CF8",
	race_control: "#F59E0B",
	graphic_event: "#C084FC",
	replay_bug: "#FB7185",
	raw_patch: "#9CA3AF",
};

function describeAction(a: BuilderAction): string {
	switch (a.kind) {
		case "flag":
			return `Flag → ${a.flag.replace("_", " ").toUpperCase()}`;
		case "lap":
			return `Lap ${a.lap}${a.isFinalLap ? " (FINAL)" : ""}`;
		case "overtake":
			return `${a.driverCode} overtakes ${a.targetCode}${a.turn ? ` @ ${a.turn}` : ""}${a.emitPopout ? " + popout" : ""}`;
		case "driver_patch": {
			const parts: string[] = [];
			if (a.tyre) parts.push(`tyre:${a.tyre}`);
			if (a.status) parts.push(`status:${a.status}`);
			if (a.isFastestLap) parts.push(`FL ${a.fastestLap ?? ""}`);
			if (a.inFight !== undefined)
				parts.push(a.inFight ? `fight:${a.inFight}` : "clear fight");
			if (a.gap) parts.push(`gap:${a.gap}`);
			if (a.penalty) parts.push(`pen:${a.penalty}`);
			return `${a.driverCode}: ${parts.join(", ") || "update"}`;
		}
		case "tower_mode":
			return `Tower → ${a.mode.toUpperCase()}`;
		case "lower_third":
			return a.ltType === "hide"
				? "Hide Lower Third"
				: `Lower Third (${a.ltType}): ${a.drivers.join(", ") || "podium"}`;
		case "race_control":
			return a.action === "clear"
				? "Clear Race Control"
				: `RC [${a.priority ?? "info"}]: ${a.message ?? ""}`;
		case "replay_bug":
			return a.visible
				? `Replay Bug ON (${a.label ?? "REPLAY"})`
				: "Replay Bug OFF";
		case "graphic_event":
			return `Event: ${a.event.kind} (${a.event.driver})`;
		case "raw_patch":
			return `Patch: ${Object.keys(a.patch).join(", ")}`;
	}
}

export function ReplayBuilder({
	liveState,
	externalDraft,
}: {
	liveState: AppState;
	externalDraft?: BuilderDraft | null;
}) {
	const [draft, setDraft] = useState<BuilderDraft>(
		() => externalDraft ?? createPresetDraft("f1-battle"),
	);
	const [status, setStatus] = useState("");
	const [editingId, setEditingId] = useState<string | null>(null);
	const fileRef = useRef<HTMLInputElement>(null);

	// Composer state
	const [timeSec, setTimeSec] = useState(2);
	const [kind, setKind] = useState<BuilderAction["kind"]>("flag");

	// Per-kind composer fields
	const [flagVal, setFlagVal] = useState<TrackStatus>("safety_car");
	const [lapVal, setLapVal] = useState(8);
	const [isFinalLap, setIsFinalLap] = useState(false);
	const [overtakeDriver, setOvertakeDriver] = useState(
		draft.drivers[1]?.code ?? "HAM",
	);
	const [overtakeTarget, setOvertakeTarget] = useState(
		draft.drivers[0]?.code ?? "VER",
	);
	const [overtakePopout, setOvertakePopout] = useState(true);
	const [overtakeTurn, setOvertakeTurn] = useState("TURN 1");

	const [patchDriver, setPatchDriver] = useState(
		draft.drivers[0]?.code ?? "VER",
	);
	const [patchGap, setPatchGap] = useState("");
	const [patchInterval, setPatchInterval] = useState("");
	const [patchTyre, setPatchTyre] = useState<TyreCompound | "">("");
	const [patchStatus, setPatchStatus] = useState<DriverStatus | "">("");
	const [patchFastestTime, setPatchFastestTime] = useState("1:17.842");
	const [patchIsFastest, setPatchIsFastest] = useState(false);
	const [patchFight, setPatchFight] = useState("");
	const [patchPenalty, setPatchPenalty] = useState("");

	const [towerModeVal, setTowerModeVal] = useState<TowerMode>("positions");
	const [ltType, setLtType] = useState<LowerThirdConfig["type"] | "hide">(
		"simple",
	);
	const [ltDrivers, setLtDrivers] = useState("HAM");

	const [rcAction, setRcAction] = useState<"show" | "clear">("show");
	const [rcSource, setRcSource] =
		useState<RaceControlMessage["source"]>("race_control");
	const [rcPriority, setRcPriority] =
		useState<RaceControlMessage["priority"]>("warning");
	const [rcMessage, setRcMessage] = useState(
		"DRIVERS TO FOLLOW SAFETY CAR, NO OVERTAKING",
	);

	const [bugVisible, setBugVisible] = useState(true);
	const [bugLabel, setBugLabel] = useState("REPLAY");
	const [bugSubLabel, setBugSubLabel] = useState("TURN 2");

	const [geKind, setGeKind] = useState<GraphicEvent["kind"]>("fastest_lap");
	const [geDriver, setGeDriver] = useState(draft.drivers[0]?.code ?? "VER");
	const [geTime, setGeTime] = useState("1:17.842");
	const [geText, setGeText] = useState("Box this lap, box!");

	const sortedActions = useMemo(
		() => [...draft.actions].sort((a, b) => a.timeMs - b.timeMs),
		[draft.actions],
	);

	const driverCodes = useMemo(
		() => draft.drivers.map((d) => d.code),
		[draft.drivers],
	);

	function buildActionFromComposer(id: string): BuilderAction {
		const timeMs = Math.max(0, Math.round(timeSec * 1000));
		switch (kind) {
			case "flag":
				return { id, timeMs, kind: "flag", flag: flagVal };
			case "lap":
				return {
					id,
					timeMs,
					kind: "lap",
					lap: lapVal,
					isFinalLap,
				};
			case "overtake":
				return {
					id,
					timeMs,
					kind: "overtake",
					driverCode: overtakeDriver,
					targetCode: overtakeTarget,
					emitPopout: overtakePopout,
					turn: overtakeTurn.trim() || undefined,
				};
			case "driver_patch":
				return {
					id,
					timeMs,
					kind: "driver_patch",
					driverCode: patchDriver,
					...(patchGap.trim() ? { gap: patchGap.trim() } : {}),
					...(patchInterval.trim()
						? { interval: patchInterval.trim() }
						: {}),
					...(patchTyre ? { tyre: patchTyre } : {}),
					...(patchStatus ? { status: patchStatus } : {}),
					...(patchIsFastest
						? {
								isFastestLap: true,
								fastestLap:
									patchFastestTime.trim() || "1:18.000",
							}
						: {}),
					...(patchFight.trim() === "-"
						? { inFight: null }
						: patchFight.trim()
							? { inFight: patchFight.trim() }
							: {}),
					...(patchPenalty.trim()
						? { penalty: patchPenalty.trim() }
						: {}),
				};
			case "tower_mode":
				return { id, timeMs, kind: "tower_mode", mode: towerModeVal };
			case "lower_third":
				return {
					id,
					timeMs,
					kind: "lower_third",
					ltType,
					drivers: ltDrivers
						.split(/[,\s]+/)
						.map((s) => s.trim().toUpperCase())
						.filter(Boolean),
				};
			case "race_control":
				return {
					id,
					timeMs,
					kind: "race_control",
					action: rcAction,
					source: rcSource,
					priority: rcPriority,
					message: rcMessage,
				};
			case "replay_bug":
				return {
					id,
					timeMs,
					kind: "replay_bug",
					visible: bugVisible,
					label: bugLabel.trim() || "REPLAY",
					subLabel: bugSubLabel.trim() || undefined,
				};
			case "graphic_event": {
				let event: GraphicEvent;
				switch (geKind) {
					case "fastest_lap":
						event = {
							kind: "fastest_lap",
							driver: geDriver,
							time: geTime,
							prev: "1:18.500",
						};
						break;
					case "pit_in":
						event = { kind: "pit_in", driver: geDriver };
						break;
					case "pit_out":
						event = {
							kind: "pit_out",
							driver: geDriver,
							stopTime: "2.4s",
							tyre: "soft",
							isNew: true,
						};
						break;
					case "radio":
						event = {
							kind: "radio",
							driver: geDriver,
							duration: 5000,
							text: geText,
						};
						break;
					case "dnf":
						event = {
							kind: "dnf",
							driver: geDriver,
							reason: geText || "Mechanical",
						};
						break;
					case "penalty":
						event = {
							kind: "penalty",
							driver: geDriver,
							penalty: geTime || "5s",
						};
						break;
					case "sector_purple":
						event = {
							kind: "sector_purple",
							driver: geDriver,
							sector: 1,
						};
						break;
					default:
						event = {
							kind: "overtake",
							driver: geDriver,
							newPosition: 1,
						};
						break;
				}
				return { id, timeMs, kind: "graphic_event", event };
			}
			default:
				return { id, timeMs, kind: "flag", flag: flagVal };
		}
	}

	function commitComposer() {
		const next = buildActionFromComposer(editingId ?? uid());
		setDraft((d) => ({
			...d,
			actions: editingId
				? d.actions.map((a) => (a.id === editingId ? next : a))
				: [...d.actions, next],
		}));
		setEditingId(null);
		setStatus(
			`${editingId ? "Updated" : "Added"} @ ${formatBuilderTime(next.timeMs)}`,
		);
	}

	function loadActionIntoComposer(a: BuilderAction) {
		setEditingId(a.id);
		setTimeSec(Number((a.timeMs / 1000).toFixed(2)));
		if (a.kind === "raw_patch") return;
		setKind(a.kind);
		switch (a.kind) {
			case "flag":
				setFlagVal(a.flag);
				break;
			case "lap":
				setLapVal(a.lap);
				setIsFinalLap(Boolean(a.isFinalLap));
				break;
			case "overtake":
				setOvertakeDriver(a.driverCode);
				setOvertakeTarget(a.targetCode);
				setOvertakePopout(a.emitPopout);
				setOvertakeTurn(a.turn ?? "");
				break;
			case "driver_patch":
				setPatchDriver(a.driverCode);
				setPatchGap(a.gap ?? "");
				setPatchInterval(a.interval ?? "");
				setPatchTyre(a.tyre ?? "");
				setPatchStatus(a.status ?? "");
				setPatchIsFastest(Boolean(a.isFastestLap));
				setPatchFastestTime(a.fastestLap ?? "1:17.842");
				setPatchFight(a.inFight === null ? "-" : (a.inFight ?? ""));
				setPatchPenalty(a.penalty ?? "");
				break;
			case "tower_mode":
				setTowerModeVal(a.mode);
				break;
			case "lower_third":
				setLtType(a.ltType);
				setLtDrivers(a.drivers.join(", "));
				break;
			case "race_control":
				setRcAction(a.action);
				setRcSource(a.source ?? "race_control");
				setRcPriority(a.priority ?? "warning");
				setRcMessage(a.message ?? "");
				break;
			case "replay_bug":
				setBugVisible(a.visible);
				setBugLabel(a.label ?? "REPLAY");
				setBugSubLabel(a.subLabel ?? "");
				break;
			case "graphic_event":
				setGeKind(a.event.kind);
				setGeDriver(a.event.driver);
				if ("time" in a.event) setGeTime(a.event.time);
				if ("text" in a.event && a.event.text) setGeText(a.event.text);
				break;
		}
	}

	async function uploadAndPlay(autoPlay: boolean) {
		try {
			const schema = compileBuilderDraft(draft);
			const bytes = await encodeReplayBinary(schema);
			const res = await fetch("/api/replay", {
				method: "POST",
				headers: { "Content-Type": "application/octet-stream" },
				body: new Uint8Array(bytes),
			});
			if (!res.ok) {
				setStatus(`Upload failed: ${await res.text()}`);
				return;
			}
			if (autoPlay) {
				const startRes = await fetch("/api/replay/start", {
					method: "POST",
				});
				if (!startRes.ok) {
					setStatus(`Start failed: ${startRes.statusText}`);
					return;
				}
			}
			const kb = (bytes.length / 1024).toFixed(1);
			setStatus(
				autoPlay
					? `Playing manual replay (${kb} KB .f1r, ${schema.events?.length ?? 0} events)`
					: `Loaded into replay engine (${kb} KB .f1r)`,
			);
		} catch (e) {
			setStatus(`Error: ${String(e)}`);
		}
	}

	async function exportBinary() {
		try {
			const schema = compileBuilderDraft(draft);
			const bytes = await encodeReplayBinary(schema);
			const blob = new Blob([new Uint8Array(bytes)], {
				type: "application/octet-stream",
			});
			const url = URL.createObjectURL(blob);
			const slug = (draft.sessionName || "manual")
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, "-")
				.replace(/^-|-$/g, "");
			const a = document.createElement("a");
			a.href = url;
			a.download = `${slug || "manual-replay"}.f1r`;
			a.click();
			URL.revokeObjectURL(url);
			setStatus(
				`Exported ${a.download} (${(bytes.length / 1024).toFixed(1)} KB)`,
			);
		} catch (e) {
			setStatus(`Export error: ${String(e)}`);
		}
	}

	async function handleImport(file: File) {
		try {
			const buf = await file.arrayBuffer();
			const { schema, format } = await decodeReplayAuto(buf);
			setDraft(importReplayToDraft(schema));
			setEditingId(null);
			setStatus(
				`Imported ${format.toUpperCase()} (${schema.events?.length ?? 0} events)`,
			);
		} catch (e) {
			setStatus(`Import error: ${String(e)}`);
		}
	}

	function moveDriver(idx: number, dir: -1 | 1) {
		const target = idx + dir;
		if (target < 0 || target >= draft.drivers.length) return;
		setDraft((d) => {
			const next = [...d.drivers];
			const a = next[idx];
			const b = next[target];
			if (!a || !b) return d;
			next[idx] = { ...b, position: idx + 1 };
			next[target] = { ...a, position: target + 1 };
			return { ...d, drivers: next };
		});
	}

	function addDriver() {
		setDraft((d) => {
			const pos = d.drivers.length + 1;
			return {
				...d,
				drivers: [
					...d.drivers,
					{
						position: pos,
						code: `D${String(pos).padStart(2, "0")}`,
						number: 50 + pos,
						firstName: "Driver",
						lastName: `Car ${pos}`,
						teamName: "Privateer",
						teamColour: "#888899",
						tyre: "medium",
						tyreAge: 0,
						gap:
							pos === 1 ? "LEADER" : `+${(pos * 1.5).toFixed(3)}`,
						interval: pos === 1 ? "---" : "+1.500",
						status: "racing",
					},
				],
			};
		});
	}

	return (
		<div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
			{/* Top Action Bar */}
			<div
				style={{
					display: "flex",
					flexWrap: "wrap",
					gap: 6,
					alignItems: "center",
					background: "#16161b",
					padding: "10px 12px",
					borderRadius: 8,
					border: "1px solid #26262e",
				}}
			>
				<button
					type="button"
					style={btn(false, "#1e2a4a", "#4477ff")}
					onClick={() => {
						setDraft(createDraftFromLiveState(liveState));
						setEditingId(null);
						setStatus("Seeded grid & session from live state");
					}}
				>
					SEED FROM LIVE
				</button>
				<button
					type="button"
					style={btn(false, "#222", "#fff")}
					onClick={() => {
						setDraft(createPresetDraft("f1-battle"));
						setEditingId(null);
						setStatus("Loaded F1 Battle preset");
					}}
				>
					PRESET: BATTLE
				</button>
				<button
					type="button"
					style={btn(false, "#222", "#fff")}
					onClick={() => {
						setDraft(createPresetDraft("sc-restart"));
						setEditingId(null);
						setStatus("Loaded Safety Car Restart preset");
					}}
				>
					PRESET: SC RESTART
				</button>
				<button
					type="button"
					style={btn(false, "#222", "#fff")}
					onClick={() => fileRef.current?.click()}
				>
					IMPORT .F1R
				</button>
				<input
					ref={fileRef}
					type="file"
					accept=".f1r,.f1replay,.bin,.json"
					style={{ display: "none" }}
					onChange={(e) => {
						if (e.target.files?.[0])
							handleImport(e.target.files[0]);
						e.target.value = "";
					}}
				/>

				<div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
					<button
						type="button"
						style={btn(false, "#24242c", "#fff")}
						onClick={() => uploadAndPlay(false)}
					>
						LOAD ONLY
					</button>
					<button
						type="button"
						style={btn(true, "#103318", "#00C853")}
						onClick={() => uploadAndPlay(true)}
					>
						▶ LOAD & PLAY
					</button>
					<button
						type="button"
						style={btn(false, "#1e2a4a", "#4477ff")}
						onClick={exportBinary}
					>
						↓ EXPORT .F1R
					</button>
				</div>
			</div>

			{status && (
				<div
					style={{
						padding: "6px 12px",
						background: "#141418",
						border: "1px solid #2a2a34",
						borderRadius: 5,
						fontSize: 11,
						color: "#CBD2E0",
						fontFamily: FONT,
					}}
				>
					{status}
				</div>
			)}

			<div
				style={{
					display: "grid",
					gridTemplateColumns: "1fr 1.15fr",
					gap: 12,
					alignItems: "start",
				}}
			>
				{/* Left column: Session Setup + Starting Grid */}
				<div
					style={{
						display: "flex",
						flexDirection: "column",
						gap: 12,
					}}
				>
					<Panel title="Session & Initial State">
						<div
							style={{
								display: "grid",
								gridTemplateColumns: "1fr 1fr",
								gap: 8,
							}}
						>
							<label style={lblStyle}>
								SESSION NAME
								<input
									style={inp}
									value={draft.sessionName}
									onChange={(e) =>
										setDraft((d) => ({
											...d,
											sessionName: e.target.value,
										}))
									}
								/>
							</label>
							<label style={lblStyle}>
								THEME / SERIES
								<div style={{ display: "flex", gap: 4 }}>
									<select
										style={{ ...inp, flex: 1 }}
										value={draft.theme}
										onChange={(e) =>
											setDraft((d) => ({
												...d,
												theme: e.target
													.value as GraphicsTheme,
											}))
										}
									>
										<option value="f1-2021">
											2021 F1 ERA
										</option>
										<option value="apex">
											APEX MODERN
										</option>
									</select>
									<select
										style={{ ...inp, width: 64 }}
										value={draft.series}
										onChange={(e) =>
											setDraft((d) => ({
												...d,
												series: e.target
													.value as Series,
											}))
										}
									>
										<option value="F1">F1</option>
										<option value="F2">F2</option>
										<option value="F3">F3</option>
									</select>
								</div>
							</label>
							<label style={lblStyle}>
								TYPE / DURATION (S)
								<div style={{ display: "flex", gap: 4 }}>
									<select
										style={{ ...inp, flex: 1 }}
										value={draft.sessionType}
										onChange={(e) =>
											setDraft((d) => ({
												...d,
												sessionType: e.target.value as
													| "laps"
													| "timed",
											}))
										}
									>
										<option value="laps">LAPS</option>
										<option value="timed">TIMED</option>
									</select>
									<input
										style={{ ...inp, width: 64 }}
										type="number"
										min={5}
										value={draft.durationSec}
										onChange={(e) =>
											setDraft((d) => ({
												...d,
												durationSec:
													parseInt(
														e.target.value,
														10,
													) || 20,
											}))
										}
									/>
								</div>
							</label>
							{draft.sessionType === "laps" ? (
								<label style={lblStyle}>
									START LAP / TOTAL
									<div style={{ display: "flex", gap: 4 }}>
										<input
											style={{ ...inp, flex: 1 }}
											type="number"
											min={1}
											value={draft.lap}
											onChange={(e) =>
												setDraft((d) => ({
													...d,
													lap:
														parseInt(
															e.target.value,
															10,
														) || 1,
												}))
											}
										/>
										<input
											style={{ ...inp, flex: 1 }}
											type="number"
											min={1}
											value={draft.totalLaps}
											onChange={(e) =>
												setDraft((d) => ({
													...d,
													totalLaps:
														parseInt(
															e.target.value,
															10,
														) || 50,
												}))
											}
										/>
									</div>
								</label>
							) : (
								<label style={lblStyle}>
									CLOCK REMAINING (S)
									<input
										style={inp}
										type="number"
										min={0}
										value={draft.clockRemainingSec}
										onChange={(e) =>
											setDraft((d) => ({
												...d,
												clockRemainingSec:
													parseInt(
														e.target.value,
														10,
													) || 0,
											}))
										}
									/>
								</label>
							)}
							<label style={lblStyle}>
								INITIAL FLAG
								<select
									style={inp}
									value={draft.trackStatus}
									onChange={(e) =>
										setDraft((d) => ({
											...d,
											trackStatus: e.target
												.value as TrackStatus,
										}))
									}
								>
									{FLAGS.map((f) => (
										<option key={f} value={f}>
											{f.toUpperCase()}
										</option>
									))}
								</select>
							</label>
							<label style={lblStyle}>
								INITIAL TOWER MODE
								<select
									style={inp}
									value={draft.towerMode}
									onChange={(e) =>
										setDraft((d) => ({
											...d,
											towerMode: e.target
												.value as TowerMode,
										}))
									}
								>
									{TOWER_MODES.map((m) => (
										<option key={m} value={m}>
											{m.toUpperCase()}
										</option>
									))}
								</select>
							</label>
						</div>
					</Panel>

					<Panel
						title={`Starting Grid (${draft.drivers.length} Cars)`}
					>
						<div
							style={{
								display: "flex",
								flexDirection: "column",
								gap: 4,
								maxHeight: 360,
								overflowY: "auto",
								marginBottom: 8,
							}}
						>
							{draft.drivers.map((drv, idx) => (
								<div
									key={`pos-${drv.position}`}
									style={{
										display: "grid",
										gridTemplateColumns:
											"24px 46px 38px 1fr 28px 66px 64px 42px 22px",
										gap: 4,
										alignItems: "center",
										background: "#131317",
										padding: "4px 6px",
										borderRadius: 4,
										border: "1px solid #222229",
									}}
								>
									<span
										style={{
											fontSize: 11,
											fontWeight: 800,
											color: "#fff",
											textAlign: "center",
										}}
									>
										P{drv.position}
									</span>
									<input
										style={{ ...inp, padding: "3px 4px" }}
										value={drv.code}
										maxLength={4}
										onChange={(e) =>
											setDraft((d) => ({
												...d,
												drivers: d.drivers.map(
													(x, i) =>
														i === idx
															? {
																	...x,
																	code: e.target.value.toUpperCase(),
																}
															: x,
												),
											}))
										}
									/>
									<input
										style={{ ...inp, padding: "3px 4px" }}
										type="number"
										value={drv.number}
										onChange={(e) =>
											setDraft((d) => ({
												...d,
												drivers: d.drivers.map(
													(x, i) =>
														i === idx
															? {
																	...x,
																	number:
																		parseInt(
																			e
																				.target
																				.value,
																			10,
																		) || 0,
																}
															: x,
												),
											}))
										}
									/>
									<input
										style={{ ...inp, padding: "3px 5px" }}
										value={drv.lastName}
										placeholder="Surname"
										onChange={(e) =>
											setDraft((d) => ({
												...d,
												drivers: d.drivers.map(
													(x, i) =>
														i === idx
															? {
																	...x,
																	lastName:
																		e.target
																			.value,
																}
															: x,
												),
											}))
										}
									/>
									<input
										type="color"
										value={drv.teamColour}
										style={{
											width: 26,
											height: 24,
											border: "none",
											background: "none",
											cursor: "pointer",
											padding: 0,
										}}
										onChange={(e) =>
											setDraft((d) => ({
												...d,
												drivers: d.drivers.map(
													(x, i) =>
														i === idx
															? {
																	...x,
																	teamColour:
																		e.target
																			.value,
																}
															: x,
												),
											}))
										}
									/>
									<select
										style={{ ...inp, padding: "3px 2px" }}
										value={drv.tyre}
										onChange={(e) =>
											setDraft((d) => ({
												...d,
												drivers: d.drivers.map(
													(x, i) =>
														i === idx
															? {
																	...x,
																	tyre: e
																		.target
																		.value as TyreCompound,
																}
															: x,
												),
											}))
										}
									>
										{TYRES.map((t) => (
											<option key={t} value={t}>
												{t.toUpperCase()}
											</option>
										))}
									</select>
									<input
										style={{ ...inp, padding: "3px 4px" }}
										value={drv.gap}
										onChange={(e) =>
											setDraft((d) => ({
												...d,
												drivers: d.drivers.map(
													(x, i) =>
														i === idx
															? {
																	...x,
																	gap: e
																		.target
																		.value,
																}
															: x,
												),
											}))
										}
									/>
									<div style={{ display: "flex", gap: 2 }}>
										<button
											type="button"
											style={btnSmall(false)}
											onClick={() => moveDriver(idx, -1)}
										>
											▲
										</button>
										<button
											type="button"
											style={btnSmall(false)}
											onClick={() => moveDriver(idx, 1)}
										>
											▼
										</button>
									</div>
									<button
										type="button"
										style={{
											...btnSmall(false),
											color: "#E8002D",
										}}
										onClick={() =>
											setDraft((d) => ({
												...d,
												drivers: d.drivers
													.filter((_, i) => i !== idx)
													.map((x, i) => ({
														...x,
														position: i + 1,
													})),
											}))
										}
									>
										✕
									</button>
								</div>
							))}
						</div>
						<button
							type="button"
							style={btn(false, "#222", "#fff")}
							onClick={addDriver}
						>
							+ ADD DRIVER
						</button>
					</Panel>
				</div>

				{/* Right column: Visual Timeline + Keyframe Composer + Event List */}
				<div
					style={{
						display: "flex",
						flexDirection: "column",
						gap: 12,
					}}
				>
					{/* Visual Timeline Strip */}
					<Panel title="Timeline Overview">
						<div
							style={{
								position: "relative",
								height: 36,
								background: "#101014",
								border: "1px solid #26262f",
								borderRadius: 5,
								overflow: "hidden",
							}}
						>
							{sortedActions.map((a) => {
								const pct = Math.min(
									98,
									Math.max(
										1,
										(a.timeMs /
											Math.max(
												1000,
												draft.durationSec * 1000,
											)) *
											100,
									),
								);
								const selected = editingId === a.id;
								return (
									<button
										type="button"
										key={a.id}
										title={`${formatBuilderTime(a.timeMs)} — ${describeAction(a)}`}
										onClick={() =>
											loadActionIntoComposer(a)
										}
										style={{
											position: "absolute",
											left: `${pct}%`,
											top: 4,
											bottom: 4,
											width: selected ? 8 : 5,
											transform: "translateX(-50%)",
											background:
												ACTION_COLOUR[a.kind] ?? "#fff",
											border: selected
												? "1px solid #fff"
												: "none",
											borderRadius: 2,
											cursor: "pointer",
											padding: 0,
										}}
									/>
								);
							})}
						</div>
						<div
							style={{
								display: "flex",
								justifyContent: "space-between",
								fontSize: 9,
								color: "#666",
								marginTop: 4,
								fontVariantNumeric: "tabular-nums",
							}}
						>
							<span>00:00.00</span>
							<span>
								{formatBuilderTime(draft.durationSec * 500)}
							</span>
							<span>
								{formatBuilderTime(draft.durationSec * 1000)}
							</span>
						</div>
					</Panel>

					{/* Keyframe Composer */}
					<Panel
						title={
							editingId
								? "Edit Timeline Keyframe"
								: "Add Timeline Keyframe"
						}
					>
						<div
							style={{
								display: "flex",
								gap: 6,
								alignItems: "center",
								marginBottom: 10,
								flexWrap: "wrap",
							}}
						>
							<span style={miniLbl}>TIME (S)</span>
							<input
								style={{ ...inp, width: 72 }}
								type="number"
								min={0}
								step={0.5}
								value={timeSec}
								onChange={(e) =>
									setTimeSec(
										Math.max(
											0,
											parseFloat(e.target.value) || 0,
										),
									)
								}
							/>
							<button
								type="button"
								style={btnSmall(false)}
								onClick={() =>
									setTimeSec((t) =>
										Number((t + 2).toFixed(1)),
									)
								}
							>
								+2s
							</button>
							<button
								type="button"
								style={btnSmall(false)}
								onClick={() =>
									setTimeSec((t) =>
										Number((t + 5).toFixed(1)),
									)
								}
							>
								+5s
							</button>
							<span style={{ ...miniLbl, marginLeft: 6 }}>
								ACTION
							</span>
							<select
								style={{ ...inp, flex: 1, minWidth: 140 }}
								value={kind}
								onChange={(e) =>
									setKind(
										e.target.value as BuilderAction["kind"],
									)
								}
							>
								{ACTION_KINDS.map((k) => (
									<option key={k.value} value={k.value}>
										{k.label}
									</option>
								))}
							</select>
						</div>

						{/* Dynamic fields per action kind */}
						<div
							style={{
								display: "flex",
								flexWrap: "wrap",
								gap: 8,
								marginBottom: 10,
								alignItems: "center",
							}}
						>
							{kind === "flag" && (
								<select
									style={{ ...inp, flex: 1 }}
									value={flagVal}
									onChange={(e) =>
										setFlagVal(
											e.target.value as TrackStatus,
										)
									}
								>
									{FLAGS.map((f) => (
										<option key={f} value={f}>
											{f.replace("_", " ").toUpperCase()}
										</option>
									))}
								</select>
							)}

							{kind === "lap" && (
								<>
									<input
										style={{ ...inp, width: 90 }}
										type="number"
										min={1}
										value={lapVal}
										onChange={(e) =>
											setLapVal(
												parseInt(e.target.value, 10) ||
													1,
											)
										}
									/>
									<label style={chkLbl}>
										<input
											type="checkbox"
											checked={isFinalLap}
											onChange={(e) =>
												setIsFinalLap(e.target.checked)
											}
										/>
										FINAL LAP
									</label>
								</>
							)}

							{kind === "overtake" && (
								<>
									<select
										style={inp}
										value={overtakeDriver}
										onChange={(e) =>
											setOvertakeDriver(e.target.value)
										}
									>
										{driverCodes.map((c) => (
											<option key={c} value={c}>
												{c} (Attacker)
											</option>
										))}
									</select>
									<span
										style={{ fontSize: 11, color: "#777" }}
									>
										passes
									</span>
									<select
										style={inp}
										value={overtakeTarget}
										onChange={(e) =>
											setOvertakeTarget(e.target.value)
										}
									>
										{driverCodes.map((c) => (
											<option key={c} value={c}>
												{c} (Target)
											</option>
										))}
									</select>
									<input
										style={{ ...inp, width: 100 }}
										placeholder="Turn"
										value={overtakeTurn}
										onChange={(e) =>
											setOvertakeTurn(e.target.value)
										}
									/>
									<label style={chkLbl}>
										<input
											type="checkbox"
											checked={overtakePopout}
											onChange={(e) =>
												setOvertakePopout(
													e.target.checked,
												)
											}
										/>
										Emit Popout
									</label>
								</>
							)}

							{kind === "driver_patch" && (
								<>
									<select
										style={inp}
										value={patchDriver}
										onChange={(e) =>
											setPatchDriver(e.target.value)
										}
									>
										{driverCodes.map((c) => (
											<option key={c} value={c}>
												{c}
											</option>
										))}
									</select>
									<select
										style={inp}
										value={patchTyre}
										onChange={(e) =>
											setPatchTyre(
												e.target.value as
													| TyreCompound
													| "",
											)
										}
									>
										<option value="">Tyre (keep)</option>
										{TYRES.map((t) => (
											<option key={t} value={t}>
												{t.toUpperCase()}
											</option>
										))}
									</select>
									<select
										style={inp}
										value={patchStatus}
										onChange={(e) =>
											setPatchStatus(
												e.target.value as
													| DriverStatus
													| "",
											)
										}
									>
										<option value="">Status (keep)</option>
										{DRIVER_STATUSES.map((s) => (
											<option key={s} value={s}>
												{s.toUpperCase()}
											</option>
										))}
									</select>
									<input
										style={{ ...inp, width: 82 }}
										placeholder="Gap"
										value={patchGap}
										onChange={(e) =>
											setPatchGap(e.target.value)
										}
									/>
									<input
										style={{ ...inp, width: 82 }}
										placeholder="Fight (- clear)"
										value={patchFight}
										onChange={(e) =>
											setPatchFight(e.target.value)
										}
									/>
									<input
										style={{ ...inp, width: 72 }}
										placeholder="Penalty"
										value={patchPenalty}
										onChange={(e) =>
											setPatchPenalty(e.target.value)
										}
									/>
									<label style={chkLbl}>
										<input
											type="checkbox"
											checked={patchIsFastest}
											onChange={(e) =>
												setPatchIsFastest(
													e.target.checked,
												)
											}
										/>
										Fastest Lap
									</label>
									{patchIsFastest && (
										<input
											style={{ ...inp, width: 86 }}
											value={patchFastestTime}
											onChange={(e) =>
												setPatchFastestTime(
													e.target.value,
												)
											}
										/>
									)}
								</>
							)}

							{kind === "tower_mode" && (
								<select
									style={{ ...inp, flex: 1 }}
									value={towerModeVal}
									onChange={(e) =>
										setTowerModeVal(
											e.target.value as TowerMode,
										)
									}
								>
									{TOWER_MODES.map((m) => (
										<option key={m} value={m}>
											{m.toUpperCase()}
										</option>
									))}
								</select>
							)}

							{kind === "lower_third" && (
								<>
									<select
										style={inp}
										value={ltType}
										onChange={(e) =>
											setLtType(
												e.target.value as
													| LowerThirdConfig["type"]
													| "hide",
											)
										}
									>
										<option value="simple">SIMPLE</option>
										<option value="battle">BATTLE</option>
										<option value="sector">SECTOR</option>
										<option value="lap">LAP</option>
										<option value="history">HISTORY</option>
										<option value="podium">PODIUM</option>
										<option value="hide">HIDE</option>
									</select>
									{ltType !== "hide" &&
										ltType !== "podium" && (
											<input
												style={{ ...inp, flex: 1 }}
												placeholder="Drivers (e.g. HAM, VER)"
												value={ltDrivers}
												onChange={(e) =>
													setLtDrivers(e.target.value)
												}
											/>
										)}
								</>
							)}

							{kind === "race_control" && (
								<>
									<select
										style={inp}
										value={rcAction}
										onChange={(e) =>
											setRcAction(
												e.target.value as
													| "show"
													| "clear",
											)
										}
									>
										<option value="show">SHOW</option>
										<option value="clear">CLEAR</option>
									</select>
									{rcAction === "show" && (
										<>
											<select
												style={inp}
												value={rcSource}
												onChange={(e) =>
													setRcSource(
														e.target
															.value as RaceControlMessage["source"],
													)
												}
											>
												<option value="race_control">
													RACE CONTROL
												</option>
												<option value="stewards">
													STEWARDS
												</option>
												<option value="fia">FIA</option>
											</select>
											<select
												style={inp}
												value={rcPriority}
												onChange={(e) =>
													setRcPriority(
														e.target
															.value as RaceControlMessage["priority"],
													)
												}
											>
												<option value="info">
													INFO
												</option>
												<option value="warning">
													WARNING
												</option>
												<option value="critical">
													CRITICAL
												</option>
											</select>
											<input
												style={{
													...inp,
													flex: 1,
													minWidth: 200,
												}}
												value={rcMessage}
												onChange={(e) =>
													setRcMessage(e.target.value)
												}
											/>
										</>
									)}
								</>
							)}

							{kind === "graphic_event" && (
								<>
									<select
										style={inp}
										value={geKind}
										onChange={(e) =>
											setGeKind(
												e.target
													.value as GraphicEvent["kind"],
											)
										}
									>
										<option value="fastest_lap">
											FASTEST LAP
										</option>
										<option value="radio">
											TEAM RADIO
										</option>
										<option value="pit_in">PIT IN</option>
										<option value="pit_out">PIT OUT</option>
										<option value="penalty">PENALTY</option>
										<option value="dnf">DNF</option>
									</select>
									<select
										style={inp}
										value={geDriver}
										onChange={(e) =>
											setGeDriver(e.target.value)
										}
									>
										{driverCodes.map((c) => (
											<option key={c} value={c}>
												{c}
											</option>
										))}
									</select>
									{(geKind === "fastest_lap" ||
										geKind === "penalty") && (
										<input
											style={{ ...inp, width: 96 }}
											value={geTime}
											onChange={(e) =>
												setGeTime(e.target.value)
											}
										/>
									)}
									{(geKind === "radio" ||
										geKind === "dnf") && (
										<input
											style={{ ...inp, flex: 1 }}
											value={geText}
											onChange={(e) =>
												setGeText(e.target.value)
											}
										/>
									)}
								</>
							)}

							{kind === "replay_bug" && (
								<>
									<label style={chkLbl}>
										<input
											type="checkbox"
											checked={bugVisible}
											onChange={(e) =>
												setBugVisible(e.target.checked)
											}
										/>
										ON AIR
									</label>
									<input
										style={{ ...inp, width: 100 }}
										value={bugLabel}
										onChange={(e) =>
											setBugLabel(e.target.value)
										}
										placeholder="REPLAY"
									/>
									<input
										style={{ ...inp, flex: 1 }}
										value={bugSubLabel}
										onChange={(e) =>
											setBugSubLabel(e.target.value)
										}
										placeholder="Sub-label"
									/>
								</>
							)}
						</div>

						<div style={{ display: "flex", gap: 6 }}>
							<button
								type="button"
								style={btn(true, "#1e2a4a", "#4477ff")}
								onClick={commitComposer}
							>
								{editingId
									? "UPDATE KEYFRAME"
									: "+ ADD KEYFRAME"}
							</button>
							{editingId && (
								<button
									type="button"
									style={btn(false)}
									onClick={() => setEditingId(null)}
								>
									CANCEL
								</button>
							)}
						</div>
					</Panel>

					{/* Chronological Event List */}
					<Panel title={`Keyframes (${sortedActions.length})`}>
						<div
							style={{
								display: "flex",
								flexDirection: "column",
								gap: 4,
								maxHeight: 280,
								overflowY: "auto",
							}}
						>
							{sortedActions.length === 0 && (
								<div style={{ fontSize: 11, color: "#555" }}>
									No keyframes yet — add one above or load a
									preset.
								</div>
							)}
							{sortedActions.map((a) => (
								<div
									key={a.id}
									style={{
										display: "flex",
										alignItems: "center",
										gap: 8,
										padding: "5px 8px",
										background:
											editingId === a.id
												? "#1e2330"
												: "#131317",
										border: `1px solid ${editingId === a.id ? "#4477ff" : "#222229"}`,
										borderRadius: 4,
									}}
								>
									<span
										style={{
											fontSize: 11,
											fontWeight: 800,
											fontVariantNumeric: "tabular-nums",
											color: "#fff",
											width: 60,
											flexShrink: 0,
										}}
									>
										{formatBuilderTime(a.timeMs)}
									</span>
									<span
										style={{
											width: 4,
											height: 16,
											borderRadius: 2,
											background:
												ACTION_COLOUR[a.kind] ?? "#fff",
											flexShrink: 0,
										}}
									/>
									<span
										style={{
											fontSize: 11,
											color: "#CBD2E0",
											flex: 1,
											overflow: "hidden",
											textOverflow: "ellipsis",
											whiteSpace: "nowrap",
										}}
									>
										{describeAction(a)}
									</span>
									<button
										type="button"
										style={btnSmall(false)}
										onClick={() =>
											setDraft((d) => ({
												...d,
												actions: d.actions.map((x) =>
													x.id === a.id
														? {
																...x,
																timeMs: Math.max(
																	0,
																	x.timeMs -
																		1000,
																),
															}
														: x,
												),
											}))
										}
									>
										-1s
									</button>
									<button
										type="button"
										style={btnSmall(false)}
										onClick={() =>
											setDraft((d) => ({
												...d,
												actions: d.actions.map((x) =>
													x.id === a.id
														? {
																...x,
																timeMs:
																	x.timeMs +
																	1000,
															}
														: x,
												),
											}))
										}
									>
										+1s
									</button>
									<button
										type="button"
										style={btnSmall(false)}
										onClick={() =>
											loadActionIntoComposer(a)
										}
									>
										EDIT
									</button>
									<button
										type="button"
										style={{
											...btnSmall(false),
											color: "#E8002D",
										}}
										onClick={() =>
											setDraft((d) => ({
												...d,
												actions: d.actions.filter(
													(x) => x.id !== a.id,
												),
											}))
										}
									>
										✕
									</button>
								</div>
							))}
						</div>
					</Panel>
				</div>
			</div>
		</div>
	);
}

const lblStyle: React.CSSProperties = {
	display: "flex",
	flexDirection: "column",
	gap: 3,
	fontSize: 9,
	fontWeight: 700,
	letterSpacing: "0.1em",
	color: "#666",
};

const miniLbl: React.CSSProperties = {
	fontSize: 9,
	fontWeight: 700,
	letterSpacing: "0.1em",
	color: "#666",
};

const chkLbl: React.CSSProperties = {
	display: "flex",
	alignItems: "center",
	gap: 5,
	fontSize: 11,
	color: "#ccc",
	cursor: "pointer",
};
