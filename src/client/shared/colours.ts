import type { TyreCompound } from "./types";

// ── Design tokens ──────────────────────────────────────────────────────────────

export const F1_RED = "#E8002D";

/** Panel backgrounds */
export const SURFACE_DEEP = "rgba(4,4,6,0.99)";
export const SURFACE_PANEL = "rgba(9,9,12,0.98)";
export const PANEL_BG_88 = "rgba(8,8,11,0.92)";

/** Borders — crisp, slightly brighter for sharp boxy edges */
export const BORDER_DIM = "rgba(255,255,255,0.09)";
export const BORDER_MID = "rgba(255,255,255,0.18)";

/** Text */
export const TEXT_DIM = "rgba(255,255,255,0.35)";
export const TEXT_MID = "rgba(255,255,255,0.6)";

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
export const FASTEST_LAP_BG = "rgba(20,0,32,0.97)";

// ── Broadcast design system ────────────────────────────────────────────────────

/** Unified font stack for all overlay graphics */
export const FONT_BROADCAST =
	"'Titillium Web', 'DIN', 'Arial Narrow', Arial, sans-serif";

/** Flat, near-black vertical gradient for panel bodies */
export const SURFACE_GRAD =
	"linear-gradient(180deg, rgba(14,15,19,0.98) 0%, rgba(5,5,8,0.99) 100%)";

/** Slightly lifted flat gradient for headers / title bars */
export const HEADER_GRAD =
	"linear-gradient(180deg, rgba(22,23,29,0.99) 0%, rgba(9,10,13,0.99) 100%)";

/** Purple gradient for fastest-lap rows */
export const FASTEST_GRAD =
	"linear-gradient(90deg, rgba(58,0,88,0.5) 0%, rgba(18,0,32,0.98) 60%)";

/** Corner radii — minimal for a boxy, broadcast look */
export const RADIUS_OUTER = 2;
export const RADIUS_INNER = 1;

/** Drop shadow shared by floating panels — tight + crisp 1px keyline */
export const SHADOW_PANEL =
	"0 10px 36px rgba(0,0,0,0.92), 0 0 0 1px rgba(0,0,0,0.7)";

/** Status / semantic colours */
export const GOLD = "#FFD700";
export const GREEN = "#00C853";
export const RED = "#FF3B30";

/** Alternating row tint */
export const ROW_ALT = "rgba(255,255,255,0.025)";
