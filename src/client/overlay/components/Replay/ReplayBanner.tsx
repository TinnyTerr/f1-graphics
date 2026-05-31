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
				}, 1200);
			}
		}
		return () => {
			if (timerRef.current) clearTimeout(timerRef.current);
		};
	}, [active]);

	return phase;
}

export function ReplayTransitionCard() {
	const accent = "#e10600";
	return (
		<motion.div
			style={{
				position: "absolute",
				inset: 0,
				zIndex: 500,
				background: "rgba(0,0,0,0.88)",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				pointerEvents: "none",
			}}
			initial={{ opacity: 0 }}
			animate={{ opacity: 1 }}
			exit={{ opacity: 0 }}
			transition={{ duration: 0.2 }}
			onAnimationStart={(def) =>
				dbg("ReplayTransitionCard animationStart", { def })
			}
			onAnimationComplete={(def) =>
				dbg("ReplayTransitionCard animationComplete", { def })
			}
		>
			<motion.div
				style={{
					position: "absolute",
					top: "calc(50% - 70px)",
					left: 0,
					right: 0,
					height: 4,
					background: accent,
					transformOrigin: "left center",
				}}
				initial={{ scaleX: 0 }}
				animate={{ scaleX: 1 }}
				exit={{ scaleX: 0, transformOrigin: "right center" as const }}
				transition={{ duration: 0.4, ease: [0.25, 0, 0.4, 1] }}
				onAnimationComplete={(def) =>
					dbg("top bar animationComplete", { def })
				}
			/>
			<motion.div
				style={{
					position: "absolute",
					top: "calc(50% + 66px)",
					left: 0,
					right: 0,
					height: 4,
					background: accent,
					transformOrigin: "right center",
				}}
				initial={{ scaleX: 0 }}
				animate={{ scaleX: 1 }}
				exit={{ scaleX: 0, transformOrigin: "left center" as const }}
				transition={{ duration: 0.4, ease: [0.25, 0, 0.4, 1] }}
				onAnimationComplete={(def) =>
					dbg("bottom bar animationComplete", { def })
				}
			/>
			<motion.div
				style={{
					fontFamily: "Titillium Web, Arial, sans-serif",
					fontSize: 108,
					fontWeight: 900,
					color: "#fff",
					letterSpacing: "0.18em",
				}}
				initial={{ opacity: 0, y: 16 }}
				animate={{ opacity: 1, y: 0 }}
				exit={{ opacity: 0, y: -16 }}
				transition={{ duration: 0.35, delay: 0.12, ease: "easeOut" }}
				onAnimationComplete={(def) =>
					dbg("REPLAY text animationComplete", { def })
				}
			/>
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
				background: "rgba(8,8,8,0.90)",
				border: "1.5px solid rgba(225,6,0,0.55)",
				borderRadius: 3,
				padding: "6px 16px",
				display: "flex",
				alignItems: "center",
				gap: 9,
				fontFamily: "Titillium Web, Arial, sans-serif",
				pointerEvents: "none",
			}}
			initial={{ opacity: 0, y: -10 }}
			animate={visible ? { opacity: 1, y: 0 } : { opacity: 0, y: -10 }}
			transition={SPRING.snappy}
			onAnimationComplete={(def) =>
				dbg("ReplayBug animationComplete", { visible, def })
			}
		>
			<motion.span
				style={{
					width: 7,
					height: 7,
					borderRadius: "50%",
					background: "#e10600",
					display: "block",
				}}
				animate={{ opacity: visible ? [1, 0.35, 1] : 0 }}
				transition={{
					duration: 1.4,
					repeat: Infinity,
					ease: "easeInOut",
				}}
			/>
			<span
				style={{
					fontSize: 12,
					fontWeight: 800,
					color: "#fff",
					letterSpacing: "0.18em",
				}}
			>
				{replay.label}
			</span>
			{replay.subLabel && (
				<span
					style={{
						fontSize: 10,
						color: "#888",
						letterSpacing: "0.1em",
					}}
				>
					{replay.subLabel}
				</span>
			)}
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
				border: "2px solid rgba(255,255,255,0.18)",
				background: "rgba(0,0,0,0.45)",
				display: "flex",
				alignItems: "flex-start",
				justifyContent: "flex-end",
				pointerEvents: "none",
			}}
			initial={{ opacity: 0, scale: 0.88 }}
			animate={
				visible ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.88 }
			}
			transition={SPRING.snappy}
			onAnimationComplete={(def) =>
				dbg("LivePiP animationComplete", { visible, def })
			}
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
