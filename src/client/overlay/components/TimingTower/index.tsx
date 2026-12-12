import { AnimatePresence, motion } from "framer-motion";
import {
	memo,
	type ReactNode,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { SPRING, TIMING } from "../../../shared/animations";
import {
	BORDER_DIM,
	BORDER_MID,
	FONT_BROADCAST,
	RADIUS_OUTER,
	SURFACE_DEEP,
	SURFACE_GRAD,
	SURFACE_RAISED,
	TEXT_DIM,
} from "../../../shared/colours";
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
import { TRACK_STATUS_ACCENT } from "../../../shared/types";
import { FightGroup } from "./FightGroup";
import { OnboardPiP } from "./OnboardPiP";
import { type LevelBadge, MiniTowerRow, ROW_HEIGHT, TowerRow } from "./Row";
import { SessionHeader } from "./SessionHeader";

const TOWER_WIDTH = 280;
const MINI_TOWER_WIDTH = 135;
const MAX_VISIBLE_ROWS = 20;

// Fixed so the grouped-list clip height below can be worked out arithmetically
// rather than measured; GroupHeader pins itself to it.
const GROUP_HEADER_HEIGHT = 27;

// Grouped layouts don't page-scroll, so a long field is simply clipped. The
// overlay canvas is a fixed 1920×1080 and App.tsx pins the tower at top: 80,
// so the budget for the list is what is left once the tallest the session
// header ever reaches (accent bar + main row + flag strip ≈ 87) and a bottom
// safe margin are taken out.
const CANVAS_HEIGHT = 1080;
const TOWER_TOP = 80;
const TOWER_BOTTOM_MARGIN = 24;
const SESSION_HEADER_MAX_HEIGHT = 100;
const GROUPED_HEIGHT_BUDGET =
	CANVAS_HEIGHT - TOWER_TOP - SESSION_HEADER_MAX_HEIGHT - TOWER_BOTTOM_MARGIN;

const WIDTH_TWEEN = {
	duration: 0.32,
	ease: [0.33, 0, 0.15, 1] as const,
};
const CONTENT_FADE = { duration: 0.22, ease: "easeInOut" as const };
const COLLAPSE = { duration: 0.25, ease: "easeOut" as const };

function isMiniMode(m: TowerMode): boolean {
	return m === "mini_header" || m === "mini_tower";
}

const TRANSIENT_STATUSES = new Set(["green", "chequered"]);

// Tracks flag-strip visibility here (rather than inside SessionHeader) so it
// survives the mini/full header remount below — otherwise every mode change
// remounted SessionHeader and replayed the green-flag reveal.
//
// A local yellow used to be suppressed outright, which meant the single status
// operators reach for most never appeared on the tower at all. It now shows
// like every other flag, with graphics.tower.showLocalYellow to opt out on
// feeds where sector yellows flicker.
function useFlagVisible(
	trackStatus: TrackStatus,
	showLocalYellow: boolean,
): boolean {
	const [flagVisible, setFlagVisible] = useState(false);

	useEffect(() => {
		if (trackStatus === "yellow" && !showLocalYellow) {
			setFlagVisible(false);
			return;
		}
		if (trackStatus === "green") {
			setFlagVisible(true);
			const t = setTimeout(() => setFlagVisible(false), 3000);
			return () => clearTimeout(t);
		}
		setFlagVisible(!TRANSIENT_STATUSES.has(trackStatus));
	}, [trackStatus, showLocalYellow]);

	return flagVisible;
}

const MODE_BANNER: Partial<Record<TowerMode, string>> = {
	tyres: "TYRE",
	positions: "POSITIONS",
	pitStops: "PIT STOPS",
};

// Re-map a driver for class-relative display: class position and class gaps
// replace the overall ones.
function classDisplayDriver(d: Driver, classPos: number): Driver {
	return {
		...d,
		position: classPos,
		gap: d.classGap ?? d.gap,
		interval: d.classInterval ?? d.interval,
	};
}

// Level groups renumber positions but keep the overall gaps: a rating tier is
// not a competitive group of its own, so "gap to the tier leader" would be a
// number nobody is racing for.
function rankedDriver(d: Driver, pos: number): Driver {
	return { ...d, position: pos };
}

// "1:23.456" / "23.456" / "1:02:03.4" → seconds. NaN if unparsable.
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

// Subtracting the keys breaks down when both are Infinity (NaN comparator →
// the engine keeps the original order), so compare and fall back to position.
function byKeyThenPosition(key: (d: Driver) => number) {
	return (a: Driver, b: Driver): number => {
		const ka = key(a);
		const kb = key(b);
		if (ka !== kb) return ka < kb ? -1 : 1;
		return a.position - b.position;
	};
}

// ── Group header strip (classes and rating tiers) ─────────────────────────────

function GroupHeader({
	label,
	colour,
	note,
}: {
	label: string;
	colour: string;
	note: string;
}) {
	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				gap: 7,
				padding: "5px 10px",
				height: GROUP_HEADER_HEIGHT,
				boxSizing: "border-box",
				background: SURFACE_RAISED,
				borderTop: `1px solid ${BORDER_DIM}`,
				borderBottom: `2px solid ${colour}`,
			}}
		>
			<div
				style={{
					width: 3,
					height: 14,
					borderRadius: 1,
					background: colour,
					flexShrink: 0,
				}}
			/>
			<span
				style={{
					fontSize: 9,
					fontWeight: 800,
					color: colour,
					letterSpacing: "0.18em",
					textTransform: "uppercase",
					flex: 1,
					overflow: "hidden",
					whiteSpace: "nowrap",
					textOverflow: "ellipsis",
				}}
			>
				{label}
			</span>
			<span
				style={{
					fontSize: 9,
					color: TEXT_DIM,
					letterSpacing: "0.06em",
					flexShrink: 0,
				}}
			>
				{note}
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
						borderRadius: 0,
						background: i === current ? "#fff" : "#3A3A42",
						transition: "width 0.25s, background 0.25s",
					}}
				/>
			))}
		</div>
	);
}

// ── Persistent row slot ───────────────────────────────────────────────────────
//
// Every driver in AppState gets exactly one DriverSlot, keyed by code, for the
// lifetime of the tower. A slot is NEVER unmounted by mode, layout, filter,
// scroll or fight changes — it only collapses (height → 0, opacity → 0) when
// its driver shouldn't be on screen. This keeps row-local state (position
// flashes, transitions) stable and eliminates the mount/unmount churn that
// caused rows to vanish or duplicate.

interface DriverSlotProps {
	driver: Driver;
	visible: boolean;
	mini: boolean;
	mode: TowerMode;
	showLapTimes: boolean;
	onboard: boolean;
	ident: DriverIdent;
	level?: LevelBadge;
}

function sameDriverRow(a: Driver, b: Driver): boolean {
	if (a === b) return true;
	return (
		a.position === b.position &&
		a.code === b.code &&
		a.number === b.number &&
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
		a.drs === b.drs &&
		a.penalties.length === b.penalties.length
	);
}

const DriverSlot = memo(
	function DriverSlot({
		driver,
		visible,
		mini,
		mode,
		showLapTimes,
		onboard,
		ident,
		level,
	}: DriverSlotProps) {
		return (
			<motion.div
				layout={visible ? "position" : false}
				initial={false}
				animate={{
					height: visible ? ROW_HEIGHT : 0,
					opacity: visible ? 1 : 0,
				}}
				transition={{
					layout: SPRING.row,
					height: COLLAPSE,
					opacity: COLLAPSE,
				}}
				style={{
					overflow: "hidden",
					position: "relative",
					pointerEvents: visible ? "auto" : "none",
				}}
			>
				{mini ? (
					<MiniTowerRow driver={driver} ident={ident} level={level} />
				) : (
					<TowerRow
						driver={driver}
						mode={mode}
						showLapTimes={showLapTimes}
						onboard={onboard}
						ident={ident}
						level={level}
					/>
				)}
			</motion.div>
		);
	},
	(prev, next) =>
		prev.visible === next.visible &&
		prev.mini === next.mini &&
		prev.mode === next.mode &&
		prev.showLapTimes === next.showLapTimes &&
		prev.onboard === next.onboard &&
		prev.ident === next.ident &&
		prev.level?.short === next.level?.short &&
		prev.level?.color === next.level?.color &&
		sameDriverRow(prev.driver, next.driver),
);

// Decorative blocks (class headers, fight groups) between the persistent
// driver slots. Unlike driver rows these are stateless and may mount/unmount,
// but they always slide open/closed rather than popping.
function Furniture({ children }: { children: ReactNode }) {
	return (
		<motion.div
			layout
			initial={{ height: 0, opacity: 0 }}
			animate={{ height: "auto", opacity: 1 }}
			exit={{ height: 0, opacity: 0 }}
			transition={{
				layout: SPRING.row,
				height: COLLAPSE,
				opacity: COLLAPSE,
			}}
			style={{ overflow: "hidden" }}
		>
			{children}
		</motion.div>
	);
}

type TowerEntry =
	| { kind: "driver"; key: string; driver: Driver; visible: boolean }
	| { kind: "furniture"; key: string; node: ReactNode };

// ── Main component ────────────────────────────────────────────────────────────

export function TimingTower({ state }: { state: AppState }) {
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

	// Hidden fades out at the App level — keep rendering the last visible mode
	// so the panel doesn't resize or swap content on the way out.
	const lastVisibleModeRef = useRef<TowerMode>(
		rawMode === "hidden" ? "gap" : rawMode,
	);
	if (rawMode !== "hidden") lastVisibleModeRef.current = rawMode;
	const mode = rawMode === "hidden" ? lastVisibleModeRef.current : rawMode;

	// Ranking mode is independent of whether the session ends on laps or a
	// countdown clock: lap-time ranking sorts by best lap and displays lap
	// times (practice/qualifying); distance ranking sorts by track position
	// and displays the chosen mode column (races, including timed endurance).
	const byLapTime = ranking === "laptime";

	// A filter is itself a grouping decision. Isolating GT3 should look exactly
	// like the per-class tower with every other class dropped — header strip,
	// class positions, class gaps — not a bare renumbered list that gives no
	// clue on air what is being shown. Same for a rating tier. An explicitly
	// chosen layout still wins, so per_level + a class filter stays per_level.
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
	const accent = TRACK_STATUS_ACCENT[trackStatus];
	const flagVisible = useFlagVisible(trackStatus, showLocalYellow ?? true);

	// Rating tiers, resolved once per render. A driver's own levelColor (set by
	// a connector) wins over the definition so feeds that carry their own tier
	// colours don't need the operator to re-enter them.
	const levelDefs = useMemo(() => {
		const map = new Map<string, DriverLevel>();
		for (const l of levels ?? []) map.set(l.name.toLowerCase(), l);
		return map;
	}, [levels]);

	const levelBadge = useMemo(() => {
		return (d: Driver): LevelBadge | undefined => {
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

	// Both filters apply in every layout — an operator who isolates GT3 or the
	// Bronze tier means it whether or not the tower is grouped.
	const inScope = useMemo(() => {
		let arr = sorted;
		if (classFilter) arr = arr.filter((d) => d.class === classFilter);
		if (levelFilter) arr = arr.filter((d) => d.level === levelFilter);
		return arr;
	}, [sorted, classFilter, levelFilter]);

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
		// Only groups with 2+ drivers collapse into a fight block.
		for (const [id, grp] of groups) {
			if (grp.length < 2) groups.delete(id);
		}
		return groups;
	}, [inScope, isGrouped, isMini]);

	// ── Scroll state ───────────────────────────────────────────────────────────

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

	// ── Per-class grouping ─────────────────────────────────────────────────────

	const classGroups = useMemo(() => {
		if (!isPerClass) return [];

		const knownOrder = classes.map((c) => c.name);
		const extraClasses = [
			...new Set(inScope.map((d) => d.class).filter(Boolean)),
		] as string[];
		const order = [
			...knownOrder,
			...extraClasses.filter((n) => !knownOrder.includes(n)),
		];

		const byClass = new Map<string, Driver[]>();
		for (const d of inScope) {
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
	}, [isPerClass, inScope, classes]);

	// ── Per-level grouping ─────────────────────────────────────────────────────
	//
	// Tiers are ordered by the operator's list (Platinum → Bronze, typically),
	// with anything the feed reports but the list doesn't know appended after.

	const levelGroups = useMemo(() => {
		if (!isPerLevel) return [];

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

		const result: { level: DriverLevel; drivers: Driver[] }[] = [];
		for (const name of order) {
			const grp = byLevel.get(name.toLowerCase());
			if (!grp || grp.length === 0) continue;
			const def = defs.find(
				(l) => l.name.toLowerCase() === name.toLowerCase(),
			) ?? {
				name,
				short: name.slice(0, 3).toUpperCase(),
				color: "#8A8A93",
			};
			result.push({ level: def, drivers: grp });
		}
		const rest = byLevel.get("unclassified");
		if (rest && rest.length > 0) {
			result.push({
				level: { name: "Unclassified", short: "—", color: "#666" },
				drivers: rest,
			});
		}
		return result;
	}, [isPerLevel, inScope, levels]);

	// ── On Board highlight — tower layout stays untouched ────────────────────

	const onboardSet = useMemo(
		() => (escActive ? new Set(escDrivers) : null),
		[escActive, escDrivers],
	);

	// ── Scroll window ─────────────────────────────────────────────────────────
	// Always paginate to at most MAX_VISIBLE_ROWS (20) so large endurance grids
	// never spill off the 1080p canvas. ScrollDots hides itself automatically
	// when everything fits on a single page (totalPages <= 1).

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

	const rowsVisible = mode !== "header" && mode !== "mini_header";
	const pipDriver =
		rowsVisible && escPiPDriver
			? drivers.find((d) => d.code === escPiPDriver)
			: undefined;

	// ── Build the entry list ──────────────────────────────────────────────────
	//
	// Invariant: EVERY driver in AppState appears exactly once as a driver
	// entry, whatever the mode/layout/filter. Off-screen drivers keep their
	// slot with visible=false. Only furniture (class headers, fight blocks)
	// comes and goes.

	const entries: TowerEntry[] = [];
	const placedDrivers = new Set<Driver>();
	const usedKeys = new Set<string>();
	const uniqueKey = (d: Driver): string => {
		if (!usedKeys.has(d.code)) {
			usedKeys.add(d.code);
			return d.code;
		}
		const withNum = `${d.code}#${d.number}`;
		if (!usedKeys.has(withNum)) {
			usedKeys.add(withNum);
			return withNum;
		}
		let n = 2;
		while (usedKeys.has(`${d.code}#${n}`)) n++;
		const k = `${d.code}#${n}`;
		usedKeys.add(k);
		return k;
	};

	if (isPerClass) {
		for (const { cls, drivers: clsDrivers } of classGroups) {
			entries.push({
				kind: "furniture",
				key: `cls-${cls.name}`,
				node: (
					<GroupHeader
						label={cls.name}
						colour={cls.color}
						note={`P${clsDrivers[0]?.position ?? 0}`}
					/>
				),
			});
			const limit =
				cls.driverLimit > 0 ? cls.driverLimit : clsDrivers.length;
			clsDrivers.forEach((d, idx) => {
				placedDrivers.add(d);
				entries.push({
					kind: "driver",
					key: uniqueKey(d),
					driver: classDisplayDriver(d, idx + 1),
					visible: idx < limit,
				});
			});
		}
	} else if (isPerLevel) {
		for (const { level, drivers: lvlDrivers } of levelGroups) {
			entries.push({
				kind: "furniture",
				key: `lvl-${level.name}`,
				node: (
					<GroupHeader
						label={level.name}
						colour={level.color}
						note={`${lvlDrivers.length} CAR${lvlDrivers.length === 1 ? "" : "S"}`}
					/>
				),
			});
			lvlDrivers.forEach((d, idx) => {
				placedDrivers.add(d);
				entries.push({
					kind: "driver",
					key: uniqueKey(d),
					driver: rankedDriver(d, d.levelPosition ?? idx + 1),
					visible: true,
				});
			});
		}
	} else {
		const visibleDrivers = new Set<Driver>([
			...inScope.slice(0, effectivePinned),
			...windowedRest,
		]);
		const renderedFights = new Set<string>();
		const hiddenByFight = new Set<Driver>();

		for (let idx = 0; idx < inScope.length; idx++) {
			const d = inScope[idx];
			if (!d) continue;
			const fightId = d.inFight;
			if (
				fightId &&
				fightGroups.has(fightId) &&
				!renderedFights.has(fightId)
			) {
				const grp = fightGroups.get(fightId) ?? [];
				if (grp.some((m) => visibleDrivers.has(m))) {
					renderedFights.add(fightId);
					const label = `P${grp[0]?.position ?? "?"}`;
					entries.push({
						kind: "furniture",
						key: `fight-${fightId}`,
						node: <FightGroup label={label} drivers={grp} />,
					});
					for (const m of grp) hiddenByFight.add(m);
				}
			}
			placedDrivers.add(d);
			entries.push({
				kind: "driver",
				key: uniqueKey(d),
				driver: byLapTime ? rankedDriver(d, idx + 1) : d,
				visible: visibleDrivers.has(d) && !hiddenByFight.has(d),
			});
		}
	}

	// Drivers excluded by the class filter still keep their (hidden) slot.
	for (const d of sorted) {
		if (!placedDrivers.has(d)) {
			entries.push({
				kind: "driver",
				key: uniqueKey(d),
				driver: d,
				visible: false,
			});
		}
	}

	// Clip any overflowing list cleanly on a row boundary rather than letting
	// the 1080p canvas slice the last row in half (e.g. a 43-car endurance grid
	// with scroll turned off).
	let listMaxHeight: number | undefined;
	{
		let used = 0;
		let lastRowEnd = 0;
		let overflowed = false;
		for (const e of entries) {
			const h =
				e.kind === "furniture"
					? GROUP_HEADER_HEIGHT
					: e.visible
						? ROW_HEIGHT
						: 0;
			if (used + h > GROUPED_HEIGHT_BUDGET) {
				overflowed = true;
				break;
			}
			used += h;
			if (e.kind === "driver" && e.visible) lastRowEnd = used;
		}
		if (isGrouped || overflowed) listMaxHeight = lastRowEnd;
	}

	// The mini tower is sized to "chip + code" and nothing else, so anything
	// extra on the row has to buy its own width rather than squeeze the code.
	// Note MiniTowerRow omits LevelChip when driverIdent === "both".
	const miniExtra =
		(driverIdent === "both" ? 26 : 0) +
		(showLevels && driverIdent !== "both" ? 34 : 0);
	const towerWidth = isMini ? MINI_TOWER_WIDTH + miniExtra : TOWER_WIDTH;

	// ── Render ────────────────────────────────────────────────────────────────

	return (
		<div style={{ display: "flex", alignItems: "flex-start" }}>
			<motion.div
				initial={false}
				animate={{ width: towerWidth }}
				transition={{ width: WIDTH_TWEEN }}
				style={{
					fontFamily: FONT_BROADCAST,
					borderRadius: RADIUS_OUTER,
					background: SURFACE_GRAD,
					border: `1px solid ${BORDER_MID}`,
					overflow: "hidden",
					position: "relative",
					isolation: "isolate",
				}}
			>
				{/* Header crossfades between mini and full while the panel
				    resizes; row slots below persist through every change. */}
				<AnimatePresence mode="popLayout" initial={false}>
					<motion.div
						key={isMini ? "mini" : "full"}
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={{ opacity: 0 }}
						transition={CONTENT_FADE}
						style={{ width: towerWidth }}
					>
						<SessionHeader
							state={state}
							mini={isMini}
							flagVisible={flagVisible}
						/>
					</motion.div>
				</AnimatePresence>

				{/* Rows container — always mounted; collapses in header-only
				    modes instead of unmounting the rows. */}
				<motion.div
					initial={false}
					animate={{
						height: rowsVisible ? "auto" : 0,
						opacity: rowsVisible ? 1 : 0,
					}}
					transition={{ duration: 0.22, ease: "easeOut" }}
					style={{ overflow: "hidden", width: towerWidth }}
				>
					{/* Mode banner (mixed full tower only) */}
					<AnimatePresence>
						{!isGrouped && !isMini && MODE_BANNER[mode] && (
							<motion.div
								key="banner"
								initial={{ opacity: 0, height: 0 }}
								animate={{ opacity: 1, height: 20 }}
								exit={{ opacity: 0, height: 0 }}
								transition={TIMING.fade}
								style={{
									display: "flex",
									alignItems: "center",
									justifyContent: "flex-end",
									paddingRight: 9,
									background: SURFACE_RAISED,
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
										transition={{ duration: 0.15 }}
										style={{
											fontSize: 8,
											fontWeight: 800,
											color: accent,
											letterSpacing: "0.22em",
											textTransform: "uppercase",
										}}
									>
										{MODE_BANNER[mode]}
									</motion.span>
								</AnimatePresence>
							</motion.div>
						)}
					</AnimatePresence>

					{/* One persistent slot per driver + interleaved furniture.
					    Same container for both layouts — switching layout
					    reorders the keyed slots, it never remounts them. */}
					<div
						style={
							listMaxHeight === undefined
								? undefined
								: {
										maxHeight: listMaxHeight,
										overflowY: "hidden",
									}
						}
					>
						<AnimatePresence initial={false}>
							{entries.map((e) =>
								e.kind === "driver" ? (
									<DriverSlot
										key={e.key}
										driver={e.driver}
										visible={e.visible}
										mini={isMini}
										mode={mode}
										showLapTimes={byLapTime}
										onboard={
											onboardSet?.has(e.driver.code) ??
											false
										}
										ident={driverIdent ?? "code"}
										level={levelBadge(e.driver)}
									/>
								) : (
									<Furniture key={e.key}>{e.node}</Furniture>
								),
							)}
						</AnimatePresence>
					</div>

					{!isGrouped && !isMini && (
						<ScrollDots total={totalPages} current={activePage} />
					)}
				</motion.div>
			</motion.div>

			{/* ── Onboard PiP — extends to the right in esc_drivers mode ── */}
			<OnboardPiP driver={pipDriver} />
		</div>
	);
}
