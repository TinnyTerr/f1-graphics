import { describe, expect, test } from "bun:test";
import {
	DEFAULT_OVERLAY_THEME,
	getOverlayTheme,
	OVERLAY_THEMES,
} from "../client/overlay/themes";
import { ApexOverlay } from "../client/overlay/themes/apex";
import { F12021Overlay } from "../client/overlay/themes/f1-2021";
import { GRAPHICS_THEMES } from "../client/shared/types";

describe("overlay theme registry", () => {
	test("registers a canvas component for every GraphicsTheme in GRAPHICS_THEMES", () => {
		for (const entry of GRAPHICS_THEMES) {
			const component = OVERLAY_THEMES[entry.id];
			expect(typeof component).toBe("function");
		}
		expect(Object.keys(OVERLAY_THEMES).sort()).toEqual(
			GRAPHICS_THEMES.map((t) => t.id).sort(),
		);
	});

	test("resolves each theme id to its directory index component", () => {
		expect(getOverlayTheme("f1-2021")).toBe(F12021Overlay);
		expect(getOverlayTheme("apex")).toBe(ApexOverlay);
	});

	test("falls back to the default theme when theme is undefined", () => {
		expect(DEFAULT_OVERLAY_THEME).toBe("f1-2021");
		expect(getOverlayTheme(undefined)).toBe(F12021Overlay);
	});
});
