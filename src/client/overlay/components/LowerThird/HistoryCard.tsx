import { GREEN, RED, TEXT_DIM, TEXT_MID } from "../../../shared/colours";
import type { Driver } from "../../../shared/types";
import { ColourPill, Panel } from "../primitives";

function HistoryDriverCard({ driver }: { driver: Driver }) {
	const change = driver.positionChange ?? 0;
	const startPos = Math.max(1, driver.position + change);
	const gained = change > 0;
	const lost = change < 0;
	const changeColor = gained ? GREEN : lost ? RED : TEXT_DIM;
	const arrow = gained ? "▲" : lost ? "▼" : "—";

	return (
		<Panel
			style={{
				width: 300,
				height: 110,
				display: "flex",
				alignItems: "stretch",
				gap: 12,
			}}
		>
			<ColourPill colour={driver.teamColour} width={5} inset={8} />

			{/* Content */}
			<div
				style={{
					flex: 1,
					padding: "10px 14px 10px 0",
					display: "flex",
					flexDirection: "column",
					justifyContent: "center",
					gap: 6,
					minWidth: 0,
				}}
			>
				{/* Name row */}
				<div
					style={{ display: "flex", flexDirection: "column", gap: 2 }}
				>
					<span
						style={{
							fontSize: 9,
							fontWeight: 600,
							color: TEXT_DIM,
							letterSpacing: "0.1em",
							textTransform: "uppercase",
							lineHeight: 1,
						}}
					>
						{driver.firstName.toUpperCase()}
					</span>
					<span
						style={{
							fontSize: 22,
							fontWeight: 800,
							color: "#fff",
							lineHeight: 1,
							letterSpacing: "0.01em",
							textTransform: "uppercase",
							whiteSpace: "nowrap",
							overflow: "hidden",
							textOverflow: "ellipsis",
						}}
					>
						{driver.lastName.toUpperCase()}
					</span>
				</div>

				{/* Position history row */}
				<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
					<div
						style={{
							display: "flex",
							flexDirection: "column",
							alignItems: "center",
						}}
					>
						<span
							style={{
								fontSize: 8,
								fontWeight: 700,
								color: TEXT_DIM,
								letterSpacing: "0.16em",
								textTransform: "uppercase",
							}}
						>
							START
						</span>
						<span
							style={{
								fontSize: 24,
								fontWeight: 800,
								color: TEXT_MID,
								lineHeight: 1,
								fontVariantNumeric: "tabular-nums",
							}}
						>
							P{startPos}
						</span>
					</div>

					<span
						style={{
							fontSize: 14,
							color: changeColor,
							fontWeight: 800,
						}}
					>
						{arrow}
					</span>

					<div
						style={{
							display: "flex",
							flexDirection: "column",
							alignItems: "center",
						}}
					>
						<span
							style={{
								fontSize: 8,
								fontWeight: 700,
								color: TEXT_DIM,
								letterSpacing: "0.16em",
								textTransform: "uppercase",
							}}
						>
							NOW
						</span>
						<span
							style={{
								fontSize: 24,
								fontWeight: 800,
								color: "#fff",
								lineHeight: 1,
								fontVariantNumeric: "tabular-nums",
							}}
						>
							P{driver.position}
						</span>
					</div>

					{change !== 0 && (
						<span
							style={{
								marginLeft: "auto",
								fontSize: 11,
								fontWeight: 800,
								color: changeColor,
								letterSpacing: "0.04em",
							}}
						>
							{gained ? "+" : ""}
							{change}
						</span>
					)}
				</div>
			</div>
		</Panel>
	);
}

export function HistoryCard({ drivers }: { drivers: Driver[] }) {
	return (
		<div style={{ display: "flex", gap: 6 }}>
			{drivers.slice(0, 3).map((d) => (
				<HistoryDriverCard key={d.code} driver={d} />
			))}
		</div>
	);
}
