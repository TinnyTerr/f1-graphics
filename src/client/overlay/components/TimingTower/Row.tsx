import { AnimatePresence, motion } from "framer-motion";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { SPRING } from "../../../shared/animations";
import {
	BORDER_DIM,
	PURPLE,
	SURFACE_DEEP,
	TYRE_COLOUR,
	TYRE_LABEL,
} from "../../../shared/colours";
import type { Driver, TowerMode } from "../../../shared/types";
import { PenaltyBadge } from "./PenaltyBadge";

export const ROW_HEIGHT = 36;
const FASTEST_BG = "rgba(30,0,50,0.97)";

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
						color: "#FFD700",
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
							color: "#FFD700",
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
						color: pg > 0 ? "#00C853" : "#FF3B30",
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

export function TowerRow({
	driver,
	mode,
	isTimed = false,
}: {
	driver: Driver;
	mode: TowerMode;
	isTimed?: boolean;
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
			? "rgba(0,200,80,0.14)"
			: flashDir === "down"
				? "rgba(220,0,0,0.14)"
				: null;

	const rowBg = isFastest
		? FASTEST_BG
		: faded
			? "rgba(10,10,14,0.70)"
			: SURFACE_DEEP;

	const infoValue = getInfoValue(driver, mode, isTimed);

	const valueColour =
		isFastest && isTimed
			? PURPLE
			: faded
				? "rgba(255,255,255,0.28)"
				: driver.gap === "LEADER" && mode === "gap"
					? "#fff"
					: "rgba(255,255,255,0.7)";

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
					height: ROW_HEIGHT,
					background: rowBg,
					borderLeft: `5px solid ${teamCol}`,
					borderBottom: `1px solid ${BORDER_DIM}`,
					opacity: faded ? 0.6 : 1,
					overflow: "hidden",
					flexShrink: 0,
					position: "relative",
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

				{/* Fastest lap left glow strip (inner) */}
				{isFastest && (
					<div
						style={{
							position: "absolute",
							left: 0,
							top: 0,
							bottom: 0,
							width: 40,
							background: `linear-gradient(to right, ${PURPLE}28, transparent)`,
							pointerEvents: "none",
						}}
					/>
				)}

				{/* Position */}
				<div
					style={{
						width: 30,
						textAlign: "center",
						color: faded ? "rgba(255,255,255,0.3)" : "#fff",
						fontSize: 14,
						fontWeight: 800,
						flexShrink: 0,
						letterSpacing: "-0.03em",
					}}
				>
					{driver.position}
				</div>

				{/* Driver code or full name */}
				<div
					style={{
						width: isFullName ? 106 : 52,
						color: faded
							? "rgba(255,255,255,0.4)"
							: isFastest
								? PURPLE
								: "#fff",
						fontSize: isFullName ? 11 : 13,
						fontWeight: 700,
						letterSpacing: isFullName ? "0.01em" : "0.05em",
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
									? 2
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

				{/* Permanent tyre badge */}
				{showTyreBadge && (
					<span
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							flexShrink: 0,
							width: 18,
							paddingRight: isFastest ? 0 : 5,
						}}
					>
						<span
							style={{
								color: TYRE_COLOUR[driver.tyre],
								fontWeight: 800,
								fontSize: 9,
							}}
						>
							{TYRE_LABEL[driver.tyre]}
						</span>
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
				height: ROW_HEIGHT,
				background: SURFACE_DEEP,
				borderLeft: `5px solid ${teamCol}`,
				borderBottom: `1px solid ${BORDER_DIM}`,
				opacity: faded ? 0.6 : 1,
				flexShrink: 0,
			}}
		>
			<div
				style={{
					width: 30,
					textAlign: "center",
					color: faded ? "rgba(255,255,255,0.3)" : "#fff",
					fontSize: 14,
					fontWeight: 800,
					flexShrink: 0,
					letterSpacing: "-0.03em",
				}}
			>
				{driver.position}
			</div>
			<div
				style={{
					color: faded ? "rgba(255,255,255,0.4)" : "#fff",
					fontSize: 13,
					fontWeight: 700,
					letterSpacing: "0.05em",
				}}
			>
				{driver.code}
			</div>
		</div>
	);
}
