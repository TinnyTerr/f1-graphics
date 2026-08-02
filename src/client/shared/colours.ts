import type { TyreCompound } from "./types";

// ── Design tokens ──────────────────────────────────────────────────────────────
// F1-TV-style panels: semi-transparent near-black surfaces with soft rounded
// corners, composited over video via the alpha channel. Alpha is deliberate —
// the offline renderer captures transparent frames, so translucency survives
// into the final broadcast output.

export const F1_RED = "#E8002D";

/** Panel backgrounds — translucent near-black */
export const SURFACE_DEEP = "rgba(6, 8, 14, 0.82)";
export const SURFACE_PANEL = "rgba(12, 14, 22, 0.82)";
export const PANEL_BG_88 = "rgba(10, 11, 18, 0.88)";
/** Lifted surface for headers, chips and banners */
export const SURFACE_RAISED = "rgba(36, 39, 54, 0.72)";

/** Borders — soft hairlines */
export const BORDER_DIM = "rgba(255, 255, 255, 0.07)";
export const BORDER_MID = "rgba(255, 255, 255, 0.14)";

/** Text */
export const TEXT_DIM = "#7A7A85";
export const TEXT_MID = "#A9A9B2";

// ── Compounds ──────────────────────────────────────────────────────────────────

export const TYRE_COLOUR: Record<TyreCompound, string> = {
	soft: "#E8002D",
	medium: "#FFD700",
	hard: "#FFFFFF",
	inter: "#39B54A",
	wet: "#0067FF",
};

export const TYRE_LABEL: Record<TyreCompound, string> = {
	soft: "S",
	medium: "M",
	hard: "H",
	inter: "I",
	wet: "W",
};

export const TYRE_FULL: Record<TyreCompound, string> = {
	soft: "SOFT",
	medium: "MEDIUM",
	hard: "HARD",
	inter: "INTER",
	wet: "WET",
};

export const SECTOR_COLOUR: Record<string, string> = {
	purple: "#BF00FF",
	green: "#00C853",
	yellow: "#FFD700",
	white: "#FFFFFF",
	grey: "#444444",
};

export const PURPLE = "#BF00FF";
export const FASTEST_LAP_BG = "#140020";

// ── Broadcast design system ────────────────────────────────────────────────────

/** Unified font stack for all overlay graphics */
export const FONT_BROADCAST =
	"'Titillium Web', 'DIN', 'Arial Narrow', Arial, sans-serif";

/** Translucent near-black vertical gradient for panel bodies */
export const SURFACE_GRAD =
	"linear-gradient(180deg, rgba(22, 25, 36, 0.86) 0%, rgba(9, 10, 17, 0.84) 100%)";

/** Slightly lifted translucent gradient for headers / title bars */
export const HEADER_GRAD =
	"linear-gradient(180deg, rgba(38, 41, 58, 0.92) 0%, rgba(15, 16, 26, 0.90) 100%)";

/** Purple gradient for fastest-lap rows */
export const FASTEST_GRAD =
	"linear-gradient(90deg, rgba(74, 0, 112, 0.85) 0%, rgba(22, 0, 40, 0.75) 60%)";

/** Corner radii — soft rounded F1 TV panels */
export const RADIUS_OUTER = 10;
export const RADIUS_INNER = 5;

/** Status / semantic colours */
export const GOLD = "#FFD700";
export const GREEN = "#00C853";
export const RED = "#FF3B30";

/** Row backgrounds — translucent zebra */
export const ROW_ODD = "rgba(11, 12, 20, 0.72)";
export const ROW_EVEN = "rgba(26, 28, 40, 0.72)";
/** @deprecated use ROW_EVEN */
export const ROW_ALT = ROW_EVEN;

/** Position chip background (non-leader) */
export const CHIP_BG = "rgba(255, 255, 255, 0.10)";

/** Position-change flash row backgrounds */
export const FLASH_UP = "rgba(0, 170, 80, 0.38)";
export const FLASH_DOWN = "rgba(200, 40, 40, 0.38)";

/** Faded / DNF row background */
export const FADED_BG = "rgba(7, 7, 11, 0.55)";

/** Accent strip thickness used on all panel headers */
export const ACCENT_STRIP = 4;

// ── Lower-third slab ───────────────────────────────────────────────────────────
// The driver-information lower thirds are the one graphic that is fully opaque:
// they sit over whatever the world feed cuts to, at any brightness, and the
// identity has to stay legible. Hence a solid teal slab under a black tab
// rather than the tower's translucent gradients.

/** Black sponsor/label tab riding above the slab. */
export const SLAB_HEADER = "#07070B";
/** Solid teal body of the slab. */
export const SLAB_BODY = "#0C5057";
