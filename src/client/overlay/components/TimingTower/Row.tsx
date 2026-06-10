import { AnimatePresence, motion } from "framer-motion";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { SPRING } from "../../../shared/animations";
import {
	BORDER_DIM,
	FASTEST_GRAD,
	GOLD,
	GREEN,
	PURPLE,
	RED,
	ROW_ALT,
	TYRE_COLOUR,
	TYRE_LABEL,
} from "../../../shared/colours";
import type { Driver, TowerMode } from "../../../shared/types";
import { PenaltyBadge } from "./PenaltyBadge";

export const ROW_HEIGHT = 36;

function getInfoValue(
	driver: Driver,
	mode: TowerMode,
	isTimed: boolean,
): ReactNode {
	if (
		driver.status === "dnf" ||
		driver.status === "dsq" ||
		driver.status === "dns"
	) {
		return (
			<span
				style={{
					color: "rgba(255,255,255,0.3)",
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

	if (isTimed) return driver.fastestLap ?? driver.lastLap ?? "NO TIME";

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
					{!driver.tyreIsNew && (
						<span
							style={{
								color: "rgba(255,255,255,0.28)",
								fontSize: 9,
							}}
						>
							U
						</span>
					)}
					<span
						style={{ color: "rgba(255,255,255,0.45)", fontSize: 9 }}
					>
						+{driver.tyreAge}L
					</span>
				</span>
			);
		}
		case "positions": {
			const pg = driver.positionChange ?? 0;
			if (pg === 0)
				return (
					<span style={{ color: "rgba(255,255,255,0.28)" }}>—</span>
				);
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
				<span style={{ color: "rgba(255,255,255,0.6)" }}>
					{driver.pitStops ?? 0}
				</span>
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

/** Position chip — white box for the leader, subtle box for the rest */
function PositionChip({
	position,
	faded,
	size = 22,
}: {
	position: number;
	faded: boolean;
	size?: number;
}) {
	const isLeader = position === 1 && !faded;
	return (
		<div
			style={{
				width: size,
				height: size,
				borderRadius: 4,
				flexShrink: 0,
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				background: isLeader ? "#fff" : "rgba(255,255,255,0.08)",
				color: isLeader
					? "#0a0a10"
					: faded
						? "rgba(255,255,255,0.3)"
						: "#fff",
				fontSize: 13,
				fontWeight: 800,
				letterSpacing: "-0.03em",
				fontVariantNumeric: "tabular-nums",
			}}
		>
			{position}
		</div>
	);
}

/** Inset rounded team-colour pill */
function TeamPill({ colour }: { colour: string }) {
	return (
		<div
			style={{
				width: 4,
				alignSelf: "stretch",
				margin: "5px 0 5px 5px",
				borderRadius: 2,
				background: colour,
				flexShrink: 0,
			}}
		/>
	);
}

export function TowerRow({
	driver,
	mode,
	isTimed = false,
	rowHeight = ROW_HEIGHT,
	onboard = false,
}: {
	driver: Driver;
	mode: TowerMode;
	isTimed?: boolean;
	rowHeight?: number;
	onboard?: boolean;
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

	const flashOverlay =
		flashDir === "up"
			? "rgba(0,200,80,0.16)"
			: flashDir === "down"
				? "rgba(220,0,0,0.16)"
				: null;

	const rowBg = isFastest
		? FASTEST_GRAD
		: onboard
			? "rgba(255,200,0,0.07)"
			: faded
				? "rgba(10,10,14,0.55)"
				: driver.position % 2 === 0
					? ROW_ALT
					: "transparent";

	const infoValue = getInfoValue(driver, mode, isTimed);

	const valueColour =
		isFastest && isTimed
			? PURPLE
			: faded
				? "rgba(255,255,255,0.28)"
				: driver.gap === "LEADER" && mode === "gap"
					? "#fff"
					: "rgba(255,255,255,0.72)";

	const teamCol = faded ? "rgba(255,255,255,0.2)" : driver.teamColour;

	return (
		<div style={{ position: "relative" }}>
			<motion.div
				layout
				layoutId={`row-${driver.number}`}
				transition={{ layout: SPRING.row }}
				style={{
					display: "flex",
					alignItems: "center",
					gap: 7,
					height: rowHeight,
					maxHeight: rowHeight,
					background: rowBg,
					borderBottom: `1px solid ${BORDER_DIM}`,
					opacity: faded ? 0.6 : 1,
					overflow: "hidden",
					flexShrink: 0,
					position: "relative",
					transition: "height 0.25s ease, max-height 0.25s ease",
				}}
			>
				{/* Flash overlay */}
				{flashOverlay && (
					<div
						style={{
							position: "absolute",
							inset: 0,
							background: flashOverlay,
							pointerEvents: "none",
						}}
					/>
				)}

				<TeamPill colour={teamCol} />

				<PositionChip
					position={driver.position}
					faded={faded}
					size={Math.min(22, rowHeight - 8)}
				/>

				{/* Driver code or full name */}
				<div
					style={{
						width: isFullName ? 106 : 48,
						color: faded
							? "rgba(255,255,255,0.4)"
							: isFastest
								? PURPLE
								: "#fff",
						fontSize: isFullName ? 11 : 13,
						fontWeight: 700,
						letterSpacing: isFullName ? "0.01em" : "0.06em",
						flexShrink: 0,
						overflow: "hidden",
						whiteSpace: "nowrap",
						textOverflow: "ellipsis",
					}}
				>
					{isFullName ? driver.lastName.toUpperCase() : driver.code}
				</div>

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
								fontSize: 11,
								fontWeight:
									driver.gap === "LEADER" || isTimed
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

			{/* Penalty badges */}
			{driver.penalties
				.filter((p) => p.active)
				.map((p) => (
					<PenaltyBadge key={p.type} penalty={p} />
				))}
		</div>
	);
}

export function MiniTowerRow({ driver }: { driver: Driver }) {
	const isDnf =
		driver.status === "dnf" ||
		driver.status === "dsq" ||
		driver.status === "dns";
	const isOut = driver.status === "out";
	const faded = isDnf || isOut;
	const teamCol = faded ? "rgba(255,255,255,0.2)" : driver.teamColour;

	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				gap: 7,
				height: ROW_HEIGHT,
				background:
					driver.position % 2 === 0 ? ROW_ALT : "transparent",
				borderBottom: `1px solid ${BORDER_DIM}`,
				opacity: faded ? 0.6 : 1,
				flexShrink: 0,
			}}
		>
			<TeamPill colour={teamCol} />
			<PositionChip position={driver.position} faded={faded} />
			<div
				style={{
					color: faded ? "rgba(255,255,255,0.4)" : "#fff",
					fontSize: 13,
					fontWeight: 700,
					letterSpacing: "0.06em",
				}}
			>
				{driver.code}
			</div>
		</div>
	);
}
