import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { SPRING } from "../../../shared/animations";
import {
	BORDER_DIM,
	SURFACE_DEEP,
	TEXT_DIM,
	TEXT_MID,
} from "../../../shared/colours";
import type { AppState } from "../../../shared/types";
import { TRACK_STATUS_ACCENT, TRACK_STATUS_LABEL } from "../../../shared/types";

const TRANSIENT_STATUSES = new Set(["green", "chequered"]);

export function SessionHeader({ state }: { state: AppState }) {
	const { session, trackStatus } = state;
	const isQual = session.type === "qualifying" || session.type === "practice";
	const isSprint = session.type === "sprint";
	const accent = TRACK_STATUS_ACCENT[trackStatus];
	const [flagVisible, setFlagVisible] = useState(false);

	const isTimed =
		!isQual && session.totalLaps === null && session.timeRemaining !== null;
	const showLap =
		!isQual && session.lap !== null && session.totalLaps !== null;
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
		if (session.type === "qualifying" && session.qualifyingSegment)
			return session.qualifyingSegment;
		if (isQual) return "QUALIFYING";
		if (isSprint) return "SPRINT";
		if (isTimed) return "TIME LEFT";
		return "LAP";
	})();

	return (
		<div style={{ position: "relative", overflow: "hidden" }}>
			{/* Track status accent bar */}
			<motion.div
				animate={{ background: accent }}
				transition={{ duration: 0.35 }}
				style={{ height: 5, width: "100%" }}
			/>

			{/* Header body */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					background: SURFACE_DEEP,
					borderBottom: `1px solid ${BORDER_DIM}`,
					padding: "7px 10px 7px 12px",
					gap: 8,
					fontFamily: "'Titillium Web', Arial, sans-serif",
				}}
			>
				{/* Left: label + session name */}
				<div
					style={{
						display: "flex",
						flexDirection: "column",
						gap: 2,
						minWidth: 0,
						flex: 1,
					}}
				>
					<span
						style={{
							color: TEXT_DIM,
							fontSize: 8,
							fontWeight: 700,
							letterSpacing: "0.22em",
							textTransform: "uppercase",
							lineHeight: 1,
						}}
					>
						{lapLabel}
					</span>
					<span
						style={{
							color: TEXT_DIM,
							fontSize: 9,
							letterSpacing: "0.06em",
							textTransform: "uppercase",
							lineHeight: 1,
							whiteSpace: "nowrap",
							overflow: "hidden",
							textOverflow: "ellipsis",
						}}
					>
						{session.name}
					</span>
				</div>

				{/* Right: main value */}
				<div style={{ flexShrink: 0, textAlign: "right" }}>
					{showTime && (
						<span
							style={{
								color: isTimed ? "#FFD700" : "#fff",
								fontSize: 22,
								fontWeight: 800,
								letterSpacing: "0.02em",
								lineHeight: 1,
								fontVariantNumeric: "tabular-nums",
							}}
						>
							{session.timeRemaining}
						</span>
					)}
					{showLap && (
						<div
							style={{
								display: "flex",
								alignItems: "baseline",
								gap: 3,
							}}
						>
							<span
								style={{
									color: "#fff",
									fontSize: 22,
									fontWeight: 800,
									letterSpacing: "-0.01em",
									lineHeight: 1,
									fontVariantNumeric: "tabular-nums",
								}}
							>
								{session.lap}
							</span>
							<span
								style={{
									color: TEXT_MID,
									fontSize: 12,
									fontWeight: 400,
									letterSpacing: "0.01em",
									fontVariantNumeric: "tabular-nums",
								}}
							>
								/{session.totalLaps}
							</span>
						</div>
					)}
					{!showTime && !showLap && !isQual && (
						<span
							style={{
								color: "rgba(255,255,255,0.2)",
								fontSize: 16,
								fontWeight: 700,
							}}
						>
							—
						</span>
					)}
					{session.isFinalLap && (
						<div
							style={{
								color: "#FFD700",
								fontSize: 8,
								fontWeight: 800,
								letterSpacing: "0.16em",
								marginTop: 1,
								lineHeight: 1,
							}}
						>
							FINAL LAP
						</div>
					)}
				</div>
			</div>

			{/* Flag status strip */}
			<AnimatePresence>
				{flagVisible && (
					<motion.div
						key={trackStatus}
						initial={{ height: 0, opacity: 0 }}
						animate={{ height: 26, opacity: 1 }}
						exit={{ height: 0, opacity: 0 }}
						transition={SPRING.snappy}
						style={{
							overflow: "hidden",
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							fontFamily: "'Titillium Web', Arial, sans-serif",
							fontSize: 10,
							fontWeight: 800,
							letterSpacing: "0.16em",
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
