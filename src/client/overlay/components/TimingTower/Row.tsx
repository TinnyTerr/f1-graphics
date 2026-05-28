import { AnimatePresence, motion } from "framer-motion";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { SPRING } from "../../../shared/animations";
import { PURPLE, TYRE_COLOUR, TYRE_LABEL } from "../../../shared/colours";
import type { Driver, TowerMode } from "../../../shared/types";
import { MiniSectorBars } from "./MiniSectorBars";
import { PenaltyBadge } from "./PenaltyBadge";

const ROW_HEIGHT = 34;

function getInfoValue(
	driver: Driver,
	mode: TowerMode,
	isQual: boolean,
): ReactNode {
	if (
		driver.status === "dnf" ||
		driver.status === "dsq" ||
		driver.status === "dns"
	) {
		return (
			<span style={{ color: "#666" }}>{driver.status.toUpperCase()}</span>
		);
	}
	if (driver.status === "pit_in" || driver.status === "pit_out") {
		if (mode !== "tyres") {
			return (
				<span
					style={{ fontWeight: 700, fontSize: 10, color: "#FFD700" }}
				>
					PIT
				</span>
			);
		}
	}

	if (isQual) return driver.fastestLap ?? driver.lastLap ?? "NO TIME";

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
							fontWeight: 700,
							fontSize: 10,
						}}
					>
						PIT
					</span>
				) : (
					"---"
				);
			const col = TYRE_COLOUR[driver.tyre] ?? "#888";
			return (
				<span
					style={{
						display: "flex",
						alignItems: "center",
						justifyContent: "flex-end",
						gap: 3,
					}}
				>
					<span style={{ color: col, fontWeight: 700, fontSize: 10 }}>
						{TYRE_LABEL[driver.tyre]}
					</span>
					{!driver.tyreIsNew && (
						<span style={{ color: "#555", fontSize: 9 }}>U</span>
					)}
					<span style={{ color: "#888", fontSize: 9 }}>
						+{driver.tyreAge}L
					</span>
				</span>
			);
		}
		case "positions": {
			const pg = driver.positionChange ?? 0;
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
				<span style={{ color: "#bbb" }}>{driver.pitStops ?? 0}</span>
			);
		case "names":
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
	isQual = false,
}: {
	driver: Driver;
	mode: TowerMode;
	isQual?: boolean;
}) {
	const prevPosRef = useRef(driver.position);
	const [flashDir, setFlashDir] = useState<"up" | "down" | null>(null);

	useEffect(() => {
		if (prevPosRef.current !== driver.position) {
			setFlashDir(driver.position < prevPosRef.current ? "up" : "down");
			const t = setTimeout(() => setFlashDir(null), 600);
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

	const flashBg =
		flashDir === "up"
			? "rgba(0,180,60,0.18)"
			: flashDir === "down"
				? "rgba(200,0,0,0.18)"
				: null;

	const rowBg = isFastest
		? "rgba(80,0,120,0.88)"
		: isDnf || isOut
			? "rgba(15,15,15,0.6)"
			: (flashBg ?? "rgba(13,13,13,0.90)");

	const infoValue = getInfoValue(driver, mode, isQual);

	const valueColour =
		isFastest && isQual
			? PURPLE
			: isDnf
				? "#555"
				: driver.gap === "LEADER" && mode === "gap"
					? "#fff"
					: "#bbb";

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
					borderLeft: `4px solid ${isDnf || isOut ? "#444" : driver.teamColour}`,
					marginBottom: 1,
					opacity: isDnf || isOut ? 0.55 : 1,
					transition: "background 0.25s ease",
					overflow: "hidden",
					flexShrink: 0,
				}}
			>
				{/* Fastest lap right pip */}
				{isFastest && (
					<div
						style={{
							width: 3,
							alignSelf: "stretch",
							background: PURPLE,
							flexShrink: 0,
							order: -1,
							marginRight: -3,
						}}
					/>
				)}

				{/* Position */}
				<div
					style={{
						width: 28,
						textAlign: "center",
						color: isDnf || isOut ? "#666" : "#fff",
						fontSize: 13,
						fontWeight: 700,
						flexShrink: 0,
						letterSpacing: "-0.02em",
					}}
				>
					{driver.position}
				</div>

				{/* Driver code or full name */}
				<div
					style={{
						width: isFullName ? 100 : 50,
						color: isDnf || isOut ? "#777" : "#fff",
						fontSize: isFullName ? 11 : 12,
						fontWeight: 700,
						letterSpacing: isFullName ? "0.01em" : "0.04em",
						flexShrink: 0,
						overflow: "hidden",
						whiteSpace: "nowrap",
						textOverflow: "ellipsis",
					}}
				>
					{isFullName ? driver.lastName.toUpperCase() : driver.code}
				</div>

				{/* Info value — crossfades on mode change */}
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
									driver.gap === "LEADER" || isQual
										? 600
										: 400,
								textAlign: "right",
								paddingRight: showTyreBadge
									? 2
									: isFastest
										? 4
										: 8,
								whiteSpace: "nowrap",
								overflow: "hidden",
								fontVariantNumeric: "tabular-nums",
							}}
						>
							{infoValue}
						</motion.div>
					</AnimatePresence>
				)}

				{/* Permanent tyre compound badge */}
				{showTyreBadge && (
					<span
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							flexShrink: 0,
							width: 18,
							paddingRight: isFastest ? 0 : 4,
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
