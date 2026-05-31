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
