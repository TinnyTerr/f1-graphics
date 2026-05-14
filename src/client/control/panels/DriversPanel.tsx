import { useState } from "react";
import { TYRE_COLOUR } from "../../shared/colours";
import type {
	AppState,
	DeepPartial,
	Driver,
	DriverStatus,
	TyreCompound,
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
};
const btn = (
	active: boolean,
	bg = "#252525",
	activeBg = "#fff",
): React.CSSProperties => ({
	padding: "4px 8px",
	border: "none",
	borderRadius: 4,
	background: active ? activeBg : bg,
	color: active ? "#111" : "#bbb",
	fontFamily: "Titillium Web, Arial, sans-serif",
	fontSize: 10,
	fontWeight: 700,
	cursor: "pointer",
});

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

function DriverRowEditor({
	driver,
	onChange,
}: {
	driver: Driver;
	onChange: (patch: Partial<Driver>) => void;
}) {
	const [open, setOpen] = useState(false);
	const tyreCol = TYRE_COLOUR[driver.tyre] ?? "#888";

	return (
		<div style={{ borderBottom: "1px solid #222" }}>
			<button
				type="button"
				style={{
					display: "flex",
					alignItems: "center",
					gap: 6,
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
						background: driver.teamColour,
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
				<span style={{ fontSize: 10, color: tyreCol, fontWeight: 700 }}>
					{driver.tyre.toUpperCase().slice(0, 1)}
				</span>
				<span style={{ fontSize: 10, color: "#555", marginLeft: -2 }}>
					+{driver.tyreAge}
				</span>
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
						marginLeft: "auto",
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
						padding: "8px 12px 12px",
						background: "#161616",
						display: "grid",
						gridTemplateColumns: "1fr 1fr",
						gap: 8,
					}}
				>
					<div>
						<div
							style={{
								fontSize: 9,
								color: "#555",
								letterSpacing: "0.12em",
								marginBottom: 3,
							}}
						>
							GAP TO LEADER
						</div>
						<input
							style={{ ...inp, width: "100%" }}
							value={driver.gap}
							onChange={(e) => onChange({ gap: e.target.value })}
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
							INTERVAL
						</div>
						<input
							style={{ ...inp, width: "100%" }}
							value={driver.interval}
							onChange={(e) =>
								onChange({ interval: e.target.value })
							}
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
							LAST LAP
						</div>
						<input
							style={{ ...inp, width: "100%" }}
							value={driver.lastLap ?? ""}
							onChange={(e) =>
								onChange({ lastLap: e.target.value || null })
							}
							placeholder="1:29.456"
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
							FASTEST LAP
						</div>
						<input
							style={{ ...inp, width: "100%" }}
							value={driver.fastestLap ?? ""}
							onChange={(e) =>
								onChange({ fastestLap: e.target.value || null })
							}
							placeholder="1:29.456"
						/>
					</div>
					<div>
						<div
							style={{
								fontSize: 9,
								color: "#555",
								letterSpacing: "0.12em",
								marginBottom: 4,
							}}
						>
							TYRE
						</div>
						<div style={{ display: "flex", gap: 4 }}>
							{TYRES.map((t) => (
								<button
									type="button"
									key={t}
									style={{
										...btn(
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
					</div>
					<div>
						<div
							style={{
								fontSize: 9,
								color: "#555",
								letterSpacing: "0.12em",
								marginBottom: 4,
							}}
						>
							TYRE AGE / NEW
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
									...inp,
									width: 48,
									textAlign: "center",
								}}
								type="number"
								min={0}
								value={driver.tyreAge}
								onChange={(e) =>
									onChange({
										tyreAge:
											parseInt(e.target.value, 10) || 0,
									})
								}
							/>
							<button
								type="button"
								style={btn(
									driver.tyreIsNew,
									"#252525",
									"#00C853",
								)}
								onClick={() =>
									onChange({ tyreIsNew: !driver.tyreIsNew })
								}
							>
								{driver.tyreIsNew ? "NEW" : "USED"}
							</button>
						</div>
					</div>
					<div>
						<div
							style={{
								fontSize: 9,
								color: "#555",
								letterSpacing: "0.12em",
								marginBottom: 4,
							}}
						>
							STATUS
						</div>
						<div
							style={{
								display: "flex",
								flexWrap: "wrap",
								gap: 4,
							}}
						>
							{STATUSES.map((s) => (
								<button
									type="button"
									key={s}
									style={{
										...btn(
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
												? "#fff"
												: "#666",
									}}
									onClick={() => onChange({ status: s })}
								>
									{s.toUpperCase()}
								</button>
							))}
						</div>
					</div>
					<div>
						<div
							style={{
								fontSize: 9,
								color: "#555",
								letterSpacing: "0.12em",
								marginBottom: 4,
							}}
						>
							PIT STOPS / POS CHANGE
						</div>
						<div style={{ display: "flex", gap: 8 }}>
							<input
								style={{
									...inp,
									width: 52,
									textAlign: "center",
								}}
								type="number"
								min={0}
								value={driver.pitStops}
								onChange={(e) =>
									onChange({
										pitStops:
											parseInt(e.target.value, 10) || 0,
									})
								}
							/>
							<input
								style={{
									...inp,
									width: 60,
									textAlign: "center",
								}}
								type="number"
								value={driver.positionChange}
								onChange={(e) =>
									onChange({
										positionChange:
											parseInt(e.target.value, 10) || 0,
									})
								}
								placeholder="±0"
							/>
						</div>
					</div>
					<div style={{ gridColumn: "1 / -1" }}>
						<button
							type="button"
							style={{
								...btn(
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
					</div>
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
	const sorted = [...state.drivers].sort((a, b) => a.position - b.position);

	function patchDriver(code: string, patch: Partial<Driver>) {
		const drivers = state.drivers.map((d) =>
			d.code === code ? { ...d, ...patch } : d,
		);
		send({ drivers });
	}

	function _swapPositions(posA: number, posB: number) {
		const drivers = state.drivers.map((d) => {
			if (d.position === posA) return { ...d, position: posB };
			if (d.position === posB) return { ...d, position: posA };
			return d;
		});
		send({ drivers });
	}

	return (
		<div
			style={{
				background: "#181818",
				borderRadius: 8,
				border: "1px solid #272727",
				overflow: "hidden",
			}}
		>
			<div
				style={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "center",
					padding: "10px 14px",
					borderBottom: "1px solid #222",
				}}
			>
				<span
					style={{
						fontSize: 10,
						fontWeight: 700,
						letterSpacing: "0.12em",
						color: "#555",
						textTransform: "uppercase",
					}}
				>
					Drivers ({sorted.length})
				</span>
				<div style={{ display: "flex", gap: 6 }}>
					<button
						type="button"
						style={{
							...btn(false, "#1e2a1a", "#00C853"),
							fontSize: 9,
						}}
						onClick={() =>
							send({
								drivers: state.drivers.map((d) => ({
									...d,
									isFastestLap: false,
								})),
							})
						}
					>
						CLR FASTEST LAP
					</button>
				</div>
			</div>
			{sorted.map((driver) => (
				<DriverRowEditor
					key={driver.code}
					driver={driver}
					onChange={(patch) => patchDriver(driver.code, patch)}
				/>
			))}
		</div>
	);
}
