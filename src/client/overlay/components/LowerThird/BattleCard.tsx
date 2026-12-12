import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { BORDER_DIM, GREEN, RED, TEXT_DIM } from "../../../shared/colours";
import type { Driver } from "../../../shared/types";
import { ColourPill, Panel, PositionChip } from "../primitives";

const CARD_WIDTH = 960;
const DRIVER_WIDTH = 380;
const GAP_WIDTH = CARD_WIDTH - DRIVER_WIDTH * 2;

function parseGap(s: string): number | null {
	if (!s || s === "---" || s === "LEADER" || /lap/i.test(s)) return null;
	const clean = s.replace(/^\+/, "").trim();
	if (clean.includes(":")) {
		const parts = clean.split(":").map(Number);
		if (parts.some((p) => !Number.isFinite(p))) return null;
		if (parts.length === 2) return (parts[0] ?? 0) * 60 + (parts[1] ?? 0);
		if (parts.length === 3)
			return (
				(parts[0] ?? 0) * 3600 + (parts[1] ?? 0) * 60 + (parts[2] ?? 0)
			);
		return null;
	}
	const n = Number(clean);
	return Number.isFinite(n) ? n : null;
}

function DriverBlock({
	driver,
	mirrored,
}: {
	driver: Driver;
	mirrored: boolean;
}) {
	return (
		<div
			style={{
				width: DRIVER_WIDTH,
				flexShrink: 0,
				display: "flex",
				alignItems: "stretch",
				gap: 12,
				flexDirection: mirrored ? "row-reverse" : "row",
			}}
		>
			<ColourPill colour={driver.teamColour} width={5} inset={8} />

			<div
				style={{
					display: "flex",
					alignItems: "center",
					flexShrink: 0,
				}}
			>
				<PositionChip position={driver.position} size={36} />
			</div>

			{/* Name */}
			<div
				style={{
					flex: 1,
					display: "flex",
					flexDirection: "column",
					justifyContent: "center",
					alignItems: mirrored ? "flex-end" : "flex-start",
					gap: 3,
					minWidth: 0,
				}}
			>
				<span
					style={{
						fontSize: 10,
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
						fontSize: 27,
						fontWeight: 800,
						color: "#fff",
						lineHeight: 1,
						letterSpacing: "0.01em",
						textTransform: "uppercase",
						whiteSpace: "nowrap",
						overflow: "hidden",
						textOverflow: "ellipsis",
						maxWidth: "100%",
					}}
				>
					{driver.lastName.toUpperCase()}
				</span>
				<span
					style={{
						fontSize: 10,
						fontWeight: 700,
						color: TEXT_DIM,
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
	const prevBehindRef = useRef<string>(behind.code);
	const [trend, setTrend] = useState<"gaining" | "losing" | "steady" | null>(
		null,
	);

	useEffect(() => {
		if (prevBehindRef.current !== behind.code) {
			prevBehindRef.current = behind.code;
			prevGapRef.current = null;
			setTrend(null);
		}
		const curr = parseGap(behind.interval);
		if (prevGapRef.current !== null && curr !== null) {
			if (curr < prevGapRef.current - 0.001) setTrend("gaining");
			else if (curr > prevGapRef.current + 0.001) setTrend("losing");
			else setTrend("steady");
		}
		if (curr !== null) prevGapRef.current = curr;
	}, [behind.code, behind.interval]);

	const trendColor =
		trend === "gaining" ? GREEN : trend === "losing" ? RED : "#DADADB";
	const trendArrow =
		trend === "gaining" ? "▲" : trend === "losing" ? "▼" : null;

	return (
		<Panel
			style={{
				width: CARD_WIDTH,
				height: 96,
				display: "flex",
				alignItems: "stretch",
			}}
		>
			<DriverBlock driver={ahead} mirrored={false} />

			{/* Gap centre panel */}
			<div
				style={{
					width: GAP_WIDTH,
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					justifyContent: "center",
					flexShrink: 0,
					gap: 6,
					borderLeft: `1px solid ${BORDER_DIM}`,
					borderRight: `1px solid ${BORDER_DIM}`,
				}}
			>
				<span
					style={{
						fontSize: 9,
						fontWeight: 800,
						color: TEXT_DIM,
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
							fontSize: 34,
							fontWeight: 800,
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
		</Panel>
	);
}
