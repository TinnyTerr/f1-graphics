import { AnimatePresence, motion, type Transition } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

// ── Types ──────────────────────────────────────────────────────────────────

type Flag =
	| "green"
	| "yellow"
	| "red"
	| "safety_car_end"
	| "safety_car"
	| "vsc"
	| "vsc_end";
type TimingMode = "full" | "lapOnly" | "names" | "top 3" | "hidden";
type LowerThirdType = "driver" | "fastest_lap" | "battle" | "multi";
type SessionType = "race" | "qualifying" | "practice" | "stage" | "rally";

interface Driver {
	position: number;
	number: number;
	code: string;
	firstName: string;
	lastName: string;
	team: string;
	teamColor: string;
	gap: string;
	interval: string;
	bestLapTime: string;
	fastestLap: boolean;
	inPit: boolean;
	retired: boolean;
	class?: string;
	classColor?: string;
	stageTime?: string;
	penaltyTime?: string;
}

interface AppState {
	lap: number;
	totalLaps: number;
	sessionName: string;
	sessionType: SessionType;
	sessionTimeRemaining: string;
	flag: Flag;
	yellowSectors: number[];
	timingMode: TimingMode;
	lowerThird: {
		visible: boolean;
		type: LowerThirdType;
		primaryDriver: string;
		secondaryDriver: string;
		drivers: string[];
		title: string;
	};
	fastestLap: {
		visible: boolean;
		driverCode: string;
		time: string;
		lap: number;
	};
	raceControlMessage: {
		visible: boolean;
		text: string;
	};
	drivers: Driver[];
	replayActive: boolean;
	replayOverlay: boolean;
	replayOverlayPip: boolean;
}

// ── Constants ──────────────────────────────────────────────────────────────

const SPRING_SNAPPY = { type: "spring" as const, stiffness: 350, damping: 35 };
const SPRING_ROW = { type: "spring" as const, stiffness: 180, damping: 28 };
const TIMING_FADE: Transition = { duration: 0.2, ease: "easeInOut" };

function timingOpts(
	mode: TimingMode,
): { top?: boolean; lap?: boolean; names?: boolean } | undefined {
	switch (mode) {
		case "top 3":
			return { top: true };
		case "names":
			return { names: true };
		case "lapOnly":
			return { lap: true };
		default:
			return undefined;
	}
}

// Qualifying sessions show lap times; race sessions show gaps
const QUAL_SESSIONS = new Set<SessionType>(["qualifying", "practice"]);
// Stage/rally sessions
const STAGE_SESSIONS = new Set<SessionType>(["stage", "rally"]);
// Cutoff position (last advancing position) per session
const QUAL_CUTOFFS: Partial<Record<SessionType, number>> = { qualifying: 15 };

// ── DriverRow ──────────────────────────────────────────────────────────────

function DriverRow({
	driver,
	mini = false,
	names = false,
	sessionType,
	eliminated = false,
}: {
	driver: Driver;
	mini?: boolean;
	names?: boolean;
	sessionType: SessionType;
	eliminated?: boolean;
}) {
	const prevPos = useRef(driver.position);
	const [flash, setFlash] = useState(false);
	const isQual = QUAL_SESSIONS.has(sessionType);
	const isStage = STAGE_SESSIONS.has(sessionType);

	useEffect(() => {
		if (prevPos.current !== driver.position) {
			setFlash(true);
			const t = setTimeout(() => setFlash(false), 800);
			prevPos.current = driver.position;
			return () => clearTimeout(t);
		}
	}, [driver.position]);

	const h = mini ? 26 : 32;
	const fontSize = mini ? 11 : 13;

	const rowBg = driver.fastestLap
		? "rgba(80, 0, 120, 0.88)"
		: eliminated
			? "rgba(10, 10, 10, 0.85)"
			: driver.retired
				? "rgba(15, 15, 15, 0.60)"
				: flash
					? "rgba(255, 255, 255, 0.15)"
					: "rgba(13, 13, 13, 0.90)";

	const displayValue = driver.inPit
		? null
		: isStage
			? driver.stageTime || (driver.retired ? "DNF" : "---")
			: isQual
				? driver.bestLapTime || (driver.retired ? "DNF" : "NO TIME")
				: driver.gap;

	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				height: h,
				background: rowBg,
				borderLeft: `4px solid ${eliminated ? "#444" : driver.teamColor}`,
				marginBottom: 1,
				opacity: driver.retired || eliminated ? 0.55 : 1,
				transition: "background 0.3s ease",
				overflow: "hidden",
				flexShrink: 0,
			}}
		>
			{/* Class color stripe */}
			{driver.class && (
				<div
					style={{
						width: 3,
						alignSelf: "stretch",
						background: driver.classColor ?? "#888",
						flexShrink: 0,
					}}
				/>
			)}

			{/* Position */}
			<div
				style={{
					width: mini ? 24 : 28,
					textAlign: "center",
					color: eliminated ? "#666" : "#fff",
					fontSize,
					fontWeight: 700,
					flexShrink: 0,
					letterSpacing: "-0.02em",
				}}
			>
				{driver.position}
			</div>

			{/* Driver code */}
			<div
				style={{
					width: mini ? 44 : 50,
					color: eliminated ? "#777" : "#fff",
					fontSize: mini ? 10 : 12,
					fontWeight: 700,
					letterSpacing: "0.04em",
					flexShrink: 0,
					overflow: "hidden",
				}}
			>
				{names ? `${driver.firstName} ${driver.lastName}` : driver.code}
			</div>

			{/* Value (gap / best lap time / stage time) */}
			{
				<div
					style={{
						flex: 1,
						color: driver.inPit
							? "#FFD700"
							: isQual && driver.fastestLap
								? "#BF00FF"
								: eliminated
									? "#555"
									: driver.gap === "LEADER"
										? "#fff"
										: driver.retired
											? "#666"
											: "#bbb",
						fontSize: mini ? 10 : 11,
						fontWeight:
							driver.gap === "LEADER" || isQual || isStage
								? 600
								: 400,
						textAlign: "right",
						paddingRight: driver.fastestLap ? 4 : 8,
						whiteSpace: "nowrap",
						overflow: "hidden",
						letterSpacing: "0.01em",
						fontVariantNumeric: "tabular-nums",
					}}
				>
					{names ? null : driver.inPit ? (
						<span style={{ fontWeight: 700, fontSize: 10 }}>
							PIT
						</span>
					) : (
						displayValue
					)}
				</div>
			}

			{/* Fastest lap pip */}
			{driver.fastestLap && (
				<div
					style={{
						width: 3,
						alignSelf: "stretch",
						background: "#BF00FF",
						flexShrink: 0,
					}}
				/>
			)}
		</div>
	);
}

// ── Tower flag panel (full-width, top of tower) ────────────────────────────

function TowerFlagPanel({
	flag,
	yellowSectors,
	width = 240,
}: {
	flag: Flag;
	yellowSectors: number[];
	width?: number;
}) {
	const cfg = FLAG_CFG[flag];
	const label =
		flag === "yellow" && yellowSectors.length > 0
			? `YELLOW FLAG  ·  S${yellowSectors.join(" & ")}`
			: cfg.label;

	return (
		<motion.div
			key={flag}
			animate={{ background: cfg.bg }}
			transition={{ duration: 0.3 }}
			style={{
				width,
				color: cfg.text,
				padding: "11px 14px 10px",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				gap: 8,
				fontFamily: "Titillium Web, Arial, sans-serif",
				fontSize: 13,
				fontWeight: 800,
				letterSpacing: "0.12em",
				textTransform: "uppercase" as const,
				boxShadow: `0 4px 20px ${cfg.bg}70`,
			}}
		>
			{label}
		</motion.div>
	);
}

// ── TowerHeader ────────────────────────────────────────────────────────────

function TowerHeader({ state }: { state: AppState }) {
	const isQual = QUAL_SESSIONS.has(state.sessionType);
	const isStage = STAGE_SESSIONS.has(state.sessionType);

	if (isStage) {
		return (
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					background: "#1a1a1a",
					borderBottom: "1px solid #333",
					padding: "6px 0 5px",
					gap: 2,
				}}
			>
				<span
					style={{
						color: "#999",
						fontSize: 10,
						fontWeight: 700,
						letterSpacing: "0.18em",
						textTransform: "uppercase",
						lineHeight: 1,
					}}
				>
					STAGE
				</span>
				<span
					style={{
						color: "#fff",
						fontSize: 15,
						fontWeight: 700,
						letterSpacing: "0.04em",
						lineHeight: 1,
						textAlign: "center",
						padding: "2px 6px",
					}}
				>
					{state.sessionName}
				</span>
			</div>
		);
	}

	const sessionLabel = state.sessionType.toUpperCase();
	const rightLabel = isQual ? state.sessionTimeRemaining : state.sessionName;

	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				alignItems: "center",
				background: "#1a1a1a",
				borderBottom: "1px solid #333",
				padding: "6px 0 5px",
				gap: 2,
			}}
		>
			{/* "LAP" label */}
			<span
				style={{
					color: "#999",
					fontSize: 10,
					fontWeight: 700,
					letterSpacing: "0.18em",
					textTransform: "uppercase",
					lineHeight: 1,
				}}
			>
				{isQual ? sessionLabel : "LAP"}
			</span>

			{/* Lap counter — big */}
			{!isQual && (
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
					{state.lap} / {state.totalLaps}
				</span>
			)}

			{/* Right label (session name or time remaining) */}
			{rightLabel && (
				<span
					style={{
						color:
							isQual && state.sessionTimeRemaining
								? "#FFD700"
								: "#666",
						fontSize: 9,
						letterSpacing: "0.1em",
						textTransform: "uppercase",
						fontWeight:
							isQual && state.sessionTimeRemaining ? 700 : 400,
					}}
				>
					{rightLabel}
				</span>
			)}
		</div>
	);
}

// ── TimingTower ────────────────────────────────────────────────────────────

function TimingTower({
	state,
	opts,
}: {
	state: AppState;
	opts?: { top?: boolean; lap?: boolean; names?: boolean };
}) {
	const sorted = useMemo(
		() => [...state.drivers].sort((a, b) => a.position - b.position),
		[state.drivers],
	);
	const cutoff = QUAL_CUTOFFS[state.sessionType];
	const [showGreen, setShowGreen] = useState(false);

	useEffect(() => {
		if (state.flag !== "green") return;
		setShowGreen(true);
		const timer = setTimeout(() => setShowGreen(false), 3000);
		return () => clearTimeout(timer);
	}, [state.flag]);

	const showFlagPanel = state.flag !== "green" || showGreen;

	return (
		<motion.div
			style={{
				width: 230,
				fontFamily:
					"'Titillium Web', 'DIN', 'Arial Narrow', Arial, sans-serif",
				borderRadius: 2,
				boxShadow: "0 12px 40px rgba(0,0,0,0.8)",
				position: "relative",
				// No overflow: hidden — let the tower grow downward instead of clipping
				background: "#141414",
				border: "1px solid #2a2a2a",
			}}
			animate={{ paddingBottom: showFlagPanel ? 40 : 0 }}
			transition={SPRING_SNAPPY}
		>
			{/* Flag panel sits at the top, behind the tower */}
			<div
				id="flagPanel"
				style={{
					position: "absolute",
					top: 0,
					left: 0,
					width: "100%",
					zIndex: 0,
					// Clip the flag panel to its own height so it doesn't show below the tower content
					overflow: "hidden",
				}}
			>
				<TowerFlagPanel
					flag={state.flag}
					yellowSectors={state.yellowSectors}
					width={230}
				/>
			</div>

			{/* Tower slides down to reveal the flag panel, back up to cover it */}
			<motion.div
				style={{ position: "relative", zIndex: 1 }}
				animate={{ y: showFlagPanel ? 40 : 0 }}
				transition={SPRING_SNAPPY}
				onAnimationComplete={() => {
					showFlagPanel
						? (() =>
								((
									document.getElementById(
										"flagPanel",
									) as HTMLElement
								).style.opacity = "1"))()
						: (() =>
								((
									document.getElementById(
										"flagPanel",
									) as HTMLElement
								).style.opacity = "0"))();
				}}
			>
				<TowerHeader state={state} />
				{!opts?.lap && (
					<div>
						{/* ^^ Column header row */}
						<div
							style={{
								display: "flex",
								alignItems: "center",
								padding: "3px",
								background: "#111",
								borderBottom: "1px solid #222",
							}}
						>
							{/* Position column space */}
							<span style={{ width: 22, flexShrink: 0 }} />
							{/* Driver code space */}
							<span
								style={{
									flex: 1,
									color: "#555",
									fontSize: 8,
									letterSpacing: "0.14em",
									textTransform: "uppercase",
								}}
							>
								DRIVER
							</span>
							{opts?.names ? null : (
								<span
									style={{
										color: "#555",
										fontSize: 8,
										letterSpacing: "0.14em",
										textTransform: "uppercase",
										textAlign: "right",
										minWidth: 58,
									}}
								>
									{STAGE_SESSIONS.has(state.sessionType)
										? "STAGE"
										: "Interval"}
								</span>
							)}
						</div>
						<AnimatePresence initial={false}>
							{(opts?.top ? sorted.slice(0, 3) : sorted).map(
								(driver, idx) => {
									const eliminated = cutoff
										? driver.position > cutoff
										: false;
									const isCutoffBoundary =
										cutoff &&
										driver.position === cutoff + 1;
									return (
										<motion.div
											key={driver.code}
											layout
											initial={{ opacity: 0, x: -24 }}
											animate={{ opacity: 1, x: 0 }}
											exit={{ opacity: 0, x: -24 }}
											transition={{
												layout: SPRING_ROW,
												opacity: {
													duration: 0.18,
													delay: idx * 0.025,
												},
												x: {
													...SPRING_SNAPPY,
													delay: idx * 0.025,
												},
											}}
										>
											{/* Cutoff separator */}
											{isCutoffBoundary && (
												<div
													style={{
														height: 2,
														background:
															"linear-gradient(90deg, rgba(200,160,0,0.6) 0%, rgba(200,160,0,0.1) 100%)",
														display: "flex",
														alignItems: "center",
														justifyContent:
															"flex-end",
														paddingRight: 6,
													}}
												>
													<span
														style={{
															fontSize: 7,
															color: "#aa8800",
															letterSpacing:
																"0.14em",
															textTransform:
																"uppercase",
														}}
													>
														CUTOFF
													</span>
												</div>
											)}
											<DriverRow
												driver={driver}
												sessionType={state.sessionType}
												eliminated={eliminated}
												names={opts?.names ?? false}
											/>
										</motion.div>
									);
								},
							)}
						</AnimatePresence>
					</div>
				)}
			</motion.div>
		</motion.div>
	);
}

// ── LowerThird ─────────────────────────────────────────────────────────────

function LowerThirdDriver({
	driver,
	state,
}: {
	driver: Driver;
	state: AppState;
}) {
	const isQual = QUAL_SESSIONS.has(state.sessionType);
	const isStage = STAGE_SESSIONS.has(state.sessionType);

	const rightValue = isStage
		? driver.stageTime || "---"
		: isQual
			? driver.bestLapTime || "NO TIME"
			: driver.gap;
	const rightLabel = isStage
		? "STAGE TIME"
		: isQual
			? state.sessionType.toUpperCase()
			: `LAP ${state.lap} / ${state.totalLaps}`;

	return (
		<motion.div
			key="driver"
			style={{
				display: "flex",
				alignItems: "center",
				padding: "0 24px 0 20px",
			}}
			initial={{ opacity: 0 }}
			animate={{ opacity: 1 }}
			exit={{ opacity: 0 }}
			transition={{ duration: 0.22 }}
		>
			<div
				style={{
					fontSize: 44,
					fontWeight: 900,
					color: driver.teamColor,
					marginRight: 18,
					lineHeight: 1,
					flexShrink: 0,
					minWidth: 60,
					letterSpacing: "-0.03em",
				}}
			>
				P{driver.position}
			</div>
			<div
				style={{
					width: 2,
					height: 56,
					background: "rgba(255,255,255,0.12)",
					marginRight: 18,
					flexShrink: 0,
				}}
			/>
			<div style={{ flexShrink: 0 }}>
				<div
					style={{
						fontSize: 30,
						fontWeight: 700,
						color: "#fff",
						lineHeight: 1.1,
						letterSpacing: "0.01em",
						textTransform: "uppercase",
					}}
				>
					{driver.firstName}{" "}
					<span style={{ fontWeight: 900 }}>
						{driver.lastName.toUpperCase()}
					</span>
				</div>
				<div
					style={{
						fontSize: 13,
						color: driver.teamColor,
						fontWeight: 600,
						letterSpacing: "0.06em",
						marginTop: 2,
					}}
				>
					{driver.team.toUpperCase()}
					{driver.class && (
						<span
							style={{
								marginLeft: 8,
								color: "#777",
								fontWeight: 400,
							}}
						>
							{driver.class}
						</span>
					)}
				</div>
			</div>
			<div style={{ flex: 1 }} />
			<div style={{ textAlign: "right", flexShrink: 0 }}>
				<div
					style={{
						fontSize: 28,
						fontWeight: 700,
						color: isQual ? "#BF00FF" : "#fff",
						letterSpacing: "0.02em",
						fontVariantNumeric: "tabular-nums",
					}}
				>
					{rightValue}
				</div>
				<div
					style={{
						fontSize: 12,
						color: "#888",
						letterSpacing: "0.06em",
						marginTop: 2,
					}}
				>
					{rightLabel}
				</div>
			</div>
		</motion.div>
	);
}

function LowerThirdFastestLap({
	driver,
	fl,
}: {
	driver: Driver;
	fl: AppState["fastestLap"];
}) {
	return (
		<motion.div
			key="fl"
			style={{
				display: "flex",
				alignItems: "center",
				padding: "0 24px 0 20px",
			}}
			initial={{ opacity: 0 }}
			animate={{ opacity: 1 }}
			exit={{ opacity: 0 }}
			transition={{ duration: 0.22 }}
		>
			<div style={{ marginRight: 20, flexShrink: 0 }}>
				<div
					style={{
						fontSize: 10,
						fontWeight: 700,
						color: "#BF00FF",
						letterSpacing: "0.12em",
					}}
				>
					FASTEST LAP
				</div>
				<div
					style={{
						fontSize: 10,
						color: "#888",
						letterSpacing: "0.08em",
						marginTop: 2,
					}}
				>
					LAP {fl.lap}
				</div>
			</div>
			<div
				style={{
					width: 2,
					height: 56,
					background: "#BF00FF",
					marginRight: 18,
					flexShrink: 0,
				}}
			/>
			<div>
				<div
					style={{
						fontSize: 30,
						fontWeight: 700,
						color: "#fff",
						textTransform: "uppercase",
						lineHeight: 1.1,
					}}
				>
					{driver.firstName}{" "}
					<span style={{ fontWeight: 900 }}>
						{driver.lastName.toUpperCase()}
					</span>
				</div>
				<div
					style={{
						fontSize: 13,
						color: driver.teamColor,
						fontWeight: 600,
						letterSpacing: "0.06em",
						marginTop: 2,
					}}
				>
					{driver.team.toUpperCase()}
				</div>
			</div>
			<div style={{ flex: 1 }} />
			<div style={{ textAlign: "right", flexShrink: 0 }}>
				<div
					style={{
						fontSize: 30,
						fontWeight: 700,
						color: "#BF00FF",
						letterSpacing: "0.04em",
						fontVariantNumeric: "tabular-nums",
					}}
				>
					{fl.time}
				</div>
				<div
					style={{
						fontSize: 12,
						color: "#888",
						letterSpacing: "0.06em",
						marginTop: 2,
					}}
				>
					LAP RECORD
				</div>
			</div>
		</motion.div>
	);
}

function LowerThirdBattle({
	primary,
	secondary,
}: {
	primary: Driver;
	secondary: Driver;
}) {
	return (
		<motion.div
			key="battle"
			style={{
				display: "flex",
				alignItems: "center",
				padding: "0 24px 0 20px",
			}}
			initial={{ opacity: 0 }}
			animate={{ opacity: 1 }}
			exit={{ opacity: 0 }}
			transition={{ duration: 0.22 }}
		>
			{[primary, secondary].map((driver, i) => (
				<div
					key={driver.code}
					style={{ display: "flex", alignItems: "center", flex: 1 }}
				>
					{i === 1 && (
						<div
							style={{
								fontSize: 14,
								fontWeight: 700,
								color: "#666",
								marginRight: 20,
								letterSpacing: "0.06em",
							}}
						>
							VS
						</div>
					)}
					<div
						style={{
							borderLeft: `4px solid ${driver.teamColor}`,
							paddingLeft: 14,
						}}
					>
						<div
							style={{
								fontSize: 10,
								color: driver.teamColor,
								fontWeight: 700,
								letterSpacing: "0.08em",
							}}
						>
							P{driver.position}
						</div>
						<div
							style={{
								fontSize: 22,
								fontWeight: 700,
								color: "#fff",
								lineHeight: 1.15,
								textTransform: "uppercase",
							}}
						>
							{driver.lastName.toUpperCase()}
						</div>
						<div
							style={{
								fontSize: 11,
								color: "#888",
								letterSpacing: "0.04em",
							}}
						>
							{driver.team}
						</div>
					</div>
				</div>
			))}
			<div style={{ flex: 1 }} />
			<div style={{ textAlign: "right", flexShrink: 0 }}>
				<div
					style={{
						fontSize: 10,
						color: "#888",
						letterSpacing: "0.08em",
					}}
				>
					GAP
				</div>
				<div
					style={{
						fontSize: 26,
						fontWeight: 700,
						color: "#fff",
						fontVariantNumeric: "tabular-nums",
					}}
				>
					{secondary.interval}
				</div>
			</div>
		</motion.div>
	);
}

function LowerThirdMulti({
	drivers,
	title,
	state,
}: {
	drivers: Driver[];
	title: string;
	state: AppState;
}) {
	const isQual = QUAL_SESSIONS.has(state.sessionType);
	const isStage = STAGE_SESSIONS.has(state.sessionType);

	return (
		<motion.div
			key="multi"
			initial={{ opacity: 0 }}
			animate={{ opacity: 1 }}
			exit={{ opacity: 0 }}
			transition={{ duration: 0.22 }}
		>
			{title && (
				<div
					style={{
						padding: "7px 14px",
						background: "rgba(255,255,255,0.04)",
						borderBottom: "1px solid rgba(255,255,255,0.06)",
						fontSize: 10,
						fontWeight: 700,
						color: "#888",
						letterSpacing: "0.14em",
						textTransform: "uppercase",
					}}
				>
					{title}
				</div>
			)}
			{drivers.map((driver, i) => {
				const value = isStage
					? driver.stageTime || "---"
					: isQual
						? driver.bestLapTime || "NO TIME"
						: driver.gap;
				return (
					<div
						key={driver.code}
						style={{
							display: "flex",
							alignItems: "center",
							padding: "7px 14px",
							borderBottom:
								i < drivers.length - 1
									? "1px solid rgba(255,255,255,0.04)"
									: "none",
							borderLeft: `4px solid ${driver.teamColor}`,
							gap: 8,
						}}
					>
						{driver.class && (
							<div
								style={{
									width: 5,
									height: 5,
									borderRadius: 2,
									background: driver.classColor ?? "#888",
									flexShrink: 0,
								}}
							/>
						)}
						<div
							style={{
								width: 26,
								fontSize: 11,
								fontWeight: 700,
								color: driver.teamColor,
								flexShrink: 0,
							}}
						>
							P{driver.position}
						</div>
						<div
							style={{
								fontSize: 13,
								fontWeight: 700,
								color: "#fff",
								flex: 1,
								textTransform: "uppercase",
							}}
						>
							{driver.firstName}{" "}
							<span style={{ fontWeight: 900 }}>
								{driver.lastName.toUpperCase()}
							</span>
						</div>
						<div
							style={{
								fontSize: 11,
								color: "#555",
								minWidth: 80,
								textAlign: "right",
								flexShrink: 0,
							}}
						>
							{driver.team}
						</div>
						<div
							style={{
								fontSize: 12,
								fontWeight: 600,
								color:
									driver.gap === "LEADER" ? "#fff" : "#bbb",
								fontVariantNumeric: "tabular-nums",
								minWidth: 68,
								textAlign: "right",
								flexShrink: 0,
							}}
						>
							{value}
						</div>
					</div>
				);
			})}
		</motion.div>
	);
}

function LowerThird({ state }: { state: AppState }) {
	const { lowerThird, drivers } = state;
	const primary = drivers.find((d) => d.code === lowerThird.primaryDriver);
	const secondary = drivers.find(
		(d) => d.code === lowerThird.secondaryDriver,
	);

	const multiDrivers = (lowerThird.drivers ?? [])
		.map((code) => drivers.find((d) => d.code === code))
		.filter((d): d is Driver => d !== undefined);

	const hasContent =
		lowerThird.type === "multi" ? multiDrivers.length > 0 : !!primary;

	if (!hasContent) return null;

	return (
		<div
			style={{
				minWidth: 440,
				maxWidth: 660,
				background: "rgba(10,10,10,0.94)",
				borderRadius: 4,
				border: "1px solid rgba(255,255,255,0.07)",
				boxShadow: "0 8px 32px rgba(0,0,0,0.8)",
				overflow: "hidden",
				fontFamily: "Titillium Web, Arial, sans-serif",
			}}
		>
			<AnimatePresence mode="wait">
				{lowerThird.type === "driver" && primary && (
					<LowerThirdDriver
						key="driver"
						driver={primary}
						state={state}
					/>
				)}
				{lowerThird.type === "fastest_lap" && primary && (
					<LowerThirdFastestLap
						key="fl"
						driver={primary}
						fl={state.fastestLap}
					/>
				)}
				{lowerThird.type === "battle" && primary && secondary && (
					<LowerThirdBattle
						key="battle"
						primary={primary}
						secondary={secondary}
					/>
				)}
				{lowerThird.type === "multi" && (
					<LowerThirdMulti
						key="multi"
						drivers={multiDrivers}
						title={lowerThird.title ?? ""}
						state={state}
					/>
				)}
			</AnimatePresence>
		</div>
	);
}

// ── Replay system ──────────────────────────────────────────────────────────

type ReplayPhase = "idle" | "entering" | "active" | "exiting";

function useReplayPhase(replayOverlay: boolean): ReplayPhase {
	const [phase, setPhase] = useState<ReplayPhase>("idle");
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const phaseRef = useRef<ReplayPhase>("idle");
	phaseRef.current = phase;

	useEffect(() => {
		if (timerRef.current) clearTimeout(timerRef.current);
		if (replayOverlay) {
			if (phaseRef.current === "idle" || phaseRef.current === "exiting") {
				setPhase("entering");
				timerRef.current = setTimeout(() => setPhase("active"), 1400);
			}
		} else {
			if (
				phaseRef.current === "active" ||
				phaseRef.current === "entering"
			) {
				setPhase("exiting");
				timerRef.current = setTimeout(() => setPhase("idle"), 1200);
			}
		}
		return () => {
			if (timerRef.current) clearTimeout(timerRef.current);
		};
	}, [replayOverlay]);

	return phase;
}

// Full-screen transition card shown during entering/exiting
function ReplayTransitionCard() {
	const label = "REPLAY";
	const accentColor = "#e10600";

	return (
		<motion.div
			style={{
				position: "absolute",
				inset: 0,
				zIndex: 500,
				background: "rgba(0, 0, 0, 0.88)",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				pointerEvents: "none",
			}}
			initial={{ opacity: 0 }}
			animate={{ opacity: 1 }}
			exit={{ opacity: 0 }}
			transition={{ duration: 0.2 }}
		>
			{/* Top bar — slides in from left */}
			<motion.div
				style={{
					position: "absolute",
					top: "calc(50% - 70px)",
					left: 0,
					right: 0,
					height: 4,
					background: accentColor,
					transformOrigin: "left center",
				}}
				initial={{ scaleX: 0 }}
				animate={{ scaleX: 1 }}
				exit={{ scaleX: 0, transformOrigin: "right center" }}
				transition={{ duration: 0.4, ease: [0.25, 0, 0.4, 1] }}
			/>
			{/* Bottom bar — slides in from right */}
			<motion.div
				style={{
					position: "absolute",
					top: "calc(50% + 66px)",
					left: 0,
					right: 0,
					height: 4,
					background: accentColor,
					transformOrigin: "right center",
				}}
				initial={{ scaleX: 0 }}
				animate={{ scaleX: 1 }}
				exit={{ scaleX: 0, transformOrigin: "left center" }}
				transition={{ duration: 0.4, ease: [0.25, 0, 0.4, 1] }}
			/>
			{/* Label */}
			<motion.div
				style={{
					fontFamily: "Titillium Web, Arial, sans-serif",
					fontSize: 108,
					fontWeight: 900,
					color: "#fff",
					letterSpacing: "0.18em",
				}}
				initial={{ opacity: 0, y: 16 }}
				animate={{ opacity: 1, y: 0 }}
				exit={{ opacity: 0, y: -16 }}
				transition={{ duration: 0.35, delay: 0.12, ease: "easeOut" }}
			>
				{label}
			</motion.div>
		</motion.div>
	);
}

// Persistent small REPLAY bug — top-right, shown while active
function ReplayBug({ visible }: { visible: boolean }) {
	return (
		<AnimatePresence>
			{visible && (
				<motion.div
					key="replay-bug"
					style={{
						position: "absolute",
						top: 24,
						right: 24,
						zIndex: 400,
						background: "rgba(8, 8, 8, 0.90)",
						border: "1.5px solid rgba(225, 6, 0, 0.55)",
						borderRadius: 3,
						padding: "6px 16px",
						display: "flex",
						alignItems: "center",
						gap: 9,
						fontFamily: "Titillium Web, Arial, sans-serif",
						pointerEvents: "none",
					}}
					initial={{ opacity: 0, y: -10 }}
					animate={{ opacity: 1, y: 0 }}
					exit={{ opacity: 0, y: -10 }}
					transition={SPRING_SNAPPY}
				>
					<motion.span
						style={{
							width: 7,
							height: 7,
							borderRadius: "50%",
							background: "#e10600",
							display: "block",
						}}
						animate={{ opacity: [1, 0.35, 1] }}
						transition={{
							duration: 1.4,
							repeat: Infinity,
							ease: "easeInOut",
						}}
					/>
					<span
						style={{
							fontSize: 12,
							fontWeight: 800,
							color: "#fff",
							letterSpacing: "0.18em",
						}}
					>
						REPLAY
					</span>
				</motion.div>
			)}
		</AnimatePresence>
	);
}

// Small PiP box — represents live feed window during replay
function ReplayPip({ visible }: { visible: boolean }) {
	return (
		<AnimatePresence>
			{visible && (
				<motion.div
					key="replay-pip"
					style={{
						position: "absolute",
						bottom: 24,
						right: 24,
						zIndex: 390,
						width: 320,
						height: 180,
						border: "2px solid rgba(255,255,255,0.18)",
						background: "rgba(0,0,0,0.45)",
						display: "flex",
						alignItems: "flex-end",
						justifyContent: "flex-start",
						pointerEvents: "none",
					}}
					initial={{ opacity: 0, scale: 0.88 }}
					animate={{ opacity: 1, scale: 1 }}
					exit={{ opacity: 0, scale: 0.88 }}
					transition={SPRING_SNAPPY}
				>
					<div
						style={{
							background: "#00A651",
							padding: "3px 10px",
							fontFamily: "Titillium Web, Arial, sans-serif",
							fontSize: 10,
							fontWeight: 800,
							color: "#fff",
							letterSpacing: "0.14em",
						}}
					>
						LIVE
					</div>
				</motion.div>
			)}
		</AnimatePresence>
	);
}

// Small race-replay badge — shown when timing replay is running but no overlay active
function RaceReplayBadge({ visible }: { visible: boolean }) {
	return (
		<AnimatePresence>
			{visible && (
				<motion.div
					key="race-replay-badge"
					style={{
						position: "absolute",
						top: 24,
						right: 24,
						zIndex: 350,
						background: "rgba(10, 10, 10, 0.80)",
						border: "1px solid rgba(255,255,255,0.06)",
						borderRadius: 3,
						padding: "4px 12px",
						display: "flex",
						alignItems: "center",
						gap: 7,
						fontFamily: "Titillium Web, Arial, sans-serif",
						pointerEvents: "none",
					}}
					initial={{ opacity: 0, y: -8 }}
					animate={{ opacity: 1, y: 0 }}
					exit={{ opacity: 0, y: -8 }}
					transition={SPRING_SNAPPY}
				>
					<span
						style={{
							fontSize: 9,
							color: "#44ff88",
							letterSpacing: "0.14em",
							fontWeight: 700,
						}}
					>
						● RACE REPLAY
					</span>
				</motion.div>
			)}
		</AnimatePresence>
	);
}

// ── FlagBanner ─────────────────────────────────────────────────────────────

const FLAG_CFG: Record<Flag, { bg: string; text: string; label: string }> = {
	green: { bg: "#00A651", text: "#fff", label: "GREEN FLAG" },
	yellow: { bg: "#FFD700", text: "#111", label: "YELLOW FLAG" },
	red: { bg: "#CC0000", text: "#fff", label: "RED FLAG" },
	safety_car: { bg: "#FFD700", text: "#111", label: "SAFETY CAR" },
	safety_car_end: {
		bg: "#FFD700",
		text: "#111",
		label: "SAFETY CAR IN THIS LAP",
	},
	vsc: { bg: "#FFD700", text: "#111", label: "VSC" },
	vsc_end: {
		bg: "#FFD700",
		text: "#111",
		label: "VSC ENDING",
	},
};

// ── RaceControlBanner ──────────────────────────────────────────────────────

function RaceControlBanner({ text }: { text: string }) {
	return (
		<div
			style={{
				background: "rgba(4, 8, 30, 0.96)",
				border: "1px solid rgba(80, 120, 255, 0.25)",
				borderRadius: 3,
				padding: "10px 24px",
				display: "flex",
				alignItems: "center",
				gap: 16,
				fontFamily: "Titillium Web, Arial, sans-serif",
				whiteSpace: "nowrap",
				boxShadow: "0 4px 24px rgba(0,0,60,0.65)",
			}}
		>
			<span
				style={{
					fontSize: 11,
					fontWeight: 700,
					color: "#4477ff",
					letterSpacing: "0.14em",
					borderRight: "1px solid rgba(80,120,255,0.25)",
					paddingRight: 16,
					lineHeight: 1,
				}}
			>
				RACE CONTROL
			</span>
			<span
				style={{
					fontSize: 15,
					fontWeight: 600,
					color: "#fff",
					letterSpacing: "0.05em",
				}}
			>
				{text}
			</span>
		</div>
	);
}

// ── FastestLapCard ─────────────────────────────────────────────────────────

function FastestLapCard({
	fl,
	drivers,
}: {
	fl: AppState["fastestLap"];
	drivers: Driver[];
}) {
	const driver = drivers.find((d) => d.code === fl.driverCode);
	if (!driver) return null;

	return (
		<div
			style={{
				width: 280,
				fontFamily: "Titillium Web, Arial, sans-serif",
				overflow: "hidden",
				borderLeft: `4px solid ${driver.teamColor}`,
				boxShadow: "0 4px 24px rgba(0,0,0,0.5)",
			}}
		>
			<div
				style={{
					background: "#BF00FF",
					padding: "5px 12px",
					fontSize: 10,
					fontWeight: 700,
					color: "#fff",
					letterSpacing: "0.12em",
					display: "flex",
					justifyContent: "space-between",
				}}
			>
				<span>FASTEST LAP</span>
				<span style={{ opacity: 0.8 }}>LAP {fl.lap}</span>
			</div>
			<div
				style={{
					background: "rgba(30, 0, 45, 0.95)",
					padding: "10px 14px",
					display: "flex",
					alignItems: "center",
					gap: 12,
				}}
			>
				<div>
					<div
						style={{
							fontSize: 16,
							fontWeight: 700,
							color: "#fff",
							letterSpacing: "0.04em",
						}}
					>
						{driver.code}
					</div>
					<div
						style={{
							fontSize: 11,
							color: driver.teamColor,
							fontWeight: 600,
							marginTop: 1,
						}}
					>
						{driver.team}
					</div>
				</div>
				<div style={{ flex: 1, textAlign: "right" }}>
					<div
						style={{
							fontSize: 22,
							fontWeight: 700,
							color: "#BF00FF",
							letterSpacing: "0.04em",
							fontVariantNumeric: "tabular-nums",
						}}
					>
						{fl.time}
					</div>
				</div>
			</div>
		</div>
	);
}

// ── App ────────────────────────────────────────────────────────────────────

const FALLBACK_STATE: AppState = {
	lap: 0,
	totalLaps: 0,
	sessionName: "",
	sessionType: "race",
	sessionTimeRemaining: "",
	flag: "green",
	yellowSectors: [],
	timingMode: "hidden",
	lowerThird: {
		visible: false,
		type: "driver",
		primaryDriver: "",
		secondaryDriver: "",
		drivers: [],
		title: "",
	},
	fastestLap: { visible: false, driverCode: "", time: "", lap: 0 },
	raceControlMessage: { visible: false, text: "" },
	drivers: [],
	replayActive: false,
	replayOverlay: false,
	replayOverlayPip: false,
};

function App() {
	const [state, setState] = useState<AppState>(FALLBACK_STATE);
	const [connected, setConnected] = useState(false);

	useEffect(() => {
		function connect() {
			const ws = new WebSocket(`ws://${location.host}/ws`);
			ws.onopen = () => setConnected(true);
			ws.onmessage = (e) => {
				try {
					const msg = JSON.parse(e.data);
					if (msg.type === "state") setState(msg.data);
					else if (msg.type === "patch")
						setState((prev) => ({ ...prev, ...msg.data }));
				} catch {}
			};
			ws.onclose = () => {
				setConnected(false);
				setTimeout(connect, 2000);
			};
			return ws;
		}
		const ws = connect();
		return () => ws.close();
	}, []);

	const replayPhase = useReplayPhase(!!state.replayOverlay);
	const suppressOverlays = replayPhase !== "idle";

	if (!connected || state.drivers.length === 0) return null;

	const lowerPrimary = state.drivers.find(
		(d) => d.code === state.lowerThird.primaryDriver,
	);

	const multiDrivers = (state.lowerThird.drivers ?? [])
		.map((code) => state.drivers.find((d) => d.code === code))
		.filter((d): d is Driver => d !== undefined);

	const lowerThirdVisible =
		!suppressOverlays &&
		state.lowerThird.visible &&
		(state.lowerThird.type === "multi"
			? multiDrivers.length > 0
			: !!lowerPrimary);

	return (
		<div
			style={{
				position: "relative",
				width: 1920,
				height: 1080,
				overflow: "hidden",
			}}
		>
			{/* ── Replay transition card (full-screen, entering/exiting) ── */}
			<AnimatePresence>
				{(replayPhase === "entering" || replayPhase === "exiting") && (
					<ReplayTransitionCard key={replayPhase} />
				)}
			</AnimatePresence>

			{/* ── Persistent REPLAY bug (top-right, active phase) ───────── */}
			<ReplayBug visible={replayPhase === "active"} />

			{/* ── Live PiP box (when pip enabled during replay) ─────────── */}
			<ReplayPip
				visible={replayPhase === "active" && !!state.replayOverlayPip}
			/>

			{/* ── Race replay timing badge (no overlay active) ──────────── */}
			<RaceReplayBadge
				visible={!!state.replayActive && !state.replayOverlay}
			/>

			{/* ── Timing Tower ─────────────────────────────────────────── */}
			<div style={{ position: "absolute", top: 80, left: 20 }}>
				<AnimatePresence>
					{!suppressOverlays && state.timingMode !== "hidden" && (
						<motion.div
							key="timing-tower"
							initial={{ opacity: 0 }}
							animate={{ opacity: 1 }}
							exit={{ opacity: 0 }}
							transition={TIMING_FADE}
						>
							<TimingTower
								state={state}
								opts={timingOpts(state.timingMode)}
							/>
						</motion.div>
					)}
				</AnimatePresence>
			</div>

			{/* ── Top-centre race control message ───────────────────────── */}
			<div
				style={{
					position: "absolute",
					top: 16,
					left: "50%",
					transform: "translateX(-50%)",
				}}
			>
				<AnimatePresence>
					{!suppressOverlays &&
						state.raceControlMessage.visible &&
						state.raceControlMessage.text && (
							<motion.div
								key="rc"
								initial={{ opacity: 0, y: -24 }}
								animate={{ opacity: 1, y: 0 }}
								exit={{ opacity: 0, y: -24 }}
								transition={{ duration: 0.3 }}
							>
								<RaceControlBanner
									text={state.raceControlMessage.text}
								/>
							</motion.div>
						)}
				</AnimatePresence>
			</div>

			{/* ── Lower Third ───────────────────────────────────────────── */}
			<AnimatePresence>
				{lowerThirdVisible && (
					<motion.div
						key="lower-third"
						style={{
							position: "absolute",
							bottom: 80,
							left: "50%",
							transform: "translateX(-50%)",
						}}
						initial={{ opacity: 0, y: 20 }}
						animate={{ opacity: 1, y: 0 }}
						exit={{ opacity: 0, y: 20 }}
						transition={SPRING_SNAPPY}
					>
						<LowerThird state={state} />
					</motion.div>
				)}
			</AnimatePresence>

			{/* ── Fastest Lap Card ──────────────────────────────────────── */}
			<AnimatePresence>
				{!suppressOverlays && state.fastestLap.visible && (
					<motion.div
						key="fl-card"
						style={{ position: "absolute", bottom: 110, right: 20 }}
						initial={{ x: 300, opacity: 0 }}
						animate={{ x: 0, opacity: 1 }}
						exit={{ x: 300, opacity: 0 }}
						transition={SPRING_SNAPPY}
					>
						<FastestLapCard
							fl={state.fastestLap}
							drivers={state.drivers}
						/>
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}

if (document.readyState === "loading") {
	document.addEventListener("DOMContentLoaded", () => {
		const root = createRoot(document.getElementById("root") as HTMLElement);
		root.render(<App />);
	});
} else {
	const root = createRoot(document.getElementById("root") as HTMLElement);
	root.render(<App />);
}
