import { useRef, useState } from "react";
import { DELETE } from "../../shared/patch";
import type { AppState, DeepPartial, Driver } from "../../shared/types";
import { useServerField } from "../useServerField";

const FLAG_OPTIONS = [
	{ value: "green", label: "Green", color: "#00cd00" },
	{ value: "yellow", label: "Yellow", color: "#ffd700" },
	{ value: "fcy", label: "FCY", color: "#ffd700" },
	{ value: "safety_car", label: "Safety Car", color: "#ffd700" },
	{ value: "red", label: "Red", color: "#e8002d" },
	{ value: "chequered", label: "Chequered", color: "#ffffff" },
];

const btn = (
	active: boolean,
	bg = "#252525",
	activeBg = "#fff",
): React.CSSProperties => ({
	padding: "5px 10px",
	border: "none",
	borderRadius: 4,
	background: active ? activeBg : bg,
	color: active ? "#111" : "#bbb",
	fontFamily: "Titillium Web, Arial, sans-serif",
	fontSize: 11,
	fontWeight: 700,
	letterSpacing: "0.06em",
	cursor: "pointer",
	flexShrink: 0,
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
				marginBottom: 12,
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

export function TrackMapPanel({
	state,
	send,
	sorted,
}: {
	state: AppState;
	send: (p: DeepPartial<AppState>) => void;
	sorted: Driver[];
}) {
	const { graphics } = state;
	const miniSectorFlags = state.trackMap.miniSectorFlags ?? [];
	const driverPositions = state.trackMap.driverPositions ?? {};

	const fileInputRef = useRef<HTMLInputElement>(null);
	// svgText is a genuine local draft (a file the operator has loaded but not
	// applied). sectorCount tracks the live flag count instead of freezing
	// whatever it happened to be on mount.
	const [svgText, setSvgText] = useState("");
	const sectorCount = useServerField(
		miniSectorFlags.length > 0 ? miniSectorFlags.length : 20,
	);

	function handleFileLoad(e: React.ChangeEvent<HTMLInputElement>) {
		const file = e.target.files?.[0];
		if (!file) return;
		const reader = new FileReader();
		reader.onload = (ev) => setSvgText(ev.target?.result as string);
		reader.readAsText(file);
		e.target.value = "";
	}

	function applySvg() {
		const content = svgText.trim();
		if (!content) return;
		send({ graphics: { trackMap: { svg: content } } });
	}

	function clearSvg() {
		send({ graphics: { trackMap: { svg: null } } });
		setSvgText("");
	}

	function setSectorFlag(index: number, flag: string) {
		const updated = [...miniSectorFlags];
		while (updated.length <= index) updated.push("green");
		updated[index] = flag;
		send({ trackMap: { miniSectorFlags: updated } });
	}

	function setAllSectors(flag: string) {
		send({
			trackMap: {
				miniSectorFlags: Array.from(
					{ length: sectorCount.value },
					() => flag,
				),
			},
		});
	}

	function initSectors() {
		send({
			trackMap: {
				miniSectorFlags: Array.from(
					{ length: sectorCount.value },
					() => "green",
				),
			},
		});
	}

	function setDriverPosition(code: string, frac: number) {
		send({ trackMap: { driverPositions: { [code]: frac } } });
	}

	function removeDriverFromMap(code: string) {
		// DELETE removes the key outright — a merged patch could never clear it,
		// so the dot used to linger on the map after being "removed".
		send({ trackMap: { driverPositions: { [code]: DELETE } } });
	}

	function addDriverToMap(code: string) {
		if (code in driverPositions) return;
		send({ trackMap: { driverPositions: { [code]: 0 } } });
	}

	const placedCodes = new Set(Object.keys(driverPositions));

	return (
		<div
			style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}
		>
			{/* Left column */}
			<div>
				<Panel title="Track Map SVG">
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 8 }}
					>
						SVG paths need{" "}
						<code
							style={{
								background: "#111",
								padding: "1px 4px",
								borderRadius: 3,
								color: "#aaa",
							}}
						>
							id="ms-1"
						</code>{" "}
						… or draw a single{" "}
						<code
							style={{
								background: "#111",
								padding: "1px 4px",
								borderRadius: 3,
								color: "#aaa",
							}}
						>
							&lt;path&gt;
						</code>{" "}
						outline; sectors are split automatically.
					</div>
					<div
						style={{
							display: "flex",
							gap: 8,
							marginBottom: 8,
							flexWrap: "wrap",
						}}
					>
						<button
							type="button"
							style={btn(false, "#1e2a3a", "#4477ff")}
							onClick={() => fileInputRef.current?.click()}
						>
							LOAD FILE
						</button>
						<input
							ref={fileInputRef}
							type="file"
							accept=".svg"
							style={{ display: "none" }}
							onChange={handleFileLoad}
						/>
						{svgText && (
							<button
								type="button"
								style={btn(false, "#1a2a1a", "#00C853")}
								onClick={applySvg}
							>
								APPLY
							</button>
						)}
						{graphics.trackMap.svg && (
							<button
								type="button"
								style={{ ...btn(false), color: "#ff6666" }}
								onClick={clearSvg}
							>
								CLEAR
							</button>
						)}
					</div>
					{svgText && !graphics.trackMap.svg && (
						<div
							style={{
								fontSize: 10,
								color: "#888",
								background: "#111",
								borderRadius: 4,
								padding: "4px 8px",
							}}
						>
							{svgText.length} chars loaded — click APPLY
						</div>
					)}
					{graphics.trackMap.svg && (
						<div
							style={{
								fontSize: 10,
								color: "#00C853",
								background: "#111",
								borderRadius: 4,
								padding: "4px 8px",
							}}
						>
							Active ({graphics.trackMap.svg.length} chars)
						</div>
					)}
				</Panel>

				<Panel title="Display">
					{(
						[
							{ label: "Show Map", key: "visible" },
							{ label: "Driver Dots", key: "driverDots" },
							{ label: "Driver Codes", key: "showCodes" },
						] as {
							label: string;
							key: "visible" | "driverDots" | "showCodes";
						}[]
					).map(({ label, key }) => (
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
										!!graphics.trackMap[key],
										"#252525",
										"#4488ff",
									),
									padding: "4px 12px",
									fontSize: 10,
								}}
								onClick={() =>
									send({
										graphics: {
											trackMap: {
												[key]: !graphics.trackMap[key],
											},
										},
									})
								}
							>
								{graphics.trackMap[key] ? "ON" : "OFF"}
							</button>
						</div>
					))}
					<div
						style={{
							display: "flex",
							justifyContent: "space-between",
							alignItems: "center",
						}}
					>
						<span style={{ fontSize: 12, color: "#bbb" }}>
							Size (px)
						</span>
						<div
							style={{
								display: "flex",
								alignItems: "center",
								gap: 8,
							}}
						>
							<input
								type="range"
								min={120}
								max={400}
								step={10}
								value={graphics.trackMap.size ?? 220}
								onChange={(e) =>
									send({
										graphics: {
											trackMap: {
												size: Number(e.target.value),
											},
										},
									})
								}
								style={{ width: 80 }}
							/>
							<span
								style={{
									fontSize: 11,
									color: "#888",
									minWidth: 28,
									textAlign: "right",
								}}
							>
								{graphics.trackMap.size ?? 220}
							</span>
						</div>
					</div>
				</Panel>
			</div>

			{/* Right column */}
			<div>
				<Panel title="Driver Positions">
					{/* Add drivers */}
					<div
						style={{ fontSize: 10, color: "#555", marginBottom: 8 }}
					>
						Click a driver to place them on the map. Drag slider to
						position.
					</div>
					<div
						style={{
							display: "flex",
							flexWrap: "wrap",
							gap: 4,
							marginBottom: 10,
						}}
					>
						{sorted
							.filter((d) => !placedCodes.has(d.code))
							.map((d) => (
								<button
									type="button"
									key={d.code}
									style={{
										padding: "3px 8px",
										border: "1px solid #2a2a2a",
										borderRadius: 4,
										background: "#1a1a1a",
										color: "#888",
										fontFamily:
											"Titillium Web, Arial, sans-serif",
										fontSize: 11,
										fontWeight: 700,
										cursor: "pointer",
									}}
									onClick={() => addDriverToMap(d.code)}
								>
									{d.code}
								</button>
							))}
					</div>

					{/* Placed drivers with sliders */}
					{sorted
						.filter((d) => placedCodes.has(d.code))
						.map((d) => {
							const frac = driverPositions[d.code] ?? 0;
							return (
								<div
									key={d.code}
									style={{
										display: "flex",
										alignItems: "center",
										gap: 8,
										marginBottom: 6,
										padding: "4px 8px",
										background: "#111",
										borderRadius: 4,
										borderLeft: `3px solid ${d.teamColour}`,
									}}
								>
									<span
										style={{
											width: 36,
											fontSize: 11,
											fontWeight: 700,
											color: "#fff",
											fontFamily:
												"Titillium Web, Arial, sans-serif",
											flexShrink: 0,
										}}
									>
										{d.code}
									</span>
									<input
										type="range"
										min={0}
										max={1}
										step={0.001}
										value={frac}
										onChange={(e) =>
											setDriverPosition(
												d.code,
												Number(e.target.value),
											)
										}
										style={{ flex: 1 }}
									/>
									<span
										style={{
											fontSize: 10,
											color: "#555",
											minWidth: 36,
											textAlign: "right",
											fontVariantNumeric: "tabular-nums",
										}}
									>
										{(frac * 100).toFixed(1)}%
									</span>
									<button
										type="button"
										onClick={() =>
											removeDriverFromMap(d.code)
										}
										style={{
											background: "none",
											border: "none",
											color: "#555",
											cursor: "pointer",
											fontSize: 12,
											padding: "0 2px",
											flexShrink: 0,
										}}
									>
										✕
									</button>
								</div>
							);
						})}

					{placedCodes.size === 0 && (
						<div
							style={{
								fontSize: 10,
								color: "#444",
								fontStyle: "italic",
							}}
						>
							No drivers placed. Click a driver code above.
						</div>
					)}
				</Panel>

				<Panel title="Mini-Sector Flags">
					<div
						style={{
							display: "flex",
							gap: 6,
							alignItems: "center",
							marginBottom: 8,
							flexWrap: "wrap",
						}}
					>
						<input
							type="number"
							min={1}
							max={120}
							value={sectorCount.value}
							onChange={(e) =>
								sectorCount.set(Number(e.target.value))
							}
							style={{
								width: 52,
								background: "#1e1e1e",
								border: "1px solid #333",
								borderRadius: 4,
								color: "#ddd",
								fontSize: 12,
								padding: "4px 8px",
								fontFamily: "Titillium Web, Arial, sans-serif",
							}}
						/>
						<span style={{ fontSize: 10, color: "#555" }}>
							sectors
						</span>
						<button
							type="button"
							style={btn(false, "#1a2a1a", "#00C853")}
							onClick={initSectors}
						>
							ALL GREEN
						</button>
					</div>

					{/* Sector offset */}
					{miniSectorFlags.length > 0 && (
						<div
							style={{
								display: "flex",
								alignItems: "center",
								gap: 8,
								marginBottom: 8,
							}}
						>
							<span
								style={{
									fontSize: 10,
									color: "#555",
									flexShrink: 0,
								}}
							>
								First sector
							</span>
							<input
								type="range"
								min={0}
								max={miniSectorFlags.length - 1}
								step={1}
								value={graphics.trackMap.sectorOffset ?? 0}
								onChange={(e) =>
									send({
										graphics: {
											trackMap: {
												sectorOffset: Number(
													e.target.value,
												),
											},
										},
									})
								}
								style={{ flex: 1 }}
							/>
							<span
								style={{
									fontSize: 11,
									color: "#888",
									minWidth: 24,
									textAlign: "right",
									fontVariantNumeric: "tabular-nums",
								}}
							>
								{(graphics.trackMap.sectorOffset ?? 0) + 1}
							</span>
						</div>
					)}

					<div
						style={{
							display: "flex",
							gap: 6,
							alignItems: "center",
							marginBottom: 8,
							flexWrap: "wrap",
						}}
					>
						{FLAG_OPTIONS.slice(1, 4).map((f) => (
							<button
								key={f.value}
								type="button"
								style={{
									...btn(false, "#252525"),
									color: f.color,
									fontSize: 10,
									padding: "3px 7px",
								}}
								onClick={() => setAllSectors(f.value)}
							>
								{f.label.toUpperCase()}
							</button>
						))}
					</div>

					{miniSectorFlags.length > 0 ? (
						<div
							style={{
								display: "flex",
								flexWrap: "wrap",
								gap: 2,
								maxHeight: 180,
								overflowY: "auto",
							}}
						>
							{miniSectorFlags.map((flag, i) => (
								<select
									// biome-ignore lint/suspicious/noArrayIndexKey: positionally stable
									key={i}
									value={flag}
									onChange={(e) =>
										setSectorFlag(i, e.target.value)
									}
									title={`Sector ${i + 1}`}
									style={{
										background: "#111",
										border: `1px solid ${FLAG_OPTIONS.find((f) => f.value === flag)?.color ?? "#333"}`,
										borderRadius: 3,
										color:
											FLAG_OPTIONS.find(
												(f) => f.value === flag,
											)?.color ?? "#888",
										fontSize: 9,
										padding: "2px 2px",
										fontFamily:
											"Titillium Web, Arial, sans-serif",
										fontWeight: 700,
										width: 36,
										cursor: "pointer",
									}}
								>
									{FLAG_OPTIONS.map((f) => (
										<option key={f.value} value={f.value}>
											{i + 1}:{f.label[0]}
										</option>
									))}
								</select>
							))}
						</div>
					) : (
						<div
							style={{
								fontSize: 10,
								color: "#444",
								fontStyle: "italic",
							}}
						>
							Click ALL GREEN to initialise sectors.
						</div>
					)}
				</Panel>
			</div>
		</div>
	);
}
