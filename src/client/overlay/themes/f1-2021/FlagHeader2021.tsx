import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { clockRemainingMs } from "../../../shared/clock";
import type { AppState, TrackStatus } from "../../../shared/types";
import { clockFontSize } from "../../components/TimingTower/SessionHeader";
import { CrossedFlagsIcon, GoverningBadge, SafetyCarIcon } from "./icons";

const FONT_2021 = "'Titillium Web', 'Barlow', Arial, sans-serif";

const C_BLACK = "#050507";
const C_RED = "#E10600";
const C_YELLOW = "#FFD600";
const C_GREEN = "#47D832";

const EASE_2021 = [0.22, 1, 0.36, 1] as const;

export const HEADER_2021_POS = { x: 100, y: 50 } as const;

export const HEADER_2021_DEFAULT = {
	width: 145,
	height: 75,
	lapHeight: 75,
	bottomHeight: 0,
} as const;

export const HEADER_2021_FLAG = {
	width: 250,
	height: 110,
	lapHeight: 70,
	bottomHeight: 40,
} as const;

export const HEADER_2021_TALL = {
	width: 250,
	height: 170,
	lapHeight: 70,
	bottomHeight: 100,
} as const;

export type FlagHeader2021Variant = "default" | "flag" | "tall";

export function isTallFlag2021(trackStatus: TrackStatus): boolean {
	return (
		trackStatus === "safety_car" ||
		trackStatus === "safety_car_ending" ||
		trackStatus === "vsc" ||
		trackStatus === "vsc_ending" ||
		trackStatus === "red"
	);
}

export function getFlagHeader2021Variant(
	trackStatus: TrackStatus,
	flagVisible: boolean,
): FlagHeader2021Variant {
	if (!flagVisible) return "default";
	return isTallFlag2021(trackStatus) ? "tall" : "flag";
}

export function getFlagHeader2021Dimensions(
	trackStatus: TrackStatus,
	flagVisible: boolean,
) {
	const variant = getFlagHeader2021Variant(trackStatus, flagVisible);
	if (variant === "default") return HEADER_2021_DEFAULT;
	if (variant === "tall") return HEADER_2021_TALL;
	return HEADER_2021_FLAG;
}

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
	const remaining = clockRemainingMs(session);
	if (remaining !== null) {
		void tick;
		return formatMs(remaining);
	}
	return session.timeRemaining;
}

/**
 * Tracks whether the 2021 flag header is active and whether a green flag
 * immediately followed a Safety Car (so it reads "SAFETY CAR IN" instead of
 * "TRACK CLEAR", matching the 2021 Imola broadcast).
 */
export function useFlagState2021(
	trackStatus: TrackStatus,
	showLocalYellow: boolean,
): { visible: boolean; greenSubLabel: string } {
	const [visible, setVisible] = useState(false);
	const [greenSubLabel, setGreenSubLabel] = useState("TRACK CLEAR");
	const prevRef = useRef<TrackStatus>(trackStatus);

	useEffect(() => {
		const prev = prevRef.current;
		prevRef.current = trackStatus;

		if (trackStatus === "yellow" && !showLocalYellow) {
			setVisible(false);
			return;
		}
		if (trackStatus === "green") {
			const fromSc =
				prev === "safety_car" || prev === "safety_car_ending";
			setGreenSubLabel(fromSc ? "SAFETY CAR IN" : "TRACK CLEAR");
			if (prev !== "green") {
				setVisible(true);
				const t = setTimeout(() => setVisible(false), 6000);
				return () => clearTimeout(t);
			}
			setVisible(false);
			return;
		}
		if (trackStatus === "chequered") {
			setVisible(false);
			return;
		}
		setVisible(true);
	}, [trackStatus, showLocalYellow]);

	return { visible, greenSubLabel };
}

/**
 * Alternates between the flag title and the lap/time counter every 3s while
 * any flag header is displayed.
 */
export function useFlagHeaderCycle(
	active: boolean,
	resetKey: string,
): "flag" | "lap" {
	const [phase, setPhase] = useState<"flag" | "lap">("flag");
	useEffect(() => {
		void resetKey;
		if (!active) {
			setPhase("flag");
			return;
		}
		setPhase("flag");
		const id = setInterval(() => {
			setPhase((p) => (p === "flag" ? "lap" : "flag"));
		}, 3000);
		return () => clearInterval(id);
	}, [active, resetKey]);
	return phase;
}

export function FlagHeader2021({
	state,
	flagVisible,
	greenSubLabel,
}: {
	state: AppState;
	flagVisible: boolean;
	greenSubLabel: string;
}) {
	const { session, trackStatus, graphics } = state;
	const mode = graphics.tower.mode;
	const isTimed = session.type === "timed";
	const displayTime = useCountdown(session);
	const showLap =
		!isTimed && session.lap !== null && session.totalLaps !== null;
	const showTime = isTimed && displayTime !== null;

	const isScEnding =
		trackStatus === "safety_car_ending" || trackStatus === "vsc_ending";
	const isTall = isTallFlag2021(trackStatus);
	const cycle = useFlagHeaderCycle(flagVisible, trackStatus);

	const yellowSectors = useMemo(() => {
		const flags = state.trackMap.miniSectorFlags;
		if (!flags || flags.length === 0) return null;
		const thirds = Math.max(1, Math.floor(flags.length / 3));
		const active: number[] = [];
		for (let s = 0; s < 3; s++) {
			const slice = flags.slice(
				s * thirds,
				s === 2 ? flags.length : (s + 1) * thirds,
			);
			if (slice.some((f) => f === "yellow" || f === "fcy")) {
				active.push(s + 1);
			}
		}
		if (active.length === 0) return null;
		if (active.length === 1) return `SECTOR ${active[0]}`;
		if (active.length === 2) return `SECTORS ${active[0]} & ${active[1]}`;
		return "ALL SECTORS";
	}, [state.trackMap.miniSectorFlags]);

	const lapText = showTime
		? (displayTime ?? "—")
		: showLap
			? `${session.lap} / ${session.totalLaps}`
			: "—";

	const noRowsAttached = mode === "header" || mode === "mini_header";
	const borderRadius =
		noRowsAttached || (flagVisible && isScEnding)
			? "6px"
			: flagVisible && mode === "mini_tower"
				? "6px 6px 6px 0"
				: "6px 6px 0 0";

	// ── Variant 1: Default Lap Header (145 × 75) ─────────────────────────────
	if (!flagVisible) {
		const headerTitle =
			graphics.sessionLabel?.trim() ||
			(session.isFinalLap
				? "FINAL LAP"
				: isTimed
					? (session.sessionSegment ?? "TIME")
					: "LAP");

		const valueSize = showTime
			? Math.min(24, clockFontSize(displayTime ?? "", true))
			: 24;

		return (
			<div
				style={{
					width: HEADER_2021_DEFAULT.width,
					height: HEADER_2021_DEFAULT.height,
					boxSizing: "border-box",
					margin: 0,
					background: C_BLACK,
					borderRadius,
					padding: "0 8px",
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					justifyContent: "center",
					gap: 2,
					fontFamily: FONT_2021,
					boxShadow: "0 -2px 10px rgba(0,0,0,0.35)",
					overflow: "hidden",
				}}
			>
				<span
					style={{
						color: session.isFinalLap ? C_YELLOW : "#FFFFFF",
						fontSize:
							headerTitle.length > 9
								? 13
								: headerTitle.length > 6
									? 15
									: 20,
						fontWeight: 900,
						letterSpacing: "0.14em",
						textTransform: "uppercase",
						lineHeight: 1.05,
						whiteSpace: "nowrap",
					}}
				>
					{headerTitle}
				</span>
				<span
					style={{
						color: "#FFFFFF",
						fontSize: valueSize,
						fontWeight: 700,
						fontVariantNumeric: "tabular-nums",
						letterSpacing: "0.03em",
						lineHeight: 1.1,
						whiteSpace: "nowrap",
					}}
				>
					{lapText}
				</span>
			</div>
		);
	}

	// ── Shared Top Lap Indicator Band (250 × 70) ─────────────────────────────
	const isGreen = trackStatus === "green";
	const isRed = trackStatus === "red";
	const flagColour = isGreen ? C_GREEN : isRed ? C_RED : C_YELLOW;

	const mainLabel = isGreen
		? "GREEN FLAG"
		: isRed
			? "RED FLAG"
			: trackStatus === "fcy"
				? "FULL COURSE YELLOW"
				: trackStatus === "vsc" || trackStatus === "vsc_ending"
					? "VIRTUAL SAFETY CAR"
					: trackStatus === "safety_car" ||
							trackStatus === "safety_car_ending"
						? "SAFETY CAR"
						: "YELLOW FLAG";

	const dims = getFlagHeader2021Dimensions(trackStatus, true);
	const lapValueSize = showTime
		? Math.min(24, clockFontSize(displayTime ?? "", true))
		: 25;

	const topLapIndicator = (
		<div
			style={{
				width: dims.width,
				height: dims.lapHeight,
				boxSizing: "border-box",
				background: C_BLACK,
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				padding: "0 12px",
				position: "relative",
				overflow: "hidden",
			}}
		>
			<AnimatePresence mode="wait" initial={false}>
				{cycle === "flag" ? (
					<motion.div
						key="hdr-flag-title"
						initial={{ opacity: 0, y: 8 }}
						animate={{ opacity: 1, y: 0 }}
						exit={{ opacity: 0, y: -8 }}
						transition={{ duration: 0.22, ease: EASE_2021 }}
						style={{
							color: flagColour,
							fontSize: mainLabel.length > 13 ? 19 : 26,
							fontWeight: 900,
							letterSpacing: "0.06em",
							textTransform: "uppercase",
							lineHeight: 1,
							whiteSpace: "nowrap",
						}}
					>
						{mainLabel}
					</motion.div>
				) : (
					<motion.div
						key="hdr-lap-counter"
						initial={{ opacity: 0, y: 8 }}
						animate={{ opacity: 1, y: 0 }}
						exit={{ opacity: 0, y: -8 }}
						transition={{ duration: 0.22, ease: EASE_2021 }}
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							gap: 14,
							width: "100%",
						}}
					>
						<span
							style={{
								color: flagColour,
								fontSize: 20,
								fontWeight: 900,
								letterSpacing: "0.14em",
								textTransform: "uppercase",
								lineHeight: 1,
							}}
						>
							{isTimed ? "TIME" : "LAP"}
						</span>
						<span
							style={{
								width: 1,
								height: 28,
								background: isRed
									? "rgba(255,255,255,0.3)"
									: isGreen
										? "rgba(71,216,50,0.35)"
										: "rgba(255,214,0,0.35)",
							}}
						/>
						<span
							style={{
								color: isRed ? "#FFFFFF" : flagColour,
								fontSize: lapValueSize,
								fontWeight: 700,
								fontVariantNumeric: "tabular-nums",
								letterSpacing: "0.02em",
								lineHeight: 1,
								whiteSpace: "nowrap",
							}}
						>
							{lapText}
						</span>
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);

	// ── Variant 3: Tall SC / VSC / Red Header (250 × 170) ────────────────────
	if (isTall) {
		const isVsc = trackStatus === "vsc" || trackStatus === "vsc_ending";
		const bottomBg = isRed ? C_RED : isScEnding ? C_BLACK : C_YELLOW;
		const bottomFg = isRed ? "#FFFFFF" : isScEnding ? C_YELLOW : C_BLACK;
		const badgeColor: "white" | "yellow" | "black" = isRed
			? "white"
			: isScEnding
				? "yellow"
				: "black";
		const bottomLabel = isRed
			? "SESSION STOPPED"
			: isScEnding
				? "ENDING"
				: isVsc
					? "DEPLOYED"
					: "INCIDENT";

		return (
			<motion.div
				key={`flag-tall-${trackStatus}`}
				initial={{ opacity: 0, y: -8 }}
				animate={{ opacity: 1, y: 0 }}
				exit={{ opacity: 0, y: -8 }}
				transition={{ duration: 0.28, ease: EASE_2021 }}
				style={{
					width: HEADER_2021_TALL.width,
					height: HEADER_2021_TALL.height,
					boxSizing: "border-box",
					margin: 0,
					fontFamily: FONT_2021,
					borderRadius,
					overflow: "hidden",
					boxShadow: "0 4px 16px rgba(0,0,0,0.45)",
				}}
			>
				{topLapIndicator}

				<div
					style={{
						width: HEADER_2021_TALL.width,
						height: HEADER_2021_TALL.bottomHeight,
						boxSizing: "border-box",
						background: bottomBg,
						padding: "12px 16px",
						display: "flex",
						flexDirection: "column",
						justifyContent: "space-between",
						borderTop: isScEnding
							? "1px solid rgba(255,214,0,0.22)"
							: undefined,
					}}
				>
					<div
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
						}}
					>
						<div
							style={{
								display: "flex",
								alignItems: "center",
								gap: 10,
							}}
						>
							<CrossedFlagsIcon
								color={bottomFg}
								size={isRed ? 28 : 26}
							/>
							{!isRed && (
								<SafetyCarIcon color={bottomFg} width={52} />
							)}
						</div>
						<GoverningBadge color={badgeColor} width={36} />
					</div>

					<div
						style={{
							color: bottomFg,
							fontSize: isRed ? 22 : isScEnding ? 32 : 30,
							fontWeight: isScEnding ? 700 : 900,
							letterSpacing: isRed
								? "0.04em"
								: isScEnding
									? "0.08em"
									: "0.04em",
							lineHeight: 0.95,
							textTransform: "uppercase",
							whiteSpace: "nowrap",
						}}
					>
						{bottomLabel}
					</div>
				</div>
			</motion.div>
		);
	}

	// ── Variant 2: Standard Flag Header (250 × 110) ──────────────────────────
	const subLabel = isGreen
		? greenSubLabel
		: trackStatus === "fcy"
			? "NO OVERTAKING"
			: (yellowSectors ?? "CAUTION");

	return (
		<motion.div
			key={`flag-std-${trackStatus}`}
			initial={{ opacity: 0, y: -8 }}
			animate={{ opacity: 1, y: 0 }}
			exit={{ opacity: 0, y: -8 }}
			transition={{ duration: 0.26, ease: EASE_2021 }}
			style={{
				width: HEADER_2021_FLAG.width,
				height: HEADER_2021_FLAG.height,
				boxSizing: "border-box",
				margin: 0,
				fontFamily: FONT_2021,
				borderRadius,
				overflow: "hidden",
				boxShadow: "0 4px 16px rgba(0,0,0,0.45)",
			}}
		>
			{topLapIndicator}

			<div
				style={{
					width: HEADER_2021_FLAG.width,
					height: HEADER_2021_FLAG.bottomHeight,
					boxSizing: "border-box",
					background: flagColour,
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					gap: 10,
					padding: "0 12px",
				}}
			>
				<CrossedFlagsIcon color={C_BLACK} size={24} />
				<span
					style={{
						color: C_BLACK,
						fontSize: 17,
						fontWeight: 900,
						letterSpacing: "0.05em",
						textTransform: "uppercase",
						lineHeight: 1,
						whiteSpace: "nowrap",
					}}
				>
					{subLabel}
				</span>
			</div>
		</motion.div>
	);
}
