import { useState } from "react";
import type {
	AppState,
	DeepPartial,
	Driver,
	DriverIdent,
	GraphicsTheme,
	LowerThirdConfig,
	Series,
	TowerLayout,
	TowerMode,
} from "../../shared/types";
import { GRAPHICS_THEMES } from "../../shared/types";
import {
	inp as _inp,
	btn,
	DriverChip,
	Hint,
	Label,
	NumberField,
	Panel,
	Row,
	Segmented,
	Toggle,
} from "../ui";
import { useServerField } from "../useServerField";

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

const LAYOUTS: { value: TowerLayout; label: string; title: string }[] = [
	{ value: "mixed", label: "MIXED", title: "One combined order" },
	{
		value: "per_class",
		label: "PER CLASS",
		title: "Grouped under class headers, class positions and gaps",
	},
	{
		value: "per_level",
		label: "PER LEVEL",
		title: "Grouped under driver rating tiers (Bronze, Silver, …)",
	},
];

const IDENTS: { value: DriverIdent; label: string; title: string }[] = [
	{ value: "code", label: "CODE", title: "Three-letter code, e.g. VER" },
	{ value: "number", label: "NUMBER", title: "Car number only" },
	{ value: "both", label: "BOTH", title: "Number chip beside the code" },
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
	const tower = graphics.tower;
	const lt = graphics.lowerThird;
	const escDrivers: string[] = graphics.onboard.drivers ?? [];

	function sendTower(patch: DeepPartial<AppState["graphics"]["tower"]>) {
		send({ graphics: { tower: patch } });
	}

	// The staging selection is genuinely local — it's what the operator is
	// building before hitting SHOW — but it seeds from whatever is currently
	// on air, so the panel opens reflecting reality instead of "simple/none".
	const ltType = useServerField<LTType>(lt?.type ?? "simple");
	const ltDrivers = useServerField<string[]>(
		lt?.drivers ?? [],
		(a, b) => a.length === b.length && a.every((v, i) => v === b[i]),
	);

	// Fight groups live on the drivers themselves (driver.inFight). Deriving the
	// active group from state rather than remembering a client-generated id means
	// a reload or a second operator window still sees the group that is on air.
	const activeFightDrivers = sorted
		.filter((d) => d.inFight)
		.map((d) => d.code);
	const [stagedDrivers, setStagedDrivers] = useState<string[]>([]);

	function applyLowerThird() {
		if (ltType.value !== "podium" && ltDrivers.value.length === 0) return;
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
			<div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
				{/* Graphics Era / Theme */}
				<Panel title="Graphics Style / Era">
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 5,
						}}
					>
						{GRAPHICS_THEMES.map((t) => {
							const active =
								(graphics.theme ?? "f1-2021") === t.id;
							return (
								<button
									type="button"
									key={t.id}
									style={
										{
											display: "flex",
											flexDirection: "column",
											gap: 2,
											padding: "8px 12px",
											background: active
												? "rgba(232,0,45,0.16)"
												: "#1a1a1a",
											border: `1px solid ${active ? "#E8002D" : "#2a2a2a"}`,
											borderRadius: 5,
											cursor: "pointer",
											textAlign: "left",
										} as React.CSSProperties
									}
									onClick={() =>
										send({
											graphics: {
												theme: t.id as GraphicsTheme,
											},
										})
									}
								>
									<span
										style={{
											fontFamily:
												"Titillium Web, Arial, sans-serif",
											fontSize: 11,
											fontWeight: 800,
											letterSpacing: "0.1em",
											color: active ? "#fff" : "#aaa",
										}}
									>
										{t.label}
									</span>
									<span
										style={{
											fontFamily:
												"Titillium Web, Arial, sans-serif",
											fontSize: 10,
											color: active ? "#ccc" : "#555",
										}}
									>
										{t.desc}
									</span>
								</button>
							);
						})}
					</div>
				</Panel>

				{/* Tower mode */}
				<Panel title="Timing Tower Mode">
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 5,
						}}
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
									send({
										graphics: { tower: { mode: m.value } },
									})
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
						<div
							style={{
								display: "flex",
								flexWrap: "wrap",
								gap: 6,
							}}
						>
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

				{/* Row content */}
				<Panel title="Tower Rows">
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 8,
						}}
					>
						<Row>
							<Label>Driver ident</Label>
							<Segmented
								small
								value={tower.driverIdent ?? "code"}
								options={IDENTS}
								onChange={(v) => sendTower({ driverIdent: v })}
							/>
						</Row>
						<Toggle
							label="Level badges"
							value={!!tower.showLevels}
							onChange={(v) => sendTower({ showLevels: v })}
							hint="Bronze / Silver / Gold … chip on each row"
						/>
						<Toggle
							label="Local yellow"
							value={tower.showLocalYellow ?? true}
							onChange={(v) => sendTower({ showLocalYellow: v })}
							activeBg="#FFD700"
							hint="Show single yellows on the header"
						/>
					</div>
				</Panel>

				{/* Layout + scrolling — moved off the CLASSES tab, which now only
			    defines the classes and levels themselves. */}
				<Panel title="Tower Layout">
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 8,
						}}
					>
						<Row>
							<Label>Layout</Label>
							<Segmented
								small
								value={tower.layout}
								options={LAYOUTS}
								onChange={(v) => sendTower({ layout: v })}
							/>
						</Row>
						<Toggle
							label="Auto-scroll"
							value={tower.scroll}
							onChange={(v) => sendTower({ scroll: v })}
							hint={
								tower.layout === "mixed"
									? undefined
									: "grouped layouts do not scroll"
							}
						/>
						<Row>
							<Label>Pinned rows</Label>
							<NumberField
								value={tower.pinnedRows}
								min={0}
								max={20}
								onChange={(v) => sendTower({ pinnedRows: v })}
							/>
							<Hint>always visible</Hint>
						</Row>
						<Row>
							<Label>Window size</Label>
							<NumberField
								value={tower.scrollWindowSize}
								min={1}
								max={20}
								onChange={(v) =>
									sendTower({ scrollWindowSize: v })
								}
							/>
							<Hint>rows per page</Hint>
						</Row>
						<Row>
							<Label>Interval</Label>
							<NumberField
								value={tower.scrollInterval}
								min={1000}
								max={60000}
								step={500}
								width={80}
								onChange={(v) =>
									sendTower({ scrollInterval: v })
								}
							/>
							<Hint>ms</Hint>
						</Row>
						{!tower.scroll && (
							<Row>
								<Label>Manual page</Label>
								<button
									type="button"
									style={{
										...btn(false),
										padding: "5px 10px",
										fontSize: 14,
									}}
									onClick={() =>
										sendTower({
											scrollPage: Math.max(
												0,
												tower.scrollPage - 1,
											),
										})
									}
								>
									‹
								</button>
								<span
									style={{
										fontSize: 13,
										color: "#ccc",
										minWidth: 24,
										textAlign: "center",
									}}
								>
									{tower.scrollPage}
								</span>
								<button
									type="button"
									style={{
										...btn(false),
										padding: "5px 10px",
										fontSize: 14,
									}}
									onClick={() =>
										sendTower({
											scrollPage: tower.scrollPage + 1,
										})
									}
								>
									›
								</button>
							</Row>
						)}
						<Row>
							<Label>Ranking</Label>
							<Segmented
								small
								value={tower.ranking}
								options={[
									{ value: "distance", label: "DISTANCE" },
									{ value: "laptime", label: "LAP TIME" },
								]}
								onChange={(v) => sendTower({ ranking: v })}
							/>
						</Row>
						<Hint>
							Independent of laps vs timed. Distance sorts by
							track position and shows the chosen value column
							(races, including timed endurance). Lap time sorts
							by best lap and shows lap times
							(practice/qualifying).
						</Hint>
					</div>
				</Panel>
			</div>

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
							<DriverChip
								key={d.code}
								label={d.code}
								colour={d.teamColour}
								selected={ltDrivers.value.includes(d.code)}
								onClick={() => toggleDriver(d.code)}
							/>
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
						{sorted.map((d) => (
							<DriverChip
								key={d.code}
								label={d.code}
								colour={d.teamColour}
								staged={stagedDrivers.includes(d.code)}
								selected={activeFightDrivers.includes(d.code)}
								onClick={() => toggleFightDriver(d.code)}
							/>
						))}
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
						{sorted.map((d) => (
							<DriverChip
								key={d.code}
								label={d.code}
								colour={d.teamColour}
								selected={escDrivers.includes(d.code)}
								onClick={() => toggleEscDriver(d.code)}
							/>
						))}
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
								color: graphics.onboard.active
									? "#111"
									: "#FFD700",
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
												graphics.onboard.pipDriver ===
													null,
												"#1a1a1a",
												"#333",
											),
											fontSize: 10,
											padding: "3px 8px",
										}}
										onClick={() =>
											send({
												graphics: {
													onboard: {
														pipDriver: null,
													},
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
											<DriverChip
												key={d.code}
												label={d.code}
												colour={d.teamColour}
												selected={
													graphics.onboard
														.pipDriver === d.code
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
											/>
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

				{/* Other toggles. "Track Map" used to write a boolean straight
				    over graphics.trackMap, destroying the whole config object
				    (svg, size, dots) on every click — it patches .visible now.
				    The dead tyreOverlay flag, which no renderer ever read, is
				    gone. */}
				<Panel title="Overlays">
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							gap: 8,
						}}
					>
						<Toggle
							label="Popouts"
							value={graphics.popoutsEnabled}
							onChange={(v) =>
								send({ graphics: { popoutsEnabled: v } })
							}
							activeBg="#4488ff"
							hint="fastest lap, overtakes, pit stops, radio"
						/>
						<Toggle
							label="Track map"
							value={graphics.trackMap.visible}
							onChange={(v) =>
								send({ graphics: { trackMap: { visible: v } } })
							}
							activeBg="#4488ff"
							hint={
								graphics.trackMap.svg
									? undefined
									: "no SVG loaded — see TRACK MAP tab"
							}
						/>
						<Toggle
							label="Live PiP"
							value={graphics.livePiP}
							onChange={(v) => send({ graphics: { livePiP: v } })}
							activeBg="#4488ff"
							hint="live inset while the REPLAY bug is up"
						/>
						<Toggle
							label="REPLAY bug"
							value={graphics.replayBug.visible}
							onChange={(v) =>
								send({
									graphics: { replayBug: { visible: v } },
								})
							}
							activeBg="#FFD700"
							hint="hides the live graphics while up"
						/>
					</div>
				</Panel>
			</div>
		</div>
	);
}
