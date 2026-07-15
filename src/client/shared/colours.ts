import type { TyreCompound } from "./types";

// ── Design tokens ──────────────────────────────────────────────────────────────
// All colours are fully opaque. The overlay is keyed/composited over video, so
// no rendered element may carry alpha — only the empty root canvas is
// transparent. Former rgba() values are precomposited over the panel base.

export const F1_RED = "#E8002D";

/** Panel backgrounds — solid */
export const SURFACE_DEEP = "#050507";
export const SURFACE_PANEL = "#0B0B0F";
export const PANEL_BG_88 = "#0A0A0D";
/** Lifted surface for headers, chips and banners */
export const SURFACE_RAISED = "#15151B";

/** Borders — crisp, slightly brighter for sharp boxy edges */
export const BORDER_DIM = "#212127";
export const BORDER_MID = "#37373E";

/** Text */
export const TEXT_DIM = "#63636B";
export const TEXT_MID = "#9C9CA4";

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

/** Flat, near-black vertical gradient for panel bodies */
export const SURFACE_GRAD = "linear-gradient(180deg, #0E0F13 0%, #050508 100%)";

/** Slightly lifted flat gradient for headers / title bars */
export const HEADER_GRAD = "linear-gradient(180deg, #16171D 0%, #090A0D 100%)";

/** Purple gradient for fastest-lap rows */
export const FASTEST_GRAD = "linear-gradient(90deg, #3A0058 0%, #120020 60%)";

/** Corner radii — square, boxy broadcast look */
export const RADIUS_OUTER = 0;
export const RADIUS_INNER = 0;

/** Status / semantic colours */
export const GOLD = "#FFD700";
export const GREEN = "#00C853";
export const RED = "#FF3B30";

/** Row backgrounds */
export const ROW_ODD = "#0B0B0F";
export const ROW_EVEN = "#111116";
/** @deprecated use ROW_EVEN */
export const ROW_ALT = ROW_EVEN;

/** Position chip background (non-leader) */
export const CHIP_BG = "#1F1F25";

/** Position-change flash row backgrounds (green/red precomposited on panel) */
export const FLASH_UP = "#0A2A18";
export const FLASH_DOWN = "#2C0B0D";

/** Faded / DNF row background (replaces opacity fades) */
export const FADED_BG = "#08080B";

/** Accent strip thickness used on all panel headers */
export const ACCENT_STRIP = 4;
