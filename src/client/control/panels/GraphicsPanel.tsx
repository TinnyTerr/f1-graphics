import { useState } from "react";
import type {
	AppState,
	DeepPartial,
	Driver,
	LowerThirdConfig,
	TowerMode,
} from "../../shared/types";

const _inp: React.CSSProperties = {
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

const TOWER_MODES: { value: TowerMode; label: string; desc: string }[] = [
	{ value: "gap", label: "GAP", desc: "Gap to leader" },
	{ value: "interval", label: "INT", desc: "Gap to car ahead" },
	{ value: "tyre", label: "TYRE", desc: "Compound + laps" },
	{ value: "positions", label: "POS", desc: "Positions gained/lost" },
	{ value: "pit_stops", label: "PITS", desc: "Stop count" },
	{ value: "full_names", label: "NAMES", desc: "Full driver surnames" },
];

type LTType = LowerThirdConfig["type"];

export function GraphicsPanel({
	state,
	send,
	sorted,
}: {
	state: AppState;
	send: (p: DeepPartial<AppState>) => void;
	sorted: Driver[];
}) {
	const { graphics } = state;
	const lt = graphics.lowerThird;
	const [ltType, setLtType] = useState<LTType>("solo");
	const [ltDrivers, setLtDrivers] = useState<string[]>([]);

	// Fight group state (stored on drivers via inFight field)
	const [fightId, setFightId] = useState<string | null>(null);
	const fightDrivers = sorted
		.filter((d) => fightId && d.inFight === fightId)
		.map((d) => d.code);

	function applyLowerThird() {
		if (ltDrivers.length === 0) return;
		send({
			graphics: { lowerThird: { type: ltType, drivers: ltDrivers } },
		});
	}

	function hideLowerThird() {
		send({ graphics: { lowerThird: null } });
	}

	function toggleFightDriver(code: string) {
		const id = fightId ?? `fight-${Date.now()}`;
		if (!fightId) setFightId(id);
		const isIn = sorted.find((d) => d.code === code)?.inFight === id;
		const drivers = state.drivers.map((d) => {
			if (d.code === code) return { ...d, inFight: isIn ? null : id };
			return d;
		});
		send({ drivers });
	}

	function clearFight() {
		const drivers = state.drivers.map((d) => ({ ...d, inFight: null }));
		send({ drivers });
		setFightId(null);
	}

	function toggleDriver(code: string) {
		setLtDrivers((prev) =>
			prev.includes(code)
				? prev.filter((c) => c !== code)
				: [...prev, code],
		);
	}

	return (
		<div
			style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}
		>
			{/* Tower mode */}
			<Panel title="Timing Tower Mode">
				<div
					style={{
						display: "flex",
						gap: 6,
						marginBottom: 10,
						flexWrap: "wrap",
					}}
				>
					<button
						type="button"
						style={btn(!graphics.timingTower, "#1a1a1a", "#fff")}
						onClick={() =>
							send({
								graphics: {
									timingTower: !graphics.timingTower,
								},
							})
						}
					>
						{graphics.timingTower ? "VISIBLE" : "HIDDEN"}
					</button>
				</div>
				<div
					style={{ display: "flex", flexDirection: "column", gap: 5 }}
				>
					{TOWER_MODES.map((m) => (
						<button
							type="button"
							key={m.value}
							style={
								{
									display: "flex",
									alignItems: "center",
									gap: 10,
									padding: "8px 12px",
									background:
										graphics.timingTowerMode === m.value
											? "rgba(255,255,255,0.1)"
											: "#1a1a1a",
									border: `1px solid ${graphics.timingTowerMode === m.value ? "rgba(255,255,255,0.3)" : "#2a2a2a"}`,
									borderRadius: 5,
									cursor: "pointer",
									textAlign: "left",
								} as React.CSSProperties
							}
							onClick={() =>
								send({ graphics: { timingTowerMode: m.value } })
							}
						>
							<span
								style={{
									fontFamily:
										"Titillium Web, Arial, sans-serif",
									fontSize: 11,
									fontWeight: 800,
									letterSpacing: "0.1em",
									color:
										graphics.timingTowerMode === m.value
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
										graphics.timingTowerMode === m.value
											? "#bbb"
											: "#444",
								}}
							>
								{m.desc}
							</span>
						</button>
					))}
				</div>
			</Panel>

			<div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
				{/* Lower Third builder */}
				<Panel title="Lower Third">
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
								"solo",
								"battle",
								"podium",
								"sector",
								"battle_full",
							] as LTType[]
						).map((t) => (
							<button
								type="button"
								key={t}
								style={{
									...btn(ltType === t),
									fontSize: 10,
									padding: "4px 8px",
								}}
								onClick={() => {
									setLtType(t);
									setLtDrivers([]);
								}}
							>
								{t.replace("_", " ").toUpperCase()}
							</button>
						))}
					</div>
					<div
						style={{
							display: "flex",
							flexWrap: "wrap",
							gap: 4,
							marginBottom: 10,
						}}
					>
						{sorted.map((d) => (
							<button
								type="button"
								key={d.code}
								style={
									{
										padding: "4px 9px",
										border: ltDrivers.includes(d.code)
											? `1px solid ${d.teamColour}`
											: "1px solid #2a2a2a",
										borderRadius: 4,
										background: ltDrivers.includes(d.code)
											? `${d.teamColour}22`
											: "#1a1a1a",
										color: ltDrivers.includes(d.code)
											? "#fff"
											: "#888",
										fontFamily:
											"Titillium Web, Arial, sans-serif",
										fontSize: 11,
										fontWeight: 700,
										cursor: "pointer",
									} as React.CSSProperties
								}
								onClick={() => toggleDriver(d.code)}
							>
								{d.code}
							</button>
						))}
					</div>
					<div style={{ display: "flex", gap: 6 }}>
						<button
							type="button"
							style={btn(false, "#1e2a4a", "#4477ff")}
							onClick={applyLowerThird}
						>
							SHOW ({ltDrivers.length})
						</button>
						<button
							type="button"
							style={{ ...btn(false), color: "#ff6666" }}
							onClick={hideLowerThird}
						>
							HIDE
						</button>
					</div>
					{lt && (
						<div
							style={{
								marginTop: 8,
								padding: "6px 10px",
								background: "#111",
								borderRadius: 4,
								fontSize: 10,
								color: "#888",
							}}
						>
							Active: {lt.type} — {lt.drivers.join(", ")}
						</div>
					)}
				</Panel>

				{/* Fight group builder */}
				<Panel title="Fight Group">
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 8 }}
					>
						Highlight a battle in the timing tower. Select 2–4
						drivers.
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
							const active = fightId
								? d.inFight === fightId
								: false;
							return (
								<button
									type="button"
									key={d.code}
									style={
										{
											padding: "4px 9px",
											border: active
												? `1px solid ${d.teamColour}`
												: "1px solid #2a2a2a",
											borderRadius: 4,
											background: active
												? `${d.teamColour}22`
												: "#1a1a1a",
											color: active ? "#fff" : "#888",
											fontFamily:
												"Titillium Web, Arial, sans-serif",
											fontSize: 11,
											fontWeight: 700,
											cursor: "pointer",
										} as React.CSSProperties
									}
									onClick={() => toggleFightDriver(d.code)}
								>
									{d.code}
								</button>
							);
						})}
					</div>
					<div style={{ display: "flex", gap: 6 }}>
						<button
							type="button"
							style={btn(
								fightDrivers.length > 0,
								"#1e1e00",
								"#FFD700",
							)}
							onClick={clearFight}
						>
							{fightDrivers.length > 0
								? `FIGHT ACTIVE (${fightDrivers.length})`
								: "NO FIGHT"}
						</button>
						{fightDrivers.length > 0 && (
							<button
								type="button"
								style={{ ...btn(false), color: "#ff6666" }}
								onClick={clearFight}
							>
								CLEAR
							</button>
						)}
					</div>
				</Panel>

				{/* Other toggles */}
				<Panel title="Overlays">
					{[
						{ label: "Popouts", key: "popoutsEnabled" as const },
						{ label: "Track Map", key: "trackMap" as const },
						{ label: "Tyre Overlay", key: "tyreOverlay" as const },
						{ label: "Live PiP", key: "livePiP" as const },
					].map(({ label, key }) => (
						<div
							key={key}
							style={{
								display: "flex",
								justifyContent: "space-between",
								alignItems: "center",
								marginBottom: 8,
							}}
						>
							<span style={{ fontSize: 12, color: "#bbb" }}>
								{label}
							</span>
							<button
								type="button"
								style={{
									...btn(
										!!graphics[key],
										"#252525",
										"#4488ff",
									),
									padding: "4px 12px",
									fontSize: 10,
								}}
								onClick={() =>
									send({
										graphics: { [key]: !graphics[key] },
									})
								}
							>
								{graphics[key] ? "ON" : "OFF"}
							</button>
						</div>
					))}
				</Panel>
			</div>
		</div>
	);
}
