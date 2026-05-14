import { AnimatePresence, motion } from "framer-motion";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
	type AppState,
	type Driver,
	type Flag,
	MODE_LABELS,
	type NotificationItem,
	QUAL_CUTOFFS,
	QUAL_SESSIONS,
	type SessionType,
	SPRING_ROW,
	SPRING_SNAPPY,
	STAGE_SESSIONS,
	TIMING_FADE,
	type TimingMode,
	TYRE_COLORS,
} from "./shared";

// ── DriverRow ──────────────────────────────────────────────────────────────

function DriverRow({
	driver,
	mini = false,
	mode = "gap",
	sessionType,
	eliminated = false,
	highlighted = false,
	displayPosition,
}: {
	driver: Driver;
	mini?: boolean;
	mode?: TimingMode;
	sessionType: SessionType;
	eliminated?: boolean;
	highlighted?: boolean;
	displayPosition?: number;
}) {
	const prevPos = useRef(driver.position);
	const [flashDir, setFlashDir] = useState<"gained" | "lost" | null>(null);
	const isQual = QUAL_SESSIONS.has(sessionType);
	const isStage = STAGE_SESSIONS.has(sessionType);

	useEffect(() => {
		if (prevPos.current !== driver.position) {
			const dir = driver.position < prevPos.current ? "gained" : "lost";
			setFlashDir(dir);
			const t = setTimeout(() => setFlashDir(null), 600);
			prevPos.current = driver.position;
			return () => clearTimeout(t);
		}
	}, [driver.position]);

	const h = mini ? 26 : 32;
	const fontSize = mini ? 11 : 13;

	const flashBg =
		flashDir === "gained"
			? "rgba(0, 180, 60, 0.20)"
			: flashDir === "lost"
				? "rgba(200, 0, 0, 0.20)"
				: null;

	const rowBg = driver.fastestLap
		? "rgba(80, 0, 120, 0.88)"
		: eliminated
			? "rgba(10, 10, 10, 0.85)"
			: driver.retired
				? "rgba(15, 15, 15, 0.60)"
				: flashBg
					? flashBg
					: highlighted
						? "rgba(255,255,255,0.06)"
						: "rgba(13, 13, 13, 0.90)";

	const posColor = eliminated || driver.retired ? "#666" : "#fff";

	const names = mode === "names";

	const displayValue: ReactNode = (() => {
		if (driver.inPit && mode !== "tyres")
			return (
				<span
					style={{ fontWeight: 700, fontSize: 10, color: "#FFD700" }}
				>
					PIT
				</span>
			);
		if (driver.retired) return <span style={{ color: "#666" }}>DNF</span>;
		if (isStage) return driver.stageTime || "---";
		if (isQual) return driver.bestLapTime || "NO TIME";
		switch (mode) {
			case "gap":
				return driver.gap;
			case "interval":
				return driver.interval;
			case "tyres": {
				const comp = driver.tyreCompound;
				if (!comp)
					return driver.inPit ? (
						<span
							style={{
								color: "#FFD700",
								fontWeight: 700,
								fontSize: 10,
							}}
						>
							PIT
						</span>
					) : (
						"---"
					);
				const color = TYRE_COLORS[comp] ?? "#888";
				return (
					<span
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "flex-end",
							gap: 3,
						}}
					>
						<span
							style={{
								color,
								fontWeight: 700,
								fontSize: mini ? 9 : 10,
							}}
						>
							{comp.slice(0, 1)}
						</span>
						{driver.tyreNew === false && (
							<span style={{ color: "#555", fontSize: 9 }}>
								U
							</span>
						)}
						<span style={{ color: "#888", fontSize: 9 }}>
							+{driver.tyreLaps ?? 0}L
						</span>
					</span>
				);
			}
			case "positions": {
				const pg = driver.positionsGained ?? 0;
				if (pg === 0) return <span style={{ color: "#666" }}>—</span>;
				return (
					<span
						style={{
							color: pg > 0 ? "#00C853" : "#FF3B30",
							fontWeight: 700,
						}}
					>
						{pg > 0 ? `+${pg}` : `${pg}`}
					</span>
				);
			}
			case "pitStops":
				return (
					<span style={{ color: "#bbb" }}>
						{driver.pitStopCount ?? 0}
					</span>
				);
			default:
				return driver.gap;
		}
	})();

	const valueColor =
		isQual && driver.fastestLap
			? "#BF00FF"
			: eliminated
				? "#555"
				: driver.gap === "LEADER" && mode === "gap"
					? "#fff"
					: "#bbb";

	return (
		<div style={{ position: "relative" }}>
			<div
				style={{
					display: "flex",
					alignItems: "center",
					height: h,
					background: rowBg,
					borderLeft: `4px solid ${eliminated ? "#444" : driver.teamColor}`,
					marginBottom: 1,
					opacity: driver.retired || eliminated ? 0.55 : 1,
					transition: "background 0.25s ease",
					overflow: "hidden",
					flexShrink: 0,
					outline: highlighted
						? "1px solid rgba(255,255,255,0.18)"
						: "none",
					outlineOffset: -1,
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
						color: posColor,
						fontSize,
						fontWeight: 700,
						flexShrink: 0,
						letterSpacing: "-0.02em",
						transition: "color 0.3s",
					}}
				>
					{displayPosition ?? driver.position}
				</div>

				{/* Driver code / full name */}
				<div
					style={{
						width: mini ? 44 : 50,
						color: eliminated ? "#777" : "#fff",
						fontSize: mini ? 10 : 12,
						fontWeight: 700,
						letterSpacing: names ? "0.01em" : "0.04em",
						flexShrink: 0,
						overflow: "hidden",
						whiteSpace: "nowrap",
						textOverflow: "ellipsis",
					}}
				>
					{names ? driver.lastName.toUpperCase() : driver.code}
				</div>

				{/* Value area */}
				<div
					style={{
						flex: 1,
						color: valueColor,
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
					{names ? null : displayValue}
				</div>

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

			{/* Penalty badge — extends right of row */}
			{driver.penalty && (
				<div
					style={{
						position: "absolute",
						top: 0,
						right: -48,
						height: h,
						background: "#CC0000",
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						padding: "0 8px",
						fontSize: 10,
						fontWeight: 800,
						color: "#fff",
						letterSpacing: "0.06em",
						whiteSpace: "nowrap",
						zIndex: 10,
					}}
				>
					{driver.penalty}
				</div>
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
			initial={false}
			animate={{ background: cfg.bg, color: cfg.text }}
			transition={{ duration: 0.3 }}
			style={{
				width,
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

// ── helpers ────────────────────────────────────────────────────────────────

function computeClassGap(driverGap: string, leaderGap: string): string {
	if (driverGap === leaderGap) return "LEADER";
	const leaderNumeric =
		leaderGap === "LEADER" ? 0 : parseFloat(leaderGap.replace("+", ""));
	const driverNumeric = parseFloat(driverGap.replace("+", ""));
	if (Number.isNaN(leaderNumeric) || Number.isNaN(driverNumeric))
		return driverGap;
	const diff = driverNumeric - leaderNumeric;
	return diff <= 0 ? "LEADER" : `+${diff.toFixed(3)}`;
}

// ── TimingTower ────────────────────────────────────────────────────────────

function ClassSectionHeader({ name, color }: { name: string; color: string }) {
	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				gap: 6,
				padding: "3px 8px 3px 6px",
				background: `${color}18`,
				borderTop: `1px solid ${color}44`,
				borderBottom: `1px solid ${color}22`,
			}}
		>
			<div
				style={{
					width: 6,
					height: 6,
					borderRadius: "50%",
					background: color,
					flexShrink: 0,
				}}
			/>
			<span
				style={{
					fontSize: 8,
					fontWeight: 800,
					color,
					letterSpacing: "0.18em",
					textTransform: "uppercase",
				}}
			>
				{name}
			</span>
		</div>
	);
}

function TimingTower({ state }: { state: AppState }) {
	const mode = state.timingMode;
	const layout = state.timingTowerLayout ?? "overall";
	const classDriverLimit = state.classDriverLimit ?? 0;

	const sorted = useMemo(
		() => [...state.drivers].sort((a, b) => a.position - b.position),
		[state.drivers],
	);

	const classFilter = layout === "split" ? null : (state.classFilter ?? null);

	const filtered = useMemo(
		() =>
			classFilter
				? sorted.filter((d) => d.class === classFilter)
				: sorted,
		[sorted, classFilter],
	);

	const cutoff = classFilter ? undefined : QUAL_CUTOFFS[state.sessionType];
	const [showGreen, setShowGreen] = useState(false);

	useEffect(() => {
		if (state.flag !== "green") return;
		setShowGreen(true);
		const timer = setTimeout(() => setShowGreen(false), 3000);
		return () => clearTimeout(timer);
	}, [state.flag]);

	const showFlagPanel = state.flag !== "green" || showGreen;
	const isTop3 = mode === "top3";
	const isHidden = mode === "hidden";
	const modeLabel = MODE_LABELS[mode];
	const isQual = QUAL_SESSIONS.has(state.sessionType);
	const isStage = STAGE_SESSIONS.has(state.sessionType);

	const fightSet = new Set(state.fight?.drivers ?? []);

	const colHeader = (() => {
		if (isStage) return "STAGE";
		if (isQual) return state.sessionType.toUpperCase();
		if (modeLabel) return modeLabel;
		return mode === "interval" ? "INT" : "GAP";
	})();

	const classColors = useMemo(() => {
		const map: Record<string, string> = {};
		for (const d of state.drivers) {
			if (d.class && d.classColor) map[d.class] = d.classColor;
		}
		return map;
	}, [state.drivers]);

	// Ordered list of unique classes (by first occurrence in sorted order)
	const classOrder = useMemo(() => {
		const seen = new Set<string>();
		const out: string[] = [];
		for (const d of sorted) {
			if (d.class && !seen.has(d.class)) {
				seen.add(d.class);
				out.push(d.class);
			}
		}
		return out;
	}, [sorted]);

	// Drivers grouped by class
	const driversByClass = useMemo(() => {
		const map = new Map<string, Driver[]>();
		for (const cls of classOrder) map.set(cls, []);
		for (const d of sorted) {
			if (d.class) map.get(d.class)?.push(d);
		}
		return map;
	}, [sorted, classOrder]);

	const displayRows = isTop3 ? filtered.slice(0, 3) : filtered;

	const renderDriverRow = (
		driver: Driver,
		_idx: number,
		displayPosition?: number,
		eliminated = false,
	) => {
		const inFight = fightSet.has(driver.code);
		const fightDrivers =
			state.fight && state.fight.drivers.length === 2 && inFight
				? (state.fight.drivers
						.map((c) => state.drivers.find((d) => d.code === c))
						.filter(Boolean) as Driver[])
				: null;
		const isFirstFightDriver =
			fightDrivers !== null && state.fight?.drivers[0] === driver.code;

		return (
			<motion.div
				key={driver.code}
				layout
				initial={{ opacity: 0 }}
				animate={{ opacity: 1 }}
				exit={{ opacity: 0 }}
				transition={{
					layout: SPRING_ROW,
					opacity: { duration: 0.22 },
				}}
			>
				{inFight && isFirstFightDriver && state.fight && (
					<div
						style={{
							padding: "4px 8px",
							background: "rgba(255,255,255,0.06)",
							borderTop: "1px solid rgba(255,200,0,0.25)",
							borderBottom: "1px solid rgba(255,200,0,0.1)",
							fontSize: 8,
							fontWeight: 700,
							color: "#FFD700",
							letterSpacing: "0.18em",
							textTransform: "uppercase",
							textAlign: "center",
						}}
					>
						FIGHT FOR {state.fight.label}
					</div>
				)}
				{fightDrivers && isFirstFightDriver ? (
					<FightRows drivers={fightDrivers} />
				) : fightDrivers ? null : (
					<DriverRow
						driver={driver}
						sessionType={state.sessionType}
						mode={mode}
						eliminated={eliminated}
						highlighted={inFight}
						displayPosition={displayPosition}
					/>
				)}
			</motion.div>
		);
	};

	return (
		<motion.div
			style={{
				width: 230,
				fontFamily:
					"'Titillium Web', 'DIN', 'Arial Narrow', Arial, sans-serif",
				borderRadius: 2,
				boxShadow: "0 12px 40px rgba(0,0,0,0.8)",
				position: "relative",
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
					overflow: "hidden",
				}}
			>
				<TowerFlagPanel
					flag={state.flag}
					yellowSectors={state.yellowSectors}
					width={230}
				/>
			</div>

			{/* Tower slides down to reveal the flag panel */}
			<motion.div
				style={{ position: "relative", zIndex: 1 }}
				animate={{ y: showFlagPanel ? 40 : 0 }}
				transition={SPRING_SNAPPY}
			>
				<TowerHeader state={state} />

				{/* Class filter badge (overall mode only) */}
				{classFilter && (
					<div
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							gap: 6,
							padding: "4px 8px",
							background: "rgba(255,255,255,0.04)",
							borderBottom: "1px solid rgba(255,255,255,0.06)",
						}}
					>
						<div
							style={{
								width: 6,
								height: 6,
								borderRadius: "50%",
								background: classColors[classFilter] ?? "#888",
								flexShrink: 0,
							}}
						/>
						<span
							style={{
								fontSize: 9,
								fontWeight: 700,
								color: classColors[classFilter] ?? "#888",
								letterSpacing: "0.18em",
								textTransform: "uppercase",
							}}
						>
							{classFilter}
						</span>
					</div>
				)}

				{!isHidden && (
					<div>
						{/* Column header row */}
						<div
							style={{
								display: "flex",
								alignItems: "center",
								padding: "3px",
								background: "#111",
								borderBottom: "1px solid #222",
							}}
						>
							<span style={{ width: 22, flexShrink: 0 }} />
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
							{mode !== "names" && (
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
									{colHeader}
								</span>
							)}
						</div>

						{/* Mode banner (non-gap/interval modes only) */}
						<AnimatePresence>
							{modeLabel && (
								<motion.div
									key={mode}
									initial={{ opacity: 0, height: 0 }}
									animate={{ opacity: 1, height: 20 }}
									exit={{ opacity: 0, height: 0 }}
									transition={{ duration: 0.2 }}
									style={{
										display: "flex",
										alignItems: "center",
										justifyContent: "center",
										background: "rgba(255,255,255,0.04)",
										borderBottom:
											"1px solid rgba(255,255,255,0.06)",
										fontSize: 9,
										fontWeight: 700,
										color: "#666",
										letterSpacing: "0.18em",
										textTransform: "uppercase",
										overflow: "hidden",
									}}
								>
									{modeLabel}
								</motion.div>
							)}
						</AnimatePresence>

						{/* ── SPLIT layout: per-class sections ── */}
						{layout === "split" ? (
							<div
								style={{
									maxHeight: 760,
									overflowY: "auto",
									scrollbarWidth: "thin",
									scrollbarColor: "#333 #111",
								}}
							>
								<AnimatePresence initial={false}>
									{classOrder.map((cls) => {
										const clsDrivers =
											driversByClass.get(cls) ?? [];
										const limit =
											classDriverLimit > 0
												? classDriverLimit
												: clsDrivers.length;
										const shown = isTop3
											? clsDrivers.slice(
													0,
													Math.min(3, limit),
												)
											: clsDrivers.slice(0, limit);
										if (shown.length === 0) return null;
										return (
											<motion.div
												key={cls}
												layout
												initial={{ opacity: 0 }}
												animate={{ opacity: 1 }}
												exit={{ opacity: 0 }}
												transition={{
													layout: SPRING_ROW,
													opacity: { duration: 0.22 },
												}}
											>
												<ClassSectionHeader
													name={cls}
													color={
														classColors[cls] ??
														"#888"
													}
												/>
												{shown.map((driver, idx) =>
													renderDriverRow(
														driver,
														idx,
														idx + 1,
													),
												)}
											</motion.div>
										);
									})}
								</AnimatePresence>
							</div>
						) : (
							/* ── OVERALL layout: flat list ── */
							<div
								style={{
									maxHeight: 760,
									overflowY: "auto",
									scrollbarWidth: "thin",
									scrollbarColor: "#333 #111",
								}}
							>
								<AnimatePresence initial={false}>
									{displayRows.map((driver, idx) => {
										const eliminated = cutoff
											? driver.position > cutoff
											: false;
										const isCutoffBoundary =
											cutoff &&
											driver.position === cutoff + 1;
										const classPos = classFilter
											? idx + 1
											: undefined;

										return (
											<motion.div
												key={driver.code}
												layout
												initial={{ opacity: 0 }}
												animate={{ opacity: 1 }}
												exit={{ opacity: 0 }}
												transition={{
													layout: SPRING_ROW,
													opacity: { duration: 0.22 },
												}}
											>
												{isCutoffBoundary && (
													<div
														style={{
															height: 2,
															background:
																"linear-gradient(90deg, rgba(200,160,0,0.6) 0%, rgba(200,160,0,0.1) 100%)",
															display: "flex",
															alignItems:
																"center",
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
												{renderDriverRow(
													driver,
													idx,
													classPos,
													eliminated,
												)}
											</motion.div>
										);
									})}
								</AnimatePresence>
							</div>
						)}
					</div>
				)}
			</motion.div>
		</motion.div>
	);
}

// ── ClassStatsPanel ─────────────────────────────────────────────────────────

function ClassStatsPanel({ state }: { state: AppState }) {
	const sorted = useMemo(
		() => [...state.drivers].sort((a, b) => a.position - b.position),
		[state.drivers],
	);

	const classOrder = useMemo(() => {
		const seen = new Set<string>();
		const out: string[] = [];
		for (const d of sorted) {
			if (d.class && !seen.has(d.class)) {
				seen.add(d.class);
				out.push(d.class);
			}
		}
		return out;
	}, [sorted]);

	const driversByClass = useMemo(() => {
		const map = new Map<string, Driver[]>();
		for (const d of sorted) {
			if (!d.class) continue;
			if (!map.has(d.class)) map.set(d.class, []);
			map.get(d.class)?.push(d);
		}
		return map;
	}, [sorted]);

	if (classOrder.length === 0) return null;

	return (
		<div
			style={{
				width: 230,
				fontFamily:
					"'Titillium Web', 'DIN', 'Arial Narrow', Arial, sans-serif",
				borderRadius: 2,
				boxShadow: "0 8px 24px rgba(0,0,0,0.7)",
				background: "#141414",
				border: "1px solid #2a2a2a",
				marginTop: 6,
				overflow: "hidden",
			}}
		>
			{/* Header */}
			<div
				style={{
					padding: "5px 8px",
					background: "#111",
					borderBottom: "1px solid #222",
					fontSize: 8,
					fontWeight: 700,
					color: "#555",
					letterSpacing: "0.18em",
					textTransform: "uppercase",
				}}
			>
				CLASS STANDINGS
			</div>

			{classOrder.map((cls) => {
				const clsDrivers = driversByClass.get(cls) ?? [];
				const leader = clsDrivers[0];
				if (!leader) return null;
				const color = leader.classColor ?? "#888";
				const leaderGap = leader.gap;

				return (
					<div key={cls}>
						{/* Class label */}
						<div
							style={{
								display: "flex",
								alignItems: "center",
								gap: 6,
								padding: "3px 8px",
								background: `${color}14`,
								borderBottom: `1px solid ${color}30`,
							}}
						>
							<div
								style={{
									width: 5,
									height: 5,
									borderRadius: "50%",
									background: color,
									flexShrink: 0,
								}}
							/>
							<span
								style={{
									fontSize: 8,
									fontWeight: 800,
									color,
									letterSpacing: "0.16em",
									textTransform: "uppercase",
									flex: 1,
								}}
							>
								{cls}
							</span>
							<span
								style={{
									fontSize: 8,
									color: "#444",
									letterSpacing: "0.1em",
								}}
							>
								{clsDrivers.length} CAR
								{clsDrivers.length !== 1 ? "S" : ""}
							</span>
						</div>

						{/* Top 3 per class */}
						{clsDrivers.slice(0, 3).map((driver, idx) => {
							const classGap =
								idx === 0
									? "LEADER"
									: computeClassGap(driver.gap, leaderGap);
							const isLeader = idx === 0;
							return (
								<div
									key={driver.code}
									style={{
										display: "flex",
										alignItems: "center",
										height: 24,
										borderLeft: `3px solid ${driver.retired ? "#333" : driver.teamColor}`,
										background: driver.retired
											? "rgba(10,10,10,0.6)"
											: "rgba(18,18,18,0.95)",
										marginBottom: 1,
										opacity: driver.retired ? 0.5 : 1,
										paddingLeft: 2,
									}}
								>
									{/* Class position */}
									<div
										style={{
											width: 20,
											textAlign: "center",
											fontSize: 10,
											fontWeight: 700,
											color: isLeader ? color : "#666",
											flexShrink: 0,
										}}
									>
										{idx + 1}
									</div>
									{/* Code */}
									<div
										style={{
											flex: 1,
											fontSize: 11,
											fontWeight: 700,
											color: driver.retired
												? "#555"
												: "#ddd",
											letterSpacing: "0.04em",
										}}
									>
										{driver.code}
									</div>
									{/* Overall position */}
									<div
										style={{
											fontSize: 9,
											color: "#555",
											marginRight: 6,
											letterSpacing: "0.02em",
										}}
									>
										P{driver.position}
									</div>
									{/* Class gap */}
									<div
										style={{
											fontSize: 9,
											color: isLeader ? "#fff" : "#888",
											fontWeight: isLeader ? 600 : 400,
											paddingRight: 6,
											minWidth: 54,
											textAlign: "right",
											fontVariantNumeric: "tabular-nums",
										}}
									>
										{driver.inPit ? (
											<span
												style={{
													color: "#FFD700",
													fontWeight: 700,
												}}
											>
												PIT
											</span>
										) : driver.retired ? (
											<span style={{ color: "#555" }}>
												DNF
											</span>
										) : (
											classGap
										)}
									</div>
								</div>
							);
						})}
						{clsDrivers.length > 3 && (
							<div
								style={{
									fontSize: 8,
									color: "#444",
									padding: "2px 8px 4px",
									letterSpacing: "0.08em",
								}}
							>
								+{clsDrivers.length - 3} more
							</div>
						)}
					</div>
				);
			})}
		</div>
	);
}

// ── FightRows — 2-driver expanded fight view ────────────────────────────────

function FightRows({ drivers }: { drivers: Driver[] }) {
	const [d1, d2] = drivers;
	if (!d1 || !d2) return null;

	return (
		<div
			style={{
				background: "rgba(255,200,0,0.04)",
				borderLeft: "2px solid rgba(255,200,0,0.25)",
				paddingLeft: 2,
			}}
		>
			{/* Driver 1 */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					height: 32,
					borderLeft: `4px solid ${d1.teamColor}`,
					background: "rgba(255,255,255,0.05)",
					marginBottom: 1,
					padding: "0 8px 0 0",
				}}
			>
				<div
					style={{
						width: 28,
						textAlign: "center",
						color: "#fff",
						fontSize: 13,
						fontWeight: 700,
					}}
				>
					{d1.position}
				</div>
				<div
					style={{
						flex: 1,
						color: "#fff",
						fontSize: 12,
						fontWeight: 700,
						letterSpacing: "0.02em",
					}}
				>
					{d1.firstName}{" "}
					<span style={{ fontWeight: 900 }}>
						{d1.lastName.toUpperCase()}
					</span>
				</div>
				{d1.fastestLap && (
					<div
						style={{
							width: 3,
							alignSelf: "stretch",
							background: "#BF00FF",
						}}
					/>
				)}
			</div>

			{/* Gap between them — large text */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					height: 58,
					background: "rgba(0,0,0,0.5)",
					marginBottom: 1,
				}}
			>
				<motion.span
					animate={{ opacity: [1, 0.6, 1] }}
					transition={{
						duration: 0.4,
						repeat: Infinity,
						ease: "easeInOut",
					}}
					style={{
						fontSize: 32,
						fontWeight: 800,
						color: "#fff",
						letterSpacing: "0.02em",
						fontVariantNumeric: "tabular-nums",
					}}
				>
					{d2.interval}
				</motion.span>
			</div>

			{/* Driver 2 */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					height: 32,
					borderLeft: `4px solid ${d2.teamColor}`,
					background: "rgba(255,255,255,0.05)",
					marginBottom: 1,
					padding: "0 8px 0 0",
				}}
			>
				<div
					style={{
						width: 28,
						textAlign: "center",
						color: "#fff",
						fontSize: 13,
						fontWeight: 700,
					}}
				>
					{d2.position}
				</div>
				<div
					style={{
						flex: 1,
						color: "#fff",
						fontSize: 12,
						fontWeight: 700,
						letterSpacing: "0.02em",
					}}
				>
					{d2.firstName}{" "}
					<span style={{ fontWeight: 900 }}>
						{d2.lastName.toUpperCase()}
					</span>
				</div>
				{d2.fastestLap && (
					<div
						style={{
							width: 3,
							alignSelf: "stretch",
							background: "#BF00FF",
						}}
					/>
				)}
			</div>

			{/* Filler row to pad to 4-row height */}
			<div
				style={{
					height: 32,
					background: "rgba(0,0,0,0.2)",
					marginBottom: 1,
				}}
			/>
		</div>
	);
}

// ── LowerThirdCard ─────────────────────────────────────────────────────────

function LowerThirdCard({
	driver,
	isFastestLapType,
}: {
	driver: Driver;
	isFastestLapType: boolean;
}) {
	const showFastest = driver.fastestLap || isFastestLapType;

	return (
		<div
			style={{
				width: 580,
				height: 72,
				display: "flex",
				overflow: "hidden",
				fontFamily: "Titillium Web, Arial, sans-serif",
				boxShadow: "0 8px 32px rgba(0,0,0,0.8)",
				border: "1px solid rgba(255,255,255,0.07)",
			}}
		>
			{/* Position badge — team-coloured background */}
			<div
				style={{
					width: 72,
					background: driver.teamColor,
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					flexShrink: 0,
				}}
			>
				<span
					style={{
						fontSize: 26,
						fontWeight: 900,
						color: "#fff",
						letterSpacing: "-0.02em",
						textShadow: "0 1px 4px rgba(0,0,0,0.3)",
					}}
				>
					P{driver.position}
				</span>
			</div>

			{/* Driver name + constructor */}
			<div
				style={{
					flex: 1,
					background: showFastest
						? "rgba(20,0,32,0.97)"
						: "rgba(10,10,10,0.97)",
					padding: "0 18px",
					display: "flex",
					flexDirection: "column",
					justifyContent: "center",
					gap: 1,
					minWidth: 0,
				}}
			>
				<div
					style={{
						fontSize: 12,
						fontWeight: 500,
						color: "rgba(255,255,255,0.60)",
						lineHeight: 1,
						letterSpacing: "0.04em",
						textTransform: "uppercase",
					}}
				>
					{driver.firstName}
				</div>
				<div
					style={{
						fontSize: 26,
						fontWeight: 900,
						color: "#fff",
						lineHeight: 1.05,
						letterSpacing: "0.01em",
						textTransform: "uppercase",
						whiteSpace: "nowrap",
						overflow: "hidden",
						textOverflow: "ellipsis",
					}}
				>
					{driver.lastName.toUpperCase()}
				</div>
				<div
					style={{
						fontSize: 11,
						fontWeight: 600,
						color: showFastest ? "#BF00FF" : driver.teamColor,
						letterSpacing: "0.06em",
						textTransform: "uppercase",
						lineHeight: 1,
					}}
				>
					{driver.team.toUpperCase()}
				</div>
			</div>

			{/* Fastest lap indicator — purple stripe on the right */}
			{showFastest && (
				<div
					style={{
						width: 5,
						background: "#BF00FF",
						flexShrink: 0,
					}}
				/>
			)}
		</div>
	);
}

// ── LowerThirdCardRight (mirrored) ─────────────────────────────────────────

function LowerThirdCardRight({ driver }: { driver: Driver }) {
	const showFastest = driver.fastestLap;
	return (
		<div
			style={{
				width: 580,
				height: 72,
				display: "flex",
				overflow: "hidden",
				fontFamily: "Titillium Web, Arial, sans-serif",
				boxShadow: "0 8px 32px rgba(0,0,0,0.8)",
				border: "1px solid rgba(255,255,255,0.07)",
			}}
		>
			{showFastest && (
				<div
					style={{ width: 5, background: "#BF00FF", flexShrink: 0 }}
				/>
			)}
			<div
				style={{
					flex: 1,
					background: showFastest
						? "rgba(20,0,32,0.97)"
						: "rgba(10,10,10,0.97)",
					padding: "0 18px",
					display: "flex",
					flexDirection: "column",
					justifyContent: "center",
					alignItems: "flex-end",
					gap: 1,
					minWidth: 0,
				}}
			>
				<div
					style={{
						fontSize: 12,
						fontWeight: 500,
						color: "rgba(255,255,255,0.60)",
						lineHeight: 1,
						letterSpacing: "0.04em",
						textTransform: "uppercase",
					}}
				>
					{driver.firstName}
				</div>
				<div
					style={{
						fontSize: 26,
						fontWeight: 900,
						color: "#fff",
						lineHeight: 1.05,
						letterSpacing: "0.01em",
						textTransform: "uppercase",
						whiteSpace: "nowrap",
						overflow: "hidden",
						textOverflow: "ellipsis",
					}}
				>
					{driver.lastName.toUpperCase()}
				</div>
				<div
					style={{
						fontSize: 11,
						fontWeight: 600,
						color: showFastest ? "#BF00FF" : driver.teamColor,
						letterSpacing: "0.06em",
						textTransform: "uppercase",
						lineHeight: 1,
					}}
				>
					{driver.team.toUpperCase()}
				</div>
			</div>
			<div
				style={{
					width: 72,
					background: driver.teamColor,
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					flexShrink: 0,
				}}
			>
				<span
					style={{
						fontSize: 26,
						fontWeight: 900,
						color: "#fff",
						letterSpacing: "-0.02em",
						textShadow: "0 1px 4px rgba(0,0,0,0.3)",
					}}
				>
					P{driver.position}
				</span>
			</div>
		</div>
	);
}

// ── BattleLowerThird ───────────────────────────────────────────────────────

function parseGap(s: string): number | null {
	if (!s || s === "---" || s === "LEADER") return null;
	const n = parseFloat(s.replace("+", ""));
	return Number.isNaN(n) ? null : n;
}

function BattleLowerThird({
	ahead,
	behind,
}: {
	ahead: Driver;
	behind: Driver;
}) {
	const prevGap = useRef<number | null>(null);
	const [trend, setTrend] = useState<"gaining" | "losing" | null>(null);

	useEffect(() => {
		const curr = parseGap(behind.interval);
		if (prevGap.current !== null && curr !== null) {
			if (curr < prevGap.current - 0.001) setTrend("gaining");
			else if (curr > prevGap.current + 0.001) setTrend("losing");
		}
		if (curr !== null) prevGap.current = curr;
	}, [behind.interval]);

	const gapColor =
		trend === "gaining"
			? "#00C853"
			: trend === "losing"
				? "#FFD700"
				: "#fff";

	return (
		<div style={{ display: "flex" }}>
			<LowerThirdCard driver={ahead} isFastestLapType={false} />
			<div
				style={{
					width: 580,
					height: 72,
					background: "rgba(10,10,10,0.97)",
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					fontFamily: "Titillium Web, Arial, sans-serif",
					border: "1px solid rgba(255,255,255,0.07)",
					flexShrink: 0,
				}}
			>
				<motion.span
					animate={{ color: gapColor }}
					transition={{ duration: 0.4, ease: "easeInOut" }}
					style={{
						fontSize: 40,
						fontWeight: 900,
						letterSpacing: "0.02em",
						fontVariantNumeric: "tabular-nums",
					}}
				>
					{behind.interval}
				</motion.span>
			</div>
			<LowerThirdCardRight driver={behind} />
		</div>
	);
}

// ── LowerThird ─────────────────────────────────────────────────────────────

function LowerThird({ state, visible }: { state: AppState; visible: boolean }) {
	const { lowerThird, drivers } = state;

	const content = (() => {
		if (lowerThird.type === "battle") {
			const p = drivers.find((d) => d.code === lowerThird.primaryDriver);
			const s = drivers.find(
				(d) => d.code === lowerThird.secondaryDriver,
			);
			if (!p || !s) return null;
			const ahead = p.position <= s.position ? p : s;
			const behind = p.position <= s.position ? s : p;
			return (
				<AnimatePresence>
					<motion.div
						key="battle"
						initial={{ y: 80 }}
						animate={{ y: 0 }}
						exit={{
							y: 80,
							transition: { duration: 0.22, ease: "easeIn" },
						}}
						transition={{ duration: 0.32, ease: "easeOut" }}
					>
						<BattleLowerThird ahead={ahead} behind={behind} />
					</motion.div>
				</AnimatePresence>
			);
		}

		let cards: Driver[] = [];
		if (lowerThird.type === "driver" || lowerThird.type === "fastest_lap") {
			const d = drivers.find((d) => d.code === lowerThird.primaryDriver);
			if (d) cards = [d];
		} else if (lowerThird.type === "multi") {
			cards = (lowerThird.drivers ?? [])
				.map((code) => drivers.find((d) => d.code === code))
				.filter((d): d is Driver => d !== undefined)
				.slice(0, 3);
		}

		if (cards.length === 0) return null;

		return (
			<div style={{ display: "flex", gap: 16 }}>
				<AnimatePresence>
					{cards.map((driver, i) => (
						<motion.div
							key={driver.code}
							initial={{ y: 80 }}
							animate={{ y: 0 }}
							exit={{
								y: 80,
								transition: { duration: 0.22, ease: "easeIn" },
							}}
							transition={{
								duration: 0.32,
								ease: "easeOut",
								delay: i * 0.06,
							}}
						>
							<LowerThirdCard
								driver={driver}
								isFastestLapType={
									lowerThird.type === "fastest_lap"
								}
							/>
						</motion.div>
					))}
				</AnimatePresence>
			</div>
		);
	})();

	return (
		<motion.div
			initial={{ opacity: 0 }}
			animate={{ opacity: visible ? 1 : 0 }}
			transition={{ duration: 0.18 }}
			style={{ pointerEvents: visible ? "auto" : "none" }}
		>
			{content}
		</motion.div>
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
		<motion.div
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
			animate={visible ? { opacity: 1, y: 0 } : { opacity: 0, y: -10 }}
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
				animate={{ opacity: visible ? [1, 0.35, 1] : 0 }}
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
	);
}

// Small PiP box — represents live feed window during replay
function ReplayPip({ visible }: { visible: boolean }) {
	return (
		<motion.div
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
			animate={
				visible ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.88 }
			}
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
	);
}

// Small race-replay badge — shown when timing replay is running but no overlay active
function RaceReplayBadge({ visible }: { visible: boolean }) {
	return (
		<motion.div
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
			animate={visible ? { opacity: 1, y: 0 } : { opacity: 0, y: -8 }}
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

const SENDER_STYLES: Record<
	string,
	{ bg: string; border: string; color: string }
> = {
	"RACE CONTROL": {
		bg: "rgba(4, 8, 30, 0.96)",
		border: "rgba(80, 120, 255, 0.25)",
		color: "#4477ff",
	},
	STEWARDS: {
		bg: "rgba(30, 12, 4, 0.96)",
		border: "rgba(255, 120, 40, 0.25)",
		color: "#FF8800",
	},
	"RACE DIRECTOR": {
		bg: "rgba(4, 20, 4, 0.96)",
		border: "rgba(40, 200, 60, 0.25)",
		color: "#22CC44",
	},
	FIA: {
		bg: "rgba(20, 4, 30, 0.96)",
		border: "rgba(150, 60, 255, 0.25)",
		color: "#9944ff",
	},
} as const;

function RaceControlBanner({
	text,
	sender = "RACE CONTROL",
}: {
	text: string;
	sender?: string;
}) {
	const style = SENDER_STYLES[sender] ?? {
		bg: "rgba(4, 8, 30, 0.96)",
		border: "rgba(80, 120, 255, 0.25)",
		color: "#4477ff",
	};
	return (
		<div
			style={{
				background: style.bg,
				border: `1px solid ${style.border}`,
				borderRadius: 3,
				padding: "10px 24px",
				display: "flex",
				alignItems: "center",
				gap: 16,
				fontFamily: "Titillium Web, Arial, sans-serif",
				whiteSpace: "nowrap",
				boxShadow: `0 4px 24px rgba(0,0,60,0.65)`,
			}}
		>
			<span
				style={{
					fontSize: 11,
					fontWeight: 700,
					color: style.color,
					letterSpacing: "0.14em",
					borderRight: `1px solid ${style.border}`,
					paddingRight: 16,
					lineHeight: 1,
				}}
			>
				{sender}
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

// ── Notification Stack ─────────────────────────────────────────────────────

const NOTIFICATION_LIFETIMES: Record<NotificationItem["type"], number> = {
	overtake: 7000,
	pit_stop: 7000,
	fastest_lap: 10000,
	radio: 9000,
	pit_delta: 8000,
};

const TYRE_FULL: Record<string, string> = {
	Soft: "SOFT",
	Medium: "MEDIUM",
	Hard: "HARD",
	Inter: "INTER",
	Wet: "WET",
};

function NotificationCard({
	notification,
	drivers,
}: {
	notification: NotificationItem;
	drivers: Driver[];
}) {
	const find = (code?: string) => drivers.find((d) => d.code === code);

	const header = (label: string, accent: string) => (
		<div
			style={{
				padding: "5px 12px",
				background: accent,
				fontSize: 10,
				fontWeight: 800,
				color: "#fff",
				letterSpacing: "0.14em",
			}}
		>
			{label}
		</div>
	);

	const body = (children: ReactNode) => (
		<div style={{ padding: "8px 12px", background: "rgba(12,12,12,0.97)" }}>
			{children}
		</div>
	);

	const driverLine = (d: Driver | undefined, detail?: string) =>
		d ? (
			<div style={{ display: "flex", alignItems: "center", gap: 6 }}>
				<div
					style={{
						width: 3,
						height: 14,
						background: d.teamColor,
						flexShrink: 0,
					}}
				/>
				<span style={{ fontWeight: 700, color: "#fff", fontSize: 13 }}>
					P{d.position} {d.code}
				</span>
				{detail && (
					<span style={{ color: "#888", fontSize: 11 }}>
						{detail}
					</span>
				)}
			</div>
		) : null;

	switch (notification.type) {
		case "overtake": {
			const gainer = find(notification.gainDriver);
			const loser = find(notification.lostDriver);
			return (
				<>
					{header("OVERTAKE", "#E8002D")}
					{body(
						<div
							style={{
								display: "flex",
								flexDirection: "column",
								gap: 4,
							}}
						>
							{driverLine(gainer, "▲ gained position")}
							{driverLine(loser, "▼ lost position")}
							{notification.location && (
								<div
									style={{
										fontSize: 10,
										color: "#555",
										marginTop: 2,
									}}
								>
									{notification.location}
								</div>
							)}
						</div>,
					)}
				</>
			);
		}
		case "pit_stop": {
			const d = find(notification.driver);
			const comp = notification.tyreCompound;
			const compColor = comp ? TYRE_COLORS[comp] : "#888";
			return (
				<>
					{header("PIT STOP", "#555")}
					{body(
						<div
							style={{
								display: "flex",
								flexDirection: "column",
								gap: 4,
							}}
						>
							{driverLine(d)}
							<div
								style={{
									display: "flex",
									alignItems: "center",
									gap: 8,
									marginTop: 2,
								}}
							>
								{comp && (
									<span
										style={{
											fontWeight: 700,
											color: compColor,
											fontSize: 12,
										}}
									>
										{TYRE_FULL[comp] ?? comp}
									</span>
								)}
								{notification.tyreNew !== undefined && (
									<span
										style={{ fontSize: 10, color: "#888" }}
									>
										{notification.tyreNew ? "NEW" : "USED"}
									</span>
								)}
								{notification.stopTime && (
									<span
										style={{
											marginLeft: "auto",
											fontWeight: 700,
											color: "#fff",
											fontSize: 14,
											fontVariantNumeric: "tabular-nums",
										}}
									>
										{notification.stopTime}
									</span>
								)}
							</div>
						</div>,
					)}
				</>
			);
		}
		case "fastest_lap": {
			const d = find(notification.driver);
			return (
				<>
					{header("FASTEST LAP", "#BF00FF")}
					{body(
						<div
							style={{
								display: "flex",
								flexDirection: "column",
								gap: 4,
							}}
						>
							{driverLine(d)}
							{notification.lapTime && (
								<div
									style={{
										display: "flex",
										alignItems: "baseline",
										gap: 8,
									}}
								>
									<span
										style={{
											fontWeight: 800,
											color: "#BF00FF",
											fontSize: 18,
											fontVariantNumeric: "tabular-nums",
										}}
									>
										{notification.lapTime}
									</span>
									{notification.prevLapTime && (
										<span
											style={{
												fontSize: 10,
												color: "#555",
											}}
										>
											Prev: {notification.prevLapTime}
										</span>
									)}
								</div>
							)}
						</div>,
					)}
				</>
			);
		}
		case "radio": {
			let i = 1;
			const d = find(notification.driver);
			return (
				<>
					<div
						style={{
							padding: "5px 12px",
							background: "rgba(12,12,12,0.97)",
							borderBottom: "1px solid rgba(255,165,0,0.25)",
							display: "flex",
							alignItems: "center",
							gap: 12,
						}}
					>
						{d && (
							<span
								style={{
									fontWeight: 700,
									color: "#fff",
									fontSize: 12,
								}}
							>
								{d.code}
							</span>
						)}
						<span
							style={{
								fontWeight: 700,
								color: "#FF8800",
								fontSize: 10,
								letterSpacing: "0.12em",
								flex: 1,
								textAlign: "center",
							}}
						>
							TEAM RADIO
						</span>
						<motion.div
							style={{
								display: "flex",
								alignItems: "center",
								gap: 2,
							}}
							animate={{ opacity: [1, 0.3, 1] }}
							transition={{ duration: 0.6, repeat: Infinity }}
						>
							{([3, 5, 3, 6, 4] as const).map((h) => (
								<div
									key={`bar-${i++}-${h}`}
									style={{
										width: 2,
										height: h,
										background: "#FF8800",
										borderRadius: 1,
									}}
								/>
							))}
						</motion.div>
					</div>
					{notification.radioText && (
						<div
							style={{
								padding: "6px 12px",
								background: "rgba(12,12,12,0.97)",
								fontSize: 11,
								color: "#ccc",
							}}
						>
							{notification.radioText}
						</div>
					)}
				</>
			);
		}
		case "pit_delta": {
			return (
				<>
					{header("TIME LOST IN PITS", "#444")}
					{body(
						<div style={{ fontSize: 12, color: "#ddd" }}>
							{notification.deltaText || "Calculating..."}
						</div>,
					)}
				</>
			);
		}
		default:
			return null;
	}
}

function NotificationStack({
	notifications,
	drivers,
}: {
	notifications: NotificationItem[];
	drivers: Driver[];
}) {
	const now = Date.now();
	const visible = notifications
		.filter((n) => now - n.timestamp < NOTIFICATION_LIFETIMES[n.type])
		.slice(-4);

	if (visible.length === 0) return null;

	return (
		<div
			style={{
				position: "absolute",
				bottom: 100,
				right: 20,
				display: "flex",
				flexDirection: "column-reverse",
				gap: 6,
				zIndex: 200,
				pointerEvents: "none",
			}}
		>
			<AnimatePresence initial={false}>
				{visible.map((n) => (
					<motion.div
						key={n.id}
						initial={{ x: 360, opacity: 0 }}
						animate={{ x: 0, opacity: 1 }}
						exit={{
							x: 360,
							opacity: 0,
							transition: { duration: 0.2, ease: "easeIn" },
						}}
						transition={{ duration: 0.28, ease: "easeOut" }}
						style={{
							width: 340,
							fontFamily: "Titillium Web, Arial, sans-serif",
							overflow: "hidden",
							border: "1px solid rgba(255,255,255,0.08)",
							boxShadow: "0 4px 20px rgba(0,0,0,0.6)",
						}}
					>
						<NotificationCard notification={n} drivers={drivers} />
					</motion.div>
				))}
			</AnimatePresence>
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
	fight: null,
	notifications: [],
	lowerThird: {
		visible: false,
		type: "driver",
		primaryDriver: "",
		secondaryDriver: "",
		drivers: [],
		title: "",
	},
	fastestLap: { visible: false, driverCode: "", time: "", lap: 0 },
	raceControlMessage: { visible: false, text: "", sender: "RACE CONTROL" },
	drivers: [],
	replayActive: false,
	replayOverlay: false,
	replayOverlayPip: false,
	classFilter: null,
	timingTowerLayout: "overall",
	classDriverLimit: 3,
	classStatsVisible: false,
	classes: [],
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

	const lowerThirdVisible = !suppressOverlays && state.lowerThird.visible;
	const showTower = !suppressOverlays && state.timingMode !== "hidden";
	const showRC =
		!suppressOverlays &&
		state.raceControlMessage.visible &&
		!!state.raceControlMessage.text;
	const showFL = !suppressOverlays && state.fastestLap.visible;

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

			{/* ── Persistent REPLAY bug (top-right, active phase) — preloaded ── */}
			<ReplayBug visible={replayPhase === "active"} />

			{/* ── Live PiP box — preloaded ──────────────────────────────── */}
			<ReplayPip
				visible={replayPhase === "active" && !!state.replayOverlayPip}
			/>

			{/* ── Race replay timing badge — preloaded ──────────────────── */}
			<RaceReplayBadge
				visible={!!state.replayActive && !state.replayOverlay}
			/>

			{/* ── Timing Tower + Class Stats — preloaded, always in DOM ── */}
			<div style={{ position: "absolute", top: 80, left: 20 }}>
				<motion.div
					initial={{ opacity: 0 }}
					animate={{ opacity: showTower ? 1 : 0 }}
					transition={TIMING_FADE}
					style={{ pointerEvents: showTower ? "auto" : "none" }}
				>
					<TimingTower state={state} />
					{state.classStatsVisible && (
						<ClassStatsPanel state={state} />
					)}
				</motion.div>
			</div>

			{/* ── Top-centre race control message — preloaded ───────────── */}
			<div
				style={{
					position: "absolute",
					top: 16,
					left: "50%",
					transform: "translateX(-50%)",
				}}
			>
				<motion.div
					initial={{ opacity: 0, y: -24 }}
					animate={
						showRC ? { opacity: 1, y: 0 } : { opacity: 0, y: -24 }
					}
					transition={{ duration: 0.3 }}
					style={{ pointerEvents: showRC ? "auto" : "none" }}
				>
					<RaceControlBanner
						text={state.raceControlMessage.text}
						sender={state.raceControlMessage.sender}
					/>
				</motion.div>
			</div>

			{/* ── Lower Third — preloaded, always in DOM ────────────────── */}
			<div
				style={{
					position: "absolute",
					bottom: 100,
					left: "50%",
					transform: "translateX(-50%)",
				}}
			>
				<LowerThird state={state} visible={lowerThirdVisible} />
			</div>

			{/* ── Fastest Lap Card — preloaded, slides in/out ───────────── */}
			<motion.div
				style={{ position: "absolute", bottom: 110, right: 20 }}
				initial={{ x: 300, opacity: 0 }}
				animate={showFL ? { x: 0, opacity: 1 } : { x: 300, opacity: 0 }}
				transition={SPRING_SNAPPY}
			>
				<FastestLapCard fl={state.fastestLap} drivers={state.drivers} />
			</motion.div>

			{/* ── Notification Stack ────────────────────────────────────── */}
			<NotificationStack
				notifications={
					!suppressOverlays ? (state.notifications ?? []) : []
				}
				drivers={state.drivers}
			/>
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
