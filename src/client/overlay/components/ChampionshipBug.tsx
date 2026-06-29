import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import {
	BORDER_DIM,
	F1_RED,
	RADIUS_OUTER,
	SURFACE_GRAD,
	TEXT_DIM,
	TEXT_MID,
} from "../../shared/colours";
import type { ChampionshipEntry, ChampionshipState } from "../../shared/types";
import { PanelTexture } from "./PanelTexture";

const FONT = "'Titillium Web', 'Arial Narrow', Arial, sans-serif";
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
				height: 38,
				background: isLead ? "rgba(255,255,255,0.06)" : "transparent",
				borderBottom: `1px solid ${BORDER_DIM}`,
			}}
		>
			{/* Position */}
			<div
				style={{
					width: 32,
					textAlign: "center",
					fontFamily: FONT,
					fontSize: 13,
					fontWeight: isLead ? 900 : 500,
					color: isLead ? "#fff" : TEXT_DIM,
					flexShrink: 0,
				}}
			>
				{pos}
			</div>

			{/* Team color strip */}
			<div
				style={{
					width: 4,
					alignSelf: "stretch",
					background: entry.colour,
					flexShrink: 0,
					marginRight: 10,
				}}
			/>

			{/* Name */}
			<div
				style={{
					flex: 1,
					fontFamily: FONT,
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
					fontFamily: FONT,
					fontSize: isLead ? 16 : 13,
					fontWeight: isLead ? 900 : 500,
					color: isLead ? "#fff" : TEXT_MID,
					fontVariantNumeric: "tabular-nums",
					flexShrink: 0,
					paddingRight: 14,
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
		<div
			style={{
				width: 390,
				background: SURFACE_GRAD,
				border: `1px solid ${BORDER_DIM}`,
				borderRadius: RADIUS_OUTER,
				boxShadow: "0 8px 36px rgba(0,0,0,0.85)",
				overflow: "hidden",
				fontFamily: FONT,
				position: "relative",
				isolation: "isolate",
			}}
		>
			<PanelTexture />

			{/* Header bar */}
			<div
				style={{
					padding: "8px 14px",
					background: F1_RED,
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					gap: 8,
				}}
			>
				<span
					style={{
						fontFamily: FONT,
						fontSize: 10,
						fontWeight: 800,
						color: "#fff",
						letterSpacing: "0.22em",
						textTransform: "uppercase",
					}}
				>
					{title}
				</span>
				{/* Mode toggle dots */}
				<div style={{ display: "flex", gap: 3 }}>
					{(["wdc", "wcc"] as const).map((m) => (
						<div
							key={m}
							style={{
								width: displayMode === m ? 12 : 4,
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
		</div>
	);
}
