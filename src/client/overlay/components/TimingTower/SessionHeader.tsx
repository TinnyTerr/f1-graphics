import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { clockRemainingMs } from "../../../shared/clock";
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
	TRACK_STATUS_ACCENT,
	TRACK_STATUS_LABEL,
	TRACK_STATUS_LABEL_SHORT,
} from "../../../shared/types";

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

/**
 * The clock is the widest thing in either header, and an endurance session's
 * "5:59:12" is nearly twice the width of a sprint's "12:34" — at a fixed 26px
 * it filled the whole 135px mini header and left no room for the session
 * label. Step the size down with the digit count instead.
 */
export function clockFontSize(value: string, mini: boolean): number {
	const len = value.length;
	if (mini) {
		if (len <= 5) return 26;
		if (len <= 7) return 20;
		return 17;
	}
	if (len <= 5) return 26;
	if (len <= 7) return 23;
	return 20;
}

function useCountdown(session: AppState["session"]): string | null {
	const [tick, setTick] = useState(0);

	useEffect(() => {
		if (session.clockStartedAt === null) return;
		const id = setInterval(() => setTick((n) => n + 1), 500);
		return () => clearInterval(id);
	}, [session.clockStartedAt]);

	const remaining = clockRemainingMs(session);
	if (remaining !== null) {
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
	flagVisible,
}: {
	state: AppState;
	mini?: boolean;
	flagVisible: boolean;
}) {
	const { session, trackStatus, graphics } = state;
	const seriesAccent = SERIES_ACCENT[graphics.series ?? "F1"];

	// An active class/level filter is invisible on air otherwise — the tower
	// just looks like a short field. Name what is being shown.
	const classFilter = state.classes.filter;
	const levelFilter = state.classes.levelFilter;
	const filterColour =
		state.classes.list.find((c) => c.name === classFilter)?.color ??
		state.classes.levels?.find((l) => l.name === levelFilter)?.color ??
		null;
	const filterLabel = [classFilter, levelFilter].filter(Boolean).join(" · ");

	const isTimed = session.type === "timed";
	const accent = TRACK_STATUS_ACCENT[trackStatus];
	const flagDarkText = DARK_FLAG_TEXT.has(trackStatus);

	const clockRunning = session.clockStartedAt !== null;
	const displayTime = useCountdown(session);

	const showLap =
		!isTimed && session.lap !== null && session.totalLaps !== null;
	const showTime = isTimed && displayTime !== null;

	// Manual label wins; otherwise derive from the session name.
	const sessionType =
		graphics.sessionLabel?.trim() || deriveSessionType(session.name);

	// ── Compact header for mini tower modes ──────────────────────────────────
	if (mini) {
		const miniValue = showTime
			? displayTime
			: showLap
				? `${session.lap}/${session.totalLaps}`
				: null;
		const miniFont = miniValue ? clockFontSize(miniValue, true) : 26;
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
					style={{ height: 4, width: "100%" }}
				/>
				<div
					style={{
						display: "flex",
						alignItems: "center",
						gap: 6,
						padding: "10px 8px",
						background: HEADER_GRAD,
						borderBottom: `1px solid ${BORDER_DIM}`,
					}}
				>
					<div style={{ flex: 1, minWidth: 0 }}>
						<span
							style={{
								display: "block",
								fontSize: 11,
								fontWeight: 800,
								color: seriesAccent,
								letterSpacing: "0.06em",
								textTransform: "uppercase",
								whiteSpace: "nowrap",
								overflow: "hidden",
								textOverflow: "ellipsis",
								lineHeight: 1,
							}}
						>
							{sessionType}
						</span>
						{/* Segment and final lap were full-header-only detail;
						    the mini header is the one most often on air. */}
						{(session.sessionSegment || session.isFinalLap) && (
							<span
								style={{
									display: "block",
									marginTop: 3,
									fontSize: 8,
									fontWeight: 800,
									letterSpacing: "0.16em",
									lineHeight: 1,
									color: session.isFinalLap ? GOLD : TEXT_DIM,
									whiteSpace: "nowrap",
									overflow: "hidden",
									textOverflow: "ellipsis",
								}}
							>
								{session.isFinalLap
									? "FINAL LAP"
									: session.sessionSegment}
							</span>
						)}
					</div>
					{miniValue && (
						<span
							style={{
								fontSize: miniFont,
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
								whiteSpace: "nowrap",
								color: flagDarkText ? "#111" : "#fff",
								background: accent,
							}}
						>
							{TRACK_STATUS_LABEL_SHORT[trackStatus]}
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
					{/* Q segment + active filter sub-label */}
					{(session.sessionSegment || filterLabel) && (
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
								whiteSpace: "nowrap",
								overflow: "hidden",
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
							{session.sessionSegment && filterLabel && " · "}
							{filterLabel && (
								<span
									style={{
										color: filterColour ?? TEXT_MID,
										overflow: "hidden",
										textOverflow: "ellipsis",
									}}
								>
									{filterLabel}
								</span>
							)}
						</span>
					)}
				</div>

				{/* Lap / time value */}
				<div style={{ flexShrink: 0, textAlign: "right" }}>
					{showTime && (
						<span
							style={{
								color: clockRunning ? GOLD : "#fff",
								fontSize: clockFontSize(
									displayTime ?? "",
									false,
								),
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
								color: "#3B3B41",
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
