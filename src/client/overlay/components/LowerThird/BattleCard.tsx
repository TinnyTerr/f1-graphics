import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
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

const CARD_WIDTH = 960;
const DRIVER_WIDTH = 380;
const GAP_WIDTH = CARD_WIDTH - DRIVER_WIDTH * 2;

function parseGap(s: string): number | null {
	if (!s || s === "---" || s === "LEADER") return null;
	const n = parseFloat(s.replace("+", ""));
	return Number.isNaN(n) ? null : n;
}

function DriverBlock({
	driver,
	mirrored,
}: {
	driver: Driver;
	mirrored: boolean;
}) {
	const teamCol = driver.teamColour;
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
			{/* Position */}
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
						textShadow: "0 2px 10px rgba(0,0,0,0.4)",
					}}
				>
					{driver.position}
				</span>
			</div>

			{/* Name */}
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
						color: "rgba(255,255,255,0.38)",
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

export function BattleCard({
	ahead,
	behind,
}: {
	ahead: Driver;
	behind: Driver;
}) {
	const prevGapRef = useRef<number | null>(null);
	const [trend, setTrend] = useState<"gaining" | "losing" | "steady" | null>(
		null,
	);

	useEffect(() => {
		const curr = parseGap(behind.interval);
		if (prevGapRef.current !== null && curr !== null) {
			if (curr < prevGapRef.current - 0.001) setTrend("gaining");
			else if (curr > prevGapRef.current + 0.001) setTrend("losing");
			else setTrend("steady");
		}
		if (curr !== null) prevGapRef.current = curr;
	}, [behind.interval]);

	const trendColor =
		trend === "gaining"
			? GREEN
			: trend === "losing"
				? RED
				: "rgba(255,255,255,0.85)";
	const trendArrow =
		trend === "gaining" ? "▲" : trend === "losing" ? "▼" : null;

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
			<DriverBlock driver={ahead} mirrored={false} />

			{/* Gap centre panel */}
			<div
				style={{
					width: GAP_WIDTH,
					background: SURFACE_GRAD,
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					justifyContent: "center",
					flexShrink: 0,
					gap: 6,
					borderTop: "3px solid rgba(255,255,255,0.1)",
					position: "relative",
					overflow: "hidden",
					isolation: "isolate",
				}}
			>
				<PanelTexture />
				<div
					style={{
						position: "absolute",
						top: 0,
						bottom: 0,
						left: 0,
						width: 1,
						background: "rgba(255,255,255,0.07)",
					}}
				/>
				<div
					style={{
						position: "absolute",
						top: 0,
						bottom: 0,
						right: 0,
						width: 1,
						background: "rgba(255,255,255,0.07)",
					}}
				/>
				<span
					style={{
						fontSize: 9,
						fontWeight: 800,
						color: "rgba(255,255,255,0.3)",
						letterSpacing: "0.28em",
						textTransform: "uppercase",
					}}
				>
					GAP
				</span>
				<div style={{ display: "flex", alignItems: "center", gap: 5 }}>
					{trendArrow && (
						<motion.span
							key={trend}
							initial={{
								opacity: 0,
								y: trend === "gaining" ? 6 : -6,
							}}
							animate={{ opacity: 1, y: 0 }}
							style={{
								fontSize: 14,
								color: trendColor,
								lineHeight: 1,
							}}
						>
							{trendArrow}
						</motion.span>
					)}
					<motion.span
						animate={{ color: trendColor }}
						transition={{ duration: 0.5, ease: "easeInOut" }}
						style={{
							fontSize: 36,
							fontWeight: 900,
							letterSpacing: "0.02em",
							fontVariantNumeric: "tabular-nums",
							lineHeight: 1,
						}}
					>
						{behind.interval}
					</motion.span>
				</div>
				{trend && trend !== "steady" && (
					<motion.span
						key={trend}
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						style={{
							fontSize: 8,
							fontWeight: 700,
							color: trendColor,
							letterSpacing: "0.18em",
							textTransform: "uppercase",
						}}
					>
						{trend === "gaining" ? "CLOSING" : "PULLING AWAY"}
					</motion.span>
				)}
			</div>

			<DriverBlock driver={behind} mirrored={true} />
		</div>
	);
}
