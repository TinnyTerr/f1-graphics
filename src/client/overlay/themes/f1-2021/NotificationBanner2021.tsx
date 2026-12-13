import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RaceControlMessage } from "../../../shared/types";
import { RC_SOURCE_STYLES } from "../../../shared/types";
import { CrossedFlagsIcon, GoverningBadge } from "./icons";

const FONT_2021 = "'Titillium Web', 'Barlow', Arial, sans-serif";
const C_BLACK = "#050507";
const C_RED = "#E10600";
const C_YELLOW = "#FFD600";
const EASE_2021 = [0.22, 1, 0.36, 1] as const;

/**
 * 2021 F1 Race Control notification banner.
 *
 * Replicates both broadcast variants:
 * 1. Flag / SC alert (`warning` / `critical` or SC keywords): Yellow left
 *    crossed-flags square + dark charcoal translucent bar with uppercase text.
 * 2. Standard FIA / Race Control / Stewards message: Two-stage reveal —
 *    enters as compact `[FIA | RACE CONTROL]` pill for ~1.1s, then smoothly
 *    expands rightward to reveal the full message text.
 */
export function NotificationBanner2021({
	messages,
}: {
	messages: RaceControlMessage[];
}) {
	const active = [...messages].sort((a, b) => {
		const pri = { critical: 2, warning: 1, info: 0 };
		return pri[b.priority] - pri[a.priority] || b.timestamp - a.timestamp;
	})[0];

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
					<RCBanner2021 message={active} />
				</motion.div>
			)}
		</AnimatePresence>
	);
}

function RCBanner2021({ message }: { message: RaceControlMessage }) {
	const [expanded, setExpanded] = useState(false);

	// in your component (import useRef, useState, useLayoutEffect)
	const contentRef = useRef(null);
	const [contentWidth, setContentWidth] = useState(0);

	useLayoutEffect(() => {
		const el = contentRef.current;
		const update = () => setContentWidth(el.offsetWidth);
		update();
		const observer = new ResizeObserver(update);
		observer.observe(el);
		return () => observer.disconnect();
	}, []);

	const isFlagAlert =
		message.priority === "critical" ||
		message.priority === "warning" ||
		/safety car|vsc|hazard|yellow|red flag|no overtaking/i.test(
			message.message,
		);

	useEffect(() => {
		if (isFlagAlert) {
			setExpanded(true);
			return;
		}
		setExpanded(false);
		const t = setTimeout(() => setExpanded(true), 1050);
		return () => clearTimeout(t);
	}, [isFlagAlert]);

	// ── Variant 1: Yellow Crossed-Flags Alert Bar (SC / Hazard / Caution) ───
	if (isFlagAlert) {
		const isRed =
			message.priority === "critical" &&
			/red flag/i.test(message.message);
		const badgeBg = isRed ? C_RED : C_YELLOW;
		const badgeFg = isRed ? "#FFFFFF" : C_BLACK;

		return (
			<div
				style={{
					display: "flex",
					alignItems: "stretch",
					height: 54,
					fontFamily: FONT_2021,
					borderRadius: "0 0 10px 0",
					overflow: "hidden",
					boxShadow: "0 6px 22px rgba(0,0,0,0.45)",
					maxWidth: 1180,
				}}
			>
				<div
					style={{
						width: 66,
						background: badgeBg,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						flexShrink: 0,
					}}
				>
					<CrossedFlagsIcon color={badgeFg} size={34} />
				</div>
				<div
					style={{
						background: "rgba(18, 20, 26, 0.90)",
						padding: "0 28px",
						display: "flex",
						alignItems: "center",
					}}
				>
					<span
						style={{
							color: "#FFFFFF",
							fontSize: 21,
							fontWeight: 800,
							letterSpacing: "0.04em",
							textTransform: "uppercase",
							whiteSpace: "nowrap",
							lineHeight: 1,
						}}
					>
						{message.message}
					</span>
				</div>
			</div>
		);
	}

	// ── Variant 2: Two-stage FIA / RACE CONTROL expanding bar ───────────────
	const style =
		RC_SOURCE_STYLES[message.source] ?? RC_SOURCE_STYLES.race_control;
	const headerText =
		message.source === "stewards"
			? "STEWARDS"
			: message.source === "race_director"
				? "RACE DIRECTOR"
				: "RACE CONTROL";
	const accentColor = message.source === "fia" ? "#FFFFFF" : C_RED;

	return (
		<motion.div
			layout
			transition={{ duration: 0.42, ease: EASE_2021 }}
			style={{
				display: "flex",
				alignItems: "center",
				height: 54,
				background: C_BLACK,
				borderRadius: "0 0 10px 0",
				overflow: "hidden",
				fontFamily: FONT_2021,
				boxShadow: "0 6px 24px rgba(0,0,0,0.5)",
				maxWidth: 1220,
			}}
		>
			{/* Left FIA oval badge */}
			<div
				style={{
					padding: "0 18px",
					height: "100%",
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					borderRight: "1px solid rgba(255,255,255,0.16)",
					flexShrink: 0,
				}}
			>
				<GoverningBadge color="white" label="FIA" width={40} />
			</div>

			{/* RACE CONTROL / STEWARDS label */}
			<div
				style={{
					padding: "0 22px",
					height: "100%",
					display: "flex",
					alignItems: "center",
					flexShrink: 0,
				}}
			>
				<span
					style={{
						color: accentColor,
						fontSize: 20,
						fontWeight: 900,
						letterSpacing: "0.08em",
						textTransform: "uppercase",
						whiteSpace: "nowrap",
						lineHeight: 1,
					}}
				>
					{headerText || style.label}
				</span>
			</div>

			{/* Stage 2: Smoothly revealed message text */}

			<motion.div
				initial={false}
				animate={{
					width: expanded ? contentWidth : 0, // number instead of "auto"
					opacity: expanded ? 1 : 0,
				}}
				transition={{
					width: { duration: 0.8, ease: [0.3, 0, 0, 1] },
				}}
				style={{
					overflow: "hidden",
					display: "flex",
					alignItems: "center",
					justifyContent: "flex-end", // add this
					height: "100%",
				}}
			>
				<div
					ref={contentRef}
					style={{
						flexShrink: 0,
						width: "max-content",
						maxWidth: 840,
					}}
				>
					<div
						style={{
							padding: "0 24px 0 20px",
							color: "#FFFFFF",
							fontSize: 17,
							fontWeight: 700,
							letterSpacing: "0.03em",
							textTransform: "uppercase",
							lineHeight: 1.15,
							maxWidth: 820,
							whiteSpace: "normal",
							display: "-webkit-box",
							WebkitLineClamp: 2,
							WebkitBoxOrient: "vertical",
							overflow: "hidden",
						}}
					>
						{message.message}
					</div>
				</div>
			</motion.div>
		</motion.div>
	);
}
