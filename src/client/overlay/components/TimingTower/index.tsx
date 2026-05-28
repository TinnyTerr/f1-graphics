import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { SPRING, TIMING, TOWER_VARIANTS } from "../../../shared/animations";
import type {
	AppState,
	Driver,
	RaceClass,
	TowerMode,
} from "../../../shared/types";
import { TRACK_STATUS_ACCENT } from "../../../shared/types";
import { FightGroup } from "./FightGroup";
import { TowerRow } from "./Row";
import { SessionHeader } from "./SessionHeader";

const TOWER_WIDTH = 260;
const ROW_H = 35; // row height + 1px margin

const MODE_BANNER: Partial<Record<TowerMode, string>> = {
	tyres: "TYRE",
	positions: "POSITIONS",
	pitStops: "PIT STOPS",
};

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
				gap: 6,
				padding: "4px 8px",
				background: "#111",
				borderTop: "1px solid #1e1e1e",
				borderBottom: `2px solid ${cls.color}`,
			}}
		>
			<div
				style={{
					width: 8,
					height: 8,
					borderRadius: 2,
					background: cls.color,
					flexShrink: 0,
				}}
			/>
			<span
				style={{
					fontSize: 9,
					fontWeight: 800,
					color: cls.color,
					letterSpacing: "0.16em",
					textTransform: "uppercase",
					flex: 1,
				}}
			>
				{cls.name}
			</span>
			<span
				style={{ fontSize: 9, color: "#444", letterSpacing: "0.06em" }}
			>
				P{overallLeadPos}
			</span>
		</div>
	);
}

// ── Column header ─────────────────────────────────────────────────────────────

function ColHeader({
	mode,
	isQual,
	perClass,
}: {
	mode: TowerMode;
	isQual: boolean;
	perClass: boolean;
}) {
	const label = isQual
		? "TIME"
		: perClass
			? mode === "gap"
				? "CL GAP"
				: mode === "interval"
					? "CL INT"
					: (MODE_BANNER[mode] ?? "GAP")
			: MODE_BANNER[mode]
				? null
				: mode === "interval"
					? "INT"
					: "GAP";
	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				padding: "3px 4px",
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
				}}
			>
				DRIVER
			</span>
			{mode !== "names" && label && (
				<span
					style={{
						color: "#555",
						fontSize: 8,
						letterSpacing: "0.14em",
						textAlign: "right",
						minWidth: 58,
					}}
				>
					{label}
				</span>
			)}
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
				padding: "3px 0",
				background: "#0d0d0d",
			}}
		>
			{Array.from({ length: total }).map((_, i) => (
				<div
					key={i}
					style={{
						width: i === current ? 12 : 4,
						height: 3,
						borderRadius: 2,
						background: i === current ? "#fff" : "#333",
						transition: "width 0.2s, background 0.2s",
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
		timingTowerMode: mode,
		timingTowerLayout: layout,
		timingTowerScroll: scrollEnabled,
		timingTowerScrollInterval: scrollInterval,
		timingTowerScrollWindowSize: windowSize,
		timingTowerPinnedRows: pinnedRows,
		timingTowerScrollPage: forcePage,
	} = graphics;

	const isQual = session.type === "qualifying" || session.type === "practice";
	const isPerClass = layout === "per_class";
	const accent = TRACK_STATUS_ACCENT[trackStatus];

	// Sort drivers by position (primary), then gap (secondary for ties)
	const sorted = useMemo(() => {
		const arr = [...drivers];
		arr.sort((a, b) => a.position - b.position || 0);
		return arr;
	}, [drivers]);

	// Apply class filter in mixed mode
	const filtered = useMemo(() => {
		if (!classFilter || isPerClass) return sorted;
		return sorted.filter((d) => d.class === classFilter);
	}, [sorted, classFilter, isPerClass]);

	// Build fight groups (mixed mode only)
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

	// Resolve which page to use
	const activePage = scrollEnabled ? localPage : forcePage;

	// Auto-scroll timer
	const totalDriversForScroll = isPerClass ? 0 : filtered.length; // per_class handles scroll differently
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

	// Sync local page when manual page changes externally
	useEffect(() => {
		if (!scrollEnabled) setLocalPage(forcePage);
	}, [forcePage, scrollEnabled]);

	// Reset to page 0 on layout change
	useEffect(() => {
		setLocalPage(0);
	}, []);

	// Track when the initial tower entrance animation has completed
	const [entered, setEntered] = useState(false);
	useEffect(() => {
		const t = setTimeout(() => setEntered(true), 1500);
		return () => clearTimeout(t);
	}, []);

	// ── Per-class layout ───────────────────────────────────────────────────────

	const classGroups = useMemo(() => {
		if (!isPerClass) return [];

		// Build ordered list of classes (from state.classes, then any extras from drivers)
		const knownOrder = classes.map((c) => c.name);
		const extraClasses = [
			...new Set(sorted.map((d) => d.class).filter(Boolean)),
		] as string[];
		const order = [
			...knownOrder,
			...extraClasses.filter((n) => !knownOrder.includes(n)),
		];

		// Group drivers by class
		const byClass = new Map<string, Driver[]>();
		for (const d of sorted) {
			const cls = d.class ?? "Unknown";
			const arr = byClass.get(cls) ?? [];
			arr.push(d);
			byClass.set(cls, arr);
		}

		// Drivers with no class go into "Unknown" group at the end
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

	// ── Scroll window (mixed mode) ─────────────────────────────────────────────

	const ws = windowSize > 0 ? windowSize : 10;
	const pinnedDrivers = filtered.slice(0, pinnedRows);
	const restDrivers = filtered.slice(pinnedRows);
	const windowStart = activePage * ws;
	const windowedRest =
		scrollEnabled || forcePage > 0
			? restDrivers.slice(windowStart, windowStart + ws)
			: restDrivers;
	const totalPages = Math.max(1, Math.ceil(restDrivers.length / ws));

	// ── Render ────────────────────────────────────────────────────────────────

	// For per-class mode, create display driver with class-relative fields substituted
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
					custom={entered ? null : rowIndex}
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
				custom={entered ? null : rowIndex}
				exit="exit"
				transition={{ layout: SPRING.row }}
			>
				<TowerRow driver={driver} mode={mode} isQual={isQual} />
			</motion.div>
		);
	}

	return (
		<motion.div
			layout
			variants={TOWER_VARIANTS.container}
			initial="hidden"
			animate="visible"
			exit="exit"
			style={{
				width: TOWER_WIDTH,
				fontFamily:
					"'Titillium Web', 'DIN', 'Arial Narrow', Arial, sans-serif",
				borderRadius: 2,
				boxShadow: "0 12px 40px rgba(0,0,0,0.8)",
				background: "#141414",
				border: "1px solid #2a2a2a",
				overflow: "hidden",
			}}
		>
			<motion.div variants={TOWER_VARIANTS.header}>
				<SessionHeader state={state} />
			</motion.div>
			<AnimatePresence>
			{mode !== "header" && mode !== "hidden" && (
				<motion.div
					key="rows"
					initial={{ opacity: 0 }}
					animate={{ opacity: 1 }}
					exit={{ opacity: 0 }}
					transition={{ duration: 0.18 }}
				>
					<ColHeader
						mode={mode}
						isQual={isQual}
						perClass={isPerClass}
					/>

					{/* Mode banner (mixed only) */}
					{!isPerClass && (
						<AnimatePresence>
							{MODE_BANNER[mode] && (
								<motion.div
									key={mode}
									initial={{ opacity: 0, height: 0 }}
									animate={{ opacity: 1, height: 18 }}
									exit={{ opacity: 0, height: 0 }}
									transition={TIMING.fade}
									style={{
										display: "flex",
										alignItems: "center",
										justifyContent: "flex-end",
										paddingRight: 8,
										background: "rgba(255,255,255,0.04)",
										borderBottom:
											"1px solid rgba(255,255,255,0.06)",
										overflow: "hidden",
									}}
								>
									<span
										style={{
											fontSize: 9,
											fontWeight: 700,
											color: accent,
											letterSpacing: "0.18em",
										}}
									>
										{MODE_BANNER[mode]}
									</span>
								</motion.div>
							)}
						</AnimatePresence>
					)}

					{/* ── MIXED layout ── */}
					{!isPerClass && (
						<>
							{/* Pinned rows */}
							<div style={{ flexShrink: 0 }}>
								<AnimatePresence>
									{pinnedDrivers.map((d, i) =>
										renderMixedRow(d, i),
									)}
								</AnimatePresence>
							</div>

							{/* Scrolling window */}
							<div
								style={{
									maxHeight: ROW_H * ws + 4,
									overflow: "hidden",
								}}
							>
								<AnimatePresence>
									{windowedRest.map((d, i) =>
										renderMixedRow(d, pinnedDrivers.length + i),
									)}
								</AnimatePresence>
							</div>

							{/* Scroll dots */}
							{(scrollEnabled || forcePage > 0) && (
								<ScrollDots
									total={totalPages}
									current={activePage}
								/>
							)}
						</>
					)}

					{/* ── PER-CLASS layout ── */}
					{isPerClass && (() => {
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
								).map(({ cls, drivers: clsDrivers }) => {
									const limit =
										cls.driverLimit > 0
											? cls.driverLimit
											: clsDrivers.length;
									const shown = clsDrivers.slice(0, limit);
									const leadPos = clsDrivers[0]?.position ?? 0;
									return (
										<div key={cls.name}>
											<ClassHeader
												cls={cls}
												overallLeadPos={leadPos}
											/>
											<AnimatePresence>
												{shown.map((d, idx) => {
													const ri = globalRowIdx++;
													return (
														<motion.div
															key={d.number}
															layout
															variants={TOWER_VARIANTS.row}
															custom={entered ? null : ri}
															exit="exit"
															transition={{ layout: SPRING.row }}
														>
															<TowerRow
																driver={classDisplayDriver(
																	d,
																	idx + 1,
																)}
																mode={mode}
																isQual={isQual}
															/>
														</motion.div>
													);
												})}
											</AnimatePresence>
										</div>
									);
								})}
							</div>
						);
					})()}
				</motion.div>
			)}
			</AnimatePresence>
		</motion.div>
	);
}
