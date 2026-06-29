import { motion } from "framer-motion";
import {
	FONT_BROADCAST,
	GREEN,
	PURPLE,
	RADIUS_OUTER,
	RED,
	SHADOW_PANEL,
	SURFACE_GRAD,
} from "../../../shared/colours";
import type { Driver } from "../../../shared/types";
import { PanelTexture } from "../PanelTexture";

const CARD_WIDTH = 960;
const DRIVER_WIDTH = 360;
const CENTRE_WIDTH = CARD_WIDTH - DRIVER_WIDTH * 2;

function parseLap(s: string | null): number | null {
	if (!s || s === "---" || s === "NO TIME") return null;
	const parts = s.split(":");
	if (parts.length === 2) return Number(parts[0]) * 60 + Number(parts[1]);
	return Number(s) || null;
}

function DriverBlock({
	driver,
	mirrored,
}: {
	driver: Driver;
	mirrored: boolean;
}) {
	const teamCol = driver.teamColour;
	const lapTime = driver.lastLap;
	return (
		<div
			style={{
				width: DRIVER_WIDTH,
				flexShrink: 0,
				display: "flex",
				alignItems: "stretch",
				flexDirection: mirrored ? "row-reverse" : "row",
			}}
		>
			<div
				style={{
					width: 80,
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
					}}
				>
					{driver.position}
				</span>
			</div>
			<div
				style={{
					flex: 1,
					background: SURFACE_GRAD,
					padding: "0 16px",
					display: "flex",
					flexDirection: "column",
					justifyContent: "center",
					alignItems: mirrored ? "flex-end" : "flex-start",
					gap: 2,
					borderTop: `3px solid ${teamCol}`,
					minWidth: 0,
					position: "relative",
					isolation: "isolate",
				}}
			>
				<PanelTexture />
				<span
					style={{
						fontSize: 10,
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
						fontSize: 26,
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
				{lapTime && (
					<span
						style={{
							fontSize: driver.isFastestLap ? 16 : 14,
							fontWeight: 800,
							color: driver.isFastestLap
								? PURPLE
								: "rgba(255,255,255,0.55)",
							fontVariantNumeric: "tabular-nums",
							letterSpacing: "0.04em",
							marginTop: 3,
						}}
					>
						{lapTime}
					</span>
				)}
			</div>
		</div>
	);
}

export function LapCard({ left, right }: { left: Driver; right: Driver }) {
	const leftMs = parseLap(left.lastLap);
	const rightMs = parseLap(right.lastLap);
	const delta =
		leftMs !== null && rightMs !== null
			? Math.abs(leftMs - rightMs).toFixed(3)
			: null;
	const leftFaster = leftMs !== null && rightMs !== null && leftMs <= rightMs;

	return (
		<div
			style={{
				width: CARD_WIDTH,
				display: "flex",
				alignItems: "stretch",
				fontFamily: FONT_BROADCAST,
				borderRadius: RADIUS_OUTER,
				overflow: "hidden",
				boxShadow: SHADOW_PANEL,
			}}
		>
			<DriverBlock driver={left} mirrored={false} />

			{/* Centre comparison panel */}
			<div
				style={{
					width: CENTRE_WIDTH,
					background: SURFACE_GRAD,
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					justifyContent: "center",
					flexShrink: 0,
					gap: 6,
					borderTop: "3px solid rgba(255,255,255,0.1)",
					position: "relative",
					isolation: "isolate",
				}}
			>
				<PanelTexture />
				<span
					style={{
						fontSize: 9,
						fontWeight: 800,
						color: "rgba(255,255,255,0.3)",
						letterSpacing: "0.28em",
						textTransform: "uppercase",
					}}
				>
					LAST LAP
				</span>
				{delta && (
					<motion.div
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						style={{
							display: "flex",
							alignItems: "center",
							gap: 4,
						}}
					>
						<span
							style={{
								fontSize: 10,
								color: leftFaster ? GREEN : RED,
								fontWeight: 800,
							}}
						>
							{leftFaster ? "◀" : "▶"}
						</span>
						<span
							style={{
								fontSize: 30,
								fontWeight: 900,
								color: "#fff",
								fontVariantNumeric: "tabular-nums",
								letterSpacing: "0.02em",
								lineHeight: 1,
							}}
						>
							+{delta}
						</span>
					</motion.div>
				)}
			</div>

			<DriverBlock driver={right} mirrored={true} />
		</div>
	);
}
