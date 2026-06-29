import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import {
	BORDER_DIM,
	FONT_BROADCAST,
	GOLD,
	HEADER_GRAD,
	TEXT_DIM,
	TEXT_MID,
} from "../../../shared/colours";
import type { AppState, TrackStatus } from "../../../shared/types";
import {
	SERIES_ACCENT,
	SERIES_LABEL,
	TRACK_STATUS_ACCENT,
	TRACK_STATUS_LABEL,
} from "../../../shared/types";

const TRANSIENT_STATUSES = new Set(["green", "chequered"]);
// A single (local/sector) yellow is surfaced on the track map, not the tower
// header. FCY, SC, VSC and red are course-wide and do show on the header.
const HEADER_HIDDEN_STATUSES = new Set<TrackStatus>(["yellow"]);
// Statuses whose banner uses a light (yellow/white) accent and so needs dark text.
const DARK_FLAG_TEXT = new Set<TrackStatus>([
	"yellow",
	"fcy",
	"vsc",
	"vsc_ending",
	"safety_car",
	"safety_car_ending",
	"chequered",
]);
// Gentle height/opacity tween so the rest of the header repositions smoothly.
const FLAG_SMOOTH = { duration: 0.4, ease: [0.22, 1, 0.36, 1] as const };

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
		const remaining =
			session.clockTotalMs - (Date.now() - session.clockStartedAt);
		void tick;
		return formatMs(remaining);
	}
	return session.timeRemaining;
}

function deriveSessionType(name: string): string {
	const n = name.toLowerCase();
	if (n.includes("hyperpole")) return "HYPERPOLE";
	if (n.includes("sprint qualifying")) return "SPRINT QUALI";
	if (n.includes("sprint")) return "SPRINT";
	if (n.includes("race")) return "RACE";
	if (n.includes("qualifying") || n.includes("quali")) return "QUALIFYING";
	if (n.includes("practice") || /\bfp\d?\b/.test(n)) return "PRACTICE";
	return "SESSION";
}

export function SessionHeader({
	state,
	mini = false,
}: {
	state: AppState;
	mini?: boolean;
}) {
	const { session, trackStatus, graphics } = state;
	const series = graphics.series ?? "F1";
	const seriesAccent = SERIES_ACCENT[series];
	const seriesLabel = SERIES_LABEL[series];

	const isTimed = session.type === "timed";
	const accent = TRACK_STATUS_ACCENT[trackStatus];
	const flagDarkText = DARK_FLAG_TEXT.has(trackStatus);
	const [flagVisible, setFlagVisible] = useState(false);

	const clockRunning = session.clockStartedAt !== null;
	const displayTime = useCountdown(session);

	const showLap =
		!isTimed && session.lap !== null && session.totalLaps !== null;
	const showTime = isTimed && displayTime !== null;

	// Manual label wins; otherwise derive from the session name.
	const sessionType =
		graphics.sessionLabel?.trim() || deriveSessionType(session.name);

	useEffect(() => {
		if (HEADER_HIDDEN_STATUSES.has(trackStatus)) {
			setFlagVisible(false);
			return;
		}
		if (trackStatus === "green") {
			setFlagVisible(true);
			const t = setTimeout(() => setFlagVisible(false), 3000);
			return () => clearTimeout(t);
		}
		setFlagVisible(!TRANSIENT_STATUSES.has(trackStatus));
	}, [trackStatus]);

	// ── Compact header for mini tower modes ──────────────────────────────────
	if (mini) {
		const miniValue = showTime
			? displayTime
			: showLap
				? `${session.lap}/${session.totalLaps}`
				: null;
		return (
			<div
				style={{
					position: "relative",
					overflow: "hidden",
					fontFamily: FONT_BROADCAST,
				}}
			>
				<motion.div
					animate={{ background: accent }}
					transition={{ duration: 0.35 }}
					style={{ height: 3, width: "100%" }}
				/>
				<div
					style={{
						display: "flex",
						alignItems: "center",
						gap: 6,
						padding: "6px 8px",
						background: HEADER_GRAD,
						borderBottom: `1px solid ${BORDER_DIM}`,
					}}
				>
					<div
						style={{
							background: seriesAccent,
							borderRadius: 1,
							padding: "2px 5px",
							flexShrink: 0,
						}}
					>
						<span
							style={{
								fontSize: 9,
								fontWeight: 900,
								color: "#fff",
								letterSpacing: "0.08em",
							}}
						>
							{series}
						</span>
					</div>
					<span
						style={{
							flex: 1,
							minWidth: 0,
							fontSize: 9,
							fontWeight: 800,
							color: seriesAccent,
							letterSpacing: "0.12em",
							textTransform: "uppercase",
							whiteSpace: "nowrap",
							overflow: "hidden",
							textOverflow: "ellipsis",
						}}
					>
						{sessionType}
					</span>
					{miniValue && (
						<span
							style={{
								fontSize: 15,
								fontWeight: 800,
								color: showTime && clockRunning ? GOLD : "#fff",
								fontVariantNumeric: "tabular-nums",
								letterSpacing: "0.01em",
								flexShrink: 0,
								lineHeight: 1,
							}}
						>
							{miniValue}
						</span>
					)}
				</div>

				{/* Flag status strip — persists in mini (VSC, SC, red…) */}
				<AnimatePresence>
					{flagVisible && (
						<motion.div
							key={trackStatus}
							initial={{ height: 0, opacity: 0 }}
							animate={{ height: 18, opacity: 1 }}
							exit={{ height: 0, opacity: 0 }}
							transition={FLAG_SMOOTH}
							style={{
								overflow: "hidden",
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								fontFamily: FONT_BROADCAST,
								fontSize: 8,
								fontWeight: 800,
								letterSpacing: "0.12em",
								whiteSpace: "nowrap",
								color: flagDarkText ? "#111" : "#fff",
								background: accent,
							}}
						>
							{trackStatus === "fcy"
								? "FCY"
								: TRACK_STATUS_LABEL[trackStatus]}
						</motion.div>
					)}
				</AnimatePresence>
			</div>
		);
	}

	return (
		<div style={{ position: "relative", overflow: "hidden" }}>
			{/* Track status accent bar */}
			<motion.div
				animate={{ background: accent }}
				transition={{ duration: 0.35 }}
				style={{ height: 4, width: "100%" }}
			/>

			{/* Series strip */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					gap: 8,
					padding: "5px 10px 5px 12px",
					background: "rgba(0,0,0,0.35)",
					borderBottom: `1px solid ${BORDER_DIM}`,
					fontFamily: FONT_BROADCAST,
				}}
			>
				{/* Series pill */}
				<div
					style={{
						background: seriesAccent,
						borderRadius: 1,
						padding: "2px 6px",
						flexShrink: 0,
					}}
				>
					<span
						style={{
							fontSize: 9,
							fontWeight: 900,
							color: "#fff",
							letterSpacing: "0.1em",
						}}
					>
						{series}
					</span>
				</div>
				<span
					style={{
						fontSize: 9,
						fontWeight: 700,
						color: TEXT_MID,
						letterSpacing: "0.18em",
						textTransform: "uppercase",
						flex: 1,
					}}
				>
					{seriesLabel}
				</span>
				{/* Session type badge */}
				<span
					style={{
						fontSize: 9,
						fontWeight: 800,
						color: seriesAccent,
						letterSpacing: "0.18em",
						textTransform: "uppercase",
					}}
				>
					{sessionType}
				</span>
			</div>

			{/* Main header row */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					background: HEADER_GRAD,
					borderBottom: `1px solid ${BORDER_DIM}`,
					padding: "10px 10px 10px 12px",
					gap: 8,
					fontFamily: FONT_BROADCAST,
				}}
			>
				{/* Session name */}
				<div style={{ flex: 1, minWidth: 0 }}>
					<span
						style={{
							color: "#fff",
							fontSize: 11,
							fontWeight: 800,
							letterSpacing: "0.06em",
							textTransform: "uppercase",
							lineHeight: 1,
							whiteSpace: "nowrap",
							overflow: "hidden",
							textOverflow: "ellipsis",
							display: "block",
						}}
					>
						{session.name || "SESSION"}
					</span>
					{/* Q segment sub-label */}
					{session.sessionSegment && (
						<span
							style={{
								display: "flex",
								alignItems: "center",
								gap: 5,
								marginTop: 4,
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
							{session.sessionSegment}
						</span>
					)}
				</div>

				{/* Lap / time value */}
				<div style={{ flexShrink: 0, textAlign: "right" }}>
					{showTime && (
						<span
							style={{
								color: clockRunning ? GOLD : "#fff",
								fontSize: 26,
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
									fontSize: 26,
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
									fontSize: 13,
									fontWeight: 400,
									fontVariantNumeric: "tabular-nums",
								}}
							>
								/{session.totalLaps}
							</span>
						</div>
					)}
					{!showTime && !showLap && (
						<span
							style={{
								color: "rgba(255,255,255,0.2)",
								fontSize: 18,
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
								marginTop: 2,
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
						transition={FLAG_SMOOTH}
						style={{
							overflow: "hidden",
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							fontFamily: FONT_BROADCAST,
							fontSize: 10,
							fontWeight: 800,
							letterSpacing: "0.16em",
							color: flagDarkText ? "#111" : "#fff",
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
