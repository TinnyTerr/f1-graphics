import { useState } from "react";
import { useServerField } from "../useServerField";
import type {
	AppState,
	DeepPartial,
	Driver,
	LowerThirdConfig,
	Series,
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
	{ value: "tyres", label: "TYRE", desc: "Compound + laps" },
	{ value: "positions", label: "POS", desc: "Positions gained/lost" },
	{ value: "pitStops", label: "PITS", desc: "Stop count" },
	{ value: "names", label: "NAMES", desc: "Full driver surnames" },
	{
		value: "mini_header",
		label: "MINI HDR",
		desc: "Half-width: header only",
	},
	{
		value: "mini_tower",
		label: "MINI",
		desc: "Half-width: header + first page of rows",
	},
	{
		value: "header",
		label: "HEADER",
		desc: "Only timing tower header (full width)",
	},
	{ value: "hidden", label: "HIDDEN", desc: "Hides the timing tower" },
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
	const escDrivers: string[] = graphics.onboard.drivers ?? [];

	// The staging selection is genuinely local — it's what the operator is
	// building before hitting SHOW — but it seeds from whatever is currently
	// on air, so the panel opens reflecting reality instead of "simple/none".
	const ltType = useServerField<LTType>(lt?.type ?? "simple");
	const ltDrivers = useServerField<string[]>(lt?.drivers ?? []);

	// Fight groups live on the drivers themselves (driver.inFight). Deriving the
	// active group from state rather than remembering a client-generated id means
	// a reload or a second operator window still sees the group that is on air.
	const activeFightDrivers = sorted
		.filter((d) => d.inFight)
		.map((d) => d.code);
	const [stagedDrivers, setStagedDrivers] = useState<string[]>([]);

	function applyLowerThird() {
		if (ltDrivers.value.length === 0) return;
		send({
			graphics: {
				lowerThird: {
					type: ltType.value,
					drivers: ltDrivers.value,
				},
			},
		});
		ltType.commit();
		ltDrivers.commit();
	}

	function hideLowerThird() {
		send({ graphics: { lowerThird: null } });
	}

	function toggleFightDriver(code: string) {
		setStagedDrivers((prev) =>
			prev.includes(code)
				? prev.filter((c) => c !== code)
				: [...prev, code],
		);
	}

	function commitFight() {
		if (stagedDrivers.length < 2) return;
		const id = `fight-${Date.now()}`;
		const drivers = state.drivers.map((d) => ({
			...d,
			inFight: stagedDrivers.includes(d.code) ? id : null,
		}));
		send({ drivers });
		setStagedDrivers([]);
	}

	function clearFight() {
		const drivers = state.drivers.map((d) => ({ ...d, inFight: null }));
		send({ drivers });
		setStagedDrivers([]);
	}

	function toggleDriver(code: string) {
		const prev = ltDrivers.value;
		ltDrivers.set(
			prev.includes(code)
				? prev.filter((c) => c !== code)
				: [...prev, code],
		);
	}

	function toggleEscDriver(code: string) {
		const next = escDrivers.includes(code)
			? escDrivers.filter((c) => c !== code)
			: [...escDrivers, code];
		send({ graphics: { onboard: { drivers: next } } });
	}

	function clearEscDrivers() {
		send({
			graphics: {
				onboard: { drivers: [], active: false, pipDriver: null },
			},
		});
	}

	return (
		<div
			style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}
		>
			{/* Tower mode */}
			<Panel title="Timing Tower Mode">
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
										graphics.tower.mode === m.value
											? "rgba(255,255,255,0.1)"
											: "#1a1a1a",
									border: `1px solid ${graphics.tower.mode === m.value ? "rgba(255,255,255,0.3)" : "#2a2a2a"}`,
									borderRadius: 5,
									cursor: "pointer",
									textAlign: "left",
								} as React.CSSProperties
							}
							onClick={() =>
								send({ graphics: { tower: { mode: m.value } } })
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
										graphics.tower.mode === m.value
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
										graphics.tower.mode === m.value
											? "#bbb"
											: "#444",
								}}
							>
								{m.desc}
							</span>
						</button>
					))}
				</div>

				{/* Header session-type label */}
				<div
					style={{
						marginTop: 12,
						display: "flex",
						flexDirection: "column",
						gap: 6,
					}}
				>
					<div
						style={{
							fontSize: 10,
							fontWeight: 700,
							letterSpacing: "0.12em",
							color: "#555",
							textTransform: "uppercase",
						}}
					>
						Header Label
					</div>
					<div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
						<button
							type="button"
							style={btn(!graphics.sessionLabel)}
							onClick={() =>
								send({ graphics: { sessionLabel: null } })
							}
						>
							AUTO
						</button>
						{[
							"RACE",
							"QUALIFYING",
							"HYPERPOLE",
							"SPRINT",
							"PRACTICE",
						].map((l) => (
							<button
								type="button"
								key={l}
								style={btn(graphics.sessionLabel === l)}
								onClick={() =>
									send({ graphics: { sessionLabel: l } })
								}
							>
								{l}
							</button>
						))}
					</div>
					<input
						style={_inp}
						placeholder="Custom label…"
						value={graphics.sessionLabel ?? ""}
						onChange={(e) =>
							send({
								graphics: {
									sessionLabel: e.target.value || null,
								},
							})
						}
					/>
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
								"simple",
								"battle",
								"sector",
								"lap",
								"history",
								"podium",
							] as LTType[]
						).map((t) => (
							<button
								type="button"
								key={t}
								style={{
									...btn(ltType.value === t),
									fontSize: 10,
									padding: "4px 8px",
								}}
								onClick={() => {
									ltType.set(t);
									ltDrivers.set([]);
								}}
							>
								{t.toUpperCase()}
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
										border: ltDrivers.value.includes(d.code)
											? `1px solid ${d.teamColour}`
											: "1px solid #2a2a2a",
										borderRadius: 4,
										background: ltDrivers.value.includes(d.code)
											? `${d.teamColour}22`
											: "#1a1a1a",
										color: ltDrivers.value.includes(d.code)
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
							SHOW ({ltDrivers.value.length})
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
						Stage 2–4 drivers, then commit to show in overlay.
					</div>

					{/* Active fight indicator */}
					{activeFightDrivers.length > 0 && (
						<div
							style={{
								marginBottom: 8,
								padding: "4px 8px",
								background: "#1a1500",
								borderRadius: 4,
								border: "1px solid rgba(255,200,0,0.2)",
								fontSize: 10,
								color: "#FFD700",
							}}
						>
							LIVE: {activeFightDrivers.join(" vs ")}
						</div>
					)}

					<div
						style={{
							display: "flex",
							flexWrap: "wrap",
							gap: 4,
							marginBottom: 8,
						}}
					>
						{sorted.map((d) => {
							const staged = stagedDrivers.includes(d.code);
							const committed = activeFightDrivers.includes(
								d.code,
							);
							return (
								<button
									type="button"
									key={d.code}
									style={
										{
											padding: "4px 9px",
											border: staged
												? `1px dashed ${d.teamColour}`
												: committed
													? `1px solid ${d.teamColour}`
													: "1px solid #2a2a2a",
											borderRadius: 4,
											background: staged
												? `${d.teamColour}11`
												: committed
													? `${d.teamColour}22`
													: "#1a1a1a",
											color:
												staged || committed
													? "#fff"
													: "#888",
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
							style={{
								...btn(
									stagedDrivers.length >= 2,
									"#1a1500",
									"#FFD700",
								),
								opacity: stagedDrivers.length >= 2 ? 1 : 0.4,
								cursor:
									stagedDrivers.length >= 2
										? "pointer"
										: "not-allowed",
							}}
							onClick={commitFight}
							disabled={stagedDrivers.length < 2}
						>
							COMMIT ({stagedDrivers.length})
						</button>
						{(activeFightDrivers.length > 0 ||
							stagedDrivers.length > 0) && (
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

				{/* ESC (On Board) drivers */}
				<Panel title="On Board Drivers">
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 8 }}
					>
						Select drivers shown in ON BOARD tower mode. Pick a PiP
						driver to show their onboard.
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
							const active = escDrivers.includes(d.code);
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
									onClick={() => toggleEscDriver(d.code)}
								>
									{d.code}
								</button>
							);
						})}
					</div>
					<div
						style={{
							display: "flex",
							gap: 6,
							alignItems: "center",
							flexWrap: "wrap",
						}}
					>
						<button
							type="button"
							style={{
								...btn(
									!!graphics.onboard.active,
									"#1a1500",
									"#FFD700",
								),
								opacity: escDrivers.length > 0 ? 1 : 0.4,
								color: graphics.onboard.active ? "#111" : "#FFD700",
							}}
							disabled={escDrivers.length === 0}
							onClick={() =>
								send({
									graphics: {
										onboard: {
											active: !graphics.onboard.active,
										},
									},
								})
							}
						>
							ON BOARD {graphics.onboard.active ? "ON" : "OFF"}
						</button>
						{escDrivers.length > 0 && (
							<button
								type="button"
								style={{ ...btn(false), color: "#ff6666" }}
								onClick={clearEscDrivers}
							>
								CLEAR
							</button>
						)}
					</div>
					{escDrivers.length > 0 && (
						<>
							<div
								style={{
									marginTop: 8,
									padding: "5px 10px",
									background: "#111",
									borderRadius: 4,
									fontSize: 10,
									color: "#FFD700",
								}}
							>
								{escDrivers.join(" · ")}
							</div>
							{/* PiP driver selector */}
							<div style={{ marginTop: 8 }}>
								<div
									style={{
										fontSize: 10,
										color: "#555",
										marginBottom: 6,
									}}
								>
									ONBOARD PiP
								</div>
								<div
									style={{
										display: "flex",
										flexWrap: "wrap",
										gap: 4,
									}}
								>
									<button
										type="button"
										style={{
											...btn(
												graphics.onboard.pipDriver === null,
												"#1a1a1a",
												"#333",
											),
											fontSize: 10,
											padding: "3px 8px",
										}}
										onClick={() =>
											send({
												graphics: {
													onboard: { pipDriver: null },
												},
											})
										}
									>
										NONE
									</button>
									{sorted
										.filter((d) =>
											escDrivers.includes(d.code),
										)
										.map((d) => (
											<button
												type="button"
												key={d.code}
												style={
													{
														padding: "3px 9px",
														border:
															graphics.onboard.pipDriver ===
															d.code
																? `1px solid ${d.teamColour}`
																: "1px solid #2a2a2a",
														borderRadius: 4,
														background:
															graphics.onboard.pipDriver ===
															d.code
																? `${d.teamColour}22`
																: "#1a1a1a",
														color:
															graphics.onboard.pipDriver ===
															d.code
																? "#fff"
																: "#888",
														fontFamily:
															"Titillium Web, Arial, sans-serif",
														fontSize: 11,
														fontWeight: 700,
														cursor: "pointer",
													} as React.CSSProperties
												}
												onClick={() =>
													send({
														graphics: {
															onboard: {
																pipDriver:
																	graphics
																		.onboard
																		.pipDriver ===
																	d.code
																		? null
																		: d.code,
															},
														},
													})
												}
											>
												{d.code}
											</button>
										))}
								</div>
							</div>
						</>
					)}
				</Panel>

				{/* Series selector */}
				<Panel title="Series">
					<div style={{ display: "flex", gap: 6 }}>
						{(["F1", "F2", "F3"] as Series[]).map((s) => (
							<button
								type="button"
								key={s}
								style={{
									...btn(
										graphics.series === s,
										"#252525",
										"#E8002D",
									),
									fontSize: 11,
									padding: "6px 14px",
									fontWeight: 800,
									letterSpacing: "0.08em",
								}}
								onClick={() =>
									send({ graphics: { series: s } })
								}
							>
								{s}
							</button>
						))}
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
