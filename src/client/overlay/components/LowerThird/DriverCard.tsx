import {
	FASTEST_GRAD,
	FONT_BROADCAST,
	PURPLE,
	RADIUS_OUTER,
	SHADOW_PANEL,
	SURFACE_GRAD,
} from "../../../shared/colours";
import type { Driver } from "../../../shared/types";
import { PanelTexture } from "../PanelTexture";

export function DriverCard({ driver }: { driver: Driver }) {
	const showFastest = driver.isFastestLap;
	const teamCol = driver.teamColour;

	return (
		<div
			style={{
				width: 300,
				height: 96,
				display: "flex",
				overflow: "hidden",
				borderRadius: RADIUS_OUTER,
				fontFamily: FONT_BROADCAST,
				boxShadow: SHADOW_PANEL,
			}}
		>
			{/* Position block */}
			<div
				style={{
					width: 72,
					flexShrink: 0,
					background: teamCol,
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
				}}
			>
				<span
					style={{
						fontSize: 44,
						fontWeight: 900,
						color: "#fff",
						lineHeight: 1,
						letterSpacing: "-0.03em",
						textShadow: "0 2px 10px rgba(0,0,0,0.4)",
					}}
				>
					{driver.position}
				</span>
			</div>

			{/* Name + team block */}
			<div
				style={{
					flex: 1,
					background: showFastest ? FASTEST_GRAD : SURFACE_GRAD,
					padding: "0 14px",
					display: "flex",
					flexDirection: "column",
					justifyContent: "center",
					gap: 2,
					minWidth: 0,
					borderTop: `3px solid ${showFastest ? PURPLE : teamCol}`,
					position: "relative",
					isolation: "isolate",
				}}
			>
				{!showFastest && <PanelTexture />}
				<span
					style={{
						fontSize: 10,
						fontWeight: 600,
						color: showFastest ? PURPLE : "rgba(255,255,255,0.45)",
						letterSpacing: "0.1em",
						textTransform: "uppercase",
						lineHeight: 1,
					}}
				>
					{driver.firstName.toUpperCase()}
				</span>
				<span
					style={{
						fontSize: 28,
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
				<span
					style={{
						fontSize: 10,
						fontWeight: 700,
						color: showFastest ? PURPLE : "rgba(255,255,255,0.38)",
						letterSpacing: "0.14em",
						textTransform: "uppercase",
						lineHeight: 1,
						marginTop: 2,
					}}
				>
					{driver.teamName.toUpperCase()}
				</span>
			</div>
		</div>
	);
}
