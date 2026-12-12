import { useState } from "react";
import { TYRE_COLOUR } from "../../shared/colours";
import type {
	AppState,
	DeepPartial,
	Driver,
	DriverStatus,
	Penalty,
	TyreCompound,
} from "../../shared/types";
import {
	btn,
	btnSmall,
	Hint,
	inp,
	Label,
	NumberField,
	Panel,
	Row,
	Segmented,
} from "../ui";

const TYRES: TyreCompound[] = ["soft", "medium", "hard", "inter", "wet"];
const STATUSES: DriverStatus[] = [
	"racing",
	"pit_in",
	"pit_out",
	"out",
	"dnf",
	"dns",
	"dsq",
];

const PENALTY_PRESETS = [
	"5s",
	"10s",
	"DRIVE THROUGH",
	"STOP/GO",
	"GRID",
	"UNDER INVESTIGATION",
];

function Field({
	label,
	children,
}: {
	label: string;
	children: React.ReactNode;
}) {
	return (
		<div>
			<div
				style={{
					fontSize: 9,
					color: "#555",
					letterSpacing: "0.12em",
					marginBottom: 4,
				}}
			>
				{label}
			</div>
			{children}
		</div>
	);
}

/** Small team-coloured car-number plate, mirroring the tower row. */
function NumberPlate({ driver }: { driver: Driver }) {
	return (
		<span
			style={{
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				width: 26,
				height: 17,
				flexShrink: 0,
				borderRadius: 3,
				background: `${driver.teamColour}2E`,
				borderLeft: `2px solid ${driver.teamColour}`,
				color: "#fff",
				fontSize: 10,
				fontWeight: 800,
				fontVariantNumeric: "tabular-nums",
			}}
		>
			{driver.number}
		</span>
	);
}

function DriverRowEditor({
	driver,
	classNames,
	levelNames,
	levelColour,
	onChange,
}: {
	driver: Driver;
	classNames: string[];
	levelNames: string[];
	levelColour: (name: string | undefined) => string;
	onChange: (patch: Partial<Driver>) => void;
}) {
	const [open, setOpen] = useState(false);
	const [penaltyDraft, setPenaltyDraft] = useState("");
	const tyreCol = TYRE_COLOUR[driver.tyre] ?? "#888";

	function addPenalty(type: string) {
		const t = type.trim().toUpperCase();
		if (!t || driver.penalties.some((p) => p.type === t)) return;
		onChange({
			penalties: [...driver.penalties, { type: t, active: true }],
		});
	}

	function updatePenalty(idx: number, patch: Partial<Penalty>) {
		onChange({
			penalties: driver.penalties.map((p, i) =>
				i === idx ? { ...p, ...patch } : p,
			),
		});
	}

	function removePenalty(idx: number) {
		onChange({ penalties: driver.penalties.filter((_, i) => i !== idx) });
	}

	return (
		<div style={{ borderBottom: "1px solid #222" }}>
			<button
				type="button"
				style={{
					display: "flex",
					alignItems: "center",
					gap: 8,
					padding: "6px 8px",
					cursor: "pointer",
					background: open ? "#1a1a1a" : "transparent",
					width: "100%",
					border: "none",
					textAlign: "left",
					color: "inherit",
				}}
				onClick={() => setOpen((x) => !x)}
			>
				<div
					style={{
						width: 4,
						height: 28,
						background: driver.classColor ?? driver.teamColour,
						flexShrink: 0,
						borderRadius: 2,
					}}
				/>
				<div
					style={{
						width: 26,
						textAlign: "center",
						fontSize: 12,
						fontWeight: 800,
						color: "#fff",
					}}
				>
					P{driver.position}
				</div>
				<NumberPlate driver={driver} />
				<div
					style={{
						fontSize: 12,
						fontWeight: 700,
						color: "#fff",
						width: 36,
						letterSpacing: "0.04em",
					}}
				>
					{driver.code}
				</div>
				<div style={{ flex: 1, fontSize: 11, color: "#666" }}>
					{driver.firstName} {driver.lastName}
				</div>
				{driver.class && (
					<span
						style={{
							fontSize: 9,
							fontWeight: 700,
							letterSpacing: "0.08em",
							color: driver.classColor ?? "#888",
						}}
					>
						{driver.class.toUpperCase()}
					</span>
				)}
				{driver.level && (
					<span
						style={{
							fontSize: 9,
							fontWeight: 800,
							letterSpacing: "0.08em",
							padding: "1px 4px",
							borderRadius: 2,
							border: `1px solid ${levelColour(driver.level)}`,
							color: levelColour(driver.level),
						}}
					>
						{driver.level.slice(0, 3).toUpperCase()}
					</span>
				)}
				<span style={{ fontSize: 10, color: tyreCol, fontWeight: 700 }}>
					{driver.tyre.toUpperCase().slice(0, 1)}
				</span>
				<span style={{ fontSize: 10, color: "#555", marginLeft: -2 }}>
					+{driver.tyreAge}
				</span>
				{driver.penalties.some((p) => p.active) && (
					<span
						style={{
							fontSize: 10,
							color: "#FF8800",
							fontWeight: 700,
						}}
					>
						PEN
					</span>
				)}
				<span
					style={{
						fontSize: 10,
						color: driver.status === "racing" ? "#444" : "#FFD700",
						fontWeight: 700,
					}}
				>
					{driver.status !== "racing"
						? driver.status.toUpperCase()
						: ""}
				</span>
				<div
					style={{
						fontSize: 11,
						color: "#888",
						fontVariantNumeric: "tabular-nums",
						minWidth: 60,
						textAlign: "right",
					}}
				>
					{driver.gap}
				</div>
				<span style={{ fontSize: 11, color: open ? "#fff" : "#444" }}>
					{open ? "▲" : "▼"}
				</span>
			</button>

			{open && (
				<div
					style={{
						padding: "10px 12px 14px",
						background: "#161616",
						display: "flex",
						flexDirection: "column",
						gap: 12,
					}}
				>
					{/* Identity — the car number, code and names had no control at
					    all before, so a connector's mistake was unfixable. */}
					<div
						style={{
							display: "grid",
							gridTemplateColumns: "70px 80px 1fr 1fr 1fr 46px",
							gap: 8,
						}}
					>
						<Field label="NUMBER">
							<NumberField
								value={driver.number}
								min={0}
								max={999}
								width={70}
								onChange={(v) => onChange({ number: v })}
							/>
						</Field>
						<Field label="CODE">
							<input
								style={{ ...inp, width: "100%" }}
								value={driver.code}
								maxLength={4}
								onChange={(e) =>
									onChange({
										code: e.target.value.toUpperCase(),
									})
								}
								title="Changing a code re-keys the driver everywhere it is referenced"
							/>
						</Field>
						<Field label="FIRST NAME">
							<input
								style={{ ...inp, width: "100%" }}
								value={driver.firstName}
								onChange={(e) =>
									onChange({ firstName: e.target.value })
								}
							/>
						</Field>
						<Field label="LAST NAME">
							<input
								style={{ ...inp, width: "100%" }}
								value={driver.lastName}
								onChange={(e) =>
									onChange({ lastName: e.target.value })
								}
							/>
						</Field>
						<Field label="TEAM">
							<input
								style={{ ...inp, width: "100%" }}
								value={driver.teamName}
								onChange={(e) =>
									onChange({ teamName: e.target.value })
								}
							/>
						</Field>
						<Field label="COLOUR">
							<input
								type="color"
								value={driver.teamColour}
								style={{
									width: 46,
									height: 26,
									padding: 1,
									border: "1px solid #333",
									borderRadius: 3,
									background: "none",
									cursor: "pointer",
								}}
								onChange={(e) =>
									onChange({ teamColour: e.target.value })
								}
							/>
						</Field>
					</div>

					{/* Class + level */}
					<div
						style={{
							display: "grid",
							gridTemplateColumns: "1fr 1fr 1fr",
							gap: 8,
						}}
					>
						<Field label="CLASS">
							<input
								style={{ ...inp, width: "100%" }}
								list="control-class-names"
								value={driver.class ?? ""}
								placeholder="—"
								onChange={(e) =>
									onChange({
										class: e.target.value || undefined,
									})
								}
							/>
							<datalist id="control-class-names">
								{classNames.map((c) => (
									<option key={c} value={c} />
								))}
							</datalist>
						</Field>
						<Field label="LEVEL">
							<select
								style={{ ...inp, width: "100%" }}
								value={driver.level ?? ""}
								onChange={(e) =>
									onChange({
										level: e.target.value || undefined,
									})
								}
							>
								<option value="">— none —</option>
								{levelNames.map((l) => (
									<option key={l} value={l}>
										{l}
									</option>
								))}
								{driver.level &&
									!levelNames.includes(driver.level) && (
										<option value={driver.level}>
											{driver.level} (from feed)
										</option>
									)}
							</select>
						</Field>
						<Field label="CLASS POSITION">
							<NumberField
								value={driver.classPosition ?? 0}
								min={0}
								width={70}
								title="0 = derive from order"
								onChange={(v) =>
									onChange({
										classPosition: v > 0 ? v : undefined,
									})
								}
							/>
						</Field>
					</div>

					{/* Timing */}
					<div
						style={{
							display: "grid",
							gridTemplateColumns: "1fr 1fr 1fr 1fr",
							gap: 8,
						}}
					>
						<Field label="GAP TO LEADER">
							<input
								style={{ ...inp, width: "100%" }}
								value={driver.gap}
								onChange={(e) =>
									onChange({ gap: e.target.value })
								}
							/>
						</Field>
						<Field label="INTERVAL">
							<input
								style={{ ...inp, width: "100%" }}
								value={driver.interval}
								onChange={(e) =>
									onChange({ interval: e.target.value })
								}
							/>
						</Field>
						<Field label="LAST LAP">
							<input
								style={{ ...inp, width: "100%" }}
								value={driver.lastLap ?? ""}
								onChange={(e) =>
									onChange({
										lastLap: e.target.value || null,
									})
								}
								placeholder="1:29.456"
							/>
						</Field>
						<Field label="FASTEST LAP">
							<input
								style={{ ...inp, width: "100%" }}
								value={driver.fastestLap ?? ""}
								onChange={(e) =>
									onChange({
										fastestLap: e.target.value || null,
									})
								}
								placeholder="1:29.456"
							/>
						</Field>
					</div>

					{/* Tyres */}
					<Row>
						<Label width={70}>Tyre</Label>
						<div style={{ display: "flex", gap: 4 }}>
							{TYRES.map((t) => (
								<button
									type="button"
									key={t}
									style={{
										...btnSmall(
											driver.tyre === t,
											"#252525",
											TYRE_COLOUR[t],
										),
										color:
											driver.tyre === t
												? t === "hard"
													? "#111"
													: "#fff"
												: "#888",
									}}
									onClick={() => onChange({ tyre: t })}
								>
									{t.slice(0, 1).toUpperCase()}
								</button>
							))}
						</div>
						<Hint>age</Hint>
						<NumberField
							value={driver.tyreAge}
							min={0}
							width={56}
							onChange={(v) => onChange({ tyreAge: v })}
						/>
						<button
							type="button"
							style={btnSmall(
								driver.tyreIsNew,
								"#1a1a1a",
								"#00C853",
							)}
							onClick={() =>
								onChange({ tyreIsNew: !driver.tyreIsNew })
							}
						>
							{driver.tyreIsNew ? "NEW" : "USED"}
						</button>
					</Row>

					{/* Status + DRS */}
					<Row>
						<Label width={70}>Status</Label>
						<div
							style={{
								display: "flex",
								flexWrap: "wrap",
								gap: 4,
							}}
						>
							{STATUSES.map((s) => {
								const coloured =
									s === "dnf" ||
									s === "dsq" ||
									s === "pit_in" ||
									s === "pit_out";
								return (
									<button
										type="button"
										key={s}
										style={{
											...btnSmall(
												driver.status === s,
												"#1a1a1a",
												s === "dnf" || s === "dsq"
													? "#CC0000"
													: s === "pit_in" ||
															s === "pit_out"
														? "#FF8800"
														: "#fff",
											),
											color:
												driver.status === s
													? coloured
														? "#fff"
														: "#111"
													: "#666",
										}}
										onClick={() => onChange({ status: s })}
									>
										{s.toUpperCase()}
									</button>
								);
							})}
						</div>
					</Row>

					<Row>
						<Label width={70}>DRS</Label>
						<Segmented
							small
							value={driver.drs}
							options={[
								{ value: "off", label: "OFF" },
								{ value: "available", label: "AVAILABLE" },
								{ value: "active", label: "ACTIVE" },
							]}
							onChange={(v) => onChange({ drs: v })}
						/>
					</Row>

					<Row>
						<Label width={70}>Pit stops</Label>
						<NumberField
							value={driver.pitStops}
							min={0}
							width={56}
							onChange={(v) => onChange({ pitStops: v })}
						/>
						<Hint>positions gained</Hint>
						<NumberField
							value={driver.positionChange}
							width={64}
							onChange={(v) => onChange({ positionChange: v })}
						/>
						<button
							type="button"
							style={{
								...btnSmall(
									driver.isFastestLap,
									"#1a001a",
									"#BF00FF",
								),
								color: driver.isFastestLap ? "#fff" : "#666",
							}}
							onClick={() =>
								onChange({ isFastestLap: !driver.isFastestLap })
							}
						>
							FASTEST LAP
						</button>
					</Row>

					{/* Penalties — shown as badges on the tower row, and until
					    now only a connector could set them. */}
					<Row>
						<Label width={70}>Penalties</Label>
						<div
							style={{
								display: "flex",
								flexWrap: "wrap",
								gap: 4,
							}}
						>
							{driver.penalties.map((p, idx) => (
								<span
									key={p.type}
									style={{
										display: "flex",
										alignItems: "center",
										gap: 4,
										padding: "2px 4px 2px 8px",
										borderRadius: 4,
										border: `1px solid ${p.active ? "#FF8800" : "#333"}`,
										background: p.active
											? "#2a1a00"
											: "#151515",
										color: p.active ? "#FF8800" : "#666",
										fontSize: 10,
										fontWeight: 700,
									}}
								>
									<button
										type="button"
										style={{
											background: "none",
											border: "none",
											color: "inherit",
											font: "inherit",
											cursor: "pointer",
											padding: 0,
										}}
										title={
											p.active
												? "Hide from the overlay"
												: "Show on the overlay"
										}
										onClick={() =>
											updatePenalty(idx, {
												active: !p.active,
											})
										}
									>
										{p.type}
									</button>
									<button
										type="button"
										style={{
											background: "none",
											border: "none",
											color: "#ff5555",
											cursor: "pointer",
											fontSize: 11,
											padding: "0 2px",
										}}
										onClick={() => removePenalty(idx)}
									>
										✕
									</button>
								</span>
							))}
						</div>
					</Row>
					<Row>
						<Label width={70}> </Label>
						{PENALTY_PRESETS.map((p) => (
							<button
								type="button"
								key={p}
								style={btnSmall(false)}
								onClick={() => addPenalty(p)}
							>
								+ {p}
							</button>
						))}
						<input
							style={{ ...inp, width: 130 }}
							placeholder="Custom…"
							value={penaltyDraft}
							onChange={(e) => setPenaltyDraft(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter") {
									addPenalty(penaltyDraft);
									setPenaltyDraft("");
								}
							}}
						/>
					</Row>
				</div>
			)}
		</div>
	);
}

export function DriversPanel({
	state,
	send,
}: {
	state: AppState;
	send: (p: DeepPartial<AppState>) => void;
}) {
	const [query, setQuery] = useState("");
	const sorted = [...state.drivers].sort((a, b) => a.position - b.position);
	const classNames = state.classes.list.map((c) => c.name);
	const levels = state.classes.levels ?? [];
	const levelNames = levels.map((l) => l.name);

	function levelColour(name: string | undefined): string {
		if (!name) return "#666";
		return (
			levels.find((l) => l.name.toLowerCase() === name.toLowerCase())
				?.color ?? "#8A8A93"
		);
	}

	function patchDriver(code: string, patch: Partial<Driver>) {
		send({
			drivers: state.drivers.map((d) =>
				d.code === code ? { ...d, ...patch } : d,
			),
		});
	}

	function patchAll(fn: (d: Driver) => Partial<Driver>) {
		send({ drivers: state.drivers.map((d) => ({ ...d, ...fn(d) })) });
	}

	const q = query.trim().toLowerCase();
	const shown = q
		? sorted.filter((d) =>
				[d.code, d.firstName, d.lastName, d.teamName, String(d.number)]
					.join(" ")
					.toLowerCase()
					.includes(q),
			)
		: sorted;

	return (
		<div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
			{/* Grid-wide actions. Assigning levels one driver at a time across a
			    40-car endurance grid is the slowest job in the panel, so the
			    common bulk moves live here. */}
			<Panel title={`Drivers (${sorted.length})`}>
				<div
					style={{ display: "flex", flexDirection: "column", gap: 8 }}
				>
					<Row>
						<input
							style={{ ...inp, width: 220 }}
							placeholder="Filter by code, name, team or number…"
							value={query}
							onChange={(e) => setQuery(e.target.value)}
						/>
						<button
							type="button"
							style={btn(false, "#1e2a1a", "#00C853")}
							onClick={() =>
								patchAll(() => ({ isFastestLap: false }))
							}
						>
							CLEAR FASTEST LAP
						</button>
						<button
							type="button"
							style={btn(false, "#2a1a1a", "#ff5555")}
							onClick={() => patchAll(() => ({ penalties: [] }))}
						>
							CLEAR PENALTIES
						</button>
						<button
							type="button"
							style={btn(false)}
							onClick={() =>
								patchAll(() => ({ positionChange: 0 }))
							}
						>
							RESET POS CHANGE
						</button>
					</Row>
					{levelNames.length > 0 && (
						<Row>
							<Label>Set all levels</Label>
							{levelNames.map((l) => (
								<button
									type="button"
									key={l}
									style={{
										...btnSmall(false),
										borderLeft: `3px solid ${levelColour(l)}`,
									}}
									onClick={() =>
										patchAll(() => ({ level: l }))
									}
								>
									{l.toUpperCase()}
								</button>
							))}
							<button
								type="button"
								style={btnSmall(false)}
								onClick={() =>
									patchAll(() => ({ level: undefined }))
								}
							>
								CLEAR
							</button>
						</Row>
					)}
					{levelNames.length === 0 && (
						<Hint>
							Define driver levels on the CLASSES tab to assign
							tiers here.
						</Hint>
					)}
				</div>
			</Panel>

			<div
				style={{
					background: "#181818",
					borderRadius: 8,
					border: "1px solid #272727",
					overflow: "hidden",
				}}
			>
				{shown.map((driver) => (
					<DriverRowEditor
						key={driver.code}
						driver={driver}
						classNames={classNames}
						levelNames={levelNames}
						levelColour={levelColour}
						onChange={(patch) => patchDriver(driver.code, patch)}
					/>
				))}
				{shown.length === 0 && (
					<div
						style={{
							padding: "14px",
							fontSize: 11,
							color: "#444",
							fontStyle: "italic",
						}}
					>
						No drivers match “{query}”.
					</div>
				)}
			</div>
		</div>
	);
}
