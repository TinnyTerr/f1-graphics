import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import type { ChampionshipEntry, ChampionshipState } from "../../shared/types";

const F1_WIDE = "'F1Wide', 'F1TV', 'Titillium Web', 'Arial Narrow', Arial, sans-serif";
const F1_FONT = "'F1TV', 'Titillium Web', 'Arial Narrow', Arial, sans-serif";
const F1_MONO = "'F1TVMono', 'F1TV', 'Titillium Web', monospace";

const AUTO_ROTATE_MS = 9000;

function StandingsRow({
	entry,
	pos,
	leader,
}: {
	entry: ChampionshipEntry;
	pos: number;
	leader: number;
}) {
	const gap = leader - entry.points;
	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				height: 26,
				gap: 0,
				background: pos === 1 ? "rgba(255,255,255,0.06)" : "transparent",
			}}
		>
			{/* Position */}
			<div
				style={{
					width: 22,
					textAlign: "center",
					fontFamily: F1_FONT,
					fontSize: 10,
					fontWeight: pos === 1 ? 700 : 400,
					color: pos === 1 ? "#fff" : "rgba(255,255,255,0.5)",
					flexShrink: 0,
				}}
			>
				{pos}
			</div>

			{/* Team color dot */}
			<div
				style={{
					width: 3,
					alignSelf: "stretch",
					background: entry.colour,
					flexShrink: 0,
					marginRight: 7,
				}}
			/>

			{/* Name */}
			<div
				style={{
					flex: 1,
					fontFamily: F1_FONT,
					fontSize: 11,
					fontWeight: pos === 1 ? 700 : 400,
					color: pos === 1 ? "#fff" : "rgba(255,255,255,0.7)",
					letterSpacing: "0.03em",
					whiteSpace: "nowrap",
					overflow: "hidden",
					textOverflow: "ellipsis",
					textTransform: "uppercase",
				}}
			>
				{entry.name}
			</div>

			{/* Points */}
			<div
				style={{
					fontFamily: F1_MONO,
					fontSize: 11,
					fontWeight: pos === 1 ? 700 : 400,
					color: pos === 1 ? "#fff" : "rgba(255,255,255,0.55)",
					fontVariantNumeric: "tabular-nums",
					flexShrink: 0,
					paddingRight: 8,
					minWidth: 36,
					textAlign: "right",
				}}
			>
				{pos === 1 ? entry.points : `-${gap}`}
			</div>
		</div>
	);
}

export function ChampionshipBug({
	championship,
	mode,
}: {
	championship: ChampionshipState;
	mode: "wdc" | "wcc";
}) {
	const [displayMode, setDisplayMode] = useState(mode);

	// Auto-rotate between WDC and WCC if both have data
	useEffect(() => {
		const hasWdc = championship.wdc.length > 0;
		const hasWcc = championship.wcc.length > 0;
		if (!hasWdc || !hasWcc) return;

		const t = setInterval(() => {
			setDisplayMode((m) => (m === "wdc" ? "wcc" : "wdc"));
		}, AUTO_ROTATE_MS);
		return () => clearInterval(t);
	}, [championship.wdc.length, championship.wcc.length]);

	// Sync with prop if changed externally
	useEffect(() => { setDisplayMode(mode); }, [mode]);

	const data: ChampionshipEntry[] = displayMode === "wdc" ? championship.wdc : championship.wcc;
	const title = displayMode === "wdc" ? "DRIVERS' CHAMPIONSHIP" : "CONSTRUCTORS' CHAMPIONSHIP";
	const top5 = data.slice(0, 5);
	const leader = top5[0]?.points ?? 0;

	if (top5.length === 0) return null;

	return (
		<div
			style={{
				width: 340,
				background: "rgba(13,13,20,0.96)",
				border: "1px solid rgba(255,255,255,0.07)",
				boxShadow: "0 -4px 24px rgba(0,0,0,0.7)",
				overflow: "hidden",
				fontFamily: F1_FONT,
			}}
		>
			{/* Header bar */}
			<div
				style={{
					padding: "5px 8px",
					background: "rgba(232,0,45,0.85)",
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 8,
				}}
			>
				<span
					style={{
						fontFamily: F1_WIDE,
						fontSize: 8,
						fontWeight: 700,
						color: "#fff",
						letterSpacing: "0.18em",
					}}
				>
					{title}
				</span>
				{/* Mode toggle dots */}
				<div style={{ display: "flex", gap: 3 }}>
					{["wdc", "wcc"].map((m) => (
						<div
							key={m}
							style={{
								width: displayMode === m ? 10 : 4,
								height: 3,
								borderRadius: 2,
								background: "rgba(255,255,255,0.8)",
								transition: "width 0.3s",
							}}
						/>
					))}
				</div>
			</div>

			{/* Standings rows */}
			<AnimatePresence mode="wait">
				<motion.div
					key={displayMode}
					initial={{ opacity: 0, x: 20 }}
					animate={{ opacity: 1, x: 0 }}
					exit={{ opacity: 0, x: -20 }}
					transition={{ duration: 0.25, ease: "easeOut" }}
				>
					{top5.map((entry, i) => (
						<StandingsRow key={entry.name} entry={entry} pos={i + 1} leader={leader} />
					))}
				</motion.div>
			</AnimatePresence>
		</div>
	);
}
