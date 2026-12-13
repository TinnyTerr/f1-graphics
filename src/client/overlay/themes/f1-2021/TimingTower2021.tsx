import { AnimatePresence, motion } from "framer-motion";
import {
	memo,
	type ReactNode,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { clockRemainingMs } from "../../../shared/clock";
import { PURPLE, TYRE_COLOUR, TYRE_LABEL } from "../../../shared/colours";
import type {
	AppState,
	Driver,
	DriverIdent,
	DriverLevel,
	RaceClass,
	TowerLayout,
	TowerMode,
	TrackStatus,
} from "../../../shared/types";
import { OnboardPiP } from "../../components/TimingTower/OnboardPiP";
import { PenaltyBadge } from "../../components/TimingTower/PenaltyBadge";
import { valueFontSize } from "../../components/TimingTower/Row";
import { clockFontSize } from "../../components/TimingTower/SessionHeader";
import {
	CrossedFlagsIcon,
	GoverningBadge,
	ordinal,
	PosChevron,
	SafetyCarIcon,
	StopwatchIcon,
	VerticalGapArrowIcon,
} from "./icons";

// ── 2021 F1 World Feed Exact Palette & Dimensions ─────────────────────────────

const FONT_2021 = "'Titillium Web', 'Barlow', Arial, sans-serif";

const MINI_W = 148;
const FULL_W = 248;
const ROW_H = 30;
const GROUP_HDR_H = 24;
const FIGHT_HDR_H = 26;
const BATTLE_GAP_H = 44;
const MAX_VISIBLE_ROWS = 20;

const C_BLACK = "#050507";
const C_BODY = "rgba(8, 9, 13, 0.89)";
const C_DNF_BG = "rgba(42, 43, 49, 0.86)";
const C_RED = "#E10600";
const C_YELLOW = "#FFD600";
const C_GREEN = "#47D832";
const C_LOSS_RED = "#D92323";
const C_FASTEST_PURPLE = "#9B26B6";

const EASE_2021 = [0.22, 1, 0.36, 1] as const;

function isMiniMode(m: TowerMode): boolean {
	return m === "mini_header" || m === "mini_tower";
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
function useFlagState2021(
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
			// Show green flag banner briefly on transitions into green
			if (prev !== "green") {
				setVisible(true);
				const t = setTimeout(() => setVisible(false), 4500);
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
 * Alternates between State 1 ("SAFETY CAR") and State 2 ("LAP | X / Y") every
 * 4.5s during SC / SC ENDING / VSC, matching the real 2021 F1 broadcast cycle.
 */
function useScHeaderCycle(active: boolean): "title" | "lap" {
	const [phase, setPhase] = useState<"title" | "lap">("title");
	useEffect(() => {
		if (!active) {
			setPhase("title");
			return;
		}
		setPhase("title");
		const id = setInterval(() => {
			setPhase((p) => (p === "title" ? "lap" : "title"));
		}, 4500);
		return () => clearInterval(id);
	}, [active]);
	return phase;
}

function parseClock(s: string): number {
	let total = 0;
	for (const part of s.split(":")) {
		const n = Number(part);
		if (!Number.isFinite(n)) return Number.NaN;
		total = total * 60 + n;
	}
	return total;
}

function parseLapTime(t: string | null | undefined): number {
	const s = t?.trim().replace(/^\+/, "") ?? "";
	if (!s || s === "NO TIME" || s === "---") return Number.POSITIVE_INFINITY;
	const v = parseClock(s);
	return Number.isFinite(v) ? v : Number.POSITIVE_INFINITY;
}

function byKeyThenPosition(key: (d: Driver) => number) {
	return (a: Driver, b: Driver): number => {
		const ka = key(a);
		const kb = key(b);
		if (ka !== kb) return ka < kb ? -1 : 1;
		return a.position - b.position;
	};
}

function classDisplayDriver(d: Driver, classPos: number): Driver {
	return {
		...d,
		position: classPos,
		gap: d.classGap ?? d.gap,
		interval: d.classInterval ?? d.interval,
	};
}

function rankedDriver(d: Driver, pos: number): Driver {
	return { ...d, position: pos };
}

// ── 2021 Header Block ─────────────────────────────────────────────────────────

function Header2021({
	state,
	flagVisible,
	greenSubLabel,
	bodyWidth,
}: {
	state: AppState;
	flagVisible: boolean;
	greenSubLabel: string;
	bodyWidth: number;
}) {
	const { session, trackStatus } = state;
	const isTimed = session.type === "timed";
	const displayTime = useCountdown(session);
	const showLap =
		!isTimed && session.lap !== null && session.totalLaps !== null;
	const showTime = isTimed && displayTime !== null;

	const isSc =
		trackStatus === "safety_car" ||
		trackStatus === "safety_car_ending" ||
		trackStatus === "vsc" ||
		trackStatus === "vsc_ending";
	const isScEnding =
		trackStatus === "safety_car_ending" || trackStatus === "vsc_ending";
	const scCycle = useScHeaderCycle(flagVisible && isSc);

	// Active yellow sectors from trackMap if available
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

	// ── Flag header (always full-width 248px, even over mini tower!) ─────────
	if (flagVisible) {
		const extendsRight = FULL_W > bodyWidth;

		// SAFETY CAR / SC ENDING / VSC / VSC ENDING (tall 2-band cycling header)
		if (isSc) {
			const titleText =
				trackStatus === "vsc" || trackStatus === "vsc_ending"
					? "VIRTUAL SAFETY CAR"
					: "SAFETY CAR";
			const bottomBg = isScEnding ? C_BLACK : C_YELLOW;
			const bottomFg = isScEnding ? C_YELLOW : C_BLACK;
			const bottomLabel = isScEnding
				? "ENDING"
				: trackStatus === "vsc"
					? "DEPLOYED"
					: "INCIDENT";

			return (
				<motion.div
					key={`flag-sc-${isScEnding ? "end" : "on"}`}
					initial={{ opacity: 0, y: -8 }}
					animate={{ opacity: 1, y: 0 }}
					exit={{ opacity: 0, y: -8 }}
					transition={{ duration: 0.28, ease: EASE_2021 }}
					style={{
						width: FULL_W,
						fontFamily: FONT_2021,
						borderRadius: isScEnding
							? "6px"
							: extendsRight
								? "6px 6px 6px 0"
								: "6px 6px 0 0",
						overflow: "hidden",
						marginBottom: isScEnding ? 6 : 0,
						boxShadow: "0 4px 16px rgba(0,0,0,0.45)",
					}}
				>
					{/* Top black band: cycles between SAFETY CAR and LAP | X / Y */}
					<div
						style={{
							height: 44,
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
							{scCycle === "title" ? (
								<motion.div
									key="sc-title"
									initial={{ opacity: 0, y: 8 }}
									animate={{ opacity: 1, y: 0 }}
									exit={{ opacity: 0, y: -8 }}
									transition={{
										duration: 0.22,
										ease: EASE_2021,
									}}
									style={{
										color: C_YELLOW,
										fontSize:
											titleText.length > 12 ? 17 : 22,
										fontWeight: 900,
										letterSpacing: "0.06em",
										textTransform: "uppercase",
										lineHeight: 1,
									}}
								>
									{titleText}
								</motion.div>
							) : (
								<motion.div
									key="sc-lap"
									initial={{ opacity: 0, y: 8 }}
									animate={{ opacity: 1, y: 0 }}
									exit={{ opacity: 0, y: -8 }}
									transition={{
										duration: 0.22,
										ease: EASE_2021,
									}}
									style={{
										display: "flex",
										alignItems: "center",
										justifyContent: "center",
										gap: 14,
										width: "100%",
										color: C_YELLOW,
									}}
								>
									<span
										style={{
											fontSize: 16,
											fontWeight: 900,
											letterSpacing: "0.14em",
											textTransform: "uppercase",
										}}
									>
										{isTimed ? "TIME" : "LAP"}
									</span>
									<span
										style={{
											width: 1,
											height: 22,
											background: "rgba(255,214,0,0.35)",
										}}
									/>
									<span
										style={{
											fontSize: 19,
											fontWeight: 700,
											fontVariantNumeric: "tabular-nums",
											letterSpacing: "0.02em",
										}}
									>
										{lapText}
									</span>
								</motion.div>
							)}
						</AnimatePresence>
					</div>

					{/* Bottom band: icons + INCIDENT (yellow bg) or ENDING (black bg) */}
					<div
						style={{
							background: bottomBg,
							padding: "7px 14px 8px",
							display: "flex",
							flexDirection: "column",
							gap: 5,
							borderTop: isScEnding
								? "1px solid rgba(255,214,0,0.18)"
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
								<CrossedFlagsIcon color={bottomFg} size={22} />
								<SafetyCarIcon color={bottomFg} width={44} />
							</div>
							<GoverningBadge
								color={isScEnding ? "black" : "yellow"}
								width={28}
							/>
						</div>
						<div
							style={{
								color: bottomFg,
								fontSize: isScEnding ? 27 : 25,
								fontWeight: isScEnding ? 600 : 900,
								letterSpacing: isScEnding ? "0.08em" : "0.04em",
								lineHeight: 0.95,
								textTransform: "uppercase",
							}}
						>
							{bottomLabel}
						</div>
					</div>
				</motion.div>
			);
		}

		// GREEN FLAG / YELLOW FLAG / FCY / RED FLAG (2-band compact banner)
		const isGreen = trackStatus === "green";
		const isRed = trackStatus === "red";
		const flagColour = isGreen ? C_GREEN : isRed ? C_RED : C_YELLOW;
		const subFg = isRed ? "#FFFFFF" : C_BLACK;
		const mainLabel = isGreen
			? "GREEN FLAG"
			: isRed
				? "RED FLAG"
				: trackStatus === "fcy"
					? "FULL COURSE YELLOW"
					: "YELLOW FLAG";
		const subLabel = isGreen
			? greenSubLabel
			: isRed
				? "SESSION STOPPED"
				: trackStatus === "fcy"
					? "NO OVERTAKING"
					: (yellowSectors ?? "CAUTION");

		return (
			<motion.div
				key={`flag-${trackStatus}`}
				initial={{ opacity: 0, y: -8 }}
				animate={{ opacity: 1, y: 0 }}
				exit={{ opacity: 0, y: -8 }}
				transition={{ duration: 0.26, ease: EASE_2021 }}
				style={{
					width: FULL_W,
					fontFamily: FONT_2021,
					borderRadius: extendsRight
						? "6px 6px 6px 0"
						: "6px 6px 0 0",
					overflow: "hidden",
					boxShadow: "0 4px 16px rgba(0,0,0,0.45)",
				}}
			>
				{/* Top black band with flag title */}
				<div
					style={{
						height: 44,
						background: C_BLACK,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						padding: "0 10px",
					}}
				>
					<span
						style={{
							color: flagColour,
							fontSize: mainLabel.length > 13 ? 17 : 22,
							fontWeight: 900,
							letterSpacing: "0.06em",
							textTransform: "uppercase",
							lineHeight: 1,
						}}
					>
						{mainLabel}
					</span>
				</div>
				{/* Bottom coloured strip with crossed flags + sub-label */}
				<div
					style={{
						height: 28,
						background: flagColour,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						gap: 10,
						padding: "0 10px",
					}}
				>
					<CrossedFlagsIcon color={subFg} size={20} />
					<span
						style={{
							color: subFg,
							fontSize: 15,
							fontWeight: 900,
							letterSpacing: "0.05em",
							textTransform: "uppercase",
							lineHeight: 1,
						}}
					>
						{subLabel}
					</span>
				</div>
			</motion.div>
		);
	}

	// ── Standard Race/Session Header (stays narrow 148px on left, rounded top!) ──
	const headerTitle =
		state.graphics.sessionLabel?.trim() ||
		(session.isFinalLap
			? "FINAL LAP"
			: isTimed
				? (session.sessionSegment ?? "TIME")
				: "LAP");

	const valueSize = showTime
		? Math.min(20, clockFontSize(displayTime ?? "", true))
		: 19;

	return (
		<div
			style={{
				width: MINI_W,
				background: C_BLACK,
				borderRadius: "6px 6px 0 0",
				padding: "7px 10px 6px",
				display: "flex",
				flexDirection: "column",
				alignItems: "center",
				justifyContent: "center",
				gap: 1,
				fontFamily: FONT_2021,
				boxShadow: "0 -2px 10px rgba(0,0,0,0.35)",
			}}
		>
			<span
				style={{
					color: session.isFinalLap ? C_YELLOW : "#FFFFFF",
					fontSize: headerTitle.length > 6 ? 13 : 17,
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
					lineHeight: 1.15,
				}}
			>
				{lapText}
			</span>
		</div>
	);
}

// ── 2021 Team Badge ───────────────────────────────────────────────────────────

function TeamMark2021({ colour, faded }: { colour: string; faded: boolean }) {
	const c = faded ? "#5E6068" : colour;
	return (
		<span
			style={{
				width: 15,
				height: 15,
				borderRadius: 2,
				background: `linear-gradient(135deg, ${c} 0%, ${c}AA 100%)`,
				border: `1px solid ${faded ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.28)"}`,
				display: "inline-flex",
				alignItems: "center",
				justifyContent: "center",
				flexShrink: 0,
				boxShadow: faded ? "none" : `0 0 6px ${c}44`,
			}}
		>
			<span
				style={{
					width: 5,
					height: 11,
					background: "rgba(255,255,255,0.28)",
					transform: "skewX(-18deg)",
				}}
			/>
		</span>
	);
}

// ── 2021 Row Value Formatting ─────────────────────────────────────────────────

function format2021Value(
	driver: Driver,
	mode: TowerMode,
	showLapTimes: boolean,
): ReactNode {
	if (
		driver.status === "dnf" ||
		driver.status === "dsq" ||
		driver.status === "dns" ||
		driver.status === "out"
	) {
		return (
			<span
				style={{
					color: "#9A9CA6",
					fontWeight: 700,
					fontSize: 13,
					letterSpacing: "0.04em",
				}}
			>
				{driver.status === "out" || driver.status === "dnf"
					? "OUT"
					: driver.status.toUpperCase()}
			</span>
		);
	}

	if (
		(driver.status === "pit_in" || driver.status === "pit_out") &&
		mode !== "tyres"
	) {
		return (
			<span
				style={{
					color: C_YELLOW,
					fontWeight: 800,
					fontSize: 12,
					letterSpacing: "0.06em",
				}}
			>
				IN PIT
			</span>
		);
	}

	if (showLapTimes) {
		return (
			<span
				style={{
					color: driver.isFastestLap ? PURPLE : "#FFFFFF",
					fontWeight: 700,
				}}
			>
				{driver.fastestLap ?? driver.lastLap ?? "NO TIME"}
			</span>
		);
	}

	switch (mode) {
		case "gap":
			return driver.gap === "LEADER" || driver.position === 1
				? "Leader"
				: driver.gap;
		case "interval":
			return driver.position === 1 || driver.interval === "---"
				? "Interval"
				: driver.interval;
		case "positions": {
			const pg = driver.positionChange ?? 0;
			if (pg === 0) {
				return (
					<span
						style={{
							display: "inline-flex",
							alignItems: "center",
							justifyContent: "flex-end",
							gap: 7,
						}}
					>
						<span
							style={{
								width: 8,
								height: 2,
								background: "#8A8D98",
								display: "inline-block",
							}}
						/>
						<span
							style={{
								minWidth: 14,
								textAlign: "right",
								color: "#FFFFFF",
								fontWeight: 700,
							}}
						>
							0
						</span>
					</span>
				);
			}
			const gained = pg > 0;
			return (
				<span
					style={{
						display: "inline-flex",
						alignItems: "center",
						justifyContent: "flex-end",
						gap: 6,
					}}
				>
					<PosChevron
						dir={gained ? "up" : "down"}
						color={gained ? C_GREEN : C_YELLOW}
					/>
					<span
						style={{
							minWidth: 14,
							textAlign: "right",
							color: "#FFFFFF",
							fontWeight: 700,
						}}
					>
						{Math.abs(pg)}
					</span>
				</span>
			);
		}
		case "tyres": {
			if (!driver.tyre) return "—";
			const col = TYRE_COLOUR[driver.tyre] ?? "#fff";
			return (
				<span
					style={{
						display: "inline-flex",
						alignItems: "center",
						justifyContent: "flex-end",
						gap: 6,
					}}
				>
					<span
						style={{
							width: 18,
							height: 18,
							borderRadius: "50%",
							border: `2px solid ${col}`,
							display: "inline-flex",
							alignItems: "center",
							justifyContent: "center",
							color: col,
							fontSize: 10,
							fontWeight: 900,
							lineHeight: 1,
						}}
					>
						{TYRE_LABEL[driver.tyre]}
					</span>
					<span
						style={{
							color: "#C4C6CE",
							fontSize: 12,
							fontWeight: 600,
							minWidth: 18,
							textAlign: "right",
						}}
					>
						{driver.tyreAge}
					</span>
				</span>
			);
		}
		case "pitStops":
			return (
				<span style={{ color: "#FFFFFF", fontWeight: 700 }}>
					{driver.pitStops ?? 0}
				</span>
			);
		case "names":
		case "mini_header":
		case "mini_tower":
		case "header":
		case "hidden":
			return null;
		default:
			return driver.gap;
	}
}

// ── 2021 Single Driver Row (GPU-composited via translate3d!) ──────────────────

interface Row2021Props {
	driver: Driver;
	y: number;
	visible: boolean;
	mini: boolean;
	mode: TowerMode;
	showLapTimes: boolean;
	onboard: boolean;
	ident: DriverIdent;
	inFightSurname: boolean;
	level?: { short: string; color: string };
}

function sameDriverRow(a: Driver, b: Driver): boolean {
	if (a === b) return true;
	return (
		a.position === b.position &&
		a.code === b.code &&
		a.number === b.number &&
		a.lastName === b.lastName &&
		a.teamColour === b.teamColour &&
		a.classColor === b.classColor &&
		a.gap === b.gap &&
		a.interval === b.interval &&
		a.lastLap === b.lastLap &&
		a.fastestLap === b.fastestLap &&
		a.isFastestLap === b.isFastestLap &&
		a.tyre === b.tyre &&
		a.tyreAge === b.tyreAge &&
		a.status === b.status &&
		a.pitStops === b.pitStops &&
		a.positionChange === b.positionChange &&
		a.penalties.length === b.penalties.length
	);
}

const Row2021 = memo(
	function Row2021({
		driver,
		y,
		visible,
		mini,
		mode,
		showLapTimes,
		onboard,
		ident,
		inFightSurname,
		level,
	}: Row2021Props) {
		const prevPosRef = useRef(driver.position);
		const [flashDir, setFlashDir] = useState<"up" | "down" | null>(null);
		const prevFastestRef = useRef(driver.isFastestLap);
		const [flIntro, setFlIntro] = useState(false);

		useEffect(() => {
			if (prevPosRef.current !== driver.position) {
				setFlashDir(
					driver.position < prevPosRef.current ? "up" : "down",
				);
				const t = setTimeout(() => setFlashDir(null), 1600);
				prevPosRef.current = driver.position;
				return () => clearTimeout(t);
			}
		}, [driver.position]);

		useEffect(() => {
			if (!prevFastestRef.current && driver.isFastestLap) {
				setFlIntro(true);
				const t = setTimeout(() => setFlIntro(false), 3500);
				prevFastestRef.current = driver.isFastestLap;
				return () => clearTimeout(t);
			}
			prevFastestRef.current = driver.isFastestLap;
		}, [driver.isFastestLap]);

		const isRetired =
			driver.status === "dnf" ||
			driver.status === "dsq" ||
			driver.status === "dns" ||
			driver.status === "out";
		const isFullName = !mini && (mode === "names" || inFightSurname);
		const infoValue =
			!mini && !isFullName
				? format2021Value(driver, mode, showLapTimes)
				: null;

		const posBoxBg =
			flashDir === "up"
				? C_GREEN
				: flashDir === "down"
					? C_LOSS_RED
					: flIntro && driver.isFastestLap
						? C_FASTEST_PURPLE
						: "#FFFFFF";
		const posBoxColor =
			flashDir === null && flIntro && driver.isFastestLap
				? "#FFFFFF"
				: C_BLACK;

		const identText = isFullName
			? driver.lastName.toUpperCase()
			: ident === "number"
				? String(driver.number)
				: driver.code;

		return (
			<div
				className="apex-row-slot"
				style={{
					height: ROW_H,
					transform: `translate3d(0, ${y}px, 0)`,
					opacity: visible ? 1 : 0,
					pointerEvents: visible ? "auto" : "none",
				}}
			>
				{/* Iconic purple fastest-lap stopwatch badge protruding outside the left edge */}
				{driver.isFastestLap && !isRetired && visible && (
					<motion.div
						initial={{ opacity: 0, x: 24 }}
						animate={{ opacity: 1, x: 0 }}
						transition={{ duration: 0.28, ease: EASE_2021 }}
						style={{
							position: "absolute",
							left: -30,
							top: 2,
							width: 26,
							height: 26,
							borderRadius: 3,
							background: C_FASTEST_PURPLE,
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							boxShadow: "0 2px 8px rgba(0,0,0,0.5)",
						}}
					>
						<StopwatchIcon size={17} />
					</motion.div>
				)}

				<div
					style={{
						height: ROW_H,
						display: "flex",
						alignItems: "center",
						gap: 7,
						padding: "0 8px 0 6px",
						background: isRetired
							? C_DNF_BG
							: onboard
								? "rgba(56, 46, 12, 0.90)"
								: C_BODY,
						borderBottom: "1px solid rgba(255,255,255,0.05)",
						fontFamily: FONT_2021,
					}}
				>
					{/* Position box — solid white (flashes bright green on gain, red on loss, purple on FL intro), omitted for OUT/DNF */}
					{!isRetired ? (
						<div
							style={{
								width: 24,
								height: 22,
								borderRadius: 2,
								background: posBoxBg,
								color: posBoxColor,
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								fontSize: 14,
								fontWeight: 900,
								lineHeight: 1,
								letterSpacing: "-0.02em",
								fontVariantNumeric: "tabular-nums",
								flexShrink: 0,
								transition:
									"background-color 220ms ease, color 220ms ease",
							}}
						>
							{driver.position}
						</div>
					) : (
						<div style={{ width: 6, flexShrink: 0 }} />
					)}

					{/* Optional car number chip when ident === "both" */}
					{ident === "both" && !isFullName && (
						<span
							style={{
								fontSize: 11,
								fontWeight: 700,
								color: isRetired ? "#777" : "#A6AAB5",
								fontVariantNumeric: "tabular-nums",
								width: 18,
								textAlign: "right",
								flexShrink: 0,
							}}
						>
							{driver.number}
						</span>
					)}

					{/* Driver 3-letter code or full surname */}
					<div
						style={{
							color: isRetired ? "#9A9CA6" : "#FFFFFF",
							fontSize: isFullName ? 14 : 15,
							fontWeight: isFullName ? 700 : 800,
							letterSpacing: isFullName ? "0.03em" : "0.05em",
							lineHeight: 1,
							width: isFullName ? undefined : 46,
							flex: isFullName ? 1 : undefined,
							minWidth: 0,
							overflow: "hidden",
							whiteSpace: "nowrap",
							textOverflow: "ellipsis",
							flexShrink: isFullName ? 1 : 0,
						}}
					>
						{identText}
					</div>

					{/* Team / class colour badge */}
					<TeamMark2021
						colour={driver.classColor ?? driver.teamColour}
						faded={isRetired}
					/>

					{/* Rating tier badge if enabled */}
					{level && !mini && (
						<span
							style={{
								fontSize: 8,
								fontWeight: 800,
								color: level.color,
								border: `1px solid ${level.color}`,
								borderRadius: 2,
								padding: "1px 3px",
								lineHeight: 1,
								flexShrink: 0,
							}}
						>
							{level.short}
						</span>
					)}

					{/* Right-aligned telemetry value */}
					{!mini && !isFullName && (
						<div
							style={{
								flex: 1,
								textAlign: "right",
								color:
									driver.gap === "LEADER" ||
									driver.position === 1
										? "#FFFFFF"
										: "#E4E6EC",
								fontSize: valueFontSize(infoValue, 14),
								fontWeight: 700,
								fontVariantNumeric: "tabular-nums",
								letterSpacing: "0.02em",
								whiteSpace: "nowrap",
								overflow: "hidden",
								lineHeight: 1,
							}}
						>
							{infoValue}
						</div>
					)}

					{/* Active penalty chips */}
					{!mini && <PenaltyBadge penalties={driver.penalties} />}
				</div>
			</div>
		);
	},
	(prev, next) =>
		prev.y === next.y &&
		prev.visible === next.visible &&
		prev.mini === next.mini &&
		prev.mode === next.mode &&
		prev.showLapTimes === next.showLapTimes &&
		prev.onboard === next.onboard &&
		prev.ident === next.ident &&
		prev.inFightSurname === next.inFightSurname &&
		prev.level?.short === next.level?.short &&
		prev.level?.color === next.level?.color &&
		sameDriverRow(prev.driver, next.driver),
);

// ── Mode Sub-Header (e.g. GAINED/LOST with red top line) ──────────────────────

const MODE_SUB_LABEL: Partial<Record<TowerMode, string>> = {
	positions: "GAINED/LOST",
	tyres: "TYRES",
	pitStops: "PIT STOPS",
};

// ── Main 2021 Timing Tower Component ──────────────────────────────────────────

export function TimingTower2021({ state }: { state: AppState }) {
	const { graphics, drivers, trackStatus } = state;
	const {
		list: classes,
		filter: classFilter,
		levels,
		levelFilter,
	} = state.classes;
	const {
		mode: rawMode,
		layout,
		scroll: scrollEnabled,
		scrollInterval,
		scrollWindowSize: windowSize,
		pinnedRows,
		scrollPage: forcePage,
		ranking,
		driverIdent,
		showLevels,
		showLocalYellow,
	} = graphics.tower;
	const { drivers: escDriversRaw, pipDriver: escPiPDriver } =
		graphics.onboard;
	const escDrivers: string[] = escDriversRaw ?? [];
	const escActive =
		(graphics.onboard.active ?? false) && escDrivers.length > 0;

	const lastVisibleModeRef = useRef<TowerMode>(
		rawMode === "hidden" ? "gap" : rawMode,
	);
	if (rawMode !== "hidden") lastVisibleModeRef.current = rawMode;
	const mode = rawMode === "hidden" ? lastVisibleModeRef.current : rawMode;

	const byLapTime = ranking === "laptime";
	const groupBy: TowerLayout =
		layout !== "mixed"
			? layout
			: classFilter
				? "per_class"
				: levelFilter
					? "per_level"
					: "mixed";
	const isPerClass = groupBy === "per_class";
	const isPerLevel = groupBy === "per_level";
	const isGrouped = isPerClass || isPerLevel;
	const isMini = isMiniMode(mode);
	const rowsVisible = mode !== "header" && mode !== "mini_header";

	const { visible: flagVisible, greenSubLabel } = useFlagState2021(
		trackStatus,
		showLocalYellow ?? true,
	);

	const levelDefs = useMemo(() => {
		const map = new Map<string, DriverLevel>();
		for (const l of levels ?? []) map.set(l.name.toLowerCase(), l);
		return map;
	}, [levels]);

	const levelBadge = useMemo(() => {
		return (d: Driver) => {
			if (!showLevels || !d.level) return undefined;
			const def = levelDefs.get(d.level.toLowerCase());
			return {
				short: (def?.short || d.level.slice(0, 3)).toUpperCase(),
				color: d.levelColor ?? def?.color ?? "#8A8A93",
			};
		};
	}, [showLevels, levelDefs]);

	const sorted = useMemo(() => {
		const arr = [...drivers];
		if (byLapTime) {
			arr.sort(
				byKeyThenPosition((d) =>
					parseLapTime(d.fastestLap ?? d.lastLap),
				),
			);
		} else {
			arr.sort((a, b) => a.position - b.position);
		}
		return arr;
	}, [drivers, byLapTime]);

	const inScope = useMemo(() => {
		let arr = sorted;
		if (classFilter) arr = arr.filter((d) => d.class === classFilter);
		if (levelFilter) arr = arr.filter((d) => d.level === levelFilter);
		return arr;
	}, [sorted, classFilter, levelFilter]);

	// Scroll pagination
	const [localPage, setLocalPage] = useState(0);
	const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
	const effectivePinned = Math.min(
		Math.max(0, pinnedRows),
		MAX_VISIBLE_ROWS - 1,
	);
	const ws = Math.max(
		1,
		Math.min(
			windowSize > 0 ? windowSize : MAX_VISIBLE_ROWS - effectivePinned,
			MAX_VISIBLE_ROWS - effectivePinned,
		),
	);

	const totalDriversForScroll = isGrouped ? 0 : inScope.length;
	useEffect(() => {
		if (!scrollEnabled || isGrouped) {
			if (timerRef.current) clearInterval(timerRef.current);
			return;
		}
		const rest = Math.max(0, totalDriversForScroll - effectivePinned);
		const maxPage = Math.max(0, Math.ceil(rest / ws) - 1);
		setLocalPage((p) => (p > maxPage ? 0 : p));
		if (maxPage === 0) {
			if (timerRef.current) clearInterval(timerRef.current);
			return;
		}
		const intervalMs = Math.max(1000, scrollInterval || 8000);
		timerRef.current = setInterval(() => {
			setLocalPage((p) => (p >= maxPage ? 0 : p + 1));
		}, intervalMs);
		return () => {
			if (timerRef.current) clearInterval(timerRef.current);
		};
	}, [
		scrollEnabled,
		isGrouped,
		totalDriversForScroll,
		effectivePinned,
		ws,
		scrollInterval,
	]);

	useEffect(() => {
		if (!scrollEnabled) setLocalPage(forcePage);
	}, [forcePage, scrollEnabled]);

	const restDrivers = inScope.slice(effectivePinned);
	const totalPages = Math.max(1, Math.ceil(restDrivers.length / ws));
	const activePage = Math.min(
		Math.max(0, scrollEnabled ? localPage : forcePage),
		totalPages - 1,
	);
	const windowStart = activePage * ws;
	const windowedRest =
		mode === "mini_tower"
			? restDrivers.slice(0, ws)
			: restDrivers.slice(windowStart, windowStart + ws);

	// Fight groups (rendered in 2021 "BATTLE FOR 6th" inline full-surname style!)
	const fightGroups = useMemo(() => {
		if (isGrouped || isMini) return new Map<string, Driver[]>();
		const groups = new Map<string, Driver[]>();
		for (const d of inScope) {
			if (d.inFight) {
				const g = groups.get(d.inFight) ?? [];
				g.push(d);
				groups.set(d.inFight, g);
			}
		}
		for (const [id, grp] of groups) {
			if (grp.length < 2) groups.delete(id);
		}
		return groups;
	}, [inScope, isGrouped, isMini]);

	// Compute exact Y coordinates for every row & header (zero layout thrash!)
	const { rowPlacements, headers, gapSpacers, totalHeight } = useMemo(() => {
		const placements: {
			key: string;
			driver: Driver;
			y: number;
			visible: boolean;
			inFightSurname: boolean;
		}[] = [];
		const hdrs: {
			key: string;
			y: number;
			height: number;
			label: string;
			colour: string;
			isFight?: boolean;
		}[] = [];
		const gaps: {
			key: string;
			y: number;
			interval: string;
		}[] = [];
		const placed = new Set<Driver>();
		const usedKeys = new Set<string>();
		const uniqueKey = (d: Driver): string => {
			if (!usedKeys.has(d.code)) {
				usedKeys.add(d.code);
				return d.code;
			}
			const k = `${d.code}#${d.number}`;
			usedKeys.add(k);
			return k;
		};

		let y = 0;

		if (isPerClass) {
			const knownOrder = classes.map((c) => c.name);
			const extra = [
				...new Set(inScope.map((d) => d.class).filter(Boolean)),
			] as string[];
			const order = [
				...knownOrder,
				...extra.filter((n) => !knownOrder.includes(n)),
			];
			const byClass = new Map<string, Driver[]>();
			for (const d of inScope) {
				const cls = d.class ?? "Unknown";
				const arr = byClass.get(cls) ?? [];
				arr.push(d);
				byClass.set(cls, arr);
			}
			for (const name of [...order, "Unknown"]) {
				const grp = byClass.get(name);
				if (!grp || grp.length === 0) continue;
				const clsDef: RaceClass = classes.find(
					(c) => c.name === name,
				) ?? { name, color: "#888", driverLimit: 0 };
				hdrs.push({
					key: `cls-${name}`,
					y,
					height: GROUP_HDR_H,
					label: clsDef.name,
					colour: clsDef.color,
				});
				y += GROUP_HDR_H;
				const limit =
					clsDef.driverLimit > 0 ? clsDef.driverLimit : grp.length;
				grp.forEach((d, idx) => {
					placed.add(d);
					const vis = idx < limit;
					placements.push({
						key: uniqueKey(d),
						driver: classDisplayDriver(d, idx + 1),
						y,
						visible: vis,
						inFightSurname: false,
					});
					if (vis) y += ROW_H;
				});
			}
		} else if (isPerLevel) {
			const defs = levels ?? [];
			const knownOrder = defs.map((l) => l.name);
			const extra = [
				...new Set(inScope.map((d) => d.level).filter(Boolean)),
			] as string[];
			const order = [
				...knownOrder,
				...extra.filter(
					(n) =>
						!knownOrder.some(
							(k) => k.toLowerCase() === n.toLowerCase(),
						),
				),
			];
			const byLevel = new Map<string, Driver[]>();
			for (const d of inScope) {
				const key = (d.level ?? "Unclassified").toLowerCase();
				const arr = byLevel.get(key) ?? [];
				arr.push(d);
				byLevel.set(key, arr);
			}
			for (const name of [...order, "Unclassified"]) {
				const grp = byLevel.get(name.toLowerCase());
				if (!grp || grp.length === 0) continue;
				const def = defs.find(
					(l) => l.name.toLowerCase() === name.toLowerCase(),
				) ?? {
					name,
					short: name.slice(0, 3).toUpperCase(),
					color: "#8A8A93",
				};
				hdrs.push({
					key: `lvl-${name}`,
					y,
					height: GROUP_HDR_H,
					label: def.name,
					colour: def.color,
				});
				y += GROUP_HDR_H;
				grp.forEach((d, idx) => {
					placed.add(d);
					placements.push({
						key: uniqueKey(d),
						driver: rankedDriver(d, d.levelPosition ?? idx + 1),
						y,
						visible: true,
						inFightSurname: false,
					});
					y += ROW_H;
				});
			}
		} else {
			const visibleSet = new Set<Driver>([
				...inScope.slice(0, effectivePinned),
				...windowedRest,
			]);
			const emittedFightHdrs = new Set<string>();
			const fightRenderedCount = new Map<string, number>();

			for (let idx = 0; idx < inScope.length; idx++) {
				const d = inScope[idx];
				if (!d) continue;
				const vis = visibleSet.has(d);
				const fightId = d.inFight;
				const grp = fightId ? fightGroups.get(fightId) : undefined;
				const inFight = Boolean(fightId && grp);

				if (
					vis &&
					inFight &&
					fightId &&
					!emittedFightHdrs.has(fightId)
				) {
					emittedFightHdrs.add(fightId);
					const leadPos = grp?.[0]?.position ?? d.position;
					hdrs.push({
						key: `fight-${fightId}`,
						y,
						height: FIGHT_HDR_H,
						label: `BATTLE FOR ${ordinal(leadPos)}`,
						colour: C_RED,
						isFight: true,
					});
					y += FIGHT_HDR_H;
				}

				if (vis && inFight && fightId && grp && grp.length <= 3) {
					const rendered = fightRenderedCount.get(fightId) ?? 0;
					if (rendered > 0) {
						gaps.push({
							key: `gap-${fightId}-${d.code}`,
							y,
							interval: d.interval,
						});
						y += BATTLE_GAP_H;
					}
					fightRenderedCount.set(fightId, rendered + 1);
				}

				placed.add(d);
				placements.push({
					key: uniqueKey(d),
					driver: byLapTime ? rankedDriver(d, idx + 1) : d,
					y,
					visible: vis,
					inFightSurname: inFight,
				});
				if (vis) y += ROW_H;
			}
		}

		for (const d of sorted) {
			if (!placed.has(d)) {
				placements.push({
					key: uniqueKey(d),
					driver: d,
					y,
					visible: false,
					inFightSurname: false,
				});
			}
		}

		return {
			rowPlacements: placements,
			headers: hdrs,
			gapSpacers: gaps,
			totalHeight: y,
		};
	}, [
		isPerClass,
		isPerLevel,
		classes,
		levels,
		inScope,
		effectivePinned,
		windowedRest,
		fightGroups,
		byLapTime,
		sorted,
	]);

	const onboardSet = useMemo(
		() => (escActive ? new Set(escDrivers) : null),
		[escActive, escDrivers],
	);

	const pipDriver =
		rowsVisible && escPiPDriver
			? drivers.find((d) => d.code === escPiPDriver)
			: undefined;

	const bodyWidth = isMini ? MINI_W : FULL_W;
	const modeSubLabel =
		!isGrouped && !isMini ? MODE_SUB_LABEL[mode] : undefined;

	return (
		<div
			style={{
				display: "flex",
				alignItems: "flex-start",
				fontFamily: FONT_2021,
				// Offset slightly right so the protruding purple fastest-lap badge never clips
				marginLeft: 32,
			}}
		>
			<div style={{ display: "flex", flexDirection: "column" }}>
				{/* ── Header (narrow LAP box, or full-width 2-band Flag/SC header) ── */}
				<AnimatePresence mode="wait" initial={false}>
					<Header2021
						key={flagVisible ? `flag-${trackStatus}` : "std-header"}
						state={state}
						flagVisible={flagVisible}
						greenSubLabel={greenSubLabel}
						bodyWidth={bodyWidth}
					/>
				</AnimatePresence>

				{/* ── Rows body ── */}
				<div
					style={{
						width: bodyWidth,
						transition:
							"width 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease",
						opacity: rowsVisible ? 1 : 0,
						maxHeight: rowsVisible ? 900 : 0,
						overflow: "visible",
						position: "relative",
						borderRadius: flagVisible
							? "0 0 6px 6px"
							: isMini
								? "0 0 6px 6px"
								: "0 6px 6px 6px",
						boxShadow: rowsVisible
							? "0 6px 20px rgba(0,0,0,0.45)"
							: "none",
					}}
				>
					{/* Mode sub-header (e.g. GAINED/LOST with thin red top border) */}
					{rowsVisible && modeSubLabel && (
						<div
							style={{
								height: 24,
								background: C_BLACK,
								borderTop: `2px solid ${C_RED}`,
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								color: "#FFFFFF",
								fontSize: 12,
								fontWeight: 800,
								letterSpacing: "0.08em",
								textTransform: "uppercase",
							}}
						>
							{modeSubLabel}
						</div>
					)}

					{/* GPU-positioned rows & inline group/battle headers */}
					{rowsVisible && (
						<div
							style={{
								position: "relative",
								height: Math.min(totalHeight, 850),
								background: C_BODY,
								borderRadius: "0 0 6px 6px",
							}}
						>
							{gapSpacers.map((g) => (
								<div
									key={g.key}
									style={{
										position: "absolute",
										left: 0,
										right: 0,
										top: 0,
										height: BATTLE_GAP_H,
										transform: `translate3d(0, ${g.y}px, 0)`,
										transition:
											"transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
										background: "rgba(34, 36, 42, 0.82)",
										borderBottom:
											"1px solid rgba(255,255,255,0.06)",
										display: "flex",
										alignItems: "center",
										padding: "0 14px 0 12px",
										gap: 12,
										zIndex: 1,
									}}
								>
									<VerticalGapArrowIcon />
									<span
										style={{
											flex: 1,
											textAlign: "center",
											color: "#FFFFFF",
											fontSize: 26,
											fontWeight: 700,
											fontVariantNumeric: "tabular-nums",
											letterSpacing: "0.02em",
											lineHeight: 1,
										}}
									>
										{g.interval}
									</span>
								</div>
							))}
							{headers.map((h) => (
								<div
									key={h.key}
									style={{
										position: "absolute",
										left: 0,
										right: 0,
										top: 0,
										height: h.height,
										transform: `translate3d(0, ${h.y}px, 0)`,
										transition:
											"transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
										background: C_BLACK,
										borderTop: `2px solid ${h.colour}`,
										display: "flex",
										alignItems: "center",
										justifyContent: h.isFight
											? "center"
											: "flex-start",
										padding: "0 10px",
										color: "#FFFFFF",
										fontSize: h.isFight ? 12 : 11,
										fontWeight: 800,
										letterSpacing: "0.08em",
										textTransform: "uppercase",
										zIndex: 2,
									}}
								>
									{h.label}
								</div>
							))}

							{rowPlacements.map((r) => (
								<Row2021
									key={r.key}
									driver={r.driver}
									y={r.y}
									visible={r.visible}
									mini={isMini}
									mode={mode}
									showLapTimes={byLapTime}
									onboard={
										onboardSet?.has(r.driver.code) ?? false
									}
									ident={driverIdent ?? "code"}
									inFightSurname={r.inFightSurname}
									level={levelBadge(r.driver)}
								/>
							))}
						</div>
					)}

					{/* Subtle pagination indicator when >20 cars */}
					{rowsVisible && !isGrouped && !isMini && totalPages > 1 && (
						<div
							style={{
								display: "flex",
								justifyContent: "center",
								gap: 4,
								padding: "4px 0",
								background: C_BLACK,
								borderRadius: "0 0 6px 6px",
							}}
						>
							{Array.from({ length: totalPages }, (_, i) => (
								<div
									// biome-ignore lint/suspicious/noArrayIndexKey: page dots
									key={i}
									style={{
										width: i === activePage ? 14 : 4,
										height: 3,
										background:
											i === activePage
												? C_RED
												: "#444650",
										transition: "width 200ms ease",
									}}
								/>
							))}
						</div>
					)}
				</div>
			</div>

			{/* Onboard PiP */}
			<OnboardPiP driver={pipDriver} />
		</div>
	);
}
