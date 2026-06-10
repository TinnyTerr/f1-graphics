import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { SPRING } from "../../../shared/animations";
import type { ReplayStatus } from "../../../shared/types";

const dbg = (...args: unknown[]) => console.debug("[Replay]", ...args);

export type ReplayPhase = "idle" | "entering" | "active" | "exiting";

export function useReplayPhase(active: boolean): ReplayPhase {
	const [phase, setPhase] = useState<ReplayPhase>("idle");
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const phaseRef = useRef<ReplayPhase>("idle");
	phaseRef.current = phase;

	useEffect(() => {
		if (timerRef.current) clearTimeout(timerRef.current);
		if (active) {
			if (phaseRef.current === "idle" || phaseRef.current === "exiting") {
				dbg("phase transition", {
					from: phaseRef.current,
					to: "entering",
				});
				setPhase("entering");
				timerRef.current = setTimeout(() => {
					dbg("phase transition", { from: "entering", to: "active" });
					setPhase("active");
				}, 1400);
			}
		} else {
			if (
				phaseRef.current === "active" ||
				phaseRef.current === "entering"
			) {
				dbg("phase transition", {
					from: phaseRef.current,
					to: "exiting",
				});
				setPhase("exiting");
				timerRef.current = setTimeout(() => {
					dbg("phase transition", { from: "exiting", to: "idle" });
					setPhase("idle");
				}, 1000);
			}
		}
		return () => {
			if (timerRef.current) clearTimeout(timerRef.current);
		};
	}, [active]);

	return phase;
}

const ACCENT = "#e10600";

export function ReplayTransitionCard() {
	return (
		<motion.div
			style={{
				position: "absolute",
				inset: 0,
				zIndex: 500,
				background: "rgba(0,0,0,0.82)",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				pointerEvents: "none",
			}}
			initial={{ opacity: 0 }}
			animate={{ opacity: 1 }}
			exit={{ opacity: 0 }}
			transition={{ duration: 0.18 }}
		>
			{/* Top wipe bar */}
			<motion.div
				style={{
					position: "absolute",
					top: "calc(50% - 56px)",
					left: 0,
					right: 0,
					height: 2,
					background: ACCENT,
					transformOrigin: "left center",
					boxShadow: `0 0 24px ${ACCENT}`,
				}}
				initial={{ scaleX: 0 }}
				animate={{ scaleX: 1 }}
				exit={{ scaleX: 0, transformOrigin: "right center" as const }}
				transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
			/>

			{/* Bottom wipe bar */}
			<motion.div
				style={{
					position: "absolute",
					top: "calc(50% + 54px)",
					left: 0,
					right: 0,
					height: 2,
					background: ACCENT,
					transformOrigin: "right center",
					boxShadow: `0 0 24px ${ACCENT}`,
				}}
				initial={{ scaleX: 0 }}
				animate={{ scaleX: 1 }}
				exit={{ scaleX: 0, transformOrigin: "left center" as const }}
				transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
			/>

			{/* Centre content */}
			<motion.div
				style={{
					display: "flex",
					flexDirection: "column",
					alignItems: "center",
					gap: 6,
				}}
				initial={{ opacity: 0, y: 14 }}
				animate={{ opacity: 1, y: 0 }}
				exit={{ opacity: 0, y: -14 }}
				transition={{ duration: 0.3, delay: 0.14, ease: "easeOut" }}
			>
				<div
					style={{
						fontSize: 7,
						fontWeight: 800,
						letterSpacing: "0.55em",
						color: ACCENT,
						fontFamily: "Titillium Web, Arial, sans-serif",
						textTransform: "uppercase",
					}}
				>
					INSTANT
				</div>
				<div
					style={{
						fontSize: 88,
						fontWeight: 900,
						color: "#fff",
						letterSpacing: "0.14em",
						fontFamily: "Titillium Web, Arial, sans-serif",
						lineHeight: 0.9,
						textTransform: "uppercase",
					}}
				>
					REPLAY
				</div>
			</motion.div>
		</motion.div>
	);
}

export function ReplayBug({
	replay,
	phase,
}: {
	replay: ReplayStatus;
	phase: ReplayPhase;
}) {
	const visible = phase === "active";
	return (
		<motion.div
			style={{
				position: "absolute",
				top: 24,
				left: 24,
				zIndex: 400,
				display: "flex",
				alignItems: "center",
				gap: 0,
				fontFamily: "Titillium Web, Arial, sans-serif",
				pointerEvents: "none",
				overflow: "hidden",
			}}
			initial={{ opacity: 0, x: -20 }}
			animate={visible ? { opacity: 1, x: 0 } : { opacity: 0, x: -20 }}
			transition={SPRING.snappy}
		>
			{/* Red accent bar */}
			<div
				style={{
					width: 4,
					height: 36,
					background: ACCENT,
					flexShrink: 0,
					marginRight: 10,
				}}
			/>
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					gap: 2,
				}}
			>
				<div
					style={{
						display: "flex",
						alignItems: "center",
						gap: 7,
					}}
				>
					{/* Blinking dot */}
					<motion.span
						style={{
							width: 6,
							height: 6,
							borderRadius: "50%",
							background: ACCENT,
							display: "block",
							flexShrink: 0,
						}}
						animate={{ opacity: visible ? [1, 0.3, 1] : 0 }}
						transition={{
							duration: 1.2,
							repeat: Infinity,
							ease: "easeInOut",
						}}
					/>
					<span
						style={{
							fontSize: 13,
							fontWeight: 800,
							color: "#fff",
							letterSpacing: "0.2em",
							textTransform: "uppercase",
						}}
					>
						{replay.label}
					</span>
				</div>
				{replay.subLabel && (
					<span
						style={{
							fontSize: 9,
							color: "rgba(255,255,255,0.45)",
							letterSpacing: "0.12em",
							textTransform: "uppercase",
							paddingLeft: 13,
						}}
					>
						{replay.subLabel}
					</span>
				)}
			</div>
		</motion.div>
	);
}

export function LivePiP({ visible }: { visible: boolean }) {
	return (
		<motion.div
			style={{
				position: "absolute",
				top: 24,
				right: 24,
				zIndex: 390,
				width: 480,
				height: 270,
				border: "2px solid rgba(255,255,255,0.15)",
				borderRadius: 10,
				overflow: "hidden",
				background: "rgba(0,0,0,0.45)",
				display: "flex",
				alignItems: "flex-start",
				justifyContent: "flex-end",
				pointerEvents: "none",
			}}
			initial={{ opacity: 0, scale: 0.9 }}
			animate={
				visible ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.9 }
			}
			transition={SPRING.snappy}
		>
			<div
				style={{
					background: "#00A651",
					padding: "3px 10px",
					fontFamily: "Titillium Web, Arial, sans-serif",
					fontSize: 10,
					fontWeight: 800,
					color: "#fff",
					letterSpacing: "0.14em",
				}}
			>
				LIVE
			</div>
		</motion.div>
	);
}
