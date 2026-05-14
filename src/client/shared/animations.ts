import type { Transition } from "framer-motion";

export const SPRING = {
	snappy: { type: "spring" as const, stiffness: 400, damping: 30 },
	row: { type: "spring" as const, stiffness: 300, damping: 25 },
	gentle: { type: "spring" as const, stiffness: 120, damping: 20 },
} as const;

export const TIMING: Record<string, Transition> = {
	popoutEnter: { duration: 0.28, ease: "easeOut" },
	popoutExit: { duration: 0.2, ease: "easeIn" },
	lowerThirdIn: { duration: 0.32, ease: "easeOut" },
	positionFlash: { duration: 0.6 },
	gapDeltaPulse: { duration: 0.4, ease: "easeInOut" },
	replayFadeIn: { duration: 0.15 },
	fade: { duration: 0.2, ease: "easeInOut" },
};

export const SLIDE = {
	fromBottom: { y: ["100%", "0%"] },
	fromLeft: { x: ["-100%", "0%"] },
	fromRight: { x: ["100%", "0%"] },
	toBottom: { y: ["0%", "100%"] },
	toRight: { x: ["0%", "100%"] },
} as const;
