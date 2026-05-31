import { useState } from "react";
import type {
	AppState,
	DeepPartial,
	RaceClass,
	TowerMode,
} from "../../shared/types";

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

function Section({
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

function Row({ children }: { children: React.ReactNode }) {
	return (
		<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
			{children}
		</div>
	);
}

function Label({ children }: { children: React.ReactNode }) {
	return (
		<span
			style={{
				fontSize: 11,
				color: "#777",
				minWidth: 130,
				flexShrink: 0,
			}}
		>
			{children}
		</span>
	);
}

const TOWER_MODES: { value: TowerMode; label: string }[] = [
	{ value: "gap", label: "GAP" },
	{ value: "interval", label: "INTERVAL" },
	{ value: "tyres", label: "TYRE" },
	{ value: "positions", label: "POSITIONS" },
	{ value: "pitStops", label: "PIT STOPS" },
	{ value: "names", label: "FULL NAMES" },
];

export function ClassesPanel({
	state,
	send,
}: {
	state: AppState;
	send: (p: DeepPartial<AppState>) => void;
}) {
	const { graphics, classes, classFilter } = state;

	// New class form state
	const [newName, setNewName] = useState("");
	const [newColor, setNewColor] = useState("#ffffff");
	const [newLimit, setNewLimit] = useState(0);

	function sendGraphics(patch: Partial<AppState["graphics"]>) {
		send({ graphics: patch });
	}

	function addClass() {
		const name = newName.trim();
		if (!name) return;
		if (classes.some((c) => c.name === name)) return;
		send({
			classes: [
				...classes,
				{ name, color: newColor, driverLimit: newLimit },
			],
		});
		setNewName("");
		setNewColor("#ffffff");
		setNewLimit(0);
	}

	function updateClass(idx: number, patch: Partial<RaceClass>) {
		const updated = classes.map((c, i) =>
			i === idx ? { ...c, ...patch } : c,
		);
		send({ classes: updated });
	}

	function removeClass(idx: number) {
		send({ classes: classes.filter((_, i) => i !== idx) });
	}

	function moveClass(idx: number, dir: -1 | 1) {
		const arr = [...classes];
		const target = idx + dir;
		if (target < 0 || target >= arr.length) return;
		const tmp = arr[idx] as RaceClass;
		arr[idx] = arr[target] as RaceClass;
		arr[target] = tmp;
		send({ classes: arr });
	}

	return (
		<div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
			{/* Timing tower layout */}
			<Section title="Tower Layout">
				<div
					style={{ display: "flex", flexDirection: "column", gap: 8 }}
				>
					<Row>
						<Label>Layout</Label>
						<div style={{ display: "flex", gap: 6 }}>
							{(["mixed", "per_class"] as const).map((v) => (
								<button
									key={v}
									type="button"
									style={btn(
										graphics.timingTowerLayout === v,
										"#1a1a1a",
										"#4477ff",
									)}
									onClick={() =>
										sendGraphics({ timingTowerLayout: v })
									}
								>
									{v === "mixed" ? "MIXED" : "PER CLASS"}
								</button>
							))}
						</div>
					</Row>

					<Row>
						<Label>Mode</Label>
						<select
							style={{ ...inp, width: 140 }}
							value={graphics.timingTowerMode}
							onChange={(e) =>
								sendGraphics({
									timingTowerMode: e.target
										.value as TowerMode,
								})
							}
						>
							{TOWER_MODES.map((m) => (
								<option key={m.value} value={m.value}>
									{m.label}
								</option>
							))}
						</select>
					</Row>

					<Row>
						<Label>Class filter</Label>
						<select
							style={{ ...inp, width: 160 }}
							value={classFilter ?? ""}
							onChange={(e) =>
								send({ classFilter: e.target.value || null })
							}
						>
							<option value="">All classes</option>
							{classes.map((c) => (
								<option key={c.name} value={c.name}>
									{c.name}
								</option>
							))}
						</select>
					</Row>
				</div>
			</Section>

			{/* Scroll settings */}
			<Section title="Scroll">
				<div
					style={{ display: "flex", flexDirection: "column", gap: 8 }}
				>
					<Row>
						<Label>Auto-scroll</Label>
						<button
							type="button"
							style={btn(
								graphics.timingTowerScroll,
								"#1a1a1a",
								"#00C853",
							)}
							onClick={() =>
								sendGraphics({
									timingTowerScroll:
										!graphics.timingTowerScroll,
								})
							}
						>
							{graphics.timingTowerScroll ? "ON" : "OFF"}
						</button>
					</Row>

					<Row>
						<Label>Pinned rows</Label>
						<input
							type="number"
							style={{ ...inp, width: 70 }}
							min={0}
							max={20}
							value={graphics.timingTowerPinnedRows}
							onChange={(e) =>
								sendGraphics({
									timingTowerPinnedRows: Number(
										e.target.value,
									),
								})
							}
						/>
						<span style={{ fontSize: 11, color: "#555" }}>
							always visible
						</span>
					</Row>

					<Row>
						<Label>Window size</Label>
						<input
							type="number"
							style={{ ...inp, width: 70 }}
							min={1}
							max={30}
							value={graphics.timingTowerScrollWindowSize}
							onChange={(e) =>
								sendGraphics({
									timingTowerScrollWindowSize: Number(
										e.target.value,
									),
								})
							}
						/>
						<span style={{ fontSize: 11, color: "#555" }}>
							rows per page
						</span>
					</Row>

					<Row>
						<Label>Interval</Label>
						<input
							type="number"
							style={{ ...inp, width: 80 }}
							min={1000}
							max={60000}
							step={500}
							value={graphics.timingTowerScrollInterval}
							onChange={(e) =>
								sendGraphics({
									timingTowerScrollInterval: Number(
										e.target.value,
									),
								})
							}
						/>
						<span style={{ fontSize: 11, color: "#555" }}>ms</span>
					</Row>

					{!graphics.timingTowerScroll && (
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
									sendGraphics({
										timingTowerScrollPage: Math.max(
											0,
											graphics.timingTowerScrollPage - 1,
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
								{graphics.timingTowerScrollPage}
							</span>
							<button
								type="button"
								style={{
									...btn(false),
									padding: "5px 10px",
									fontSize: 14,
								}}
								onClick={() =>
									sendGraphics({
										timingTowerScrollPage:
											graphics.timingTowerScrollPage + 1,
									})
								}
							>
								›
							</button>
						</Row>
					)}
				</div>
			</Section>

			{/* Class list */}
			<Section title={`Classes (${classes.length})`}>
				<div
					style={{ display: "flex", flexDirection: "column", gap: 6 }}
				>
					{classes.length === 0 && (
						<div
							style={{
								fontSize: 11,
								color: "#444",
								fontStyle: "italic",
							}}
						>
							No classes defined. Add one below or connect LMU to
							auto-populate.
						</div>
					)}
					{classes.map((cls, idx) => (
						<div
							key={cls.name}
							style={{
								display: "flex",
								alignItems: "center",
								gap: 8,
								padding: "6px 8px",
								background: "#111",
								borderRadius: 6,
								borderLeft: `3px solid ${cls.color}`,
							}}
						>
							<input
								type="color"
								value={cls.color}
								style={{
									width: 28,
									height: 22,
									padding: 1,
									border: "1px solid #333",
									borderRadius: 3,
									background: "none",
									cursor: "pointer",
								}}
								onChange={(e) =>
									updateClass(idx, { color: e.target.value })
								}
							/>
							<span
								style={{
									flex: 1,
									fontSize: 12,
									fontWeight: 700,
									color: cls.color,
									letterSpacing: "0.06em",
								}}
							>
								{cls.name}
							</span>
							<span style={{ fontSize: 10, color: "#555" }}>
								limit
							</span>
							<input
								type="number"
								style={{
									...inp,
									width: 52,
									padding: "3px 6px",
									fontSize: 11,
								}}
								min={0}
								value={cls.driverLimit}
								onChange={(e) =>
									updateClass(idx, {
										driverLimit: Number(e.target.value),
									})
								}
								title="0 = unlimited"
							/>
							<button
								type="button"
								style={{
									...btn(false),
									padding: "3px 7px",
									fontSize: 11,
								}}
								onClick={() => moveClass(idx, -1)}
								disabled={idx === 0}
							>
								↑
							</button>
							<button
								type="button"
								style={{
									...btn(false),
									padding: "3px 7px",
									fontSize: 11,
								}}
								onClick={() => moveClass(idx, 1)}
								disabled={idx === classes.length - 1}
							>
								↓
							</button>
							<button
								type="button"
								style={{
									...btn(false, "#2a1a1a"),
									padding: "3px 8px",
									fontSize: 11,
									color: "#ff5555",
								}}
								onClick={() => removeClass(idx)}
							>
								✕
							</button>
						</div>
					))}

					{/* Add class form */}
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: 8,
							padding: "8px",
							background: "#0f0f0f",
							borderRadius: 6,
							marginTop: 4,
							flexWrap: "wrap",
						}}
					>
						<input
							type="color"
							value={newColor}
							style={{
								width: 28,
								height: 28,
								padding: 1,
								border: "1px solid #333",
								borderRadius: 3,
								background: "none",
								cursor: "pointer",
							}}
							onChange={(e) => setNewColor(e.target.value)}
						/>
						<input
							type="text"
							placeholder="Class name"
							style={{ ...inp, flex: 1, minWidth: 100 }}
							value={newName}
							onChange={(e) => setNewName(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter") addClass();
							}}
						/>
						<input
							type="number"
							placeholder="Limit"
							style={{ ...inp, width: 64 }}
							min={0}
							value={newLimit === 0 ? "" : newLimit}
							onChange={(e) =>
								setNewLimit(Number(e.target.value) || 0)
							}
							title="Driver limit (0 = unlimited)"
						/>
						<button
							type="button"
							style={btn(false, "#1e2a4a", "#4477ff")}
							onClick={addClass}
							disabled={!newName.trim()}
						>
							ADD
						</button>
					</div>
				</div>
			</Section>
		</div>
	);
}
