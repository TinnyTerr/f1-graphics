import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { SPRING } from "../../../shared/animations";
import {
	BORDER_DIM,
	FONT_BROADCAST,
	GOLD,
	HEADER_GRAD,
	TEXT_DIM,
	TEXT_MID,
} from "../../../shared/colours";
import type { AppState } from "../../../shared/types";
import { TRACK_STATUS_ACCENT, TRACK_STATUS_LABEL } from "../../../shared/types";

const TRANSIENT_STATUSES = new Set(["green", "chequered"]);

function formatMs(ms: number): string {
	const total = Math.max(0, Math.floor(ms / 1000));
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	if (h > 0)
		return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
	return `${m}:${s.toString().padStart(2, "0")}`;
}

function useCountdown(session: AppState["session"]): string | null {
	const [tick, setTick] = useState(0);

	useEffect(() => {
		if (session.clockStartedAt === null) return;
		const id = setInterval(() => setTick((n) => n + 1), 500);
		return () => clearInterval(id);
	}, [session.clockStartedAt]);

	if (session.clockStartedAt !== null && session.clockTotalMs !== null) {
		const remaining = session.clockTotalMs - (Date.now() - session.clockStartedAt);
		void tick; // consumed to trigger re-render on interval
		return formatMs(remaining);
	}
	return session.timeRemaining;
}

export function SessionHeader({ state }: { state: AppState }) {
	const { session, trackStatus } = state;
	const isTimed = session.type === "timed";
	const accent = TRACK_STATUS_ACCENT[trackStatus];
	const [flagVisible, setFlagVisible] = useState(false);

	const clockRunning = session.clockStartedAt !== null;
	const displayTime = useCountdown(session);

	const showLap =
		!isTimed && session.lap !== null && session.totalLaps !== null;
	const showTime = isTimed && displayTime !== null;

	useEffect(() => {
		if (trackStatus === "green") {
			setFlagVisible(true);
			const t = setTimeout(() => setFlagVisible(false), 3000);
			return () => clearTimeout(t);
		}
		setFlagVisible(!TRANSIENT_STATUSES.has(trackStatus));
	}, [trackStatus]);

	const lapLabel = (() => {
		if (isTimed && session.sessionSegment) return session.sessionSegment;
		if (isTimed) return "TIME LEFT";
		return "LAP";
	})();

	return (
		<div style={{ position: "relative", overflow: "hidden" }}>
			{/* Track status accent bar */}
			<motion.div
				animate={{ background: accent }}
				transition={{ duration: 0.35 }}
				style={{ height: 4, width: "100%" }}
			/>

			{/* Header body */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					background: HEADER_GRAD,
					borderBottom: `1px solid ${BORDER_DIM}`,
					padding: "8px 10px 8px 12px",
					gap: 8,
					fontFamily: FONT_BROADCAST,
				}}
			>
				{/* Left: session name + label */}
				<div
					style={{
						display: "flex",
						flexDirection: "column",
						gap: 3,
						minWidth: 0,
						flex: 1,
					}}
				>
					<span
						style={{
							color: "#fff",
							fontSize: 11,
							fontWeight: 800,
							letterSpacing: "0.08em",
							textTransform: "uppercase",
							lineHeight: 1,
							whiteSpace: "nowrap",
							overflow: "hidden",
							textOverflow: "ellipsis",
						}}
					>
						{session.name || "SESSION"}
					</span>
					<span
						style={{
							display: "flex",
							alignItems: "center",
							gap: 5,
							color: TEXT_DIM,
							fontSize: 8,
							fontWeight: 700,
							letterSpacing: "0.22em",
							textTransform: "uppercase",
							lineHeight: 1,
						}}
					>
						<motion.span
							animate={{ background: accent }}
							transition={{ duration: 0.35 }}
							style={{
								width: 5,
								height: 5,
								borderRadius: "50%",
								flexShrink: 0,
							}}
						/>
						{lapLabel}
					</span>
				</div>

				{/* Right: main value */}
				<div style={{ flexShrink: 0, textAlign: "right" }}>
					{showTime && (
						<span
							style={{
								color: clockRunning ? GOLD : "#fff",
								fontSize: 22,
								fontWeight: 800,
								letterSpacing: "0.02em",
								lineHeight: 1,
								fontVariantNumeric: "tabular-nums",
							}}
						>
							{displayTime}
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
					{!showTime && !showLap && !isTimed && (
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
								color: GOLD,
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
							fontFamily: FONT_BROADCAST,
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
