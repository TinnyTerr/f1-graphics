import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import type { Driver, GraphicEvent } from "../../../shared/types";
import type { QueuedEvent } from "../../hooks/useGraphicEvents";
import { StopwatchIcon } from "./icons";

const FONT_2021 = "'Titillium Web', 'Barlow', Arial, sans-serif";
const C_BLACK = "#050507";
const C_PURPLE_BADGE = "#9B26B6";
const C_PURPLE_TEXT = "#B538E8";
const EASE_2021 = [0.22, 1, 0.36, 1] as const;

type FLEvent = Extract<GraphicEvent, { kind: "fastest_lap" }>;

/**
 * 2021 F1 Top-Centre Fastest Lap Notification Bar.
 *
 * Exact two-stage reveal from the 2021 broadcast:
 * - Initial (~1.05s): Compact black bar with purple stopwatch on black square +
 *   "FASTEST LAP" in purple.
 * - Final: Left stopwatch square flips to solid purple with white icon, and
 *   the bar expands rightward revealing First / SURNAME, large tabular lap
 *   time, and team-colour accent wash.
 */
export function TopFastestLapBanner2021({
	queue,
	drivers,
}: {
	queue: QueuedEvent[];
	drivers: Driver[];
}) {
	const active = [...queue]
		.reverse()
		.find((q) => q.event.kind === "fastest_lap");

	return (
		<AnimatePresence mode="wait">
			{active && (
				<motion.div
					key={active.id}
					initial={{ opacity: 0, y: -22 }}
					animate={{ opacity: 1, y: 0 }}
					exit={{ opacity: 0, y: -18 }}
					transition={{ duration: 0.28, ease: EASE_2021 }}
				>
					<FastestLapBarInner
						event={active.event as FLEvent}
						drivers={drivers}
					/>
				</motion.div>
			)}
		</AnimatePresence>
	);
}

function FastestLapBarInner({
	event,
	drivers,
}: {
	event: FLEvent;
	drivers: Driver[];
}) {
	const [expanded, setExpanded] = useState(false);

	useEffect(() => {
		setExpanded(false);
		const t = setTimeout(() => setExpanded(true), 1050);
		return () => clearTimeout(t);
	}, []);

	const driver = drivers.find((d) => d.code === event.driver);
	const teamCol = driver?.teamColour ?? C_PURPLE_BADGE;

	return (
		<motion.div
			layout
			transition={{ duration: 0.42, ease: EASE_2021 }}
			style={{
				display: "flex",
				alignItems: "stretch",
				height: 54,
				background: C_BLACK,
				borderRadius: "0 0 10px 0",
				overflow: "hidden",
				fontFamily: FONT_2021,
				boxShadow: "0 6px 24px rgba(0,0,0,0.52)",
			}}
		>
			{/* Left stopwatch box: black+purple initially → solid purple+white when expanded */}
			<div
				style={{
					width: 58,
					background: expanded ? C_PURPLE_BADGE : C_BLACK,
					borderRight: expanded
						? "none"
						: "1px solid rgba(255,255,255,0.14)",
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					flexShrink: 0,
					transition: "background-color 260ms ease",
				}}
			>
				<StopwatchIcon
					size={28}
					color={expanded ? "#FFFFFF" : C_PURPLE_TEXT}
				/>
			</div>

			{/* FASTEST LAP label */}
			<div
				style={{
					padding: "0 24px",
					display: "flex",
					alignItems: "center",
					background: C_BLACK,
					flexShrink: 0,
				}}
			>
				<span
					style={{
						color: C_PURPLE_TEXT,
						fontSize: 21,
						fontWeight: 900,
						letterSpacing: "0.08em",
						textTransform: "uppercase",
						whiteSpace: "nowrap",
						lineHeight: 1,
					}}
				>
					FASTEST LAP
				</span>
			</div>

			{/* Stage 2: Driver identity + large lap time + team accent */}
			<motion.div
				initial={false}
				animate={{
					maxWidth: expanded ? 520 : 0,
					opacity: expanded ? 1 : 0,
				}}
				transition={{ duration: 0.44, ease: EASE_2021 }}
				style={{
					overflow: "hidden",
					display: "flex",
					alignItems: "center",
					background: `linear-gradient(90deg, rgba(16, 18, 24, 0.96) 0%, rgba(18, 20, 28, 0.94) 74%, ${teamCol}55 100%)`,
					position: "relative",
				}}
			>
				<div
					style={{
						display: "flex",
						alignItems: "center",
						gap: 20,
						padding: "0 34px 0 18px",
						whiteSpace: "nowrap",
					}}
				>
					{driver ? (
						<div
							style={{
								display: "flex",
								flexDirection: "column",
								justifyContent: "center",
								lineHeight: 1.05,
							}}
						>
							<span
								style={{
									color: "#E4E6EC",
									fontSize: 15,
									fontWeight: 400,
								}}
							>
								{driver.firstName}
							</span>
							<span
								style={{
									color: "#FFFFFF",
									fontSize: 18,
									fontWeight: 900,
									letterSpacing: "0.03em",
									textTransform: "uppercase",
								}}
							>
								{driver.lastName.toUpperCase()}
							</span>
						</div>
					) : (
						<span
							style={{
								color: "#FFFFFF",
								fontSize: 20,
								fontWeight: 900,
							}}
						>
							{event.driver}
						</span>
					)}

					<span
						style={{
							color: "#FFFFFF",
							fontSize: 30,
							fontWeight: 800,
							fontVariantNumeric: "tabular-nums",
							letterSpacing: "0.03em",
							lineHeight: 1,
						}}
					>
						{event.time}
					</span>
				</div>

				{/* Right slanted team bar */}
				<div
					style={{
						position: "absolute",
						right: -10,
						top: 0,
						bottom: 0,
						width: 24,
						background: teamCol,
						transform: "skewX(-20deg)",
						opacity: 0.85,
						pointerEvents: "none",
					}}
				/>
			</motion.div>
		</motion.div>
	);
}
