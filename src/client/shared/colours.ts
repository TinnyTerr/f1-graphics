import type { TyreCompound } from "./types";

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
