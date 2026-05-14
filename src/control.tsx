import {
	type CSSProperties,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";

import { createRoot } from "react-dom/client";

import {
	type AppState,
	type Driver,
	type LowerThirdType,
	type NotificationItem,
	QUAL_SESSIONS,
	type SessionType,
	STAGE_SESSIONS,
	type TimingMode,
} from "./shared";

// ── Primitives ─────────────────────────────────────────────────────────────

const inp: CSSProperties = {
	background: "#1e1e1e",
	border: "1px solid #333",
	borderRadius: 4,
	color: "#ddd",
	fontSize: 12,
	padding: "5px 8px",
	fontFamily: "Titillium Web, Arial, sans-serif",
	outline: "none",
};

function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
	return (
		<input
			style={{ ...inp, width: "100%", ...(props.style as CSSProperties) }}
			{...props}
		/>
	);
}

// Holds a local draft; only calls onChange on blur or Enter, preventing
// partial values from appearing on the live overlay while typing.
function CommitInput({
	onChange,
	onKeyDown,
	onFocus,
	onBlur,
	value,
	...rest
}: React.InputHTMLAttributes<HTMLInputElement>) {
	const [draft, setDraft] = useState(String(value ?? ""));
	const focused = useRef(false);

	useEffect(() => {
		if (!focused.current) setDraft(String(value ?? ""));
	}, [value]);

	return (
		<input
			style={{ ...inp, width: "100%", ...(rest.style as CSSProperties) }}
			{...rest}
			value={draft}
			onChange={(e) => setDraft(e.target.value)}
			onFocus={(e) => {
				focused.current = true;
				onFocus?.(e);
			}}
			onBlur={(e) => {
				focused.current = false;
				if (onChange) {
					const node = e.target;
					node.value = draft;
					onChange(e);
				}
				onBlur?.(e);
			}}
			onKeyDown={(e) => {
				if (e.key === "Enter") (e.target as HTMLInputElement).blur();
				if (e.key === "Escape") {
					setDraft(String(value ?? ""));
					focused.current = false;
					(e.target as HTMLInputElement).blur();
				}
				onKeyDown?.(e);
			}}
		/>
	);
}

function btn(
	active: boolean,
	bg = "#2a2a2a",
	activeBg = "#fff",
): CSSProperties {
	return {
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
		transition: "all 0.12s",
	};
}

function Btn({
	label,
	active,
	onClick,
	bg,
	activeBg,
}: {
	label: string;
	active?: boolean;
	onClick: () => void;
	bg?: string;
	activeBg?: string;
}) {
	return (
		<button style={btn(!!active, bg, activeBg)} onClick={onClick}>
			{label}
		</button>
	);
}

function smBtn(
	active: boolean,
	bg = "#252525",
	activeBg = "#fff",
): CSSProperties {
	return { ...btn(active, bg, activeBg), padding: "3px 8px", fontSize: 10 };
}

function Panel({
	title,
	children,
	style,
}: {
	title: string;
	children: React.ReactNode;
	style?: CSSProperties;
}) {
	return (
		<div
			style={{
				background: "#181818",
				borderRadius: 8,
				padding: "12px 14px",
				border: "1px solid #272727",
				...style,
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

function Select({
	value,
	onChange,
	options,
}: {
	value: string;
	onChange: (v: string) => void;
	options: { value: string; label: string }[];
}) {
	return (
		<select
			style={{ ...inp, width: "100%" }}
			value={value}
			onChange={(e) => onChange(e.target.value)}
		>
			{options.map((o) => (
				<option key={o.value} value={o.value}>
					{o.label}
				</option>
			))}
		</select>
	);
}

// ── Tabs ───────────────────────────────────────────────────────────────────

const TABS = [
	"SESSION",
	"TOWER",
	"OVERLAYS",
	"GRID",
	"CLASSES",
	"REPLAY",
] as const;
type Tab = (typeof TABS)[number];

function TabBar({
	active,
	onChange,
}: {
	active: Tab;
	onChange: (t: Tab) => void;
}) {
	return (
		<div
			style={{
				display: "flex",
				borderBottom: "1px solid #252525",
				marginBottom: 14,
			}}
		>
			{TABS.map((t) => (
				<button
					key={t}
					onClick={() => onChange(t)}
					style={{
						padding: "9px 18px",
						border: "none",
						background: "none",
						borderBottom:
							active === t
								? "2px solid #fff"
								: "2px solid transparent",
						color: active === t ? "#fff" : "#555",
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
	);
}

// ── SESSION tab ────────────────────────────────────────────────────────────

const SESSION_TYPES: { value: SessionType; label: string }[] = [
	{ value: "race", label: "Race" },
	{ value: "qualifying", label: "Qualifying" },
	{ value: "practice", label: "Practice" },
	{ value: "stage", label: "Stage (Rally)" },
	{ value: "rally", label: "Rally Overall" },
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

function SessionTab({
	state,
	send,
}: {
	state: AppState;
	send: (p: Partial<AppState>) => void;
}) {
	const [rcDraft, setRcDraft] = useState("");
	const [sectorState, setSectorState] = useState([...state.yellowSectors]);
	const isQual = QUAL_SESSIONS.has(state.sessionType);

	function sendRC() {
		if (!rcDraft.trim()) return;
		send({
			raceControlMessage: {
				visible: true,
				text: rcDraft.trim().toUpperCase(),
				sender: state.raceControlMessage.sender,
			},
		});
		setRcDraft("");
	}

	return (
		<div
			style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}
		>
			{/* Left column */}
			<div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
				<Panel title="Session">
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 8,
						}}
					>
						<Select
							value={state.sessionType}
							onChange={(v) =>
								send({ sessionType: v as SessionType })
							}
							options={SESSION_TYPES}
						/>
						<CommitInput
							value={state.sessionName}
							onChange={(e) =>
								send({ sessionName: e.target.value })
							}
							placeholder="Session name, e.g. BAHRAIN GRAND PRIX"
						/>
						{!isQual ? (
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
									style={btn(false)}
									onClick={() =>
										send({
											lap: Math.max(0, state.lap - 1),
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
									value={state.lap}
									onChange={(e) => {
										const n = parseInt(e.target.value, 10);
										if (!Number.isNaN(n)) send({ lap: n });
									}}
								/>
								<button
									style={btn(false)}
									onClick={() =>
										send({
											lap: Math.min(
												state.totalLaps,
												state.lap + 1,
											),
										})
									}
								>
									+
								</button>
								<span style={{ fontSize: 11, color: "#555" }}>
									/
								</span>
								<input
									style={{
										...inp,
										width: 52,
										textAlign: "center",
									}}
									value={state.totalLaps}
									onChange={(e) => {
										const n = parseInt(e.target.value, 10);
										if (!Number.isNaN(n))
											send({ totalLaps: n });
									}}
								/>
							</div>
						) : (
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
									Time left
								</span>
								<input
									style={{
										...inp,
										flex: 1,
										fontVariantNumeric: "tabular-nums",
										fontWeight: 700,
										fontSize: 15,
										color: "#FFD700",
									}}
									value={state.sessionTimeRemaining}
									onChange={(e) =>
										send({
											sessionTimeRemaining:
												e.target.value,
										})
									}
									placeholder="e.g. 05:23"
								/>
							</div>
						)}
					</div>
				</Panel>

				<Panel title="Flag">
					<div
						style={{
							display: "flex",
							flexWrap: "wrap",
							gap: 6,
							marginBottom: 8,
						}}
					>
						<Btn
							label="GREEN"
							active={state.flag === "green"}
							onClick={() =>
								send({ flag: "green", yellowSectors: [] })
							}
							activeBg="#00A651"
						/>
						<Btn
							label="YELLOW"
							active={state.flag === "yellow"}
							onClick={() =>
								send({
									flag: "yellow",
									yellowSectors: sectorState,
								})
							}
							activeBg="#FFD700"
							bg="#2a2a1a"
						/>
						<Btn
							label="RED"
							active={state.flag === "red"}
							onClick={() => send({ flag: "red" })}
							activeBg="#CC0000"
						/>
						<Btn
							label="SC"
							active={state.flag === "safety_car"}
							onClick={() => send({ flag: "safety_car" })}
							activeBg="#FF8800"
							bg="#2a1e0a"
						/>
						<Btn
							label="END SC"
							active={state.flag === "safety_car_end"}
							onClick={() => send({ flag: "safety_car_end" })}
							activeBg="#FF8800"
							bg="#2a1e0a"
						/>
						<Btn
							label="VSC"
							active={state.flag === "vsc"}
							onClick={() => send({ flag: "vsc" })}
							activeBg="#FF6600"
							bg="#2a1e0a"
						/>
						<Btn
							label="END VSC"
							active={state.flag === "vsc_end"}
							onClick={() => send({ flag: "vsc_end" })}
							activeBg="#FF8800"
							bg="#2a1e0a"
						/>
					</div>

					<div
						style={{
							display: "flex",
							gap: 6,
							alignItems: "center",
						}}
					>
						<span style={{ fontSize: 10, color: "#666" }}>
							Sector:
						</span>
						{[1, 2, 3].map((s) => (
							<Btn
								key={s}
								label={`S${s}`}
								active={sectorState.includes(s)}
								onClick={() => {
									const sectors = sectorState.includes(s)
										? sectorState.filter((x) => x !== s)
										: [...sectorState, s];
									setSectorState(sectors);
									if (state.flag === "yellow") {
										send({ yellowSectors: sectors });
									}
								}}
								activeBg="#FFD700"
								bg="#2a2a1a"
							/>
						))}
					</div>
				</Panel>
			</div>

			{/* Right column: Race Control */}
			<Panel title="Race Control Messages">
				<div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
					<Select
						value={
							state.raceControlMessage.sender ?? "RACE CONTROL"
						}
						onChange={(v) =>
							send({
								raceControlMessage: {
									...state.raceControlMessage,
									sender: v,
								},
							})
						}
						options={[
							{ value: "RACE CONTROL", label: "Race Control" },
							{ value: "STEWARDS", label: "Stewards" },
							{ value: "RACE DIRECTOR", label: "Race Director" },
							{ value: "FIA", label: "FIA" },
						]}
					/>
				</div>
				<div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
					<input
						style={{ ...inp, flex: 1, textTransform: "uppercase" }}
						value={rcDraft}
						onChange={(e) => setRcDraft(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Enter") sendRC();
						}}
						placeholder="Type message..."
					/>
					<button
						style={btn(false, "#1e2a4a", "#4477ff")}
						onClick={sendRC}
					>
						SEND
					</button>
				</div>

				{/* Active message */}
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
							color: state.raceControlMessage.text
								? "#ddd"
								: "#444",
							fontStyle: state.raceControlMessage.text
								? "normal"
								: "italic",
						}}
					>
						{state.raceControlMessage.text || "No message"}
					</div>
					<Btn
						label={
							state.raceControlMessage.visible ? "HIDE" : "SHOW"
						}
						active={state.raceControlMessage.visible}
						onClick={() =>
							send({
								raceControlMessage: {
									...state.raceControlMessage,
									visible: !state.raceControlMessage.visible,
								},
							})
						}
						activeBg="#4477ff"
					/>
					<button
						style={{ ...smBtn(false, "#2a1a1a"), color: "#ff6666" }}
						onClick={() =>
							send({
								raceControlMessage: {
									visible: false,
									text: "",
								},
							})
						}
					>
						CLR
					</button>
				</div>

				{/* Presets */}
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
							key={msg}
							style={{
								...inp,
								textAlign: "left",
								cursor: "pointer",
								fontSize: 11,
								background: "#1a1a1a",
								border: "1px solid #2a2a2a",
								borderRadius: 4,
								padding: "6px 10px",
								color: "#bbb",
								transition: "background 0.1s",
								letterSpacing: "0.04em",
							}}
							onClick={() =>
								send({
									raceControlMessage: {
										visible: true,
										text: msg,
										sender:
											state.raceControlMessage.sender ??
											"RACE CONTROL",
									},
								})
							}
							onMouseEnter={(e) =>
								(e.currentTarget.style.background = "#252525")
							}
							onMouseLeave={(e) =>
								(e.currentTarget.style.background = "#1a1a1a")
							}
						>
							{msg}
						</button>
					))}
				</div>
			</Panel>
		</div>
	);
}

// ── TOWER tab ──────────────────────────────────────────────────────────────

const TOWER_MODES: { value: TimingMode; label: string; description: string }[] =
	[
		{
			value: "gap",
			label: "GAP",
			description: "Gap to leader (+4.231, +1 LAP)",
		},
		{
			value: "interval",
			label: "INT",
			description: "Gap to car directly ahead (+0.812)",
		},
		{
			value: "tyres",
			label: "TYRES",
			description: "Compound + laps on current tyre",
		},
		{
			value: "positions",
			label: "POS",
			description: "Positions gained/lost from race start",
		},
		{
			value: "pitStops",
			label: "PITS",
			description: "Number of pit stops",
		},
		{ value: "names", label: "NAMES", description: "Full driver surnames" },
		{
			value: "top3",
			label: "TOP 3",
			description: "Only top 3 drivers visible",
		},
		{
			value: "hidden",
			label: "HIDE",
			description: "Hide timing tower entirely",
		},
	];

function TowerTab({
	state,
	send,
	sorted,
}: {
	state: AppState;
	send: (p: Partial<AppState>) => void;
	sorted: Driver[];
}) {
	const fightDrivers = state.fight?.drivers ?? [];
	const fightLabel = state.fight?.label ?? "P2";

	const classes = useMemo(() => {
		const seen = new Set<string>();
		const out: { name: string; color: string }[] = [];
		for (const d of sorted) {
			if (d.class && !seen.has(d.class)) {
				seen.add(d.class);
				out.push({ name: d.class, color: d.classColor ?? "#888" });
			}
		}
		return out;
	}, [sorted]);

	function toggleFightDriver(code: string) {
		const current = state.fight?.drivers ?? [];
		const next = current.includes(code)
			? current.filter((c) => c !== code)
			: [...current, code];
		send({
			fight:
				next.length > 0 ? { drivers: next, label: fightLabel } : null,
		});
	}

	return (
		<div
			style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}
		>
			<Panel title="Timing Tower Mode">
				<div
					style={{ display: "flex", flexDirection: "column", gap: 5 }}
				>
					{TOWER_MODES.map((m) => (
						<button
							key={m.value}
							style={{
								display: "flex",
								alignItems: "center",
								gap: 10,
								padding: "8px 12px",
								background:
									state.timingMode === m.value
										? "rgba(255,255,255,0.1)"
										: "#1a1a1a",
								border:
									state.timingMode === m.value
										? "1px solid rgba(255,255,255,0.3)"
										: "1px solid #2a2a2a",
								borderRadius: 5,
								cursor: "pointer",
								transition: "all 0.1s",
								textAlign: "left",
							}}
							onClick={() => send({ timingMode: m.value })}
						>
							<span
								style={{
									fontFamily:
										"Titillium Web, Arial, sans-serif",
									fontSize: 11,
									fontWeight: 800,
									letterSpacing: "0.1em",
									color:
										state.timingMode === m.value
											? "#fff"
											: "#888",
									width: 44,
									flexShrink: 0,
								}}
							>
								{m.label}
							</span>
							<span
								style={{
									fontFamily:
										"Titillium Web, Arial, sans-serif",
									fontSize: 10,
									color:
										state.timingMode === m.value
											? "#bbb"
											: "#444",
									letterSpacing: "0.02em",
								}}
							>
								{m.description}
							</span>
						</button>
					))}
				</div>
			</Panel>

			<div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
				<Panel title="Fight Group">
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 8 }}
					>
						Highlight a battle in the timing tower. Select 2–4
						drivers.
					</div>
					<div style={{ marginBottom: 8 }}>
						<div
							style={{
								fontSize: 10,
								color: "#555",
								marginBottom: 4,
							}}
						>
							POSITION LABEL (e.g. P2, 3rd)
						</div>
						<CommitInput
							value={fightLabel}
							onChange={(e) => {
								if (state.fight) {
									send({
										fight: {
											...state.fight,
											label: e.target.value,
										},
									});
								}
							}}
							placeholder="P2"
						/>
					</div>
					<div
						style={{
							display: "flex",
							flexWrap: "wrap",
							gap: 4,
							marginBottom: 8,
						}}
					>
						{sorted.map((d) => {
							const active = fightDrivers.includes(d.code);
							return (
								<button
									key={d.code}
									style={{
										padding: "4px 9px",
										border: active
											? `1px solid ${d.teamColor}`
											: "1px solid #2a2a2a",
										borderRadius: 4,
										background: active
											? `${d.teamColor}22`
											: "#1a1a1a",
										color: active ? "#fff" : "#888",
										fontFamily:
											"Titillium Web, Arial, sans-serif",
										fontSize: 11,
										fontWeight: 700,
										cursor: "pointer",
										letterSpacing: "0.06em",
									}}
									onClick={() => toggleFightDriver(d.code)}
								>
									{d.code}
								</button>
							);
						})}
					</div>
					<div style={{ display: "flex", gap: 6 }}>
						<Btn
							label={
								state.fight
									? `FIGHT ACTIVE (${fightDrivers.length})`
									: "NO FIGHT"
							}
							active={!!state.fight}
							activeBg="#FFD700"
							onClick={() =>
								send({
									fight: state.fight
										? null
										: { drivers: [], label: "P2" },
								})
							}
						/>
						{state.fight && (
							<Btn
								label="CLEAR"
								active={false}
								onClick={() => send({ fight: null })}
							/>
						)}
					</div>
				</Panel>

				<Panel title="Class Filter">
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 8 }}
					>
						Filter timing tower to one class. Classes come from
						driver settings in the Grid tab.
					</div>
					<div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
						<button
							style={{
								...btn(!state.classFilter),
								padding: "5px 12px",
							}}
							onClick={() => send({ classFilter: null })}
						>
							ALL
						</button>
						{classes.map((cls) => (
							<button
								key={cls.name}
								style={{
									padding: "5px 12px",
									border:
										state.classFilter === cls.name
											? `1px solid ${cls.color}`
											: "1px solid #2a2a2a",
									borderRadius: 5,
									background:
										state.classFilter === cls.name
											? `${cls.color}22`
											: "#1a1a1a",
									color:
										state.classFilter === cls.name
											? "#fff"
											: "#888",
									fontFamily:
										"Titillium Web, Arial, sans-serif",
									fontSize: 12,
									fontWeight: 700,
									letterSpacing: "0.06em",
									cursor: "pointer",
									display: "flex",
									alignItems: "center",
									gap: 6,
								}}
								onClick={() =>
									send({
										classFilter:
											state.classFilter === cls.name
												? null
												: cls.name,
									})
								}
							>
								<span
									style={{
										width: 8,
										height: 8,
										borderRadius: "50%",
										background: cls.color,
										flexShrink: 0,
										display: "inline-block",
									}}
								/>
								{cls.name}
							</button>
						))}
					</div>
					{classes.length === 0 && (
						<div
							style={{
								fontSize: 10,
								color: "#333",
								fontStyle: "italic",
								marginTop: 4,
							}}
						>
							No classes set — assign a class to drivers in the
							Grid tab.
						</div>
					)}
				</Panel>

				<Panel title="Multi-Class Layout">
					<div
						style={{
							fontSize: 10,
							color: "#555",
							marginBottom: 10,
						}}
					>
						Split mode separates the timing tower into per-class
						sections. Class filter is ignored in split mode.
					</div>

					{/* Layout mode */}
					<div style={{ marginBottom: 10 }}>
						<div
							style={{
								fontSize: 10,
								color: "#444",
								letterSpacing: "0.1em",
								marginBottom: 6,
							}}
						>
							TOWER LAYOUT
						</div>
						<div style={{ display: "flex", gap: 6 }}>
							<button
								style={{
									...btn(
										state.timingTowerLayout === "overall",
									),
									flex: 1,
								}}
								onClick={() =>
									send({ timingTowerLayout: "overall" })
								}
							>
								OVERALL
							</button>
							<button
								style={{
									...btn(state.timingTowerLayout === "split"),
									flex: 1,
								}}
								onClick={() =>
									send({ timingTowerLayout: "split" })
								}
							>
								SPLIT BY CLASS
							</button>
						</div>
					</div>

					{/* Drivers per class */}
					<div style={{ marginBottom: 10 }}>
						<div
							style={{
								fontSize: 10,
								color: "#444",
								letterSpacing: "0.1em",
								marginBottom: 6,
							}}
						>
							DRIVERS PER CLASS SECTION (0 = all)
						</div>
						<div
							style={{
								display: "flex",
								alignItems: "center",
								gap: 8,
							}}
						>
							<button
								style={btn(false)}
								onClick={() =>
									send({
										classDriverLimit: Math.max(
											0,
											(state.classDriverLimit ?? 3) - 1,
										),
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
								type="number"
								value={state.classDriverLimit ?? 3}
								min={0}
								onChange={(e) => {
									const n = parseInt(e.target.value, 10);
									if (!Number.isNaN(n) && n >= 0)
										send({ classDriverLimit: n });
								}}
							/>
							<button
								style={btn(false)}
								onClick={() =>
									send({
										classDriverLimit:
											(state.classDriverLimit ?? 3) + 1,
									})
								}
							>
								+
							</button>
							<span style={{ fontSize: 10, color: "#555" }}>
								{(state.classDriverLimit ?? 3) === 0
									? "all"
									: `top ${state.classDriverLimit ?? 3}`}
							</span>
						</div>
					</div>

					{/* Class stats panel */}
					<div>
						<div
							style={{
								fontSize: 10,
								color: "#444",
								letterSpacing: "0.1em",
								marginBottom: 6,
							}}
						>
							CLASS STANDINGS PANEL
						</div>
						<Btn
							label={
								state.classStatsVisible
									? "HIDE CLASS STATS"
									: "SHOW CLASS STATS"
							}
							active={!!state.classStatsVisible}
							activeBg="#4488ff"
							onClick={() =>
								send({
									classStatsVisible: !state.classStatsVisible,
								})
							}
						/>
						<div
							style={{
								fontSize: 10,
								color: "#444",
								marginTop: 6,
							}}
						>
							Shows a per-class standings card below the timing
							tower.
						</div>
					</div>
				</Panel>
			</div>
		</div>
	);
}

// ── OVERLAYS tab ───────────────────────────────────────────────────────────

function OverlaysTab({
	state,
	send,
	sorted,
}: {
	state: AppState;
	send: (p: Partial<AppState>) => void;
	sorted: Driver[];
}) {
	return (
		<div
			style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}
		>
			{/* Lower Third */}
			<Panel title="Lower Third">
				<div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
					<Btn
						label={state.lowerThird.visible ? "HIDE" : "SHOW"}
						active={state.lowerThird.visible}
						onClick={() =>
							send({
								lowerThird: {
									...state.lowerThird,
									visible: !state.lowerThird.visible,
								},
							})
						}
						activeBg="#4488ff"
					/>
				</div>
				<div
					style={{
						display: "flex",
						gap: 6,
						marginBottom: 10,
						flexWrap: "wrap",
					}}
				>
					{(
						[
							"driver",
							"fastest_lap",
							"battle",
							"multi",
						] as LowerThirdType[]
					).map((t) => (
						<Btn
							key={t}
							label={
								t === "fastest_lap"
									? "FASTEST LAP"
									: t.toUpperCase()
							}
							active={state.lowerThird.type === t}
							onClick={() =>
								send({
									lowerThird: {
										...state.lowerThird,
										type: t,
										visible: true,
									},
								})
							}
							activeBg="#fff"
						/>
					))}
				</div>
				{/* Title input — always visible */}
				<div style={{ marginBottom: 8 }}>
					<CommitInput
						value={state.lowerThird.title ?? ""}
						onChange={(e) =>
							send({
								lowerThird: {
									...state.lowerThird,
									title: e.target.value,
								},
							})
						}
						placeholder="Custom label / title"
					/>
				</div>
				<div
					style={{ display: "flex", flexDirection: "column", gap: 6 }}
				>
					{state.lowerThird.type === "multi" ? (
						<div
							style={{
								display: "flex",
								flexWrap: "wrap",
								gap: 4,
							}}
						>
							{sorted.map((d) => {
								const isSelected = (
									state.lowerThird.drivers ?? []
								).includes(d.code);
								return (
									<button
										key={d.code}
										style={{
											...smBtn(
												isSelected,
												"#252525",
												d.teamColor,
											),
											color: isSelected ? "#fff" : "#bbb",
										}}
										onClick={() => {
											const current =
												state.lowerThird.drivers ?? [];
											const next = isSelected
												? current.filter(
														(c) => c !== d.code,
													)
												: [...current, d.code];
											send({
												lowerThird: {
													...state.lowerThird,
													drivers: next,
												},
											});
										}}
									>
										{d.code}
									</button>
								);
							})}
						</div>
					) : (
						<>
							<Select
								value={state.lowerThird.primaryDriver}
								onChange={(v) =>
									send({
										lowerThird: {
											...state.lowerThird,
											primaryDriver: v,
										},
									})
								}
								options={sorted.map((d) => ({
									value: d.code,
									label: `P${d.position} ${d.code} - ${d.firstName} ${d.lastName}`,
								}))}
							/>
							{state.lowerThird.type === "battle" && (
								<>
									<div
										style={{
											fontSize: 10,
											color: "#555",
											textAlign: "center",
										}}
									>
										vs
									</div>
									<Select
										value={state.lowerThird.secondaryDriver}
										onChange={(v) =>
											send({
												lowerThird: {
													...state.lowerThird,
													secondaryDriver: v,
												},
											})
										}
										options={sorted.map((d) => ({
											value: d.code,
											label: `P${d.position} ${d.code} - ${d.firstName} ${d.lastName}`,
										}))}
									/>
								</>
							)}
						</>
					)}
				</div>
			</Panel>

			{/* Fastest Lap Card */}
			<Panel title="Fastest Lap Card">
				<div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
					<Btn
						label={state.fastestLap.visible ? "HIDE" : "SHOW"}
						active={state.fastestLap.visible}
						onClick={() =>
							send({
								fastestLap: {
									...state.fastestLap,
									visible: !state.fastestLap.visible,
								},
							})
						}
						activeBg="#BF00FF"
					/>
				</div>
				<div
					style={{ display: "flex", flexDirection: "column", gap: 8 }}
				>
					<Select
						value={state.fastestLap.driverCode}
						onChange={(v) =>
							send({
								fastestLap: {
									...state.fastestLap,
									driverCode: v,
								},
							})
						}
						options={sorted.map((d) => ({
							value: d.code,
							label: `${d.code} - ${d.firstName} ${d.lastName}`,
						}))}
					/>
					<div style={{ display: "flex", gap: 8 }}>
						<div style={{ flex: 1 }}>
							<div
								style={{
									fontSize: 10,
									color: "#555",
									marginBottom: 4,
								}}
							>
								TIME
							</div>
							<Input
								value={state.fastestLap.time}
								onChange={(e) =>
									send({
										fastestLap: {
											...state.fastestLap,
											time: e.target.value,
										},
									})
								}
								placeholder="1:29.456"
								style={{ fontVariantNumeric: "tabular-nums" }}
							/>
						</div>
						<div>
							<div
								style={{
									fontSize: 10,
									color: "#555",
									marginBottom: 4,
								}}
							>
								LAP
							</div>
							<input
								style={{
									...inp,
									width: 56,
									textAlign: "center",
								}}
								value={state.fastestLap.lap}
								onChange={(e) => {
									const n = parseInt(e.target.value, 10);
									if (!Number.isNaN(n))
										send({
											fastestLap: {
												...state.fastestLap,
												lap: n,
											},
										});
								}}
							/>
						</div>
					</div>
				</div>
			</Panel>

			{/* Notifications Panel */}
			<NotificationsPanel state={state} send={send} sorted={sorted} />
		</div>
	);
}

// ── NOTIFICATIONS panel (part of Overlays tab) ──────────────────────────────

const TYRE_COMPOUNDS = ["Soft", "Medium", "Hard", "Inter", "Wet"];

function NotificationsPanel({
	state,
	send,
	sorted,
}: {
	state: AppState;
	send: (p: Partial<AppState>) => void;
	sorted: Driver[];
}) {
	const [type, setType] = useState<NotificationItem["type"]>("overtake");
	const [driver1, setDriver1] = useState(sorted[0]?.code ?? "");
	const [driver2, setDriver2] = useState(sorted[1]?.code ?? "");
	const [location, setLocation] = useState("");
	const [tyreCompound, setTyreCompound] = useState("Soft");
	const [tyreNew, setTyreNew] = useState(true);
	const [stopTime, setStopTime] = useState("2.4s");
	const [lapTime, setLapTime] = useState("");
	const [prevLapTime, setPrevLapTime] = useState("");
	const [radioText, setRadioText] = useState("");
	const [deltaText, setDeltaText] = useState("");

	function fire() {
		const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
		const notif: NotificationItem = {
			id,
			type,
			timestamp: Date.now(),
			driver: driver1,
			gainDriver: driver1,
			lostDriver: driver2,
			location: location || undefined,
			tyreCompound,
			tyreNew,
			stopTime: stopTime || undefined,
			lapTime: lapTime || undefined,
			prevLapTime: prevLapTime || undefined,
			radioText: radioText || undefined,
			deltaText: deltaText || undefined,
		};
		const current = state.notifications ?? [];
		const pruned = current.slice(-7);
		send({ notifications: [...pruned, notif] });
	}

	function clearAll() {
		send({ notifications: [] });
	}

	const driverOpts = sorted.map((d) => ({
		value: d.code,
		label: `P${d.position} ${d.code} – ${d.lastName}`,
	}));

	return (
		<Panel title="Notifications">
			<div
				style={{
					display: "flex",
					gap: 6,
					marginBottom: 10,
					flexWrap: "wrap",
				}}
			>
				{(
					[
						"overtake",
						"pit_stop",
						"fastest_lap",
						"radio",
						"pit_delta",
					] as NotificationItem["type"][]
				).map((t) => (
					<Btn
						key={t}
						label={t.replace("_", " ").toUpperCase()}
						active={type === t}
						onClick={() => setType(t)}
						activeBg="#4488ff"
					/>
				))}
			</div>

			<div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
				{(type === "overtake" ||
					type === "pit_stop" ||
					type === "fastest_lap" ||
					type === "radio") && (
					<div>
						<div
							style={{
								fontSize: 10,
								color: "#555",
								marginBottom: 3,
							}}
						>
							{type === "overtake" ? "DRIVER GAINING" : "DRIVER"}
						</div>
						<Select
							value={driver1}
							onChange={setDriver1}
							options={driverOpts}
						/>
					</div>
				)}
				{type === "overtake" && (
					<>
						<div>
							<div
								style={{
									fontSize: 10,
									color: "#555",
									marginBottom: 3,
								}}
							>
								DRIVER OVERTAKEN
							</div>
							<Select
								value={driver2}
								onChange={setDriver2}
								options={driverOpts}
							/>
						</div>
						<div>
							<div
								style={{
									fontSize: 10,
									color: "#555",
									marginBottom: 3,
								}}
							>
								LOCATION (optional)
							</div>
							<input
								style={{
									background: "#1e1e1e",
									border: "1px solid #333",
									borderRadius: 4,
									color: "#ddd",
									fontSize: 12,
									padding: "5px 8px",
									fontFamily:
										"Titillium Web, Arial, sans-serif",
									outline: "none",
									width: "100%",
									boxSizing: "border-box" as const,
								}}
								value={location}
								onChange={(e) => setLocation(e.target.value)}
								placeholder="Turn 3"
							/>
						</div>
					</>
				)}
				{type === "pit_stop" && (
					<>
						<div style={{ display: "flex", gap: 8 }}>
							<div style={{ flex: 1 }}>
								<div
									style={{
										fontSize: 10,
										color: "#555",
										marginBottom: 3,
									}}
								>
									TYRE
								</div>
								<Select
									value={tyreCompound}
									onChange={setTyreCompound}
									options={TYRE_COMPOUNDS.map((c) => ({
										value: c,
										label: c,
									}))}
								/>
							</div>
							<div>
								<div
									style={{
										fontSize: 10,
										color: "#555",
										marginBottom: 3,
									}}
								>
									NEW?
								</div>
								<Btn
									label={tyreNew ? "NEW" : "USED"}
									active={tyreNew}
									onClick={() => setTyreNew(!tyreNew)}
									activeBg="#00C853"
								/>
							</div>
						</div>
						<div>
							<div
								style={{
									fontSize: 10,
									color: "#555",
									marginBottom: 3,
								}}
							>
								STOP TIME
							</div>
							<input
								style={{
									background: "#1e1e1e",
									border: "1px solid #333",
									borderRadius: 4,
									color: "#ddd",
									fontSize: 12,
									padding: "5px 8px",
									fontFamily:
										"Titillium Web, Arial, sans-serif",
									outline: "none",
									width: "100%",
									boxSizing: "border-box" as const,
								}}
								value={stopTime}
								onChange={(e) => setStopTime(e.target.value)}
								placeholder="2.4s"
							/>
						</div>
					</>
				)}
				{type === "fastest_lap" && (
					<div style={{ display: "flex", gap: 8 }}>
						<div style={{ flex: 1 }}>
							<div
								style={{
									fontSize: 10,
									color: "#555",
									marginBottom: 3,
								}}
							>
								LAP TIME
							</div>
							<input
								style={{
									background: "#1e1e1e",
									border: "1px solid #333",
									borderRadius: 4,
									color: "#ddd",
									fontSize: 12,
									padding: "5px 8px",
									fontFamily:
										"Titillium Web, Arial, sans-serif",
									outline: "none",
									width: "100%",
									boxSizing: "border-box" as const,
									fontVariantNumeric: "tabular-nums",
								}}
								value={lapTime}
								onChange={(e) => setLapTime(e.target.value)}
								placeholder="1:21.456"
							/>
						</div>
						<div style={{ flex: 1 }}>
							<div
								style={{
									fontSize: 10,
									color: "#555",
									marginBottom: 3,
								}}
							>
								PREV LAP TIME
							</div>
							<input
								style={{
									background: "#1e1e1e",
									border: "1px solid #333",
									borderRadius: 4,
									color: "#ddd",
									fontSize: 12,
									padding: "5px 8px",
									fontFamily:
										"Titillium Web, Arial, sans-serif",
									outline: "none",
									width: "100%",
									boxSizing: "border-box" as const,
									fontVariantNumeric: "tabular-nums",
								}}
								value={prevLapTime}
								onChange={(e) => setPrevLapTime(e.target.value)}
								placeholder="1:21.892"
							/>
						</div>
					</div>
				)}
				{type === "radio" && (
					<div>
						<div
							style={{
								fontSize: 10,
								color: "#555",
								marginBottom: 3,
							}}
						>
							TRANSCRIPT (optional)
						</div>
						<input
							style={{
								background: "#1e1e1e",
								border: "1px solid #333",
								borderRadius: 4,
								color: "#ddd",
								fontSize: 12,
								padding: "5px 8px",
								fontFamily: "Titillium Web, Arial, sans-serif",
								outline: "none",
								width: "100%",
								boxSizing: "border-box" as const,
							}}
							value={radioText}
							onChange={(e) => setRadioText(e.target.value)}
							placeholder="Quote from radio..."
						/>
					</div>
				)}
				{type === "pit_delta" && (
					<div>
						<div
							style={{
								fontSize: 10,
								color: "#555",
								marginBottom: 3,
							}}
						>
							DELTA TEXT
						</div>
						<input
							style={{
								background: "#1e1e1e",
								border: "1px solid #333",
								borderRadius: 4,
								color: "#ddd",
								fontSize: 12,
								padding: "5px 8px",
								fontFamily: "Titillium Web, Arial, sans-serif",
								outline: "none",
								width: "100%",
								boxSizing: "border-box" as const,
							}}
							value={deltaText}
							onChange={(e) => setDeltaText(e.target.value)}
							placeholder="e.g. 24.5s lost vs racing"
						/>
					</div>
				)}
				<div style={{ display: "flex", gap: 6, marginTop: 2 }}>
					<button
						style={{
							...btn(false, "#0d1a0d"),
							color: "#00C853",
							flex: 1,
							fontWeight: 800,
							fontSize: 13,
							padding: "9px 0",
						}}
						onClick={fire}
					>
						▶ FIRE
					</button>
					<button
						style={{ ...btn(false, "#2a0a0a"), color: "#ff6666" }}
						onClick={clearAll}
					>
						CLR ALL
					</button>
				</div>
				{(state.notifications ?? []).length > 0 && (
					<div
						style={{
							fontSize: 10,
							color: "#444",
							letterSpacing: "0.08em",
						}}
					>
						{(state.notifications ?? []).length} notification(s) in
						queue
					</div>
				)}
			</div>
		</Panel>
	);
}

// ── CLASSES tab ────────────────────────────────────────────────────────────

function ClassesTab({
	state,
	send,
}: {
	state: AppState;
	send: (p: Partial<AppState>) => void;
}) {
	const [newName, setNewName] = useState("");
	const [newColor, setNewColor] = useState("#FF8800");
	const classes = state.classes ?? [];

	function addClass() {
		const name = newName.trim().toUpperCase();
		if (!name || classes.some((c) => c.name === name)) return;
		send({ classes: [...classes, { name, color: newColor }] });
		setNewName("");
		setNewColor("#FF8800");
	}

	function updateClass(
		index: number,
		patch: Partial<{ name: string; color: string }>,
	) {
		const cls = classes[index];
		if (!cls) return;
		const updated = classes.map((c, i) =>
			i === index ? { ...c, ...patch } : c,
		);
		const updates: Partial<AppState> = { classes: updated };
		if (patch.color) {
			updates.drivers = state.drivers.map((d) =>
				d.class === cls.name ? { ...d, classColor: patch.color } : d,
			);
		}
		if (patch.name) {
			updates.drivers = (updates.drivers ?? state.drivers).map((d) =>
				d.class === cls.name ? { ...d, class: patch.name } : d,
			);
		}
		send(updates);
	}

	function removeClass(index: number) {
		send({ classes: classes.filter((_, i) => i !== index) });
	}

	const COLOR_PRESETS = [
		["#FF8800", "Orange"],
		["#00BFFF", "Blue"],
		["#00C853", "Green"],
		["#FF3B30", "Red"],
		["#BF00FF", "Purple"],
		["#FFD700", "Yellow"],
		["#FF87BC", "Pink"],
		["#27F4D2", "Teal"],
		["#E8002D", "Crimson"],
		["#64C4FF", "Sky"],
	] as const;

	return (
		<div
			style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}
		>
			{/* Class list */}
			<Panel title="Defined Classes">
				{classes.length === 0 ? (
					<div
						style={{
							fontSize: 12,
							color: "#444",
							fontStyle: "italic",
						}}
					>
						No classes yet. Add one →
					</div>
				) : (
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 5,
						}}
					>
						{classes.map((cls, i) => (
							<div
								key={cls.name}
								style={{
									display: "flex",
									alignItems: "center",
									gap: 8,
									padding: "7px 10px",
									background: `${cls.color}12`,
									border: `1px solid ${cls.color}44`,
									borderRadius: 5,
								}}
							>
								<input
									type="color"
									value={cls.color}
									onChange={(e) =>
										updateClass(i, {
											color: e.target.value,
										})
									}
									style={{
										width: 28,
										height: 24,
										padding: 1,
										background: "#111",
										border: "1px solid #333",
										borderRadius: 3,
										cursor: "pointer",
										flexShrink: 0,
									}}
								/>
								<div
									style={{
										width: 8,
										height: 8,
										borderRadius: "50%",
										background: cls.color,
										flexShrink: 0,
									}}
								/>
								<CommitInput
									value={cls.name}
									style={{
										flex: 1,
										fontWeight: 700,
										letterSpacing: "0.08em",
										textTransform: "uppercase",
									}}
									onChange={(e) => {
										const val = e.target.value
											.trim()
											.toUpperCase();
										if (val && val !== cls.name)
											updateClass(i, { name: val });
									}}
								/>
								<button
									style={{
										background: "none",
										border: "none",
										color: "#555",
										cursor: "pointer",
										fontSize: 13,
										padding: "0 4px",
										flexShrink: 0,
									}}
									onClick={() => removeClass(i)}
									title="Remove"
								>
									✕
								</button>
							</div>
						))}
					</div>
				)}
			</Panel>

			{/* Add new class */}
			<Panel title="Add Class">
				<div
					style={{ display: "flex", flexDirection: "column", gap: 8 }}
				>
					<div>
						<div
							style={{
								fontSize: 10,
								color: "#555",
								marginBottom: 3,
							}}
						>
							CLASS NAME
						</div>
						<Input
							value={newName}
							onChange={(e) =>
								setNewName(e.target.value.toUpperCase())
							}
							onKeyDown={(e) => {
								if (e.key === "Enter") addClass();
							}}
							placeholder="GT3, LMP2, GTE..."
							style={{ fontWeight: 700, letterSpacing: "0.08em" }}
						/>
					</div>
					<div>
						<div
							style={{
								fontSize: 10,
								color: "#555",
								marginBottom: 3,
							}}
						>
							CLASS COLOR
						</div>
						<div
							style={{
								display: "flex",
								gap: 8,
								alignItems: "center",
							}}
						>
							<input
								type="color"
								value={newColor}
								onChange={(e) => setNewColor(e.target.value)}
								style={{
									width: 36,
									height: 30,
									padding: 2,
									background: "#1e1e1e",
									border: "1px solid #333",
									borderRadius: 4,
									cursor: "pointer",
									flexShrink: 0,
								}}
							/>
							<Input
								value={newColor}
								onChange={(e) => setNewColor(e.target.value)}
								style={{ flex: 1 }}
								placeholder="#FF8800"
							/>
						</div>
					</div>
					<div>
						<div
							style={{
								fontSize: 10,
								color: "#555",
								marginBottom: 4,
							}}
						>
							QUICK COLORS
						</div>
						<div
							style={{
								display: "flex",
								gap: 5,
								flexWrap: "wrap",
							}}
						>
							{COLOR_PRESETS.map(([color]) => (
								<button
									key={color}
									onClick={() => setNewColor(color)}
									style={{
										width: 24,
										height: 18,
										background: color,
										border:
											newColor === color
												? "2px solid #fff"
												: "2px solid transparent",
										borderRadius: 3,
										cursor: "pointer",
									}}
								/>
							))}
						</div>
					</div>
					<Btn
						label="ADD CLASS"
						active={!!newName.trim()}
						activeBg="#4488ff"
						onClick={addClass}
					/>
				</div>
			</Panel>

			{/* Driver assignments overview */}
			<Panel title="Driver Assignments" style={{ gridColumn: "1 / -1" }}>
				<div style={{ fontSize: 10, color: "#555", marginBottom: 10 }}>
					Drivers per class. Assign classes to drivers in the Grid
					tab.
				</div>
				{classes.length === 0 ? (
					<div
						style={{
							fontSize: 11,
							color: "#444",
							fontStyle: "italic",
						}}
					>
						Add classes above to see assignments.
					</div>
				) : (
					<div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
						{classes.map((cls) => {
							const inClass = state.drivers.filter(
								(d) => d.class === cls.name,
							);
							return (
								<div
									key={cls.name}
									style={{
										padding: "8px 12px",
										background: `${cls.color}0e`,
										border: `1px solid ${cls.color}44`,
										borderRadius: 6,
										minWidth: 110,
									}}
								>
									<div
										style={{
											fontSize: 9,
											fontWeight: 800,
											color: cls.color,
											letterSpacing: "0.14em",
											marginBottom: 6,
											display: "flex",
											alignItems: "center",
											gap: 5,
										}}
									>
										<div
											style={{
												width: 6,
												height: 6,
												borderRadius: "50%",
												background: cls.color,
											}}
										/>
										{cls.name}
									</div>
									{inClass.length === 0 ? (
										<span
											style={{
												fontSize: 10,
												color: "#444",
												fontStyle: "italic",
											}}
										>
											No drivers
										</span>
									) : (
										<div
											style={{
												display: "flex",
												flexWrap: "wrap",
												gap: 3,
											}}
										>
											{inClass.map((d) => (
												<span
													key={d.code}
													style={{
														fontSize: 10,
														fontWeight: 700,
														color: "#ccc",
														background: "#1a1a1a",
														padding: "1px 5px",
														borderRadius: 3,
														border: `1px solid ${d.teamColor}44`,
													}}
												>
													{d.code}
												</span>
											))}
										</div>
									)}
								</div>
							);
						})}
						{/* Unassigned */}
						{(() => {
							const unassigned = state.drivers.filter(
								(d) =>
									!d.class ||
									!classes.find((c) => c.name === d.class),
							);
							if (unassigned.length === 0) return null;
							return (
								<div
									style={{
										padding: "8px 12px",
										background: "#1a1a1a",
										border: "1px solid #2a2a2a",
										borderRadius: 6,
										minWidth: 110,
									}}
								>
									<div
										style={{
											fontSize: 9,
											fontWeight: 800,
											color: "#555",
											letterSpacing: "0.14em",
											marginBottom: 6,
										}}
									>
										UNASSIGNED
									</div>
									<div
										style={{
											display: "flex",
											flexWrap: "wrap",
											gap: 3,
										}}
									>
										{unassigned.map((d) => (
											<span
												key={d.code}
												style={{
													fontSize: 10,
													fontWeight: 700,
													color: "#666",
													background: "#111",
													padding: "1px 5px",
													borderRadius: 3,
												}}
											>
												{d.code}
											</span>
										))}
									</div>
								</div>
							);
						})()}
					</div>
				)}
			</Panel>
		</div>
	);
}

// ── GRID tab ───────────────────────────────────────────────────────────────

function GridDriverRow({
	driver,
	allDrivers,
	isQual,
	isStage,
	selected,
	onSelect,
	onUpdate,
	onBatch,
	onSwap,
	onShowL3,
}: {
	driver: Driver;
	allDrivers: Driver[];
	isQual: boolean;
	isStage: boolean;
	selected: boolean;
	onSelect: () => void;
	onUpdate: (patch: Partial<Driver>) => void;
	onBatch: (drivers: Driver[]) => void;
	onSwap: (a: number, b: number) => void;
	onShowL3: () => void;
}) {
	const isFirst = driver.position === 1;
	const isLast = driver.position === allDrivers.length;

	return (
		<div
			onClick={onSelect}
			style={{
				display: "flex",
				alignItems: "center",
				gap: 6,
				padding: "5px 8px",
				borderBottom: "1px solid #1e1e1e",
				background: selected ? "#1e2530" : "transparent",
				cursor: "pointer",
				transition: "background 0.1s",
				borderLeft: selected
					? "2px solid #4488ff"
					: "2px solid transparent",
			}}
		>
			{/* Up/Down */}
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					gap: 1,
					flexShrink: 0,
				}}
			>
				<button
					style={{
						background: "none",
						border: "none",
						color: isFirst ? "#333" : "#888",
						cursor: isFirst ? "default" : "pointer",
						fontSize: 10,
						padding: "0 2px",
						lineHeight: 1,
					}}
					onClick={(e) => {
						e.stopPropagation();
						if (!isFirst)
							onSwap(driver.position - 1, driver.position);
					}}
				>
					▲
				</button>
				<button
					style={{
						background: "none",
						border: "none",
						color: isLast ? "#333" : "#888",
						cursor: isLast ? "default" : "pointer",
						fontSize: 10,
						padding: "0 2px",
						lineHeight: 1,
					}}
					onClick={(e) => {
						e.stopPropagation();
						if (!isLast)
							onSwap(driver.position, driver.position + 1);
					}}
				>
					▼
				</button>
			</div>

			{/* Color swatch */}
			<div
				style={{
					width: 4,
					height: 28,
					borderRadius: 2,
					background: driver.teamColor,
					flexShrink: 0,
				}}
			/>

			{/* Position + code */}
			<div
				style={{
					width: 22,
					textAlign: "right",
					fontSize: 11,
					color: "#666",
					flexShrink: 0,
				}}
			>
				{driver.position}
			</div>
			<div
				style={{
					width: 34,
					fontSize: 12,
					fontWeight: 700,
					color: driver.retired ? "#555" : "#ddd",
					flexShrink: 0,
				}}
			>
				{driver.code}
			</div>

			{/* Name */}
			<div
				style={{
					width: 110,
					fontSize: 11,
					color: "#888",
					overflow: "hidden",
					textOverflow: "ellipsis",
					whiteSpace: "nowrap",
					flexShrink: 0,
				}}
			>
				{driver.firstName} {driver.lastName}
			</div>

			{/* Gap / bestLapTime / stageTime input */}
			<CommitInput
				style={{
					...inp,
					width: isQual ? 84 : 76,
					fontSize: 11,
					padding: "3px 5px",
					flexShrink: 0,
					fontVariantNumeric: "tabular-nums",
				}}
				value={
					isStage
						? (driver.stageTime ?? "")
						: isQual
							? driver.bestLapTime
							: driver.gap
				}
				placeholder={
					isStage ? "stage time" : isQual ? "no time" : "LEADER"
				}
				title={
					isStage
						? "Stage time"
						: isQual
							? "Best lap time"
							: "Gap to leader"
				}
				onChange={(e) => {
					e.stopPropagation();
					onUpdate(
						isStage
							? { stageTime: e.target.value }
							: isQual
								? { bestLapTime: e.target.value }
								: { gap: e.target.value },
					);
				}}
				onClick={(e) => e.stopPropagation()}
			/>

			{/* Interval (race only) */}
			{!isQual && (
				<CommitInput
					style={{
						...inp,
						width: 68,
						fontSize: 11,
						padding: "3px 5px",
						flexShrink: 0,
						fontVariantNumeric: "tabular-nums",
					}}
					value={driver.interval}
					placeholder="+0.000"
					title="Interval to car ahead"
					onChange={(e) => {
						e.stopPropagation();
						onUpdate({ interval: e.target.value });
					}}
					onClick={(e) => e.stopPropagation()}
				/>
			)}

			{/* Toggles */}
			<button
				style={{
					...smBtn(driver.inPit, "#1e1e1e", "#FFD700"),
					flexShrink: 0,
					color: driver.inPit ? "#111" : "#777",
				}}
				onClick={(e) => {
					e.stopPropagation();
					onUpdate({ inPit: !driver.inPit });
				}}
			>
				PIT
			</button>

			<button
				style={{
					...smBtn(driver.fastestLap, "#1e1e1e", "#BF00FF"),
					flexShrink: 0,
					color: driver.fastestLap ? "#fff" : "#777",
				}}
				onClick={(e) => {
					e.stopPropagation();
					onBatch(
						allDrivers.map((d) => ({
							...d,
							fastestLap:
								d.code === driver.code
									? !driver.fastestLap
									: false,
						})),
					);
				}}
			>
				FL
			</button>

			<button
				style={{
					...smBtn(driver.retired, "#1e1e1e", "#aa2222"),
					flexShrink: 0,
					color: driver.retired ? "#fff" : "#777",
				}}
				onClick={(e) => {
					e.stopPropagation();
					onUpdate({ retired: !driver.retired });
				}}
			>
				DNF
			</button>

			<button
				style={{
					...smBtn(!!driver.penalty, "#1e1010", "#CC0000"),
					flexShrink: 0,
					color: driver.penalty ? "#fff" : "#777",
				}}
				onClick={(e) => {
					e.stopPropagation();
					if (driver.penalty) {
						onUpdate({ penalty: undefined });
					} else {
						const p = window.prompt(
							"Penalty (e.g. +5s, DT, +10SG):",
						);
						if (p) onUpdate({ penalty: p });
					}
				}}
				title={driver.penalty || "Set penalty"}
			>
				{driver.penalty ? driver.penalty : "PEN"}
			</button>

			<button
				style={{ ...smBtn(false, "#1a2030", "#4488ff"), flexShrink: 0 }}
				onClick={(e) => {
					e.stopPropagation();
					onShowL3();
				}}
			>
				L3
			</button>
		</div>
	);
}

function DriverDetailPanel({
	driver,
	onUpdate,
	isStage,
	classes,
}: {
	driver: Driver;
	onUpdate: (patch: Partial<Driver>) => void;
	isStage: boolean;
	classes: { name: string; color: string }[];
}) {
	return (
		<div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
			<div
				style={{
					display: "flex",
					alignItems: "center",
					gap: 10,
					marginBottom: 4,
				}}
			>
				<div
					style={{
						width: 8,
						height: 36,
						borderRadius: 3,
						background: driver.teamColor,
						flexShrink: 0,
					}}
				/>
				<div>
					<div
						style={{ fontSize: 16, fontWeight: 700, color: "#fff" }}
					>
						{driver.firstName} {driver.lastName}
					</div>
					<div style={{ fontSize: 11, color: "#666" }}>
						{driver.team} · #{driver.number}
					</div>
				</div>
			</div>

			<div
				style={{
					display: "grid",
					gridTemplateColumns: "1fr 1fr",
					gap: 8,
				}}
			>
				<div>
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 3 }}
					>
						FIRST NAME
					</div>
					<Input
						value={driver.firstName}
						onChange={(e) =>
							onUpdate({ firstName: e.target.value })
						}
					/>
				</div>
				<div>
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 3 }}
					>
						LAST NAME
					</div>
					<Input
						value={driver.lastName}
						onChange={(e) => onUpdate({ lastName: e.target.value })}
					/>
				</div>
				<div>
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 3 }}
					>
						CODE (3 LETTERS)
					</div>
					<Input
						value={driver.code}
						maxLength={3}
						onChange={(e) =>
							onUpdate({ code: e.target.value.toUpperCase() })
						}
						style={{ fontWeight: 700, letterSpacing: "0.1em" }}
					/>
				</div>
				<div>
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 3 }}
					>
						CAR NUMBER
					</div>
					<Input
						value={driver.number}
						type="number"
						onChange={(e) => {
							const n = parseInt(e.target.value, 10);
							if (!Number.isNaN(n)) onUpdate({ number: n });
						}}
					/>
				</div>
				<div style={{ gridColumn: "1 / -1" }}>
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 3 }}
					>
						TEAM NAME
					</div>
					<Input
						value={driver.team}
						onChange={(e) => onUpdate({ team: e.target.value })}
					/>
				</div>
				<div>
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 3 }}
					>
						TEAM COLOR
					</div>
					<div
						style={{
							display: "flex",
							gap: 6,
							alignItems: "center",
						}}
					>
						<input
							type="color"
							value={driver.teamColor}
							onChange={(e) =>
								onUpdate({ teamColor: e.target.value })
							}
							style={{
								width: 36,
								height: 30,
								padding: 2,
								background: "#1e1e1e",
								border: "1px solid #333",
								borderRadius: 4,
								cursor: "pointer",
							}}
						/>
						<Input
							value={driver.teamColor}
							onChange={(e) =>
								onUpdate({ teamColor: e.target.value })
							}
							style={{ flex: 1 }}
						/>
					</div>
				</div>
				<div>
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 3 }}
					>
						BEST LAP TIME
					</div>
					<CommitInput
						value={driver.bestLapTime}
						onChange={(e) =>
							onUpdate({ bestLapTime: e.target.value })
						}
						placeholder="1:29.456"
						style={{ fontVariantNumeric: "tabular-nums" }}
					/>
				</div>
				<div style={{ gridColumn: "1 / -1" }}>
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 3 }}
					>
						CLASS
					</div>
					<div
						style={{
							display: "flex",
							gap: 6,
							alignItems: "center",
						}}
					>
						<div style={{ flex: 1 }}>
							<Select
								value={driver.class ?? ""}
								onChange={(v) => {
									if (!v) {
										onUpdate({
											class: undefined,
											classColor: undefined,
										});
									} else {
										const cls = classes.find(
											(c) => c.name === v,
										);
										onUpdate({
											class: v,
											classColor: cls?.color,
										});
									}
								}}
								options={[
									{ value: "", label: "— No class —" },
									...classes.map((c) => ({
										value: c.name,
										label: c.name,
									})),
								]}
							/>
						</div>
						{driver.class && driver.classColor && (
							<div
								style={{
									width: 22,
									height: 22,
									borderRadius: 3,
									background: driver.classColor,
									flexShrink: 0,
									border: "1px solid rgba(255,255,255,0.15)",
								}}
							/>
						)}
					</div>
					{classes.length === 0 && (
						<div
							style={{
								fontSize: 10,
								color: "#444",
								marginTop: 4,
								fontStyle: "italic",
							}}
						>
							Define classes in the Classes tab first.
						</div>
					)}
				</div>
				{isStage && (
					<div>
						<div
							style={{
								fontSize: 10,
								color: "#555",
								marginBottom: 3,
							}}
						>
							STAGE TIME
						</div>
						<CommitInput
							value={driver.stageTime ?? ""}
							onChange={(e) =>
								onUpdate({ stageTime: e.target.value })
							}
							placeholder="1:23.456"
							style={{ fontVariantNumeric: "tabular-nums" }}
						/>
					</div>
				)}
				{isStage && (
					<div>
						<div
							style={{
								fontSize: 10,
								color: "#555",
								marginBottom: 3,
							}}
						>
							PENALTY
						</div>
						<Input
							value={driver.penaltyTime ?? ""}
							onChange={(e) =>
								onUpdate({ penaltyTime: e.target.value })
							}
							placeholder="+0:10"
							style={{ fontVariantNumeric: "tabular-nums" }}
						/>
					</div>
				)}
				<div>
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 3 }}
					>
						GAP (RACE)
					</div>
					<CommitInput
						value={driver.gap}
						onChange={(e) => onUpdate({ gap: e.target.value })}
						placeholder="LEADER"
						style={{ fontVariantNumeric: "tabular-nums" }}
					/>
				</div>
				<div>
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 3 }}
					>
						INTERVAL
					</div>
					<CommitInput
						value={driver.interval}
						onChange={(e) => onUpdate({ interval: e.target.value })}
						placeholder="+0.000"
						style={{ fontVariantNumeric: "tabular-nums" }}
					/>
				</div>
				<div>
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 3 }}
					>
						TYRE
					</div>
					<Select
						value={driver.tyreCompound ?? ""}
						onChange={(v) => onUpdate({ tyreCompound: v })}
						options={[
							{ value: "", label: "—" },
							{ value: "Soft", label: "Soft (Red)" },
							{ value: "Medium", label: "Medium (Yellow)" },
							{ value: "Hard", label: "Hard (White)" },
							{ value: "Inter", label: "Intermediate (Green)" },
							{ value: "Wet", label: "Wet (Blue)" },
						]}
					/>
				</div>
				<div>
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 3 }}
					>
						TYRE LAPS
					</div>
					<div
						style={{
							display: "flex",
							gap: 6,
							alignItems: "center",
						}}
					>
						<input
							style={{
								background: "#1e1e1e",
								border: "1px solid #333",
								borderRadius: 4,
								color: "#ddd",
								fontSize: 12,
								padding: "5px 8px",
								fontFamily: "Titillium Web, Arial, sans-serif",
								outline: "none",
								width: 60,
							}}
							type="number"
							value={driver.tyreLaps ?? 0}
							onChange={(e) => {
								const n = parseInt(e.target.value, 10);
								if (!Number.isNaN(n)) onUpdate({ tyreLaps: n });
							}}
						/>
						<Btn
							label={driver.tyreNew === false ? "USED" : "NEW"}
							active={driver.tyreNew !== false}
							onClick={() =>
								onUpdate({ tyreNew: driver.tyreNew === false })
							}
							activeBg="#00C853"
						/>
					</div>
				</div>
				<div>
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 3 }}
					>
						POS GAINED
					</div>
					<input
						style={{
							background: "#1e1e1e",
							border: "1px solid #333",
							borderRadius: 4,
							color: "#ddd",
							fontSize: 12,
							padding: "5px 8px",
							fontFamily: "Titillium Web, Arial, sans-serif",
							outline: "none",
							width: "100%",
							boxSizing: "border-box" as const,
						}}
						type="number"
						value={driver.positionsGained ?? 0}
						onChange={(e) => {
							const n = parseInt(e.target.value, 10);
							if (!Number.isNaN(n))
								onUpdate({ positionsGained: n });
						}}
						placeholder="0"
					/>
				</div>
				<div>
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 3 }}
					>
						PIT STOPS
					</div>
					<input
						style={{
							background: "#1e1e1e",
							border: "1px solid #333",
							borderRadius: 4,
							color: "#ddd",
							fontSize: 12,
							padding: "5px 8px",
							fontFamily: "Titillium Web, Arial, sans-serif",
							outline: "none",
							width: "100%",
							boxSizing: "border-box" as const,
						}}
						type="number"
						value={driver.pitStopCount ?? 0}
						onChange={(e) => {
							const n = parseInt(e.target.value, 10);
							if (!Number.isNaN(n)) onUpdate({ pitStopCount: n });
						}}
						placeholder="0"
					/>
				</div>
				<div>
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 3 }}
					>
						PENALTY BADGE
					</div>
					<Input
						value={driver.penalty ?? ""}
						onChange={(e) =>
							onUpdate({ penalty: e.target.value || undefined })
						}
						placeholder="+5s, DT, +10SG..."
					/>
				</div>
			</div>

			{/* Quick team color presets */}
			<div>
				<div style={{ fontSize: 10, color: "#555", marginBottom: 6 }}>
					QUICK COLORS
				</div>
				<div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
					{[
						["#3671C6", "RBR"],
						["#FF8000", "MCL"],
						["#E8002D", "FER"],
						["#27F4D2", "MER"],
						["#358C75", "AMR"],
						["#FF87BC", "ALP"],
						["#64C4FF", "WIL"],
						["#6692FF", "RB"],
						["#52E252", "SAU"],
						["#B6BABD", "HAA"],
					].map(([color, name]) => (
						<button
							key={color}
							title={name}
							onClick={() => onUpdate({ teamColor: color })}
							style={{
								width: 28,
								height: 20,
								background: color,
								border:
									driver.teamColor === color
										? "2px solid #fff"
										: "2px solid transparent",
								borderRadius: 3,
								cursor: "pointer",
								flexShrink: 0,
							}}
						/>
					))}
				</div>
			</div>
		</div>
	);
}

function GridTab({
	state,
	send,
	sorted,
	swapPositions,
	showLowerThird,
}: {
	state: AppState;
	send: (p: Partial<AppState>) => void;
	sorted: Driver[];
	swapPositions: (a: number, b: number) => void;
	showLowerThird: (code: string) => void;
}) {
	const [selectedCode, setSelectedCode] = useState<string | null>(
		sorted[0]?.code ?? null,
	);
	const isQual = QUAL_SESSIONS.has(state.sessionType);
	const isStage = STAGE_SESSIONS.has(state.sessionType);
	const selected = state.drivers.find((d) => d.code === selectedCode);

	function updateDriver(code: string, patch: Partial<Driver>) {
		send({
			drivers: state.drivers.map((d) =>
				d.code === code ? { ...d, ...patch } : d,
			),
		});
	}

	return (
		<div
			style={{
				display: "grid",
				gridTemplateColumns: "1fr 280px",
				gap: 12,
				alignItems: "start",
			}}
		>
			{/* Driver list */}
			<Panel
				title={`Grid — ${state.sessionName} (${state.sessionType.toUpperCase()})`}
				style={{ padding: "12px 0" }}
			>
				{/* Column headers */}
				<div
					style={{
						display: "flex",
						gap: 6,
						padding: "0 8px 6px",
						borderBottom: "1px solid #222",
					}}
				>
					<div style={{ width: 28, flexShrink: 0 }} />
					<div style={{ width: 4, flexShrink: 0 }} />
					<div style={{ width: 22, flexShrink: 0 }} />
					<div
						style={{
							width: 34,
							fontSize: 9,
							color: "#444",
							letterSpacing: "0.1em",
							flexShrink: 0,
						}}
					>
						CODE
					</div>
					<div
						style={{
							width: 110,
							fontSize: 9,
							color: "#444",
							letterSpacing: "0.1em",
							flexShrink: 0,
						}}
					>
						DRIVER
					</div>
					<div
						style={{
							width: isQual ? 84 : 76,
							fontSize: 9,
							color: "#444",
							letterSpacing: "0.1em",
							flexShrink: 0,
						}}
					>
						{isStage ? "STAGE TIME" : isQual ? "BEST LAP" : "GAP"}
					</div>
					{!isQual && (
						<div
							style={{
								width: 68,
								fontSize: 9,
								color: "#444",
								letterSpacing: "0.1em",
								flexShrink: 0,
							}}
						>
							INTERVAL
						</div>
					)}
					<div style={{ flex: 1 }} />
				</div>
				<div style={{ maxHeight: 640, overflowY: "auto" }}>
					{sorted.map((driver) => (
						<GridDriverRow
							key={driver.code}
							driver={driver}
							allDrivers={state.drivers}
							isQual={isQual}
							isStage={isStage}
							selected={selectedCode === driver.code}
							onSelect={() => setSelectedCode(driver.code)}
							onUpdate={(patch) =>
								updateDriver(driver.code, patch)
							}
							onBatch={(drivers) => send({ drivers })}
							onSwap={swapPositions}
							onShowL3={() => showLowerThird(driver.code)}
						/>
					))}
				</div>
			</Panel>

			{/* Detail panel */}
			<Panel
				title={selected ? `Edit — ${selected.code}` : "Select a driver"}
			>
				{selected ? (
					<DriverDetailPanel
						driver={selected}
						onUpdate={(patch) => updateDriver(selected.code, patch)}
						isStage={isStage}
						classes={state.classes ?? []}
					/>
				) : (
					<div
						style={{
							fontSize: 12,
							color: "#444",
							fontStyle: "italic",
						}}
					>
						Click a driver to edit details
					</div>
				)}
			</Panel>
		</div>
	);
}

// ── REPLAY tab ─────────────────────────────────────────────────────────────

interface ReplayPreviewCar {
	code: string;
	firstName: string;
	lastName: string;
	teamColor: string;
	checkpoints: number;
	lastTime: string;
}
interface ReplayPreviewEvent {
	time: string;
	type: string;
	detail: string;
}
interface ReplayPreview {
	cars: ReplayPreviewCar[];
	events: ReplayPreviewEvent[];
	durationMs: number;
	speedMultiplier: number;
}

function parseReplTime(t: string): number {
	try {
		const [m, rest] = t.split(":");
		const [s, cs] = rest.split(".");
		return (
			parseInt(m, 10) * 60000 +
			parseInt(s, 10) * 1000 +
			parseInt(cs, 10) * 10
		);
	} catch {
		return 0;
	}
}

function fmtDuration(ms: number, speed: number): string {
	const secs = Math.ceil(ms / speed / 1000);
	const m = Math.floor(secs / 60);
	const s = secs % 60;
	return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parseForPreview(json: string): ReplayPreview | null {
	try {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const schema = JSON.parse(json) as Record<string, any>;
		if (!Array.isArray(schema.cars)) return null;

		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const cars: ReplayPreviewCar[] = schema.cars.map((car: any) => ({
			code: String(car.code ?? "?"),
			firstName: String(car.firstName ?? ""),
			lastName: String(car.lastName ?? ""),
			teamColor: String(car.teamColor ?? "#888"),
			checkpoints: Array.isArray(car.checkpoints)
				? car.checkpoints.length
				: 0,
			lastTime:
				Array.isArray(car.checkpoints) && car.checkpoints.length > 0
					? String(car.checkpoints[car.checkpoints.length - 1])
					: "---",
		}));

		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const events: ReplayPreviewEvent[] = (
			Array.isArray(schema.events) ? schema.events : []
		)
			.map((ev: any) => {
				const time = String(ev.time ?? "");
				if ("replayOverlay" in ev)
					return {
						time,
						type: "OVERLAY",
						detail: ev.replayOverlay ? "show" : "hide",
					};
				if ("flag" in ev)
					return {
						time,
						type: "FLAG",
						detail: String(ev.flag).toUpperCase(),
					};
				if ("retired" in ev)
					return { time, type: "RETIRED", detail: String(ev.car) };
				if ("inPit" in ev)
					return {
						time,
						type: ev.inPit ? "PIT IN" : "PIT OUT",
						detail: String(ev.car),
					};
				if ("state" in ev)
					return {
						time,
						type: "STATE",
						detail: Object.keys(ev.state as object).join(", "),
					};
				return { time, type: "EVENT", detail: "" };
			})
			.sort((a: ReplayPreviewEvent, b: ReplayPreviewEvent) =>
				a.time.localeCompare(b.time),
			);

		const allMs: number[] = [];
		for (const car of schema.cars) {
			for (const cp of Array.isArray(car.checkpoints)
				? car.checkpoints
				: []) {
				allMs.push(parseReplTime(String(cp)));
			}
		}
		for (const ev of Array.isArray(schema.events) ? schema.events : []) {
			if (ev.time) allMs.push(parseReplTime(String(ev.time)));
		}

		return {
			cars,
			events,
			durationMs: allMs.length > 0 ? Math.max(...allMs) : 0,
			speedMultiplier:
				typeof schema.speedMultiplier === "number"
					? schema.speedMultiplier
					: 1,
		};
	} catch {
		return null;
	}
}

const REPLAY_EXAMPLE = JSON.stringify(
	{
		sessionName: "F1 REPLAY",
		speedMultiplier: 1,
		cars: [
			{
				number: 1,
				code: "RB1",
				firstName: "Red Bull",
				lastName: "1",
				team: "Red Bull",
				teamColor: "#3671C6",
				checkpoints: [
					"00:20.07",
					"00:33.38",
					"00:40.60",
					"00:52.04",
					"01:00.79",
					"01:13.61",
					"01:24.56",
				],
			},
			{
				number: 2,
				code: "GTZ1",
				firstName: "GTZ",
				lastName: "1",
				team: "GTZ",
				teamColor: "#FF8000",
				checkpoints: [
					"00:21.02",
					"00:34.20",
					"00:41.60",
					"00:52.95",
					"01:01.91",
					"01:15.56",
					"01:27.06",
				],
			},
			{
				number: 3,
				code: "0KUD",
				firstName: "0KUDAI",
				lastName: "",
				team: "0KUDAI",
				teamColor: "#E8002D",
				checkpoints: ["00:22.25", "00:35.05", "00:42.62", "00:54.19"],
			},
			{
				number: 4,
				code: "MCL1",
				firstName: "McLaren",
				lastName: "1",
				team: "McLaren",
				teamColor: "#FF8000",
				checkpoints: [
					"00:22.69",
					"00:35.96",
					"00:43.58",
					"00:55.22",
					"01:04.53",
					"01:18.55",
					"01:31.53",
				],
			},
			{
				number: 5,
				code: "AXE",
				firstName: "AXE",
				lastName: "",
				team: "AXE",
				teamColor: "#27F4D2",
				checkpoints: ["00:23.54", "00:38.19", "00:45.33", "00:56.82"],
			},
			{
				number: 6,
				code: "RB1X",
				firstName: "RB",
				lastName: "1",
				team: "RB",
				teamColor: "#6692FF",
				checkpoints: ["00:24.32", "00:38.39", "00:45.45", "00:56.60"],
			},
			{
				number: 7,
				code: "RB2X",
				firstName: "RB",
				lastName: "2",
				team: "RB",
				teamColor: "#6692FF",
				checkpoints: [
					"00:24.76",
					"00:38.66",
					"00:45.96",
					"00:57.62",
					"01:07.60",
					"01:22.22",
					"01:38.31",
				],
			},
			{
				number: 8,
				code: "MCL2",
				firstName: "McLaren",
				lastName: "2",
				team: "McLaren",
				teamColor: "#FF8000",
				checkpoints: [
					"00:25.39",
					"00:39.30",
					"00:46.72",
					"00:58.36",
					"01:08.57",
					"01:23.53",
					"01:40.50",
				],
			},
			{
				number: 9,
				code: "RB2Y",
				firstName: "Red Bull",
				lastName: "2",
				team: "Red Bull",
				teamColor: "#3671C6",
				checkpoints: [
					"00:26.16",
					"00:40.25",
					"00:47.70",
					"00:59.22",
					"01:10.03",
					"01:25.13",
					"01:43.48",
				],
			},
			{
				number: 10,
				code: "GTZ2",
				firstName: "GTZ",
				lastName: "2",
				team: "GTZ",
				teamColor: "#FF87BC",
				checkpoints: [
					"00:26.62",
					"00:40.84",
					"00:48.38",
					"00:59.93",
					"01:10.25",
					"01:26.02",
					"01:46.01",
				],
			},
		],
		events: [{ time: "01:21.04", flag: "red" }],
	},
	null,
	2,
);

function ReplayTab({
	state,
	send,
}: {
	state: AppState;
	send: (p: Partial<AppState>) => void;
}) {
	const [json, setJson] = useState(REPLAY_EXAMPLE);
	const [speedOverride, setSpeedOverride] = useState<number | null>(null);
	const [stored, setStored] = useState(false);
	const [error, setError] = useState("");

	const preview = useMemo(() => parseForPreview(json), [json]);

	const API = { "X-API-Key": "f1graphics" } as const;
	const JAPI = { ...API, "Content-Type": "application/json" } as const;

	async function doStore(): Promise<boolean> {
		let parsed: unknown;
		try {
			parsed = JSON.parse(json);
		} catch {
			setError("Invalid JSON");
			return false;
		}
		if (speedOverride !== null)
			parsed = {
				...(parsed as Record<string, unknown>),
				speedMultiplier: speedOverride,
			};
		const res = await fetch("/api/replay", {
			method: "POST",
			headers: JAPI,
			body: JSON.stringify(parsed),
		});
		if (!res.ok) {
			setError("Failed to store");
			return false;
		}
		setStored(true);
		setError("");
		return true;
	}

	async function handleStart() {
		const ok = stored || (await doStore());
		if (!ok) return;
		const res = await fetch("/api/replay/start", {
			method: "POST",
			headers: API,
		});
		if (!res.ok) {
			setError("Failed to start");
			return;
		}
	}

	async function handleStop() {
		await fetch("/api/replay/stop", { method: "POST", headers: API });
		setStored(false);
	}

	const overlayOn = !!state.replayOverlay;
	const pipOn = !!state.replayOverlayPip;
	const raceRunning = !!state.replayActive;
	const raceMode = raceRunning ? "running" : stored ? "stored" : "idle";

	const raceModeColor =
		raceMode === "running"
			? "#44ff44"
			: raceMode === "stored"
				? "#4488ff"
				: "#444";
	const raceModeBg =
		raceMode === "running"
			? "#081a08"
			: raceMode === "stored"
				? "#08101a"
				: "#111";
	const raceModeBdr =
		raceMode === "running"
			? "#1a4a1a"
			: raceMode === "stored"
				? "#1a2a50"
				: "#1e1e1e";
	const raceModeLabel =
		raceMode === "running"
			? "● RUNNING"
			: raceMode === "stored"
				? "● READY"
				: "● IDLE";

	return (
		<div
			style={{
				display: "grid",
				gridTemplateColumns: "1fr 300px",
				gap: 12,
				alignItems: "start",
			}}
		>
			{/* Left: JSON editor */}
			<Panel title="Race Replay — Definition">
				<div
					style={{
						fontSize: 10,
						color: "#555",
						marginBottom: 8,
						lineHeight: 1.6,
					}}
				>
					Paste a timing replay schema. Times are absolute from
					session start in{" "}
					<code style={{ color: "#777" }}>MM:SS.cs</code> format.{" "}
					<a
						href="/api/replay/schema"
						target="_blank"
						style={{ color: "#4488ff", textDecoration: "none" }}
						rel="noopener"
					>
						Full schema →
					</a>
				</div>
				<textarea
					value={json}
					onChange={(e) => setJson(e.target.value)}
					spellCheck={false}
					style={{
						width: "100%",
						height: 540,
						background: "#0d0d0d",
						border: "1px solid #1e1e1e",
						borderRadius: 4,
						color: "#ccc",
						fontFamily: "monospace",
						fontSize: 11,
						padding: 10,
						resize: "vertical",
						outline: "none",
						boxSizing: "border-box",
					}}
				/>
			</Panel>

			{/* Right column */}
			<div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
				{/* ── Replay Overlay ── */}
				<Panel title="Replay Overlay">
					<div
						style={{
							fontSize: 10,
							color: "#555",
							marginBottom: 10,
							lineHeight: 1.6,
						}}
					>
						Shows the{" "}
						<strong style={{ color: "#888" }}>⏮ REPLAY</strong> bug
						on the broadcast output when the director cuts to a
						highlight clip. Trigger manually or via a{" "}
						<code style={{ color: "#777" }}>replayOverlay</code>{" "}
						event in the race replay schema.
					</div>

					{/* Status pill */}
					<div
						style={{
							fontSize: 12,
							fontWeight: 700,
							padding: "8px 12px",
							borderRadius: 5,
							background: overlayOn ? "#081a08" : "#111",
							color: overlayOn ? "#44ff88" : "#444",
							border: `1px solid ${overlayOn ? "#1a4a1a" : "#1e1e1e"}`,
							textAlign: "center",
							letterSpacing: "0.12em",
							marginBottom: 10,
						}}
					>
						{overlayOn ? "⏮  OVERLAY ACTIVE" : "—  OVERLAY OFF"}
					</div>

					{/* Toggle */}
					<button
						style={{
							...btn(
								overlayOn,
								overlayOn ? "#0d1a0d" : "#1a1a1a",
								overlayOn ? "#CC0000" : "#00A651",
							),
							width: "100%",
							fontSize: 13,
							padding: "10px 0",
							marginBottom: 6,
						}}
						onClick={() => send({ replayOverlay: !overlayOn })}
					>
						{overlayOn ? "HIDE OVERLAY" : "SHOW OVERLAY"}
					</button>

					{/* PiP toggle */}
					<button
						style={{
							...btn(
								pipOn,
								pipOn ? "#0d0d1a" : "#111",
								pipOn ? "#4488ff" : "#555",
							),
							width: "100%",
							fontSize: 11,
							padding: "7px 0",
						}}
						onClick={() => send({ replayOverlayPip: !pipOn })}
					>
						{pipOn ? "◼  PiP ON" : "◻  PiP OFF"}
					</button>
				</Panel>

				{/* ── Race Replay Controls ── */}
				<Panel title="Race Replay — Controls">
					{/* Status */}
					<div
						style={{
							fontSize: 11,
							fontWeight: 700,
							padding: "6px 10px",
							borderRadius: 5,
							background: raceModeBg,
							color: raceModeColor,
							border: `1px solid ${raceModeBdr}`,
							textAlign: "center",
							letterSpacing: "0.12em",
							marginBottom: 10,
						}}
					>
						{raceModeLabel}
					</div>

					{/* Speed */}
					<div
						style={{
							fontSize: 9,
							color: "#444",
							letterSpacing: "0.1em",
							marginBottom: 5,
						}}
					>
						PLAYBACK SPEED
					</div>
					<div style={{ display: "flex", gap: 4, marginBottom: 12 }}>
						{([null, 2, 5, 10] as (number | null)[]).map((s) => (
							<button
								key={s ?? "1x"}
								style={{
									...smBtn(speedOverride === s),
									flex: 1,
								}}
								onClick={() => setSpeedOverride(s)}
							>
								{s === null ? "1×" : `${s}×`}
							</button>
						))}
					</div>

					{/* Error */}
					{error && (
						<div
							style={{
								fontSize: 11,
								color: "#ff6666",
								background: "#1a0808",
								border: "1px solid #3a1010",
								borderRadius: 4,
								padding: "6px 10px",
								marginBottom: 8,
							}}
						>
							{error}
						</div>
					)}

					{/* Actions */}
					{!raceRunning ? (
						<div
							style={{
								display: "flex",
								flexDirection: "column",
								gap: 6,
							}}
						>
							<button
								style={{
									...btn(false, "#0d1a0d"),
									color: "#00A651",
									fontWeight: 800,
									fontSize: 13,
									padding: "10px 0",
								}}
								onClick={handleStart}
							>
								▶ START RACE REPLAY
							</button>
							<div style={{ display: "flex", gap: 6 }}>
								<button
									style={{
										...btn(false, "#0d0d1a"),
										color: "#4488ff",
										flex: 1,
									}}
									onClick={() => {
										void doStore();
									}}
								>
									STORE
								</button>
								{stored && (
									<button
										style={{
											...btn(false, "#1a0d0d"),
											color: "#ff6666",
										}}
										onClick={() => setStored(false)}
									>
										CLEAR
									</button>
								)}
							</div>
						</div>
					) : (
						<button
							style={{
								...btn(true, "#1a0808", "#CC0000"),
								width: "100%",
								fontSize: 13,
								padding: "10px 0",
							}}
							onClick={() => {
								void handleStop();
							}}
						>
							■ STOP RACE REPLAY
						</button>
					)}
				</Panel>

				{/* ── Timeline preview ── */}
				{preview && (
					<Panel
						title={`Timeline · ~${fmtDuration(preview.durationMs, speedOverride ?? preview.speedMultiplier)} real-time`}
					>
						<div
							style={{
								fontSize: 9,
								color: "#444",
								letterSpacing: "0.1em",
								marginBottom: 5,
							}}
						>
							CARS
						</div>
						{preview.cars.map((car) => (
							<div
								key={car.code}
								style={{
									display: "flex",
									alignItems: "center",
									gap: 6,
									marginBottom: 3,
								}}
							>
								<div
									style={{
										width: 3,
										height: 12,
										background: car.teamColor,
										borderRadius: 1,
										flexShrink: 0,
									}}
								/>
								<span
									style={{
										color: "#fff",
										fontWeight: 700,
										fontSize: 11,
										width: 40,
										flexShrink: 0,
									}}
								>
									{car.code}
								</span>
								<span
									style={{
										color: "#555",
										fontSize: 10,
										flex: 1,
									}}
								>
									{car.firstName} {car.lastName}
								</span>
								<span
									style={{
										color: "#333",
										fontFamily: "monospace",
										fontSize: 10,
									}}
								>
									{car.checkpoints}pts · {car.lastTime}
								</span>
							</div>
						))}

						{preview.events.length > 0 && (
							<>
								<div
									style={{
										fontSize: 9,
										color: "#444",
										letterSpacing: "0.1em",
										margin: "8px 0 5px",
									}}
								>
									EVENTS
								</div>
								{preview.events.map((ev, i) => (
									<div
										key={i}
										style={{
											display: "flex",
											gap: 6,
											fontSize: 10,
											marginBottom: 2,
											alignItems: "center",
										}}
									>
										<span
											style={{
												color: "#333",
												fontFamily: "monospace",
												width: 50,
												flexShrink: 0,
											}}
										>
											{ev.time}
										</span>
										<span
											style={{
												fontWeight: 700,
												flexShrink: 0,
												color:
													ev.type === "FLAG"
														? "#FFD700"
														: ev.type === "RETIRED"
															? "#ff6666"
															: ev.type ===
																	"OVERLAY"
																? "#44ffaa"
																: ev.type.includes(
																			"PIT",
																		)
																	? "#FFD700"
																	: "#4488ff",
											}}
										>
											{ev.type}
										</span>
										<span style={{ color: "#555" }}>
											{ev.detail}
										</span>
									</div>
								))}
							</>
						)}
					</Panel>
				)}
			</div>
		</div>
	);
}

// ── App ────────────────────────────────────────────────────────────────────

function ControlApp() {
	const [state, setState] = useState<AppState | null>(null);
	const [ws, setWs] = useState<WebSocket | null>(null);
	const [connected, setConnected] = useState(false);
	const [activeTab, setActiveTab] = useState<Tab>("SESSION");

	useEffect(() => {
		function connect() {
			const socket = new WebSocket(`ws://${location.host}/ws`);
			socket.onopen = () => {
				setConnected(true);
				setWs(socket);
			};
			socket.onmessage = (e) => {
				try {
					const msg = JSON.parse(e.data);
					if (msg.type === "state") setState(msg.data);
					else if (msg.type === "patch")
						setState((prev) =>
							prev ? { ...prev, ...msg.data } : prev,
						);
				} catch {}
			};
			socket.onclose = () => {
				setConnected(false);
				setTimeout(connect, 2000);
			};
			return socket;
		}
		const s = connect();
		return () => s.close();
	}, []);

	const send = useCallback(
		(patch: Partial<AppState>) => {
			if (ws?.readyState === WebSocket.OPEN) {
				ws.send(JSON.stringify({ type: "update", data: patch }));
			}
		},
		[ws],
	);

	function swapPositions(posA: number, posB: number) {
		if (!state) return;
		const drivers = state.drivers.map((d) => {
			if (d.position === posA) return { ...d, position: posB };
			if (d.position === posB) return { ...d, position: posA };
			return d;
		});
		send({ drivers });
	}

	function showLowerThird(code: string) {
		if (!state) return;
		send({
			lowerThird: {
				...state.lowerThird,
				visible: true,
				type: "driver",
				primaryDriver: code,
			},
		});
	}

	if (!state) {
		return (
			<div style={{ padding: 40, color: "#555", fontSize: 14 }}>
				{connected ? "Waiting..." : "Connecting..."}
			</div>
		);
	}

	const sorted = [...state.drivers].sort((a, b) => a.position - b.position);

	return (
		<div style={{ padding: "12px 16px", maxWidth: 1400, margin: "0 auto" }}>
			{/* Header */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					gap: 10,
					marginBottom: 14,
					paddingBottom: 12,
					borderBottom: "1px solid #222",
				}}
			>
				<div
					style={{
						fontSize: 16,
						fontWeight: 700,
						color: "#fff",
						letterSpacing: "0.08em",
					}}
				>
					F1 GRAPHICS
				</div>
				<div style={{ fontSize: 10, color: "#444" }}>CONTROL PANEL</div>
				<div
					style={{
						marginLeft: "auto",
						display: "flex",
						gap: 10,
						alignItems: "center",
					}}
				>
					<div style={{ fontSize: 10, color: "#666" }}>
						{state.sessionType.toUpperCase()} · {state.sessionName}
					</div>
					<div
						style={{
							fontSize: 10,
							padding: "3px 9px",
							borderRadius: 12,
							background: connected ? "#0a2a0a" : "#2a0a0a",
							color: connected ? "#44ff44" : "#ff4444",
							border: `1px solid ${connected ? "#1a4a1a" : "#4a1a1a"}`,
						}}
					>
						{connected ? "● LIVE" : "● DISCONNECTED"}
					</div>
				</div>
			</div>

			<TabBar active={activeTab} onChange={setActiveTab} />

			{activeTab === "SESSION" && (
				<SessionTab state={state} send={send} />
			)}
			{activeTab === "TOWER" && (
				<TowerTab state={state} send={send} sorted={sorted} />
			)}
			{activeTab === "OVERLAYS" && (
				<OverlaysTab state={state} send={send} sorted={sorted} />
			)}
			{activeTab === "GRID" && (
				<GridTab
					state={state}
					send={send}
					sorted={sorted}
					swapPositions={swapPositions}
					showLowerThird={showLowerThird}
				/>
			)}
			{activeTab === "CLASSES" && (
				<ClassesTab state={state} send={send} />
			)}
			{activeTab === "REPLAY" && <ReplayTab state={state} send={send} />}
		</div>
	);
}

const root = createRoot(document.getElementById("root")!);
root.render(<ControlApp />);
