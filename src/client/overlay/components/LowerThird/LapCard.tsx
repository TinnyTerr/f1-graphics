import { motion } from "framer-motion";
import {
	BORDER_DIM,
	GREEN,
	PURPLE,
	RED,
	TEXT_DIM,
	TEXT_MID,
} from "../../../shared/colours";
import type { Driver } from "../../../shared/types";
import { ColourPill, Panel, PositionChip } from "../primitives";

const CARD_WIDTH = 960;
const DRIVER_WIDTH = 360;
const CENTRE_WIDTH = CARD_WIDTH - DRIVER_WIDTH * 2;

function parseLap(s: string | null): number | null {
	if (!s || s === "---" || s === "NO TIME") return null;
	const parts = s.split(":").map(Number);
	if (parts.some((p) => !Number.isFinite(p))) return null;
	if (parts.length === 2) return (parts[0] ?? 0) * 60 + (parts[1] ?? 0);
	if (parts.length === 3)
		return (parts[0] ?? 0) * 3600 + (parts[1] ?? 0) * 60 + (parts[2] ?? 0);
	const n = Number(s);
	return Number.isFinite(n) && n > 0 ? n : null;
}

function DriverBlock({
	driver,
	mirrored,
}: {
	driver: Driver;
	mirrored: boolean;
}) {
	const lapTime = driver.lastLap ?? driver.fastestLap;
	return (
		<div
			style={{
				width: DRIVER_WIDTH,
				flexShrink: 0,
				display: "flex",
				alignItems: "stretch",
				gap: 12,
				flexDirection: mirrored ? "row-reverse" : "row",
			}}
		>
			<ColourPill colour={driver.teamColour} width={5} inset={8} />

			<div
				style={{
					display: "flex",
					alignItems: "center",
					flexShrink: 0,
				}}
			>
				<PositionChip position={driver.position} size={36} />
			</div>

			<div
				style={{
					flex: 1,
					display: "flex",
					flexDirection: "column",
					justifyContent: "center",
					alignItems: mirrored ? "flex-end" : "flex-start",
					gap: 3,
					minWidth: 0,
				}}
			>
				<span
					style={{
						fontSize: 10,
						fontWeight: 600,
						color: TEXT_DIM,
						letterSpacing: "0.1em",
						textTransform: "uppercase",
						lineHeight: 1,
					}}
				>
					{driver.firstName.toUpperCase()}
				</span>
				<span
					style={{
						fontSize: 25,
						fontWeight: 800,
						color: "#fff",
						lineHeight: 1,
						letterSpacing: "0.01em",
						textTransform: "uppercase",
						whiteSpace: "nowrap",
						overflow: "hidden",
						textOverflow: "ellipsis",
						maxWidth: "100%",
					}}
				>
					{driver.lastName.toUpperCase()}
				</span>
				{lapTime && (
					<span
						style={{
							fontSize: driver.isFastestLap ? 16 : 14,
							fontWeight: 800,
							color: driver.isFastestLap ? PURPLE : TEXT_MID,
							fontVariantNumeric: "tabular-nums",
							letterSpacing: "0.04em",
							marginTop: 3,
						}}
					>
						{lapTime}
					</span>
				)}
			</div>
		</div>
	);
}

export function LapCard({ left, right }: { left: Driver; right?: Driver }) {
	const single = !right;
	const leftMs = parseLap(left.lastLap ?? left.fastestLap);
	const rightMs = right ? parseLap(right.lastLap ?? right.fastestLap) : null;
	const delta =
		leftMs !== null && rightMs !== null
			? Math.abs(leftMs - rightMs).toFixed(3)
			: null;
	const leftFaster = leftMs !== null && rightMs !== null && leftMs <= rightMs;

	return (
		<Panel
			style={{
				width: single ? DRIVER_WIDTH + CENTRE_WIDTH : CARD_WIDTH,
				height: 96,
				display: "flex",
				alignItems: "stretch",
			}}
		>
			<DriverBlock driver={left} mirrored={false} />

			{/* Centre comparison panel */}
			<div
				style={{
					width: CENTRE_WIDTH,
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					justifyContent: "center",
					flexShrink: 0,
					gap: 6,
					borderLeft: `1px solid ${BORDER_DIM}`,
					borderRight: single ? undefined : `1px solid ${BORDER_DIM}`,
				}}
			>
				<span
					style={{
						fontSize: 9,
						fontWeight: 800,
						color: TEXT_DIM,
						letterSpacing: "0.28em",
						textTransform: "uppercase",
					}}
				>
					{single
						? left.lastLap
							? "LAST LAP"
							: "BEST LAP"
						: "LAST LAP"}
				</span>
				{single ? (
					<span
						style={{
							fontSize: 26,
							fontWeight: 800,
							color: left.isFastestLap ? PURPLE : "#fff",
							fontVariantNumeric: "tabular-nums",
							letterSpacing: "0.02em",
							lineHeight: 1,
						}}
					>
						{left.lastLap ?? left.fastestLap ?? "—"}
					</span>
				) : delta ? (
					<motion.div
						initial={{ opacity: 0 }}
						animate={{ opacity: 1 }}
						style={{
							display: "flex",
							alignItems: "center",
							gap: 4,
						}}
					>
						<span
							style={{
								fontSize: 10,
								color: leftFaster ? GREEN : RED,
								fontWeight: 800,
							}}
						>
							{leftFaster ? "◀" : "▶"}
						</span>
						<span
							style={{
								fontSize: 28,
								fontWeight: 800,
								color: "#fff",
								fontVariantNumeric: "tabular-nums",
								letterSpacing: "0.02em",
								lineHeight: 1,
							}}
						>
							+{delta}
						</span>
					</motion.div>
				) : (
					<span
						style={{
							fontSize: 22,
							fontWeight: 800,
							color: TEXT_DIM,
							lineHeight: 1,
						}}
					>
						—
					</span>
				)}
			</div>

			{right && <DriverBlock driver={right} mirrored={true} />}
		</Panel>
	);
}
