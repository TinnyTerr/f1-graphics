import type { GraphicsTheme } from "../../shared/types";
import { ApexOverlay } from "./apex";
import { F12021Overlay } from "./f1-2021";
import type { OverlayComponent } from "./types";

export type { OverlayComponent, OverlayProps } from "./types";

export const DEFAULT_OVERLAY_THEME: GraphicsTheme = "f1-2021";

export const OVERLAY_THEMES: Record<GraphicsTheme, OverlayComponent> = {
	"f1-2021": F12021Overlay,
	apex: ApexOverlay,
};

export function getOverlayTheme(theme?: GraphicsTheme): OverlayComponent {
	return (
		(theme && OVERLAY_THEMES[theme]) ??
		OVERLAY_THEMES[DEFAULT_OVERLAY_THEME]
	);
}
