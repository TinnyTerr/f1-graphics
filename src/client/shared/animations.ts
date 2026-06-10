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

export const TOWER_VARIANTS = {
	container: { hidden: {}, visible: {}, exit: {} },
	header: {
		hidden: { opacity: 0, y: -6 },
		visible: {
			opacity: 1,
			y: 0,
			transition: { duration: 0.28, ease: "easeOut" as const },
		},
		exit: { opacity: 0, y: -6, transition: { duration: 0.14 } },
	},
	row: {
		hidden: { opacity: 0, x: -10 },
		visible: (i: number | null) => ({
			opacity: 1,
			x: 0,
			transition: {
				delay: i != null ? Math.min(0.1 + i * 0.05, 0.9) : 0,
				duration: 0.22,
				ease: "easeOut" as const,
			},
		}),
		exit: { opacity: 0, x: -10, transition: { duration: 0.12 } },
	},
};
