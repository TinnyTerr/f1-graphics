import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import {
	BORDER_DIM,
	F1_RED,
	ROW_EVEN,
	ROW_ODD,
	TEXT_MID,
} from "../../shared/colours";
import type { ChampionshipEntry, ChampionshipState } from "../../shared/types";
import {
	AccentStrip,
	ColourPill,
	HeaderBar,
	HeaderLabel,
	Panel,
	PositionChip,
} from "./primitives";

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
	const isLead = pos === 1;
	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				gap: 8,
				height: 38,
				background: pos % 2 === 0 ? ROW_EVEN : ROW_ODD,
				borderBottom: `1px solid ${BORDER_DIM}`,
			}}
		>
			<ColourPill colour={entry.colour} />

			<PositionChip position={pos} />

			{/* Name */}
			<div
				style={{
					flex: 1,
					fontSize: 14,
					fontWeight: isLead ? 700 : 400,
					color: isLead ? "#fff" : TEXT_MID,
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
					fontSize: isLead ? 16 : 13,
					fontWeight: isLead ? 800 : 500,
					color: isLead ? "#fff" : TEXT_MID,
					fontVariantNumeric: "tabular-nums",
					flexShrink: 0,
					paddingRight: 12,
					minWidth: 52,
					textAlign: "right",
					letterSpacing: "0.02em",
				}}
			>
				{isLead ? entry.points : `-${gap}`}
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

	useEffect(() => {
		const hasWdc = championship.wdc.length > 0;
		const hasWcc = championship.wcc.length > 0;
		if (!hasWdc || !hasWcc) return;

		const t = setInterval(() => {
			setDisplayMode((m) => (m === "wdc" ? "wcc" : "wdc"));
		}, AUTO_ROTATE_MS);
		return () => clearInterval(t);
	}, [championship.wdc.length, championship.wcc.length]);

	useEffect(() => {
		setDisplayMode(mode);
	}, [mode]);

	const data: ChampionshipEntry[] =
		displayMode === "wdc" ? championship.wdc : championship.wcc;
	const title =
		displayMode === "wdc"
			? "DRIVERS' CHAMPIONSHIP"
			: "CONSTRUCTORS' CHAMPIONSHIP";
	const top5 = data.slice(0, 5);
	const leader = top5[0]?.points ?? 0;

	if (top5.length === 0) return null;

	return (
		<Panel style={{ width: 390 }}>
			<AccentStrip colour={F1_RED} />
			<HeaderBar style={{ justifyContent: "space-between" }}>
				<HeaderLabel>{title}</HeaderLabel>
				{/* Mode toggle dots */}
				<div style={{ display: "flex", gap: 3 }}>
					{(["wdc", "wcc"] as const).map((m) => (
						<div
							key={m}
							style={{
								width: displayMode === m ? 12 : 4,
								height: 3,
								borderRadius: 2,
								background:
									displayMode === m ? "#fff" : "#3A3A42",
								transition: "width 0.3s, background 0.3s",
							}}
						/>
					))}
				</div>
			</HeaderBar>

			{/* Standings rows */}
			<AnimatePresence mode="wait">
				<motion.div
					key={displayMode}
					initial={{ opacity: 0, x: 18 }}
					animate={{ opacity: 1, x: 0 }}
					exit={{ opacity: 0, x: -18 }}
					transition={{ duration: 0.22, ease: "easeOut" }}
				>
					{top5.map((entry, i) => (
						<StandingsRow
							key={entry.name}
							entry={entry}
							pos={i + 1}
							leader={leader}
						/>
					))}
				</motion.div>
			</AnimatePresence>
		</Panel>
	);
}
