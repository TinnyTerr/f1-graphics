import { AnimatePresence, motion } from "framer-motion";
import { useMemo } from "react";
import { SPRING, TIMING } from "../../../shared/animations";
import type { AppState, Driver, TowerMode } from "../../../shared/types";
import { TRACK_STATUS_ACCENT } from "../../../shared/types";
import { FightGroup } from "./FightGroup";
import { TowerRow } from "./Row";
import { SessionHeader } from "./SessionHeader";

const TOWER_WIDTH = 260;

const MODE_BANNER: Partial<Record<TowerMode, string>> = {
	tyre: "TYRE",
	positions: "POSITIONS",
	pit_stops: "PIT STOPS",
};

function _ColHeader({ mode, isQual }: { mode: TowerMode; isQual: boolean }) {
	if (isQual) return "QUAL";
	if (MODE_BANNER[mode]) return null;
	return mode === "interval" ? "INT" : "GAP";
}

export function TimingTower({ state }: { state: AppState }) {
	const { graphics, drivers, session, trackStatus } = state;
	const mode = graphics.timingTowerMode;
	const isQual = session.type === "qualifying" || session.type === "practice";
	const accent = TRACK_STATUS_ACCENT[trackStatus];

	const sorted = useMemo(
		() => [...drivers].sort((a, b) => a.position - b.position),
		[drivers],
	);

	// Build fight set from drivers with inFight set
	const fightGroups = useMemo(() => {
		const groups = new Map<string, Driver[]>();
		for (const d of sorted) {
			if (d.inFight) {
				const g = groups.get(d.inFight) ?? [];
				g.push(d);
				groups.set(d.inFight, g);
			}
		}
		return groups;
	}, [sorted]);

	// Which codes are in a 2-driver fight (expanded view)
	const expandedFight = useMemo(() => {
		const codes = new Set<string>();
		for (const [, grp] of fightGroups) {
			if (grp.length === 2) {
				for (const d of grp) codes.add(d.code);
			}
		}
		return codes;
	}, [fightGroups]);

	const renderedFights = new Set<string>();

	return (
		<motion.div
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
			<SessionHeader state={state} />

			{/* Column header row */}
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
						textTransform: "uppercase",
					}}
				>
					DRIVER
				</span>
				{mode !== "full_names" && (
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
						{isQual
							? "TIME"
							: MODE_BANNER[mode]
								? MODE_BANNER[mode]
								: mode === "interval"
									? "INT"
									: "GAP"}
					</span>
				)}
			</div>

			{/* Mode banner */}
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
							borderBottom: "1px solid rgba(255,255,255,0.06)",
							overflow: "hidden",
						}}
					>
						<span
							style={{
								fontSize: 9,
								fontWeight: 700,
								color: accent,
								letterSpacing: "0.18em",
								textTransform: "uppercase",
							}}
						>
							{MODE_BANNER[mode]}
						</span>
					</motion.div>
				)}
			</AnimatePresence>

			{/* Driver rows */}
			<div
				style={{
					maxHeight: 760,
					overflowY: "auto",
					scrollbarWidth: "none",
				}}
			>
				<AnimatePresence initial={false}>
					{sorted.map((driver) => {
						const fightId = driver.inFight;

						// Render fight group at the first member
						if (
							fightId &&
							fightGroups.has(fightId) &&
							!renderedFights.has(fightId)
						) {
							renderedFights.add(fightId);
							const grp = fightGroups.get(fightId) ?? [];
							const label =
								grp[grp.length - 1]?.position?.toString() ??
								"?";
							return (
								<motion.div
									key={`fight-${fightId}`}
									layout
									initial={{ opacity: 0 }}
									animate={{ opacity: 1 }}
									exit={{ opacity: 0 }}
									transition={{
										layout: SPRING.row,
										opacity: { duration: 0.22 },
									}}
								>
									<FightGroup label={label} drivers={grp} />
								</motion.div>
							);
						}

						// Skip subsequent members of expanded fight
						if (
							fightId &&
							expandedFight.has(driver.code) &&
							renderedFights.has(fightId)
						) {
							return null;
						}

						return (
							<motion.div
								key={driver.code}
								layout
								initial={{ opacity: 0 }}
								animate={{ opacity: 1 }}
								exit={{ opacity: 0 }}
								transition={{
									layout: SPRING.row,
									opacity: { duration: 0.22 },
								}}
							>
								<TowerRow
									driver={driver}
									mode={mode}
									isQual={isQual}
								/>
							</motion.div>
						);
					})}
				</AnimatePresence>
			</div>
		</motion.div>
	);
}
