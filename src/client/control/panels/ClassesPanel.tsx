import { useState } from "react";
import type {
	AppState,
	DeepPartial,
	DriverLevel,
	RaceClass,
} from "../../shared/types";
import { DEFAULT_DRIVER_LEVELS } from "../../shared/types";
import { btn, Hint, inp, Label, Panel, Row } from "../ui";

/**
 * Classes and driver rating levels — what the field is divided into. How the
 * tower *renders* those divisions (layout, scroll, badges) lives on the
 * GRAPHICS tab, so one tab owns the data and the other owns the look.
 */

const colourInput: React.CSSProperties = {
	width: 28,
	height: 22,
	padding: 1,
	border: "1px solid #333",
	borderRadius: 3,
	background: "none",
	cursor: "pointer",
};

const iconBtn: React.CSSProperties = {
	...btn(false),
	padding: "3px 7px",
	fontSize: 11,
};

export function ClassesPanel({
	state,
	send,
}: {
	state: AppState;
	send: (p: DeepPartial<AppState>) => void;
}) {
	const {
		list: classes,
		filter: classFilter,
		levels,
		levelFilter,
	} = state.classes;

	const [newName, setNewName] = useState("");
	const [newColor, setNewColor] = useState("#ffffff");
	const [newLimit, setNewLimit] = useState(0);

	const [newLevelName, setNewLevelName] = useState("");
	const [newLevelShort, setNewLevelShort] = useState("");
	const [newLevelColor, setNewLevelColor] = useState("#C87533");

	// ── Classes ────────────────────────────────────────────────────────────────

	function addClass() {
		const name = newName.trim();
		if (!name || classes.some((c) => c.name === name)) return;
		send({
			classes: {
				list: [
					...classes,
					{ name, color: newColor, driverLimit: newLimit },
				],
			},
		});
		setNewName("");
		setNewColor("#ffffff");
		setNewLimit(0);
	}

	function updateClass(idx: number, patch: Partial<RaceClass>) {
		send({
			classes: {
				list: classes.map((c, i) =>
					i === idx ? { ...c, ...patch } : c,
				),
			},
		});
	}

	function removeClass(idx: number) {
		const gone = classes[idx]?.name;
		send({
			classes: {
				list: classes.filter((_, i) => i !== idx),
				// A filter pinned to a class that no longer exists would empty
				// the tower with no obvious cause.
				...(classFilter === gone ? { filter: null } : {}),
			},
		});
	}

	function moveClass(idx: number, dir: -1 | 1) {
		const target = idx + dir;
		if (target < 0 || target >= classes.length) return;
		const arr = [...classes];
		const tmp = arr[idx] as RaceClass;
		arr[idx] = arr[target] as RaceClass;
		arr[target] = tmp;
		send({ classes: { list: arr } });
	}

	// ── Levels ─────────────────────────────────────────────────────────────────

	function addLevel() {
		const name = newLevelName.trim();
		if (!name || levels.some((l) => l.name === name)) return;
		send({
			classes: {
				levels: [
					...levels,
					{
						name,
						short: (newLevelShort.trim() || name.slice(0, 3))
							.toUpperCase()
							.slice(0, 3),
						color: newLevelColor,
					},
				],
			},
		});
		setNewLevelName("");
		setNewLevelShort("");
	}

	function updateLevel(idx: number, patch: Partial<DriverLevel>) {
		send({
			classes: {
				levels: levels.map((l, i) =>
					i === idx ? { ...l, ...patch } : l,
				),
			},
		});
	}

	function removeLevel(idx: number) {
		const gone = levels[idx]?.name;
		send({
			classes: {
				levels: levels.filter((_, i) => i !== idx),
				...(levelFilter === gone ? { levelFilter: null } : {}),
			},
		});
	}

	function moveLevel(idx: number, dir: -1 | 1) {
		const target = idx + dir;
		if (target < 0 || target >= levels.length) return;
		const arr = [...levels];
		const tmp = arr[idx] as DriverLevel;
		arr[idx] = arr[target] as DriverLevel;
		arr[target] = tmp;
		send({ classes: { levels: arr } });
	}

	function seedLevels() {
		const existing = new Set(levels.map((l) => l.name.toLowerCase()));
		const additions = DEFAULT_DRIVER_LEVELS.filter(
			(l) => !existing.has(l.name.toLowerCase()),
		);
		if (additions.length === 0) return;
		send({ classes: { levels: [...levels, ...additions] } });
	}

	// Level counts come from the drivers themselves, so the operator can see at
	// a glance whether the feed is actually reporting tiers.
	const levelCounts = new Map<string, number>();
	for (const d of state.drivers) {
		if (!d.level) continue;
		const key = d.level.toLowerCase();
		levelCounts.set(key, (levelCounts.get(key) ?? 0) + 1);
	}
	const unassigned = state.drivers.filter((d) => !d.level).length;

	return (
		<div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
			<Panel title="Filters">
				<div
					style={{ display: "flex", flexDirection: "column", gap: 8 }}
				>
					<Row>
						<Label>Class filter</Label>
						<select
							style={{ ...inp, width: 180 }}
							value={classFilter ?? ""}
							onChange={(e) =>
								send({
									classes: { filter: e.target.value || null },
								})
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
					<Row>
						<Label>Level filter</Label>
						<select
							style={{ ...inp, width: 180 }}
							value={levelFilter ?? ""}
							onChange={(e) =>
								send({
									classes: {
										levelFilter: e.target.value || null,
									},
								})
							}
						>
							<option value="">All levels</option>
							{levels.map((l) => (
								<option key={l.name} value={l.name}>
									{l.name}
								</option>
							))}
						</select>
					</Row>
					<Hint>
						Filters apply in every tower layout, and the tower
						header names what is being shown.
					</Hint>
				</div>
			</Panel>

			{/* ── Classes ───────────────────────────────────────────────────── */}
			<Panel title={`Classes (${classes.length})`}>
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
								style={colourInput}
								onChange={(e) =>
									updateClass(idx, { color: e.target.value })
								}
							/>
							<input
								style={{
									...inp,
									flex: 1,
									minWidth: 80,
									color: cls.color,
									fontWeight: 700,
									letterSpacing: "0.06em",
								}}
								value={cls.name}
								onChange={(e) =>
									updateClass(idx, { name: e.target.value })
								}
							/>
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
								title="Rows shown for this class in per-class layout (0 = unlimited)"
							/>
							<button
								type="button"
								style={iconBtn}
								onClick={() => moveClass(idx, -1)}
								disabled={idx === 0}
							>
								↑
							</button>
							<button
								type="button"
								style={iconBtn}
								onClick={() => moveClass(idx, 1)}
								disabled={idx === classes.length - 1}
							>
								↓
							</button>
							<button
								type="button"
								style={{
									...iconBtn,
									background: "#2a1a1a",
									color: "#ff5555",
								}}
								onClick={() => removeClass(idx)}
							>
								✕
							</button>
						</div>
					))}

					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: 8,
							padding: 8,
							background: "#0f0f0f",
							borderRadius: 6,
							marginTop: 4,
							flexWrap: "wrap",
						}}
					>
						<input
							type="color"
							value={newColor}
							style={{ ...colourInput, height: 28 }}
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
			</Panel>

			{/* ── Driver levels ─────────────────────────────────────────────── */}
			<Panel
				title={`Driver levels (${levels.length})`}
				right={
					<button
						type="button"
						style={{
							...btn(false, "#1e2a4a", "#4477ff"),
							padding: "4px 10px",
							fontSize: 10,
						}}
						onClick={seedLevels}
					>
						+ BRONZE / SILVER / GOLD / PLATINUM
					</button>
				}
			>
				<div
					style={{ display: "flex", flexDirection: "column", gap: 6 }}
				>
					<Hint>
						Rating tiers cut across classes — the same class is
						usually split between them. Assign a driver's tier on
						the DRIVERS tab.
					</Hint>
					{levels.map((lvl, idx) => {
						const count =
							levelCounts.get(lvl.name.toLowerCase()) ?? 0;
						return (
							<div
								key={lvl.name}
								style={{
									display: "flex",
									alignItems: "center",
									gap: 8,
									padding: "6px 8px",
									background: "#111",
									borderRadius: 6,
									borderLeft: `3px solid ${lvl.color}`,
								}}
							>
								<input
									type="color"
									value={lvl.color}
									style={colourInput}
									onChange={(e) =>
										updateLevel(idx, {
											color: e.target.value,
										})
									}
								/>
								<input
									style={{
										...inp,
										flex: 1,
										minWidth: 80,
										color: lvl.color,
										fontWeight: 700,
									}}
									value={lvl.name}
									onChange={(e) =>
										updateLevel(idx, {
											name: e.target.value,
										})
									}
								/>
								<input
									style={{
										...inp,
										width: 54,
										textAlign: "center",
										letterSpacing: "0.08em",
									}}
									value={lvl.short}
									maxLength={3}
									title="Badge text shown on tower rows"
									onChange={(e) =>
										updateLevel(idx, {
											short: e.target.value.toUpperCase(),
										})
									}
								/>
								<span
									style={{
										fontSize: 10,
										color: count > 0 ? "#888" : "#444",
										minWidth: 42,
										textAlign: "right",
									}}
								>
									{count} car{count === 1 ? "" : "s"}
								</span>
								<button
									type="button"
									style={iconBtn}
									onClick={() => moveLevel(idx, -1)}
									disabled={idx === 0}
								>
									↑
								</button>
								<button
									type="button"
									style={iconBtn}
									onClick={() => moveLevel(idx, 1)}
									disabled={idx === levels.length - 1}
								>
									↓
								</button>
								<button
									type="button"
									style={{
										...iconBtn,
										background: "#2a1a1a",
										color: "#ff5555",
									}}
									onClick={() => removeLevel(idx)}
								>
									✕
								</button>
							</div>
						);
					})}

					{levels.length > 0 && unassigned > 0 && (
						<Hint>
							{unassigned} driver{unassigned === 1 ? "" : "s"}{" "}
							with no level assigned.
						</Hint>
					)}

					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: 8,
							padding: 8,
							background: "#0f0f0f",
							borderRadius: 6,
							marginTop: 4,
							flexWrap: "wrap",
						}}
					>
						<input
							type="color"
							value={newLevelColor}
							style={{ ...colourInput, height: 28 }}
							onChange={(e) => setNewLevelColor(e.target.value)}
						/>
						<input
							type="text"
							placeholder="Level name"
							style={{ ...inp, flex: 1, minWidth: 100 }}
							value={newLevelName}
							onChange={(e) => setNewLevelName(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter") addLevel();
							}}
						/>
						<input
							type="text"
							placeholder="BRZ"
							style={{ ...inp, width: 64, textAlign: "center" }}
							maxLength={3}
							value={newLevelShort}
							onChange={(e) =>
								setNewLevelShort(e.target.value.toUpperCase())
							}
						/>
						<button
							type="button"
							style={btn(false, "#1e2a4a", "#4477ff")}
							onClick={addLevel}
							disabled={!newLevelName.trim()}
						>
							ADD
						</button>
					</div>
				</div>
			</Panel>
		</div>
	);
}
