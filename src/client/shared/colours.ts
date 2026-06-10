import type { TyreCompound } from "./types";

// ── Design tokens ──────────────────────────────────────────────────────────────

export const F1_RED = "#E8002D";

/** Panel backgrounds */
export const SURFACE_DEEP = "rgba(7,7,10,0.98)";
export const SURFACE_PANEL = "rgba(13,13,18,0.97)";
export const PANEL_BG_88 = "rgba(13,13,18,0.88)";

/** Borders */
export const BORDER_DIM = "rgba(255,255,255,0.07)";
export const BORDER_MID = "rgba(255,255,255,0.13)";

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

/** Glassy vertical gradient for panel bodies */
export const SURFACE_GRAD =
	"linear-gradient(180deg, rgba(21,23,32,0.97) 0%, rgba(9,10,15,0.98) 100%)";

/** Slightly brighter diagonal gradient for headers / title bars */
export const HEADER_GRAD =
	"linear-gradient(135deg, rgba(32,35,48,0.98) 0%, rgba(13,14,21,0.98) 100%)";

/** Purple gradient for fastest-lap rows */
export const FASTEST_GRAD =
	"linear-gradient(90deg, rgba(64,0,96,0.55) 0%, rgba(24,0,40,0.97) 60%)";

/** Corner radii */
export const RADIUS_OUTER = 10;
export const RADIUS_INNER = 4;

/** Drop shadow shared by floating panels */
export const SHADOW_PANEL =
	"0 16px 48px rgba(0,0,0,0.85), 0 2px 8px rgba(0,0,0,0.5)";

/** Status / semantic colours */
export const GOLD = "#FFD700";
export const GREEN = "#00C853";
export const RED = "#FF3B30";

/** Alternating row tint */
export const ROW_ALT = "rgba(255,255,255,0.025)";
