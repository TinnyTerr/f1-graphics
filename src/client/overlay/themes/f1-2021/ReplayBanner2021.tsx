import { motion } from "framer-motion";
import type { ReplayBugConfig } from "../../../shared/types";
import type { ReplayPhase } from "../../components/Replay/ReplayBanner";

const FONT_2021 = "'Titillium Web', 'Barlow', Arial, sans-serif";
const C_BLACK = "#050507";
const C_RED = "#E10600";
const EASE_2021 = [0.22, 1, 0.36, 1] as const;

/**
 * 2021 F1 World Feed REPLAY bug (top-left):
 * Sleek pure-black pill with a thin 3px F1-red top bar and bold wide white
 * `REPLAY` typography, rounded bottom-right corner.
 */
export function ReplayBug2021({
	replay,
	phase,
}: {
	replay: ReplayBugConfig;
	phase: ReplayPhase;
}) {
	const visible = phase === "active";
	return (
		<motion.div
			style={{
				position: "absolute",
				top: 52,
				left: 96,
				zIndex: 400,
				fontFamily: FONT_2021,
				pointerEvents: "none",
				minWidth: 230,
				background: C_BLACK,
				borderTop: `3px solid ${C_RED}`,
				borderRadius: "0 0 8px 0",
				overflow: "hidden",
				boxShadow: "0 4px 16px rgba(0,0,0,0.45)",
			}}
			initial={{ opacity: 0, x: -24 }}
			animate={visible ? { opacity: 1, x: 0 } : { opacity: 0, x: -24 }}
			transition={{ duration: 0.28, ease: EASE_2021 }}
		>
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					justifyContent: "center",
					padding: "6px 24px",
				}}
			>
				<span
					style={{
						fontSize: 22,
						fontWeight: 900,
						color: "#FFFFFF",
						letterSpacing: "0.18em",
						textTransform: "uppercase",
						lineHeight: 1.05,
					}}
				>
					{replay.label || "REPLAY"}
				</span>
				{replay.subLabel && (
					<span
						style={{
							fontSize: 10,
							fontWeight: 700,
							color: "#A6AAB5",
							letterSpacing: "0.16em",
							textTransform: "uppercase",
							marginTop: 2,
						}}
					>
						{replay.subLabel}
					</span>
				)}
			</div>
		</motion.div>
	);
}
