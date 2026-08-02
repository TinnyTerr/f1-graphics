import { AnimatePresence, motion } from "framer-motion";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { SPRING } from "../../../shared/animations";
import {
	BORDER_DIM,
	FADED_BG,
	FASTEST_GRAD,
	FLASH_DOWN,
	FLASH_UP,
	GOLD,
	GREEN,
	PURPLE,
	RED,
	ROW_EVEN,
	ROW_ODD,
	TEXT_DIM,
	TEXT_MID,
	TYRE_COLOUR,
	TYRE_LABEL,
} from "../../../shared/colours";
import type { Driver, DriverIdent, TowerMode } from "../../../shared/types";
import { ColourPill, PositionChip } from "../primitives";
import { PenaltyBadge } from "./PenaltyBadge";

export const ROW_HEIGHT = 36;

/** Resolved rating tier for a row — see ClassState.levels. */
export interface LevelBadge {
	short: string;
	color: string;
}

/**
 * Values are right-aligned in a fixed column, so a long one ("+1:02:03.4", or
 * a lap time in a timed session) used to overflow and clip. Step the size down
 * instead of truncating: every character of a gap matters on air.
 */
export function valueFontSize(value: ReactNode, base: number): number {
	if (typeof value !== "string") return base;
	const len = value.length;
	if (len <= 9) return base;
	if (len <= 11) return base - 1;
	return base - 2;
}

/**
 * Car number chip — team-coloured, echoing the number panel on the car itself.
 * Its width is fixed so codes stay aligned down the column whatever the number.
 */
function NumberChip({
	driver,
	faded,
	compact = false,
}: {
	driver: Driver;
	faded: boolean;
	compact?: boolean;
}) {
	const colour = faded ? "#3B3B41" : driver.teamColour;
	return (
		<span
			style={{
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				flexShrink: 0,
				width: compact ? 20 : 24,
				height: compact ? 15 : 17,
				borderRadius: 3,
				background: `${colour}2E`,
				borderLeft: `2px solid ${colour}`,
				color: faded ? TEXT_DIM : "#fff",
				fontSize: compact ? 9 : 10,
				fontWeight: 800,
				lineHeight: 1,
				fontVariantNumeric: "tabular-nums",
				letterSpacing: "-0.02em",
			}}
		>
			{driver.number}
		</span>
	);
}

/** Rating-tier badge (Bronze/Silver/Gold/Platinum and friends). */
function LevelChip({ level, faded }: { level: LevelBadge; faded: boolean }) {
	const colour = faded ? "#3B3B41" : level.color;
	return (
		<span
			style={{
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				flexShrink: 0,
				height: 13,
				padding: "0 4px",
				borderRadius: 2,
				border: `1px solid ${colour}`,
				color: colour,
				fontSize: 8,
				fontWeight: 800,
				lineHeight: 1,
				letterSpacing: "0.08em",
			}}
		>
			{level.short}
		</span>
	);
}

function getInfoValue(
	driver: Driver,
	mode: TowerMode,
	showLapTimes: boolean,
): ReactNode {
	if (
		driver.status === "dnf" ||
		driver.status === "dsq" ||
		driver.status === "dns"
	) {
		return (
			<span
				style={{
					color: TEXT_DIM,
					letterSpacing: "0.04em",
				}}
			>
				{driver.status.toUpperCase()}
			</span>
		);
	}
	if (driver.status === "pit_in" || driver.status === "pit_out") {
		if (mode !== "tyres") {
			return (
				<span
					style={{
						fontWeight: 800,
						fontSize: 10,
						color: GOLD,
						letterSpacing: "0.06em",
					}}
				>
					PIT
				</span>
			);
		}
	}

	// Lap-time sessions replace the value column outright: the order is decided
	// by best lap, so a gap or interval there would mean nothing. Distance-based
	// timed sessions (endurance) fall through to the normal mode.
	if (showLapTimes) return driver.fastestLap ?? driver.lastLap ?? "NO TIME";

	switch (mode) {
		case "gap":
			return driver.gap;
		case "interval":
			return driver.interval;
		case "tyres": {
			if (!driver.tyre)
				return driver.status === "pit_in" ? (
					<span
						style={{
							color: GOLD,
							fontWeight: 800,
							fontSize: 10,
						}}
					>
						PIT
					</span>
				) : (
					"—"
				);
			const col = TYRE_COLOUR[driver.tyre] ?? "#888";
			return (
				<span
					style={{
						display: "flex",
						alignItems: "center",
						justifyContent: "flex-end",
						gap: 4,
					}}
				>
					<span style={{ color: col, fontWeight: 800, fontSize: 10 }}>
						{TYRE_LABEL[driver.tyre]}
					</span>

					<span style={{ color: "#7B7B83", fontSize: 9 }}>
						+{driver.tyreAge}L
					</span>
				</span>
			);
		}
		case "positions": {
			const pg = driver.positionChange ?? 0;
			if (pg === 0) return <span style={{ color: "#52525A" }}>—</span>;
			return (
				<span
					style={{
						color: pg > 0 ? GREEN : RED,
						fontWeight: 800,
					}}
				>
					{pg > 0 ? `+${pg}` : `${pg}`}
				</span>
			);
		}
		case "pitStops":
			return (
				<span style={{ color: TEXT_MID }}>{driver.pitStops ?? 0}</span>
			);
		case "names":
		case "mini_header":
		case "mini_tower":
		case "hidden":
		case "header":
			return null;
		default:
			return driver.gap;
	}
}

function rowStripeColour(driver: Driver, faded: boolean): string {
	if (faded) return "#3B3B41";
	return driver.classColor ?? driver.teamColour;
}

export function TowerRow({
	driver,
	mode,
	showLapTimes = false,
	rowHeight = ROW_HEIGHT,
	onboard = false,
	ident = "code",
	level,
}: {
	driver: Driver;
	mode: TowerMode;
	showLapTimes?: boolean;
	rowHeight?: number;
	onboard?: boolean;
	ident?: DriverIdent;
	level?: LevelBadge;
}) {
	const prevPosRef = useRef(driver.position);
	const [flashDir, setFlashDir] = useState<"up" | "down" | null>(null);

	useEffect(() => {
		if (prevPosRef.current !== driver.position) {
			setFlashDir(driver.position < prevPosRef.current ? "up" : "down");
			const t = setTimeout(() => setFlashDir(null), 700);
			prevPosRef.current = driver.position;
			return () => clearTimeout(t);
		}
	}, [driver.position]);

	const isDnf =
		driver.status === "dnf" ||
		driver.status === "dsq" ||
		driver.status === "dns";
	const isOut = driver.status === "out";
	const isFastest = driver.isFastestLap;
	const isFullName = mode === "names";
	const showTyreBadge = !isFullName && mode !== "tyres" && !!driver.tyre;
	const faded = isDnf || isOut;
	const showNumber = ident === "number" || ident === "both";
	// A number-only row has nothing else to identify the driver by, so the
	// number takes the ident column outright rather than sitting in a chip.
	const numberIsIdent = ident === "number" && !isFullName;

	const baseBg = isFastest
		? FASTEST_GRAD
		: onboard
			? "rgba(64, 52, 10, 0.72)"
			: faded
				? FADED_BG
				: driver.position % 2 === 0
					? ROW_EVEN
					: ROW_ODD;

	// Position-change flash replaces the row background outright.
	const rowBg =
		flashDir === "up"
			? FLASH_UP
			: flashDir === "down"
				? FLASH_DOWN
				: baseBg;

	const infoValue = getInfoValue(driver, mode, showLapTimes);

	const valueColour =
		isFastest && showLapTimes
			? PURPLE
			: faded
				? "#52525A"
				: driver.gap === "LEADER" && mode === "gap"
					? "#fff"
					: "#C4C4CA";

	return (
		<div style={{ position: "relative" }}>
			<motion.div
				layout
				transition={{ layout: SPRING.row }}
				style={{
					display: "flex",
					alignItems: "center",
					gap: 7,
					height: rowHeight,
					maxHeight: rowHeight,
					background: rowBg,
					borderBottom: `1px solid ${BORDER_DIM}`,
					overflow: "hidden",
					flexShrink: 0,
					position: "relative",
					transition: "height 0.25s ease, max-height 0.25s ease",
				}}
			>
				<ColourPill colour={rowStripeColour(driver, faded)} />

				<PositionChip
					position={driver.position}
					faded={faded}
					size={Math.min(22, rowHeight - 8)}
				/>

				{/* Car number — leads the ident block when shown alongside a
				    code or surname */}
				{showNumber && !numberIsIdent && (
					<NumberChip driver={driver} faded={faded} />
				)}

				{/* Driver code, car number or full name */}
				<div
					style={{
						width: isFullName ? (showNumber ? 84 : 106) : 48,
						transition: "width 0.25s ease",
						color: faded ? TEXT_DIM : isFastest ? PURPLE : "#fff",
						fontSize: isFullName ? 11 : 13,
						fontWeight: 700,
						letterSpacing: isFullName ? "0.01em" : "0.06em",
						flexShrink: 0,
						overflow: "hidden",
						whiteSpace: "nowrap",
						textOverflow: "ellipsis",
						fontVariantNumeric: numberIsIdent
							? "tabular-nums"
							: undefined,
					}}
				>
					{isFullName
						? driver.lastName.toUpperCase()
						: numberIsIdent
							? driver.number
							: driver.code}
				</div>

				{/* Rating tier */}
				{level && <LevelChip level={level} faded={faded} />}

				{/* Spacer so fastest lap strip stays right-aligned in names mode */}
				{isFullName && <div style={{ flex: 1 }} />}

				{/* Info value */}
				{!isFullName && (
					<AnimatePresence mode="wait" initial={false}>
						<motion.div
							key={mode}
							initial={{ opacity: 0 }}
							animate={{ opacity: 1 }}
							exit={{ opacity: 0 }}
							transition={{ duration: 0.1 }}
							style={{
								flex: 1,
								color: valueColour,
								fontSize: valueFontSize(infoValue, 11),
								fontWeight:
									driver.gap === "LEADER" || showLapTimes
										? 700
										: 400,
								textAlign: "right",
								paddingRight: showTyreBadge
									? 0
									: isFastest
										? 5
										: 9,
								whiteSpace: "nowrap",
								overflow: "hidden",
								fontVariantNumeric: "tabular-nums",
								letterSpacing: "0.02em",
							}}
						>
							{infoValue}
						</motion.div>
					</AnimatePresence>
				)}

				{/* Penalties — inside the row, so the tower's overflow clip
				    can't swallow them */}
				<PenaltyBadge penalties={driver.penalties} />

				{/* Permanent tyre badge — compound letter in a thin ring */}
				{showTyreBadge && (
					<span
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							flexShrink: 0,
							width: 16,
							height: 16,
							borderRadius: "50%",
							border: `1.5px solid ${TYRE_COLOUR[driver.tyre]}`,
							marginRight: isFastest ? 4 : 7,
							color: TYRE_COLOUR[driver.tyre],
							fontWeight: 800,
							fontSize: 8,
							lineHeight: 1,
						}}
					>
						{TYRE_LABEL[driver.tyre]}
					</span>
				)}

				{/* Fastest lap right strip */}
				{isFastest && (
					<div
						style={{
							width: 3,
							alignSelf: "stretch",
							background: PURPLE,
							flexShrink: 0,
						}}
					/>
				)}

				{/* On-board right strip */}
				{onboard && !isFastest && (
					<div
						style={{
							width: 3,
							alignSelf: "stretch",
							background: GOLD,
							flexShrink: 0,
						}}
					/>
				)}
			</motion.div>
		</div>
	);
}

export function MiniTowerRow({
	driver,
	ident = "code",
	level,
}: {
	driver: Driver;
	ident?: DriverIdent;
	level?: LevelBadge;
}) {
	const isDnf =
		driver.status === "dnf" ||
		driver.status === "dsq" ||
		driver.status === "dns";
	const isOut = driver.status === "out";
	const faded = isDnf || isOut;
	const numberIsIdent = ident === "number";

	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				gap: 6,
				height: ROW_HEIGHT,
				paddingRight: 6,
				background: faded
					? FADED_BG
					: driver.position % 2 === 0
						? ROW_EVEN
						: ROW_ODD,
				borderBottom: `1px solid ${BORDER_DIM}`,
				flexShrink: 0,
			}}
		>
			<ColourPill colour={rowStripeColour(driver, faded)} />
			<PositionChip position={driver.position} faded={faded} />
			{ident === "both" && (
				<NumberChip driver={driver} faded={faded} compact />
			)}
			<div
				style={{
					color: faded ? TEXT_DIM : "#fff",
					fontSize: 13,
					fontWeight: 700,
					letterSpacing: "0.06em",
					fontVariantNumeric: numberIsIdent
						? "tabular-nums"
						: undefined,
				}}
			>
				{numberIsIdent ? driver.number : driver.code}
			</div>
			{/* Tiers only fit alongside a plain code — with a number chip the
			    135px row is already full. */}
			{level && ident !== "both" && (
				<div style={{ marginLeft: "auto", display: "flex" }}>
					<LevelChip level={level} faded={faded} />
				</div>
			)}
		</div>
	);
}
