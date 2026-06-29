import { motion } from "framer-motion";

interface PanelTextureProps {
	/** Line alpha (0–1). */
	opacity?: number;
	/** Distance between line centres, px. */
	spacing?: number;
	/** Line thickness, px. */
	thickness?: number;
	/** Diagonal angle, deg. */
	angle?: number;
	/** Seconds for one sweep across the panel. */
	duration?: number;
	/** Line colour as an "r,g,b" string. */
	color?: string;
}

/**
 * Animated diagonal hairline texture for an overlay panel's background.
 *
 * Renders *behind* the panel's content via `z-index: -1`, so the host element
 * must form a stacking context — set `position: relative` and
 * `isolation: "isolate"` on it (and keep its `overflow: hidden` for clipping).
 * A gradient mask sweeps diagonally back and forth so the thin ~20% lines
 * appear and disappear, giving a slow idle motion contained entirely within
 * the panel. Purely decorative, never interactive.
 */
export function PanelTexture({
	opacity = 0.2,
	spacing = 10,
	thickness = 1.5,
	angle = 45,
	duration = 13,
	color = "255,255,255",
}: PanelTextureProps) {
	const lines = `repeating-linear-gradient(${angle}deg, rgba(${color},${opacity}) 0, rgba(${color},${opacity}) ${thickness}px, transparent ${thickness}px, transparent ${spacing}px)`;
	// A diagonal band that only reveals a slice of the lines at a time; sweeping
	// its position makes the lines fade in and out along the diagonal.
	const mask = `linear-gradient(${angle}deg, transparent 0%, #000 28%, #000 48%, transparent 78%)`;

	return (
		<motion.div
			aria-hidden
			style={{
				position: "absolute",
				inset: 0,
				zIndex: -1,
				pointerEvents: "none",
				backgroundImage: lines,
				WebkitMaskImage: mask,
				maskImage: mask,
				WebkitMaskSize: "220% 220%",
				maskSize: "220% 220%",
			}}
			animate={{
				maskPosition: ["0% 0%", "100% 100%"],
			}}
			transition={{
				duration,
				ease: "easeInOut",
				repeat: Number.POSITIVE_INFINITY,
				repeatType: "reverse",
			}}
		/>
	);
}
