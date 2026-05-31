import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { BORDER_DIM, SURFACE_DEEP } from "../../../shared/colours";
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
	const [trend, setTrend] = useState<"gaining" | "losing" | null>(null);

	useEffect(() => {
		const curr = parseGap(behind.interval);
		if (prevGapRef.current !== null && curr !== null) {
			if (curr < prevGapRef.current - 0.001) setTrend("gaining");
			else if (curr > prevGapRef.current + 0.001) setTrend("losing");
		}
		if (curr !== null) prevGapRef.current = curr;
	}, [behind.interval]);

	const gapColour =
		trend === "gaining"
			? "#00C853"
			: trend === "losing"
				? "#FFD700"
				: "#fff";

	return (
		<div style={{ display: "flex" }}>
			<DriverCard driver={ahead} />
			<div
				style={{
					width: 130,
					height: 76,
					background: SURFACE_DEEP,
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					justifyContent: "center",
					fontFamily: "Titillium Web, Arial, sans-serif",
					border: `1px solid ${BORDER_DIM}`,
					borderLeft: "none",
					borderRight: "none",
					flexShrink: 0,
					gap: 2,
				}}
			>
				<span
					style={{
						fontSize: 8,
						fontWeight: 700,
						color: "rgba(255,255,255,0.35)",
						letterSpacing: "0.2em",
						textTransform: "uppercase",
					}}
				>
					GAP
				</span>
				<motion.span
					animate={{ color: gapColour }}
					transition={{ duration: 0.4, ease: "easeInOut" }}
					style={{
						fontSize: 34,
						fontWeight: 900,
						letterSpacing: "0.02em",
						fontVariantNumeric: "tabular-nums",
						lineHeight: 1,
					}}
				>
					{behind.interval}
				</motion.span>
			</div>
			<DriverCard driver={behind} mirrored />
		</div>
	);
}
