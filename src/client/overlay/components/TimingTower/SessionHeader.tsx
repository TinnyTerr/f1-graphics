import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { SPRING } from "../../../shared/animations";
import type { AppState } from "../../../shared/types";
import { TRACK_STATUS_ACCENT, TRACK_STATUS_LABEL } from "../../../shared/types";

const TRANSIENT_STATUSES = new Set(["green", "chequered"]);

export function SessionHeader({ state }: { state: AppState }) {
	const { session, trackStatus } = state;
	const isQual = session.type === "qualifying" || session.type === "practice";
	const isSprint = session.type === "sprint";
	const accent = TRACK_STATUS_ACCENT[trackStatus];
	const [flagVisible, setFlagVisible] = useState(false);

	// Timed race: totalLaps is null but timeRemaining is present
	const isTimed = !isQual && session.totalLaps === null && session.timeRemaining !== null;
	// Show lap counter only when we have both values
	const showLap = !isQual && session.lap !== null && session.totalLaps !== null;
	// Show time in: qualifying, timed race, or sprint with time
	const showTime = (isQual || isTimed) && session.timeRemaining !== null;

	useEffect(() => {
		if (trackStatus === "green") {
			setFlagVisible(true);
			const t = setTimeout(() => setFlagVisible(false), 3000);
			return () => clearTimeout(t);
		}
		setFlagVisible(!TRANSIENT_STATUSES.has(trackStatus));
	}, [trackStatus]);

	const lapLabel = (() => {
		if (session.type === "qualifying" && session.qualifyingSegment) {
			return session.qualifyingSegment;
		}
		if (isQual) return "QUALIFYING";
		if (isSprint) return "SPRINT";
		if (isTimed) return "TIME LEFT";
		return "LAP";
	})();

	return (
		<div style={{ position: "relative", overflow: "hidden" }}>
			{/* Accent top bar */}
			<motion.div
				animate={{ background: accent }}
				transition={{ duration: 0.4 }}
				style={{ height: 3, width: "100%" }}
			/>

			{/* Main header */}
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					background: "#1a1a1a",
					borderBottom: "1px solid #2a2a2a",
					padding: "6px 0 5px",
					gap: 2,
					fontFamily: "'Titillium Web', Arial, sans-serif",
				}}
			>
				<span
					style={{
						color: "#888",
						fontSize: 9,
						fontWeight: 700,
						letterSpacing: "0.18em",
						textTransform: "uppercase",
						lineHeight: 1,
					}}
				>
					{lapLabel}
				</span>

				{/* Timed race: large time display */}
				{showTime && (
					<span
						style={{
							color: isTimed ? "#FFD700" : "#fff",
							fontSize: 19,
							fontWeight: 800,
							letterSpacing: "0.04em",
							lineHeight: 1,
							fontVariantNumeric: "tabular-nums",
						}}
					>
						{session.timeRemaining}
					</span>
				)}

				{/* Lapped race: lap counter */}
				{showLap && (
					<span
						style={{
							color: "#fff",
							fontSize: 19,
							fontWeight: 800,
							letterSpacing: "0.04em",
							lineHeight: 1,
							fontVariantNumeric: "tabular-nums",
						}}
					>
						{session.lap} / {session.totalLaps}
					</span>
				)}

				{/* Neither: show dash */}
				{!showTime && !showLap && !isQual && (
					<span style={{ color: "#555", fontSize: 14, fontWeight: 700 }}>
						—
					</span>
				)}

				<span
					style={{
						color: "#555",
						fontSize: 9,
						letterSpacing: "0.1em",
						textTransform: "uppercase",
					}}
				>
					{session.name}
				</span>

				{session.isFinalLap && (
					<span
						style={{
							color: "#FFD700",
							fontSize: 9,
							fontWeight: 800,
							letterSpacing: "0.14em",
						}}
					>
						FINAL LAP
					</span>
				)}
			</div>

			{/* Flag status strip */}
			<AnimatePresence>
				{flagVisible && (
					<motion.div
						key={trackStatus}
						initial={{ height: 0, opacity: 0 }}
						animate={{ height: 28, opacity: 1 }}
						exit={{ height: 0, opacity: 0 }}
						transition={SPRING.snappy}
						style={{
							overflow: "hidden",
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							fontFamily: "'Titillium Web', Arial, sans-serif",
							fontSize: 11,
							fontWeight: 800,
							letterSpacing: "0.12em",
							color:
								trackStatus === "yellow" ||
								trackStatus === "double_yellow" ||
								trackStatus.includes("sc") ||
								trackStatus.includes("vsc")
									? "#111"
									: "#fff",
							background: accent,
						}}
					>
						{TRACK_STATUS_LABEL[trackStatus]}
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}
