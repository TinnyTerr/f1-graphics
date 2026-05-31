import { F1_RED, PANEL_BG_88 } from "../../../shared/colours";
import type { SessionInfo } from "../../../shared/types";

const F1D = "'F1Display', 'Arial Narrow', Arial, sans-serif";
const F1W = "'F1Wide', 'Arial Narrow', Arial, sans-serif";
const F1R = "'F1Regular', 'Arial Narrow', Arial, sans-serif";

// Spec §5.1: Top-centre, 200×38px, rgba(15,15,15,0.88) bg, 3px red left stripe
export function LapCounter({ session }: { session: SessionInfo }) {
	const isQual = session.type === "qualifying" || session.type === "practice";
	const isSprint = session.type === "sprint";
	const isTimed =
		!isQual && session.totalLaps === null && session.timeRemaining !== null;
	const showLap =
		!isQual && session.lap !== null && session.totalLaps !== null;
	const showTime = (isQual || isTimed) && session.timeRemaining !== null;

	if (!showLap && !showTime) return null;

	return (
		<div
			style={{
				width: 200,
				height: 38,
				background: PANEL_BG_88,
				borderLeft: `3px solid ${F1_RED}`,
				display: "flex",
				alignItems: "center",
				padding: "0 10px",
				gap: 6,
				boxSizing: "border-box",
				overflow: "hidden",
			}}
		>
			{/* "LAP" label — F1 Wide, 9px, 65% opacity */}
			{showLap && (
				<span
					style={{
						fontFamily: F1W,
						fontSize: 9,
						color: "rgba(255,255,255,0.65)",
						letterSpacing: "0.12em",
						flexShrink: 0,
						alignSelf: "flex-start",
						paddingTop: 4,
					}}
				>
					{isSprint ? "SPRINT" : "LAP"}
				</span>
			)}

			{/* Current lap — F1 Display, 18px */}
			{showLap && session.lap !== null && (
				<span
					style={{
						fontFamily: F1D,
						fontSize: 18,
						fontWeight: 700,
						color: "#fff",
						letterSpacing: "-0.01em",
						fontVariantNumeric: "tabular-nums",
						lineHeight: 1,
					}}
				>
					{session.lap}
				</span>
			)}

			{/* "/ XX" total laps — F1 Regular, 13px, 55% opacity */}
			{showLap && session.totalLaps !== null && (
				<span
					style={{
						fontFamily: F1R,
						fontSize: 13,
						color: "rgba(255,255,255,0.55)",
						fontVariantNumeric: "tabular-nums",
						letterSpacing: "0.01em",
					}}
				>
					/ {session.totalLaps}
				</span>
			)}

			{/* Time remaining for qualifying/timed sessions */}
			{showTime && (
				<>
					<span
						style={{
							fontFamily: F1W,
							fontSize: 9,
							color: "rgba(255,255,255,0.65)",
							letterSpacing: "0.10em",
							flexShrink: 0,
							alignSelf: "flex-start",
							paddingTop: 4,
						}}
					>
						{isQual
							? (session.qualifyingSegment ?? "QUAL")
							: "TIME"}
					</span>
					<span
						style={{
							fontFamily: F1D,
							fontSize: 18,
							fontWeight: 700,
							color: isTimed ? "#FFD700" : "#fff",
							fontVariantNumeric: "tabular-nums",
							letterSpacing: "0.01em",
							lineHeight: 1,
						}}
					>
						{session.timeRemaining}
					</span>
				</>
			)}

			{/* Final lap indicator */}
			{session.isFinalLap && (
				<span
					style={{
						fontFamily: F1W,
						fontSize: 8,
						color: "#FFD700",
						letterSpacing: "0.14em",
						marginLeft: "auto",
					}}
				>
					FINAL
				</span>
			)}
		</div>
	);
}
