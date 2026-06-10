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
import { DriverCard } from "./DriverCard";

function parseGap(s: string): number | null {
	if (!s || s === "---" || s === "LEADER") return null;
	const n = parseFloat(s.replace("+", ""));
	return Number.isNaN(n) ? null : n;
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
				display: "flex",
				alignItems: "stretch",
				fontFamily: FONT_BROADCAST,
				borderRadius: RADIUS_OUTER,
				overflow: "hidden",
				boxShadow: SHADOW_PANEL,
			}}
		>
			<DriverCard driver={ahead} rounded={false} />

			{/* Gap centre panel */}
			<div
				style={{
					width: 112,
					background: SURFACE_GRAD,
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					justifyContent: "center",
					flexShrink: 0,
					gap: 4,
					borderTop: "2px solid rgba(255,255,255,0.08)",
					position: "relative",
					overflow: "hidden",
				}}
			>
				{/* Subtle centre divider line */}
				<div
					style={{
						position: "absolute",
						top: 0,
						bottom: 0,
						left: "50%",
						width: 1,
						background: "rgba(255,255,255,0.05)",
						transform: "translateX(-50%)",
					}}
				/>
				<span
					style={{
						fontSize: 7,
						fontWeight: 800,
						color: "rgba(255,255,255,0.25)",
						letterSpacing: "0.22em",
						textTransform: "uppercase",
					}}
				>
					GAP
				</span>
				<div
					style={{
						display: "flex",
						alignItems: "center",
						gap: 4,
					}}
				>
					{trendArrow && (
						<motion.span
							key={trend}
							initial={{ opacity: 0, y: trend === "gaining" ? 4 : -4 }}
							animate={{ opacity: 1, y: 0 }}
							style={{
								fontSize: 11,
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
							fontSize: 28,
							fontWeight: 900,
							letterSpacing: "0.02em",
							fontVariantNumeric: "tabular-nums",
							lineHeight: 1,
						}}
					>
						{behind.interval}
					</motion.span>
				</div>
			</div>

			<DriverCard driver={behind} mirrored rounded={false} />
		</div>
	);
}
