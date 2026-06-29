import {
	FONT_BROADCAST,
	GREEN,
	RADIUS_OUTER,
	RED,
	SHADOW_PANEL,
	SURFACE_GRAD,
} from "../../../shared/colours";
import type { Driver } from "../../../shared/types";
import { PanelTexture } from "../PanelTexture";

function HistoryDriverCard({ driver }: { driver: Driver }) {
	const teamCol = driver.teamColour;
	const change = driver.positionChange ?? 0;
	const startPos = driver.position + change;
	const gained = change > 0;
	const lost = change < 0;
	const changeColor = gained ? GREEN : lost ? RED : "rgba(255,255,255,0.4)";
	const arrow = gained ? "▲" : lost ? "▼" : "—";

	return (
		<div
			style={{
				width: 300,
				height: 110,
				display: "flex",
				overflow: "hidden",
				borderRadius: RADIUS_OUTER,
				fontFamily: FONT_BROADCAST,
				boxShadow: SHADOW_PANEL,
			}}
		>
			{/* Team colour bar */}
			<div style={{ width: 6, flexShrink: 0, background: teamCol }} />

			{/* Content */}
			<div
				style={{
					flex: 1,
					background: SURFACE_GRAD,
					padding: "10px 14px",
					display: "flex",
					flexDirection: "column",
					justifyContent: "center",
					gap: 6,
					borderTop: `3px solid ${teamCol}`,
					minWidth: 0,
					position: "relative",
					isolation: "isolate",
				}}
			>
				<PanelTexture />
				{/* Name row */}
				<div
					style={{ display: "flex", flexDirection: "column", gap: 1 }}
				>
					<span
						style={{
							fontSize: 9,
							fontWeight: 600,
							color: "rgba(255,255,255,0.45)",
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
							fontWeight: 900,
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
								color: "rgba(255,255,255,0.3)",
								letterSpacing: "0.16em",
								textTransform: "uppercase",
							}}
						>
							START
						</span>
						<span
							style={{
								fontSize: 26,
								fontWeight: 900,
								color: "rgba(255,255,255,0.55)",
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
							fontWeight: 900,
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
								color: "rgba(255,255,255,0.3)",
								letterSpacing: "0.16em",
								textTransform: "uppercase",
							}}
						>
							NOW
						</span>
						<span
							style={{
								fontSize: 26,
								fontWeight: 900,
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
		</div>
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
