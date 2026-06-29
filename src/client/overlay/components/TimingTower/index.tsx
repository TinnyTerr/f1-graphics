import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { SPRING, TIMING, TOWER_VARIANTS } from "../../../shared/animations";
import {
	BORDER_DIM,
	BORDER_MID,
	FONT_BROADCAST,
	RADIUS_OUTER,
	SHADOW_PANEL,
	SURFACE_DEEP,
	SURFACE_GRAD,
	TEXT_DIM,
} from "../../../shared/colours";
import type {
	AppState,
	Driver,
	RaceClass,
	TowerMode,
} from "../../../shared/types";
import { TRACK_STATUS_ACCENT } from "../../../shared/types";
import { PanelTexture } from "../PanelTexture";
import { FightGroup } from "./FightGroup";
import { OnboardPiP } from "./OnboardPiP";
import { MiniTowerRow, ROW_HEIGHT, TowerRow } from "./Row";
import { SessionHeader } from "./SessionHeader";

const TOWER_WIDTH = 280;
const MINI_TOWER_WIDTH = 135;

// Width/content transition timings (ms). Width animates over WIDTH_MS; row
// content swaps over CONTENT_MS. Sequencing these (rather than doing both at
// once) stops the content squishing while the panel resizes.
const WIDTH_MS = 320;
const CONTENT_MS = 200;

function isMiniMode(m: TowerMode): boolean {
	return m === "mini_header" || m === "mini_tower";
}

const MODE_BANNER: Partial<Record<TowerMode, string>> = {
	tyres: "TYRE",
	positions: "POSITIONS",
	pitStops: "PIT STOPS",
};

function parseLapTime(t: string | null | undefined): number {
	if (!t || t === "NO TIME" || t === "---") return Infinity;
	const parts = t.split(":");
	if (parts.length === 2) return Number(parts[0]) * 60 + Number(parts[1]);
	return Number(t) || Infinity;
}

// ── Class header strip ────────────────────────────────────────────────────────

function ClassHeader({
	cls,
	overallLeadPos,
}: {
	cls: RaceClass;
	overallLeadPos: number;
}) {
	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				gap: 7,
				padding: "5px 10px",
				background: "rgba(255,255,255,0.045)",
				borderTop: `1px solid ${BORDER_DIM}`,
				borderBottom: `2px solid ${cls.color}`,
			}}
		>
			<div
				style={{
					width: 3,
					height: 14,
					borderRadius: 1,
					background: cls.color,
					flexShrink: 0,
				}}
			/>
			<span
				style={{
					fontSize: 9,
					fontWeight: 800,
					color: cls.color,
					letterSpacing: "0.18em",
					textTransform: "uppercase",
					flex: 1,
				}}
			>
				{cls.name}
			</span>
			<span
				style={{
					fontSize: 9,
					color: TEXT_DIM,
					letterSpacing: "0.06em",
				}}
			>
				P{overallLeadPos}
			</span>
		</div>
	);
}

// ── Scroll indicator ──────────────────────────────────────────────────────────

function ScrollDots({ total, current }: { total: number; current: number }) {
	if (total <= 1) return null;
	return (
		<div
			style={{
				display: "flex",
				justifyContent: "center",
				gap: 4,
				padding: "4px 0",
				background: SURFACE_DEEP,
				borderTop: `1px solid ${BORDER_DIM}`,
			}}
		>
			{Array.from({ length: total }, (_, i) => i).map((i) => (
				<div
					key={`dot-${i}`}
					style={{
						width: i === current ? 14 : 4,
						height: 3,
						borderRadius: 2,
						background:
							i === current ? "#fff" : "rgba(255,255,255,0.2)",
						transition: "width 0.25s, background 0.25s",
					}}
				/>
			))}
		</div>
	);
}

// ── Main component ────────────────────────────────────────────────────────────

export function TimingTower({ state }: { state: AppState }) {
	const { graphics, drivers, session, trackStatus, classes, classFilter } =
		state;
	const {
		timingTowerMode: rawMode,
		timingTowerLayout: layout,
		timingTowerScroll: scrollEnabled,
		timingTowerScrollInterval: scrollInterval,
		timingTowerScrollWindowSize: windowSize,
		timingTowerPinnedRows: pinnedRows,
		timingTowerScrollPage: forcePage,
		timedSortMode,
		escDrivers: escDriversRaw,
		escActive: escActiveRaw,
		escPiPDriver,
	} = graphics;
	const escDrivers: string[] = escDriversRaw ?? [];
	const escActive = (escActiveRaw ?? false) && escDrivers.length > 0;

	// ── Sequenced width / content transition ─────────────────────────────────
	// `renderMode` lags the real mode so content only swaps at the right moment;
	// `boxMini` drives the panel width independently.
	const [renderMode, setRenderMode] = useState(rawMode);
	const [boxMini, setBoxMini] = useState(isMiniMode(rawMode));
	const boxMiniRef = useRef(boxMini);
	boxMiniRef.current = boxMini;

	useEffect(() => {
		// Hidden fades out at the App level — keep the current width and content
		// so it doesn't balloon to full width on the way out.
		if (rawMode === "hidden") return;
		const targetMini = isMiniMode(rawMode);
		if (targetMini === boxMiniRef.current) {
			setRenderMode(rawMode);
			return;
		}
		if (!targetMini) {
			// Expanding: widen the box first, then reveal the full-width content.
			setBoxMini(false);
			const t = setTimeout(() => setRenderMode(rawMode), WIDTH_MS);
			return () => clearTimeout(t);
		}
		// Collapsing: swap to the mini content first, then shrink the box.
		setRenderMode(rawMode);
		const t = setTimeout(() => setBoxMini(true), CONTENT_MS);
		return () => clearTimeout(t);
	}, [rawMode]);

	// All render logic below reads the lagged mode.
	const mode = renderMode;

	const isTimed = session.type === "timed";
	const isPerClass = layout === "per_class";
	const accent = TRACK_STATUS_ACCENT[trackStatus];

	const sorted = useMemo(() => {
		const arr = [...drivers];
		if (isTimed && timedSortMode === "laptime") {
			arr.sort(
				(a, b) =>
					parseLapTime(a.fastestLap ?? a.lastLap) -
					parseLapTime(b.fastestLap ?? b.lastLap),
			);
		} else if (isTimed && timedSortMode === "gap") {
			arr.sort((a, b) => {
				if (a.gap === "LEADER") return -1;
				if (b.gap === "LEADER") return 1;
				return a.position - b.position;
			});
		} else {
			arr.sort((a, b) => a.position - b.position || 0);
		}
		return arr;
	}, [drivers, isTimed, timedSortMode]);

	const filtered = useMemo(() => {
		if (!classFilter || isPerClass) return sorted;
		return sorted.filter((d) => d.class === classFilter);
	}, [sorted, classFilter, isPerClass]);

	const fightGroups = useMemo(() => {
		if (isPerClass) return new Map<string, Driver[]>();
		const groups = new Map<string, Driver[]>();
		for (const d of filtered) {
			if (d.inFight) {
				const g = groups.get(d.inFight) ?? [];
				g.push(d);
				groups.set(d.inFight, g);
			}
		}
		return groups;
	}, [filtered, isPerClass]);

	const expandedFight = useMemo(() => {
		const codes = new Set<string>();
		for (const [, grp] of fightGroups) {
			if (grp.length === 2) for (const d of grp) codes.add(d.code);
		}
		return codes;
	}, [fightGroups]);

	// ── Scroll state ───────────────────────────────────────────────────────────

	const [localPage, setLocalPage] = useState(0);
	const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

	const activePage = scrollEnabled ? localPage : forcePage;

	const totalDriversForScroll = isPerClass ? 0 : filtered.length;
	useEffect(() => {
		if (!scrollEnabled || isPerClass) {
			if (timerRef.current) clearInterval(timerRef.current);
			return;
		}
		const rest = Math.max(0, totalDriversForScroll - pinnedRows);
		const ws = windowSize > 0 ? windowSize : 10;
		const maxPage = Math.max(0, Math.ceil(rest / ws) - 1);
		if (maxPage === 0) return;

		timerRef.current = setInterval(() => {
			setLocalPage((p) => (p >= maxPage ? 0 : p + 1));
		}, scrollInterval);
		return () => {
			if (timerRef.current) clearInterval(timerRef.current);
		};
	}, [
		scrollEnabled,
		isPerClass,
		totalDriversForScroll,
		pinnedRows,
		windowSize,
		scrollInterval,
	]);

	useEffect(() => {
		if (!scrollEnabled) setLocalPage(forcePage);
	}, [forcePage, scrollEnabled]);

	useEffect(() => {
		setLocalPage(0);
	}, []);

	// ── Per-class layout ───────────────────────────────────────────────────────

	const classGroups = useMemo(() => {
		if (!isPerClass) return [];

		const knownOrder = classes.map((c) => c.name);
		const extraClasses = [
			...new Set(sorted.map((d) => d.class).filter(Boolean)),
		] as string[];
		const order = [
			...knownOrder,
			...extraClasses.filter((n) => !knownOrder.includes(n)),
		];

		const byClass = new Map<string, Driver[]>();
		for (const d of sorted) {
			const cls = d.class ?? "Unknown";
			const arr = byClass.get(cls) ?? [];
			arr.push(d);
			byClass.set(cls, arr);
		}

		const result: { cls: RaceClass; drivers: Driver[] }[] = [];
		for (const name of order) {
			const grp = byClass.get(name);
			if (!grp || grp.length === 0) continue;
			const classDef = classes.find((c) => c.name === name) ?? {
				name,
				color: "#888",
				driverLimit: 0,
			};
			result.push({ cls: classDef, drivers: grp });
		}
		const unknown = byClass.get("Unknown");
		if (unknown && unknown.length > 0) {
			result.push({
				cls: { name: "Unknown", color: "#666", driverLimit: 0 },
				drivers: unknown,
			});
		}
		return result;
	}, [isPerClass, sorted, classes]);

	// ── On Board highlight — tower layout stays untouched ────────────────────

	const onboardSet = useMemo(
		() => (escActive ? new Set(escDrivers) : null),
		[escActive, escDrivers],
	);

	// ── Scroll window ─────────────────────────────────────────────────────────

	const ws = windowSize > 0 ? windowSize : 10;
	const pinnedDrivers = filtered.slice(0, pinnedRows);
	const restDrivers = filtered.slice(pinnedRows);
	const windowStart = activePage * ws;
	const windowedRest =
		scrollEnabled || forcePage > 0
			? restDrivers.slice(windowStart, windowStart + ws)
			: restDrivers;
	const totalPages = Math.max(1, Math.ceil(restDrivers.length / ws));

	// ── Dynamic tower max-height ─────────────────────────────────────────────
	const towerBodyMaxH =
		pinnedDrivers.length * ROW_HEIGHT +
		windowedRest.length * ROW_HEIGHT +
		4;

	// ── Render ────────────────────────────────────────────────────────────────

	function classDisplayDriver(d: Driver, classPos: number): Driver {
		return {
			...d,
			position: classPos,
			gap: d.classGap ?? d.gap,
			interval: d.classInterval ?? d.interval,
		};
	}

	const renderedFights = new Set<string>();

	function renderMixedRow(driver: Driver, rowIndex: number) {
		if (isMini) {
			return (
				<motion.div
					key={driver.number}
					layout
					variants={TOWER_VARIANTS.row}
					custom={rowIndex}
					initial="hidden"
					animate="visible"
					exit="exit"
					transition={{ layout: SPRING.row }}
				>
					<MiniTowerRow driver={driver} />
				</motion.div>
			);
		}
		const fightId = driver.inFight;
		if (
			fightId &&
			fightGroups.has(fightId) &&
			!renderedFights.has(fightId)
		) {
			renderedFights.add(fightId);
			const grp = fightGroups.get(fightId) ?? [];
			const label = grp[grp.length - 1]?.position?.toString() ?? "?";
			return (
				<motion.div
					key={`fight-${fightId}`}
					layout
					variants={TOWER_VARIANTS.row}
					custom={rowIndex}
					initial="hidden"
					animate="visible"
					exit="exit"
					transition={{ layout: SPRING.row }}
				>
					<FightGroup label={label} drivers={grp} />
				</motion.div>
			);
		}
		if (
			fightId &&
			expandedFight.has(driver.code) &&
			renderedFights.has(fightId)
		)
			return null;
		return (
			<motion.div
				key={driver.number}
				layout
				variants={TOWER_VARIANTS.row}
				custom={rowIndex}
				initial="hidden"
				animate="visible"
				exit="exit"
				transition={{ layout: SPRING.row }}
			>
				<TowerRow
					driver={driver}
					mode={mode}
					isTimed={isTimed}
					onboard={onboardSet?.has(driver.code) ?? false}
				/>
			</motion.div>
		);
	}

	const isMini = mode === "mini_header" || mode === "mini_tower";
	const towerWidth = boxMini ? MINI_TOWER_WIDTH : TOWER_WIDTH;

	const rowsVisible =
		mode !== "header" && mode !== "mini_header" && mode !== "hidden";
	const pipDriver =
		rowsVisible && escPiPDriver
			? drivers.find((d) => d.code === escPiPDriver)
			: undefined;

	return (
		<div style={{ display: "flex", alignItems: "flex-start" }}>
			<motion.div
				layout
				variants={TOWER_VARIANTS.container}
				initial="hidden"
				animate="visible"
				exit="exit"
				transition={{
					layout: { duration: WIDTH_MS / 1000, ease: "easeInOut" },
				}}
				style={{
					width: towerWidth,
					fontFamily: FONT_BROADCAST,
					borderRadius: RADIUS_OUTER,
					boxShadow: SHADOW_PANEL,
					background: SURFACE_GRAD,
					border: `1px solid ${BORDER_MID}`,
					overflow: "hidden",
					position: "relative",
					isolation: "isolate",
				}}
			>
				<PanelTexture />

				<motion.div variants={TOWER_VARIANTS.header}>
					<SessionHeader state={state} mini={isMini} />
				</motion.div>

				<AnimatePresence>
					{mode !== "header" &&
						mode !== "mini_header" &&
						mode !== "hidden" && (
							<motion.div
								key="rows"
								initial={{ opacity: 0, height: 0 }}
								animate={{ opacity: 1, height: "auto" }}
								exit={{ opacity: 0, height: 0 }}
								transition={{ duration: 0.22, ease: "easeOut" }}
								style={{ overflow: "hidden" }}
							>
								{/* Mode banner (mixed only) */}
								{!isPerClass && (
									<AnimatePresence>
										{MODE_BANNER[mode] && (
											<motion.div
												key="banner"
												initial={{
													opacity: 0,
													height: 0,
												}}
												animate={{
													opacity: 1,
													height: 20,
												}}
												exit={{ opacity: 0, height: 0 }}
												transition={TIMING.fade}
												style={{
													display: "flex",
													alignItems: "center",
													justifyContent: "flex-end",
													paddingRight: 9,
													background:
														"rgba(255,255,255,0.03)",
													borderBottom: `1px solid ${BORDER_DIM}`,
													overflow: "hidden",
												}}
											>
												<AnimatePresence mode="wait">
													<motion.span
														key={mode}
														initial={{ opacity: 0 }}
														animate={{ opacity: 1 }}
														exit={{ opacity: 0 }}
														transition={{
															duration: 0.15,
														}}
														style={{
															fontSize: 8,
															fontWeight: 800,
															color: accent,
															letterSpacing:
																"0.22em",
															textTransform:
																"uppercase",
														}}
													>
														{MODE_BANNER[mode]}
													</motion.span>
												</AnimatePresence>
											</motion.div>
										)}
									</AnimatePresence>
								)}

								{/* ── MIXED layout ── */}
								{!isPerClass && (
									<>
										<div style={{ flexShrink: 0 }}>
											<AnimatePresence>
												{pinnedDrivers.map((d, i) =>
													renderMixedRow(d, i),
												)}
											</AnimatePresence>
										</div>

										<div
											style={{
												maxHeight: towerBodyMaxH,
												overflow: "hidden",
												transition:
													"max-height 0.3s ease",
											}}
										>
											<AnimatePresence>
												{(mode === "mini_tower"
													? restDrivers.slice(0, ws)
													: windowedRest
												).map((d, i) =>
													renderMixedRow(
														d,
														pinnedDrivers.length +
															i,
													),
												)}
											</AnimatePresence>
										</div>

										{mode !== "mini_tower" &&
											(scrollEnabled ||
												forcePage > 0) && (
												<ScrollDots
													total={totalPages}
													current={activePage}
												/>
											)}
									</>
								)}

								{/* ── PER-CLASS layout ── */}
								{isPerClass &&
									(() => {
										let globalRowIdx = 0;
										return (
											<div
												style={{
													maxHeight: 760,
													overflowY: "auto",
													scrollbarWidth: "none",
												}}
											>
												{(
													classGroups as {
														cls: RaceClass;
														drivers: Driver[];
													}[]
												).map(
													({
														cls,
														drivers: clsDrivers,
													}) => {
														const limit =
															cls.driverLimit > 0
																? cls.driverLimit
																: clsDrivers.length;
														const shown =
															clsDrivers.slice(
																0,
																limit,
															);
														const leadPos =
															clsDrivers[0]
																?.position ?? 0;
														return (
															<div key={cls.name}>
																<ClassHeader
																	cls={cls}
																	overallLeadPos={
																		leadPos
																	}
																/>
																<AnimatePresence>
																	{shown.map(
																		(
																			d,
																			idx,
																		) => {
																			const ri =
																				globalRowIdx++;
																			return (
																				<motion.div
																					key={
																						d.number
																					}
																					layout
																					variants={
																						TOWER_VARIANTS.row
																					}
																					custom={
																						ri
																					}
																					initial="hidden"
																					animate="visible"
																					exit="exit"
																					transition={{
																						layout: SPRING.row,
																					}}
																				>
																					<TowerRow
																						driver={classDisplayDriver(
																							d,
																							idx +
																								1,
																						)}
																						mode={
																							mode
																						}
																						isTimed={
																							isTimed
																						}
																						onboard={
																							onboardSet?.has(
																								d.code,
																							) ??
																							false
																						}
																					/>
																				</motion.div>
																			);
																		},
																	)}
																</AnimatePresence>
															</div>
														);
													},
												)}
											</div>
										);
									})()}
							</motion.div>
						)}
				</AnimatePresence>
			</motion.div>

			{/* ── Onboard PiP — extends to the right in esc_drivers mode ── */}
			<OnboardPiP driver={pipDriver} />
		</div>
	);
}
